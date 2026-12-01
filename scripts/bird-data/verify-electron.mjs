import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { _electron } from 'playwright';

const base = resolve(process.env.BIRDSCAPE_DATA_OUTPUT ?? 'artifacts/v032');
const combined = process.argv.includes('--combined');
const personal = combined || process.argv.includes('--personal');
const { stage } = JSON.parse(await readFile(join(base, personal ? 'personal-app.json' : 'preview-app.json')));
const catalog = JSON.parse(await readFile(join(stage, 'data/catalog.generated.json')));
const duration = Number(process.argv[2] ?? 1800);
assert.ok(Number.isFinite(duration) && duration >= (combined ? 122 : 34));
const native = process.argv.includes('--native');
const dove = 'spilopelia_chinensis';
const known = Object.fromEntries(catalog.birds.map((bird) => [bird.id, bird.syllables.map(({ id, dur, contour }) => JSON.stringify({ id, dur, contour }))]));
let app;
const temporary = await mkdtemp(join(tmpdir(), 'birdscape-v032-'));
const env = { ...process.env };
delete env.XC_API_KEY;
delete env.BIRDSCAPE_XC_KEY_FILE;
const settings = { museum: true, auto: false, language: 'en', museumLanguage: 'both',
  museumDuration: combined ? 60 : 30, museumOrder: combined ? 'random' : 'favorites',
  museumCollection: combined ? 'all' : personal ? 'personal' : 'distribution',
  museumFavorites: [dove, 'cuculus_canorus'], museumWave: false, museumInfo: true,
  forestScene: 'dawn', forestActivity: 'lively', volume: 0.8, loudness: 'high' };

function instrument({ known, dove, settings, isolated, combined }) {
  if (combined) Math.random = () => 0.999;
  const Worklet = window.AudioWorkletNode;
  const layers = new WeakMap();
  let outputs = 0;
  const state = window.pipelineAudit = { contexts: [], nodes: 0, closedContexts: 0, calibrationMessages: 0, calibrationMismatches: 0,
    notes: [0, 0, 0], maxWorkletVoices: [], notesByExhibit: {}, backgrounds: {}, peak: 0, signals: 0, clipping: 0, nonfinite: 0,
    maxLookahead: 0, lastAudioTime: 0, releases: 0, foregroundMismatches: 0 };
  // The hidden test window has no desktop IPC authority. Native preview below uses the real bridge.
  if (isolated && location.protocol === 'birdscape:') {
    window.birdscape = { ready() {}, load: async () => settings, systemLanguage: async () => 'en', dismiss() {},
      async lastMuseumExhibit() {}, rememberMuseumExhibit() {},
      onStop(callback) { state.stop = callback; } };
  }
  window.AudioWorkletNode = class extends Worklet {
    constructor(...args) {
      super(...args);
      if (args[1] !== 'syrinx-processor') return;
      const node = state.nodes++;
      const send = this.port.postMessage.bind(this.port);
      let calibrated = false;
      let layer;
      const connect = this.connect.bind(this);
      this.connect = (destination, ...args) => {
        if (!layers.has(destination)) layers.set(destination, outputs++);
        layer = layers.get(destination);
        return connect(destination, ...args);
      };
      this.port.addEventListener('message', ({ data }) => {
        if (data.type === 'state') state.maxWorkletVoices[node] = Math.max(state.maxWorkletVoices[node] ?? 0, data.voices);
      });
      const close = this.port.close.bind(this.port);
      this.port.close = () => { state.releases++; close(); };
      this.port.postMessage = (message) => {
        if (message.type === 'calibration') {
          state.calibrationMessages++;
          calibrated = message.calibration?.inverse?.f0Grid?.length > 0;
        }
        if (message.type === 'note') {
          const exhibit = document.querySelector('[data-exhibit]')?.dataset.exhibit;
          const { id, dur, contour } = message.syllable;
          const shape = JSON.stringify({ id, dur, contour });
          const isDove = known[dove].includes(shape);
          state.notes[layer]++;
          state.maxLookahead = Math.max(state.maxLookahead, message.when - this.context.currentTime);
          if (isDove !== calibrated) state.calibrationMismatches++;
          if (layer === 0) {
            if (known[exhibit]?.includes(shape)) state.notesByExhibit[exhibit] = (state.notesByExhibit[exhibit] ?? 0) + 1;
            else state.foregroundMismatches++;
          }
          if (layer > 0) {
            const group = isDove ? dove : 'base';
            state.backgrounds[group] = (state.backgrounds[group] ?? 0) + 1;
          }
        }
        send(message);
      };
    }
  };
  const create = AudioContext.prototype.createAnalyser;
  AudioContext.prototype.createAnalyser = function () {
    const analyser = create.call(this);
    state.contexts.push(this);
    analyser.fftSize = 1024;
    const samples = new Float32Array(1024);
    const timer = setInterval(() => {
      state.lastAudioTime = this.currentTime;
      if (this.state === 'closed') {
        state.contexts = state.contexts.filter((context) => context !== this);
        state.closedContexts++;
        clearInterval(timer);
        return;
      }
      analyser.getFloatTimeDomainData(samples);
      let peak = 0;
      for (const value of samples) {
        if (!Number.isFinite(value)) state.nonfinite++;
        peak = Math.max(peak, Math.abs(value));
        if (Math.abs(value) >= 1) state.clipping++;
      }
      if (peak > 0.0001) state.signals++;
      state.peak = Math.max(state.peak, peak);
    }, 45);
    return analyser;
  };
}

