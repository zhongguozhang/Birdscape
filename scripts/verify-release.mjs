import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright';
import { readCollections } from './collections.mjs';

const executablePath = process.argv[2];
assert.ok(executablePath, 'Pass the path to the packaged Birdscape executable');
const architecture = process.argv[3] ?? process.arch;
const packageInfo = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const { exhibits, birds } = readCollections();
const voices = Object.fromEntries(exhibits.map((exhibit) => {
  const bird = birds.find(({ id }) => id === exhibit.synthesisId);
  assert.equal(bird.scientific, exhibit.scientific);
  return [exhibit.id, bird.syllables.map(({ id, dur, contour }) => JSON.stringify({ id, dur, contour }))];
}));
const profile = await mkdtemp(join(tmpdir(), 'birdscape-release-'));
let desktop;
try {
  await writeFile(join(profile, 'settings.json'), JSON.stringify({ language: 'en', auto: false, forestScene: 'solo' }));
  desktop = await _electron.launch({ executablePath, args: [`--user-data-dir=${profile}`],
    env: { ...process.env, BIRDSCAPE_TRACE: '1' } });
  desktop.process().stdout.on('data', (chunk) => process.stderr.write(chunk));
  desktop.process().stderr.on('data', (chunk) => process.stderr.write(chunk));
  const runtime = await desktop.evaluate(({ app }) => ({
    packaged: app.isPackaged, version: app.getVersion(), electron: process.versions.electron, arch: process.arch
  }));
  assert.deepEqual(runtime, { packaged: true, version: packageInfo.version, electron: packageInfo.devDependencies.electron, arch: architecture });
  const catalogPath = await desktop.evaluate(({ app }) => app.getAppPath());
  const catalog = JSON.parse(await readFile(join(catalogPath, 'data/catalog.generated.json'), 'utf8'));
  assert.equal(catalog.personalMuseum, false);
  assert.deepEqual(catalog.personalSpecies, []);
  assert.deepEqual(Object.keys(catalog.recordings), []);
  assert.deepEqual(catalog.exhibits, exhibits);
  assert.deepEqual(catalog.birds.map(({ id }) => id), birds.map(({ id }) => id));
  await desktop.evaluate(({ app, session }) => {
    app.on('browser-window-created', (_, window) => window.webContents.setAudioMuted(true));
    session.defaultSession.enableNetworkEmulation({ offline: true });
  });
  const settings = await desktop.firstWindow();
  assert.ok(await settings.evaluate(async (plates) => (await Promise.all(plates.map(async (plate) => {
    const image = new Image();
    image.src = plate;
    await image.decode();
    return image.naturalWidth > 0;
  }))).every(Boolean), exhibits.map(({ plate }) => plate.file)));
  await settings.getByRole('heading', { name: 'Birdscape', exact: true }).waitFor();
  await settings.getByLabel(/^Language/).selectOption('zh');
  await settings.getByRole('heading', { name: '鸟境 · Birdscape', exact: true }).waitFor();
  await settings.getByRole('combobox').filter({
    has: settings.getByRole('option', { name: '60 秒', exact: true })
  }).selectOption('60');
  await settings.context().addInitScript((voices) => {
    const makeAnalyser = AudioContext.prototype.createAnalyser;
    AudioContext.prototype.createAnalyser = function () {
      const analyser = makeAnalyser.call(this);
      window.meter = analyser;
      return analyser;
    };
    window.verifiedVoices = new Set();
    const Worklet = AudioWorkletNode;
    window.AudioWorkletNode = class extends Worklet {
      constructor(...args) {
        super(...args);
        const send = this.port.postMessage.bind(this.port);
        this.port.postMessage = (message) => {
          if (message.type === 'note') {
            const exhibit = document.querySelector('[data-exhibit]')?.dataset.exhibit;
            const { id, dur, contour } = message.syllable;
            if (voices[exhibit]?.includes(JSON.stringify({ id, dur, contour }))) window.verifiedVoices.add(exhibit);
          }
          send(message);
        };
      }
    };
  }, voices);
  const opened = desktop.waitForEvent('window');
  await settings.getByRole('button', { name: '预览屏保' }).click();
  const saver = await opened;
  const label = saver.locator('[data-exhibit]');
  await label.waitFor();
  const first = await label.getAttribute('data-exhibit');
  const verifyExhibit = async (id) => {
    const exhibit = exhibits.find((item) => item.id === id);
    assert.ok(exhibit);
    assert.equal(await label.locator('img').getAttribute('src'), exhibit.plate.file);
    assert.equal(await label.locator('.latin').textContent(), exhibit.scientific);
    await saver.waitForFunction((id) => {
      const image = document.querySelector('[data-exhibit] img');
      if (!image?.naturalWidth || !window.meter || !window.verifiedVoices?.has(id)) return false;
      const pcm = new Float32Array(window.meter.fftSize);
      window.meter.getFloatTimeDomainData(pcm);
      return pcm.every(Number.isFinite) && pcm.some((value) => Math.abs(value) > 0.0001);
    }, id);
  };
  await verifyExhibit(first);
  const started = Date.now();
  await saver.waitForFunction((id) => {
    const current = document.querySelector('[data-exhibit]')?.dataset.exhibit;
    return current && current !== id;
  }, first, { timeout: 75_000 });
  const second = await label.getAttribute('data-exhibit');
  const rotationWaitMs = Date.now() - started;
  await verifyExhibit(second);
  const closed = saver.waitForEvent('close', { timeout: 10_000 });
  const fullscreen = await desktop.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows().find((item) => item.webContents.getURL().endsWith('/?saver'));
    window.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    return window.isFullScreen() || process.platform === 'darwin' && window.isSimpleFullScreen();
  });
  assert.equal(fullscreen, true);
  await closed;
  console.log(JSON.stringify({ ...runtime, offline: true, plates: exhibits.length, before: first, after: second, rotationWaitMs, fullscreen, foregroundMatches: true }));
} finally {
  await desktop?.close();
  await rm(profile, { recursive: true, force: true });
}
