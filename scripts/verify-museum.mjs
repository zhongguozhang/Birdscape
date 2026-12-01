import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { _electron, chromium } from 'playwright';
import { readCollections } from './collections.mjs';
const { exhibits, birds } = readCollections();

const evidence = resolve(process.env.BIRDSCAPE_EVIDENCE ?? 'artifacts/museum');
const duration = Number(process.env.BIRDSCAPE_MUSEUM_MS ?? 1800000);
const target = process.env.BIRDSCAPE_MUSEUM_TARGET ?? 'electron';
const sampleMs = Number(process.env.BIRDSCAPE_MUSEUM_SAMPLE_MS ?? 15000);
const exitInput = process.env.BIRDSCAPE_MUSEUM_EXIT ?? 'escape';
const settings = { museum: true, auto: false, language: 'en', museumDuration: 30, museumLanguage: 'both', museumOrder: 'sequence',
  museumWave: false, volume: 0.2, ...JSON.parse(process.env.BIRDSCAPE_MUSEUM_SETTINGS_JSON ?? '{}') };
const profile = await mkdtemp(join(tmpdir(), 'birdscape-museum-'));
const birdMap = Object.fromEntries(exhibits.map((entry) => {
  const bird = birds.find((bird) => bird.id === entry.synthesisId);
  assert.equal(entry.scientific, bird.scientific);
  return [entry.id, bird.syllables.map(({ id, dur, contour }) => JSON.stringify({ id, dur, contour }))];
}));

function instrument({ voices, settings }) {
  if (!window.birdscape && ['http:', 'birdscape:'].includes(location.protocol)) {
    localStorage.setItem('birdscape', JSON.stringify(settings));
  }
  const Node = window.AudioWorkletNode;
  const audit = { voices: {}, errors: [], contexts: [], peak: 0, signals: 0, samples: 0,
    layerNotes: [0, 0, 0], layerPanics: [0, 0, 0], pan: [1, -1], clipped: 0,
    nodes: 0, maxLookahead: 0 };
  window.museumAudit = audit;
  window.AudioWorkletNode = class extends Node {
    constructor(...args) {
      super(...args);
      const layer = audit.nodes++;
      const port = this.port;
      const send = port.postMessage.bind(port);
      port.postMessage = (message) => {
        if (message.type === 'panic') audit.layerPanics[layer]++;
        if (message.type === 'note') {
          const exhibit = document.querySelector('[data-exhibit]')?.dataset.exhibit;
          const { id, dur, contour } = message.syllable;
          const data = JSON.stringify({ id, dur, contour });
          audit.layerNotes[layer]++;
          audit.pan[0] = Math.min(audit.pan[0], message.pan);
          audit.pan[1] = Math.max(audit.pan[1], message.pan);
          audit.maxLookahead = Math.max(audit.maxLookahead, message.when - this.context.currentTime);
          if (layer === 0) {
            if (!voices[exhibit]?.includes(data)) audit.errors.push(`${exhibit}: ${id}`);
            audit.voices[exhibit] = (audit.voices[exhibit] ?? 0) + 1;
          }
        }
        send(message);
      };
    }
  };
  const create = AudioContext.prototype.createAnalyser;
  AudioContext.prototype.createAnalyser = function () {
    const analyser = create.call(this);
    audit.contexts.push(this);
    analyser.fftSize = 512;
    const samples = new Float32Array(512);
    const timer = setInterval(() => {
      if (this.state === 'closed') {
        audit.contexts = audit.contexts.filter((context) => context !== this);
        clearInterval(timer);
        return;
      }
      analyser.getFloatTimeDomainData(samples);
      let peak = 0;
      for (const value of samples) {
        if (!Number.isFinite(value)) audit.errors.push('Nonfinite audio sample');
        peak = Math.max(peak, Math.abs(value));
        if (Math.abs(value) >= 1) audit.clipped++;
      }
      audit.peak = Math.max(audit.peak, peak);
      if (peak > 0.0001) audit.signals++;
      audit.samples++;
    }, 50);
    return analyser;
  };
}