try {
  await writeFile(join(temporary, 'settings.json'), JSON.stringify(settings));
  app = await _electron.launch({ args: [stage, '--user-data-dir=' + temporary], env });
  const errors = [];
  app.process().stderr.on('data', (chunk) => process.stderr.write(chunk));
  let page;
  const first = await app.firstWindow();
  await first.getByRole('heading', { name: 'Birdscape', exact: true }).waitFor();
  await first.getByRole('group', { name: 'Bird Museum' }).waitFor();
  await first.context().addInitScript(instrument, { known, dove, settings, isolated: !native, combined });
  await app.evaluate(({ session }) => session.defaultSession.enableNetworkEmulation({ offline: true }));
  if (native) {
    await first.reload();
    await app.evaluate(({ app, BrowserWindow }) => {
      app.on('browser-window-created', (_event, window) => window.webContents.setAudioMuted(true));
      app.focus({ steal: true });
      BrowserWindow.getAllWindows().find((item) => item.isVisible())?.focus();
    });
    const creation = app.waitForEvent('window');
    await first.getByRole('button', { name: 'Preview screensaver' }).click();
    page = await creation;
  } else {
    const creation = app.waitForEvent('window');
    await app.evaluate(async ({ BrowserWindow }) => {
      const window = new BrowserWindow({ width: 1440, height: 900, show: false, webPreferences: {
        backgroundThrottling: false, sandbox: true, nodeIntegration: false, contextIsolation: true, webSecurity: true,
        autoplayPolicy: 'no-user-gesture-required' } });
      globalThis.pipelineWindow = window;
      window.webContents.setAudioMuted(true);
      await window.loadURL('about:blank');
    });
    page = await creation;
    await page.goto('birdscape://local/?saver');
    await first.close();
  }
  page.on('pageerror', (error) => errors.push(error.message));
  const cdp = await page.context().newCDPSession(page);
  await page.waitForFunction(() => window.pipelineAudit?.signals > 0);
  const start = performance.now();
  const plates = new Set();
  const transitions = [];
  let firstAudioTime;
  let last;
  do {
    const result = await page.evaluate(() => {
      const { contexts, stop, ...audit } = window.pipelineAudit;
      const plate = document.querySelector('[data-exhibit]');
      return { ...audit, contexts: contexts.length, id: plate?.dataset.exhibit, title: plate?.querySelector('h1').textContent,
        secondary: plate?.querySelector('.english')?.textContent, image: plate?.querySelector('img')?.naturalWidth ?? 0 };
    });
    assert.ok(result.image && result.contexts === 1);
    assert.ok(result.peak > 0 && result.peak < 1);
    assert.equal(result.nonfinite + result.clipping + result.calibrationMismatches + result.foregroundMismatches, 0);
    assert.ok(result.nodes <= 6 && result.maxLookahead <= 0.19);
    assert.deepEqual(errors, []);
    if (result.id === dove && !plates.has(dove)) {
      assert.equal(result.title, '珠颈斑鸠');
      assert.equal(result.secondary, 'Spotted Dove');
      assert.ok(await page.getByText('常见于疏林、田野、庭园和城市公园。').isVisible());
      await page.screenshot({ path: join(base, combined ? 'combined-dove.png' : native ? 'native-dove.png' : 'electron-dove.png') });
    }
    plates.add(result.id);
    firstAudioTime ??= result.lastAudioTime;
    const processes = await app.evaluate(({ app }) => app.getAppMetrics().map((row) => ({
      pid: row.pid, type: row.type, service: row.serviceName, cpu: row.cpu.percentCPUUsage, rssKiB: row.memory.workingSetSize
    })));
    const heap = await cdp.send('Runtime.getHeapUsage');
    const dom = await cdp.send('Memory.getDOMCounters');
    last = { elapsed: (performance.now() - start) / 1000, result, processes, heap, dom };
    if (transitions.at(-1)?.id !== result.id) transitions.push({ id: result.id, elapsed: last.elapsed });
    console.log(JSON.stringify(last));
    if (last.elapsed >= duration && result.lastAudioTime - firstAudioTime >= duration) break;
    await new Promise((done) => setTimeout(done, !combined && last.elapsed < duration - 15 ? 15000 : 1000));
  } while (true);
  if (combined) {
    const other = catalog.exhibits.at(-2).id;
    assert.deepEqual(transitions.slice(0, 3).map(({ id }) => id), [dove, other, dove]);
    for (const [index, { elapsed }] of transitions.slice(1, 3).entries()) {
      const interval = elapsed - transitions[index].elapsed;
      assert.ok(interval >= 57 && interval <= 63, `Expected minute-long exhibit, observed ${interval}s`);
    }
    assert.ok(last.result.notesByExhibit[dove] && last.result.notesByExhibit[other]);
  } else {
    assert.deepEqual([...plates].sort(), (personal ? [dove] : [dove, 'cuculus_canorus']).sort());
    assert.ok(last.result.notesByExhibit[dove] && (personal || last.result.notesByExhibit.cuculus_canorus));
  }
  assert.ok(last.result.notes.every((count) => count > 0));
  assert.ok(last.result.backgrounds[dove] && last.result.backgrounds.base && last.result.calibrationMessages > 0);
  if (native) {
    const nativeWindow = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((window) => window.isFullScreen()));
    assert.ok(nativeWindow);
    const closed = page.waitForEvent('close');
    await page.keyboard.press('Escape');
    await closed;
  } else {
    await page.evaluate(() => window.pipelineAudit.stop());
    await page.waitForFunction(() => window.pipelineAudit.closedContexts === 1 && window.pipelineAudit.releases === window.pipelineAudit.nodes);
    const stop = await page.evaluate(() => ({ contexts: window.pipelineAudit.closedContexts, ports: window.pipelineAudit.releases }));
    await app.evaluate(() => globalThis.pipelineWindow.close());
    console.log(JSON.stringify({ teardown: stop }));
  }
  console.log(JSON.stringify({ result: 'PASS', audioSeconds: last.result.lastAudioTime - firstAudioTime, plates: [...plates], native, transitions }));
} finally {
  if (app) await app.close();
  await rm(temporary, { recursive: true, force: true });
}