let app, browser, server;
try {
  await mkdir(evidence, { recursive: true });
  let page, settingsPage;
  if (target.startsWith('electron')) {
    await writeFile(join(profile, 'settings.json'), JSON.stringify(settings));
    app = await _electron.launch({ args: ['.', '--user-data-dir=' + profile] });
    app.process().stdout.on('data', (chunk) => process.stderr.write(chunk));
    app.process().stderr.on('data', (chunk) => process.stderr.write(chunk));
    app.process().on('exit', (code, signal) => console.error(`Electron process exited: ${code ?? signal}`));
    settingsPage = await app.firstWindow();
    await app.evaluate(({ session }) => session.defaultSession.enableNetworkEmulation({ offline: true }));
    await settingsPage.context().addInitScript(instrument, { voices: birdMap, settings });
    if (target === 'electron-window') {
      const created = app.waitForEvent('window');
      await app.evaluate(async ({ BrowserWindow }) => {
        const window = new BrowserWindow({ width: 1440, height: 900, show: false, webPreferences: {
          backgroundThrottling: false, sandbox: true, nodeIntegration: false, contextIsolation: true,
          webSecurity: true, autoplayPolicy: 'no-user-gesture-required'
        } });
        globalThis.enduranceWindow = window;
        window.webContents.setAudioMuted(true);
        await window.loadURL('about:blank');
      });
      page = await created;
      await page.goto('birdscape://local/?saver');
      await settingsPage.close().catch(() => {});
    } else {
      await settingsPage.reload();
      await settingsPage.getByRole('heading', { name: 'Birdscape', exact: true }).waitFor();
      await settingsPage.getByRole('group', { name: 'Bird Museum' }).waitFor();
      await settingsPage.screenshot({ path: join(evidence, 'settings.png'), fullPage: true });
      const created = app.waitForEvent('window');
      // Match a user preview from the foreground settings window on macOS.
      await app.evaluate(({ app, BrowserWindow }) => {
        app.focus({ steal: true });
        BrowserWindow.getAllWindows().find((win) => win.isVisible())?.focus();
      });
      await settingsPage.getByRole('button', { name: 'Preview screensaver' }).click();
      page = await created;
    }
  } else {
    const build = join(profile, 'build');
    const { cp } = await import('node:fs/promises');
    await cp(resolve('build'), build, { recursive: true });
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.json': 'application/json' };
    server = createServer(async (request, response) => {
      try {
        const { pathname } = new URL(request.url, 'http://127.0.0.1');
        const file = resolve(build, '.' + (pathname === '/' ? '/index.html' : pathname));
        if (!file.startsWith(build + sep)) throw Error('Invalid path');
        response.writeHead(200, { 'content-type': mime[extname(file)] ?? 'application/octet-stream' });
        response.end(await readFile(file));
      } catch { response.end(); }
    }).listen(0, '127.0.0.1');
    await new Promise((yes) => server.once('listening', yes));
    const url = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
    const context = await browser.newContext({ viewport: JSON.parse(process.env.BIRDSCAPE_MUSEUM_VIEWPORT ?? '{"width":1600,"height":900}') });
    await context.route('**/*', (route) => route.request().url().startsWith(url + '/') ? route.continue() : route.abort());
    page = await context.newPage();
    await page.addInitScript(instrument, { voices: birdMap, settings });
    await page.goto(url + '/?saver');
  }
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.waitForFunction(() => {
    const image = document.querySelector('[data-exhibit] img');
    return image?.complete && image?.naturalWidth > 0 && window.museumAudit?.signals > 0;
  }, undefined, { timeout: 15000 });
  if (target === 'electron') {
    const deadline = Date.now() + 7000;
    const full = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.isFullScreen()));
    while (!await full() && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 80));
    if (!await full()) {
      const windows = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((win) => ({
        visible: win.isVisible(), focused: win.isFocused(), full: win.isFullScreen(),
        bounds: win.getBounds(), route: win.webContents.getURL()
      })));
      await page.screenshot({ path: join(evidence, 'window-before-fullscreen.png') });
      assert.fail(`Native fullscreen not entered: ${JSON.stringify(windows)}`);
    }
    await page.screenshot({ path: join(evidence, 'electron-museum.png') });
  } else if (process.env.BIRDSCAPE_MUSEUM_SCREENSHOT === '1') {
    await page.screenshot({ path: join(evidence, target === 'electron-window' ? 'electron-museum.png' : 'browser-museum.png') });
  }
  await page.locator('[data-exhibit] h1').waitFor();
  const caption = await page.locator('[data-exhibit]').evaluate((article) => ({
    id: article.dataset.exhibit, heading: article.querySelector('h1').textContent,
    secondary: article.querySelector('.english')?.textContent ?? null,
    fit: getComputedStyle(article.querySelector('img')).objectFit,
    layout: getComputedStyle(article).gridTemplateColumns,
    viewport: [innerWidth, innerHeight],
    fitsViewport: article.getBoundingClientRect().bottom <= innerHeight + 2
  }));
  const first = exhibits.find((item) => item.id === caption.id);
  assert.equal(caption.heading, settings.museumLanguage === 'en' ? first.english : first.chinese);
  assert.equal(caption.secondary, settings.museumLanguage === 'both' ? first.english : null);
  assert.equal(caption.fit, 'contain');
  assert.ok(caption.fitsViewport);
  if (settings.museumOrder === 'fixed') assert.equal(caption.id, settings.museumBird);
  const start = performance.now();
  console.log(JSON.stringify({ target, started: new Date().toISOString(), requestedMs: duration }));
  const plates = new Set();
  let firstContextTime;
  let last;
  let sameRegionContinuities = 0;
  // These groups retain their companion roster across adjacent exhibits.
  const sharedRegions = [
    new Set(['luscinia_megarhynchos', 'troglodytes_troglodytes', 'cuculus_canorus', 'strix_aluco']),
    new Set(['horornis_diphone', 'zosterops_japonicus'])
  ];
  do {
    const result = await page.evaluate(() => {
      const article = document.querySelector('[data-exhibit]');
      const image = article?.querySelector('img');
      const audit = window.museumAudit;
      return { contextTime: audit.contexts[0]?.currentTime, layerNotes: audit.layerNotes, layerPanics: audit.layerPanics,
        nodes: audit.nodes, pan: audit.pan, clipped: audit.clipped, maxLookahead: audit.maxLookahead,
        id: article?.dataset.exhibit, fading: article?.classList.contains('fading'), opacity: article ? Number(getComputedStyle(article).opacity) : null, image: image?.naturalWidth, fit: image ? getComputedStyle(image).objectFit : null,
        active: audit.contexts.filter((context) => context.state === 'running').length,
        voices: audit.voices, errors: audit.errors, peak: audit.peak, signals: audit.signals, samples: audit.samples };
    });
    assert.equal(result.fit, 'contain');
    assert.ok(result.image > 0);
    assert.ok(result.active <= 1);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(errors, []);
    assert.ok(result.peak > 0 && result.peak < 1);
    assert.equal(result.clipped, 0);
    assert.ok(result.maxLookahead <= 0.19);
    assert.equal(result.nodes, settings.forestScene === 'solo' ? 1 : 3);
    firstContextTime ??= result.contextTime;
    if (last && result.id !== last.id && settings.museumOrder === 'sequence' && settings.forestScene !== 'solo' &&
        sharedRegions.some((region) => region.has(last.id) && region.has(result.id))) {
      assert.deepEqual(result.layerPanics.slice(1), last.layerPanics.slice(1));
      assert.ok(result.layerNotes.slice(1).every((notes, i) => notes > last.layerNotes[i + 1]));
      sameRegionContinuities++;
    }
    last = result;
    plates.add(result.id);
    const processes = app ? await app.evaluate(({ app }) => app.getAppMetrics().map((m) => ({
      type: m.type, cpu: m.cpu.percentCPUUsage, memoryKiB: m.memory.workingSetSize
    }))) : undefined;
    let systemGpuBusyPercent;
    if (app && process.platform === 'darwin') {
      try {
        const performance = execFileSync('/usr/sbin/ioreg', ['-r', '-c', 'IOAccelerator', '-d', '1'], { encoding: 'utf8' });
        const value = performance.match(/"Device Utilization %"=([0-9]+)/);
        if (value) systemGpuBusyPercent = Number(value[1]);
      } catch { /* Machine-wide GPU data is optional. */ }
    }
    console.log(JSON.stringify({ elapsedMs: Math.round(performance.now() - start), result, processes, systemGpuBusyPercent }));
    if (performance.now() - start >= duration) break;
    await new Promise((resolve) => setTimeout(resolve, Math.min(sampleMs, duration)));
  } while (true);
  assert.ok(last.contextTime - firstContextTime >= duration / 1000 - 2,
    `Audio clock advanced ${last.contextTime - firstContextTime}s of the requested ${duration / 1000}s`);
  if (settings.museumOrder === 'sequence' && duration >= exhibits.length * settings.museumDuration * 1000) {
    assert.equal(plates.size, exhibits.length);
    assert.deepEqual(Object.keys(last.voices).sort(), [...plates].sort());
    if (settings.forestScene !== 'solo') assert.ok(sameRegionContinuities > 0);
  }
  if (settings.museumOrder === 'fixed') assert.ok(last.voices[settings.museumBird] > 0);
  if (target === 'electron') {
    const ended = page.waitForEvent('close', { timeout: 7000 });
    await app.evaluate(({ BrowserWindow, powerMonitor }, input) => {
      if (input === 'lock-screen' || input === 'suspend') {
        powerMonitor.emit(input);
        return;
      }
      const fullscreen = BrowserWindow.getAllWindows().find((window) => window.isFullScreen());
      fullscreen.focus();
      if (input === 'click') {
        fullscreen.webContents.sendInputEvent({ type: 'mouseDown', x: 50, y: 50, button: 'left', clickCount: 1 });
      } else fullscreen.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    }, exitInput);
    await ended;
    if (exitInput === 'lock-screen' || exitInput === 'suspend') {
      const reopened = app.waitForEvent('window');
      await app.evaluate(({ app, powerMonitor }, input) => {
        powerMonitor.emit(input === 'lock-screen' ? 'unlock-screen' : 'resume');
        app.emit('activate');
      }, exitInput);
      const settings = await reopened;
      await settings.getByRole('heading', { name: 'Birdscape', exact: true }).waitFor();
      assert.ok(await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().every((window) => !window.isFullScreen() && !window.webContents.isCurrentlyAudible())));
    }
  }
  if (target === 'electron-window') {
    const ended = page.waitForEvent('close');
    await app.evaluate(() => globalThis.enduranceWindow.close());
    await ended;
  }
  console.log(JSON.stringify({ result: 'PASS', target, duration, caption, plates: [...plates], sameRegionContinuities, audioSeconds: last.contextTime - firstContextTime,
    exit: target === 'electron' ? exitInput : 'window closed' }));
} finally {
  if (app) await app.close();
  if (browser) await browser.close();
  server?.close();
  await rm(profile, { recursive: true, force: true });
}
