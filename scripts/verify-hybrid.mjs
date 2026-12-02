import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron } from 'playwright';

const output = resolve(process.env.BIRDSCAPE_DATA_OUTPUT ?? 'artifacts/v04');
const mode = process.argv[2] ?? 'mixed';
const duration = Number(process.argv[3] ?? 1800);
const cacheLimit = Number(process.env.BIRDSCAPE_MAX_CACHE_MIB ?? '12') * 1024 * 1024;
const native = process.argv.includes('--native');
const hero = process.argv.find((arg) => arg.startsWith('--hero='))?.slice('--hero='.length);
const solo = process.argv.includes('--solo');
const bundle = process.env.BIRDSCAPE_APP ? resolve(process.env.BIRDSCAPE_APP) : undefined;
const stage = bundle ? join(bundle, 'Contents/Resources/app') : JSON.parse(await readFile(join(output, 'hybrid-app.json'))).stage;
const { version } = JSON.parse(await readFile(join(stage, 'package.json')));
const catalog = JSON.parse(await readFile(join(stage, 'data/catalog.generated.json')));
const cycle = process.argv.find((arg) => arg.startsWith('--cycle='))?.slice('--cycle='.length).split(',');
const stays = cycle ?? (mode === 'physical' ? ['turdus_merula', 'spilopelia_chinensis'] : mode === 'sample' ?
  ['erithacus_rubecula', 'sitta_europaea'] : ['erithacus_rubecula', 'sitta_europaea', 'turdus_merula', 'spilopelia_chinensis']);
const settings = { language: 'en', museumLanguage: 'both', auto: false, museum: true, museumCollection: 'all',
  museumOrder: native || hero ? 'fixed' : 'favorites', museumBird: hero ?? stays[0], museumFavorites: stays,
  museumDuration: 60, forestScene: solo ? 'solo' : 'dawn', forestVoice: mode, forestActivity: 'lively',
  volume: 0.8, loudness: 'high' };
const phrases = Object.fromEntries(Object.entries(catalog.recordings).flatMap(([species, { clips }]) =>
  clips.map((clip) => [clip.path, { species, id: clip.id }])));
const voices = Object.fromEntries(catalog.birds.map((bird) => [bird.id, bird.syllables.map(({ id, dur, contour }) => JSON.stringify({ id, dur, contour }))]));
const userData = await mkdtemp(join(tmpdir(), 'birdscape-hybrid-'));

function instrument({ phrases, voices, settings, native }) {
  const audit = window.hybridAudit = { readings: 0, pcmNonfinite: 0, clipped: 0, peak: 0, signals: 0, recorded: 0, physical: 0,
    overlap: 0, mismatch: 0, maxLead: 0, maxSampleNodes: 0, liveSampleNodes: 0, decoded: {}, layers: [0, 0, 0],
    lastTime: 0, decodedMs: [], perSpecies: {}, panning: [0, 0], released: 0, closed: 0, contexts: 0,
    activeSquares: 0, activeFrames: 0, decoding: 0, maxDecoding: 0 };
  if (!native && location.protocol === 'birdscape:') {
    window.birdscape = { ready() {}, async load() { return settings; }, async systemLanguage() { return 'en'; }, dismiss() {},
      async lastMuseumExhibit() {}, rememberMuseumExhibit() {}, onStop(callback) { window.stopHybridTest = callback; } };
  }
  const encoded = new WeakMap();
  const decoded = new WeakMap();
  const layerIds = new WeakMap();
  let layers = 0;
  const layerFor = (destination) => {
    if (!layerIds.has(destination)) layerIds.set(destination, layers++);
    return layerIds.get(destination);
  };
  const fetch = window.fetch;
  window.fetch = async (...args) => {
    const response = await fetch(...args);
    const clip = phrases[new URL(response.url || args[0], location.href).pathname];
    if (clip) {
      const read = response.arrayBuffer.bind(response);
      response.arrayBuffer = async () => { const bytes = await read(); encoded.set(bytes, clip); return bytes; };
    }
    return response;
  };
  const decode = AudioContext.prototype.decodeAudioData;
  AudioContext.prototype.decodeAudioData = async function (bytes) {
    const clip = encoded.get(bytes);
    const start = performance.now();
    if (clip) audit.maxDecoding = Math.max(audit.maxDecoding, ++audit.decoding);
    let audio;
    try { audio = await decode.call(this, bytes); }
    finally { if (clip) audit.decoding--; }
    if (clip) {
      decoded.set(audio, clip);
      audit.decoded[`${clip.species}/${clip.id}`] = audio.length * audio.numberOfChannels * 4;
      if (audit.decodedMs.length < 80) audit.decodedMs.push(performance.now() - start);
    }
    return audio;
  };
  let physicalUntil = 0;
  let recordedUntil = 0;
  const Worklet = window.AudioWorkletNode;
  window.AudioWorkletNode = class extends Worklet {
    constructor(...args) {
      super(...args);
      if (args[1] !== 'syrinx-processor') return;
      let layer;
      const connect = this.connect.bind(this);
      this.connect = (destination, ...args) => { layer = layerFor(destination); return connect(destination, ...args); };
      const post = this.port.postMessage.bind(this.port);
      this.port.postMessage = (message) => {
        if (message.type === 'note') {
          const { id, dur, contour } = message.syllable;
          const exhibit = document.querySelector('[data-exhibit]');
          audit.physical++;
          audit.layers[layer]++;
          if (message.when < recordedUntil) audit.overlap++;
          physicalUntil = Math.max(physicalUntil, message.when + dur);
          audit.maxLead = Math.max(audit.maxLead, message.when - this.context.currentTime);
          if (layer === 0 && (exhibit?.dataset.voiceSource !== 'physical' ||
            !voices[exhibit.dataset.exhibit]?.includes(JSON.stringify({ id, dur, contour })))) audit.mismatch++;
        }
        post(message);
      };
    }
  };
  const destinationOf = new WeakMap();
  const releaseSource = new WeakMap();
  const connect = AudioNode.prototype.connect;
  const disconnect = AudioNode.prototype.disconnect;
  AudioNode.prototype.connect = function (to, ...args) {
    destinationOf.set(this, to);
    return connect.call(this, to, ...args);
  };
  AudioNode.prototype.disconnect = function (...args) {
    const result = disconnect.apply(this, args);
    if (args.length === 0) releaseSource.get(this)?.();
    return result;
  };
  const startBuffer = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when, ...args) {
    const clip = decoded.get(this.buffer);
    if (clip) {
      const position = destinationOf.get(destinationOf.get(this));
      const layer = layerFor(destinationOf.get(position));
      audit.panning = [Math.min(audit.panning[0], position.pan.value), Math.max(audit.panning[1], position.pan.value)];
      audit.layers[layer]++;
      audit.recorded++;
      if (when < physicalUntil) audit.overlap++;
      recordedUntil = Math.max(recordedUntil, when + this.buffer.duration);
      if (layer === 0) {
        const exhibit = document.querySelector('[data-exhibit]');
        if (exhibit?.dataset.voiceSource !== 'sample' || clip.species !== exhibit.dataset.exhibit) audit.mismatch++;
      }
      audit.maxLead = Math.max(audit.maxLead, when - this.context.currentTime);
      audit.perSpecies[clip.species] ??= {};
      audit.perSpecies[clip.species][clip.id] = (audit.perSpecies[clip.species][clip.id] ?? 0) + 1;
      audit.liveSampleNodes++;
      audit.maxSampleNodes = Math.max(audit.maxSampleNodes, audit.liveSampleNodes);
      releaseSource.set(this, () => {
        releaseSource.delete(this);
        audit.liveSampleNodes--;
        audit.released++;
      });
    }
    return startBuffer.call(this, when, ...args);
  };
  const analyser = AudioContext.prototype.createAnalyser;
  AudioContext.prototype.createAnalyser = function () {
    const node = analyser.call(this);
    audit.contexts++;
    const frame = new Float32Array(1024);
    node.fftSize = frame.length;
    const poll = setInterval(() => {
      audit.lastTime = this.currentTime;
      if (this.state === 'closed') { clearInterval(poll); audit.closed++; return; }
      node.getFloatTimeDomainData(frame);
      let peak = 0;
      let squares = 0;
      for (const value of frame) {
        if (!Number.isFinite(value)) audit.pcmNonfinite++;
        if (Math.abs(value) >= 1) audit.clipped++;
        peak = Math.max(peak, Math.abs(value));
        squares += value * value;
      }
      if (squares > 0.001 ** 2 * frame.length) { audit.activeSquares += squares; audit.activeFrames += frame.length; }
      audit.peak = Math.max(audit.peak, peak);
      audit.readings++;
      if (peak > 0.0001) audit.signals++;
    }, 45);
    return node;
  };
}

let app;
try {
  await writeFile(join(userData, 'settings.json'), JSON.stringify(settings));
  app = await _electron.launch({ executablePath: bundle ? join(bundle, 'Contents/MacOS/Birdscape') : process.env.BIRDSCAPE_ELECTRON,
    args: [...(bundle ? ['--birdscape-metrics'] : [stage]), '--user-data-dir=' + userData] });
  app.process().stderr.on('data', (chunk) => process.stderr.write(chunk));
  await app.evaluate(({ app, session }, hidden) => {
    if (hidden) app.dock?.hide();
    app.on('browser-window-created', (_event, window) => window.webContents.setAudioMuted(true));
    session.defaultSession.enableNetworkEmulation({ offline: true });
  }, !native);
  assert.equal(await app.evaluate(({ app }) => app.getVersion()), version);
  const first = await app.firstWindow();
  await first.getByRole('heading', { name: 'Birdscape', exact: true }).waitFor();
  await first.getByLabel('Birdsong source').waitFor();
  assert.equal(await first.getByLabel('Birdsong source').inputValue(), mode);
  if (native) await first.screenshot({ path: join(output, `${mode}-settings.png`) });
  await first.context().addInitScript(instrument, { phrases, voices, settings, native });
  const opened = app.waitForEvent('window');
  if (native) await first.getByRole('button', { name: 'Preview screensaver' }).click();
  else await app.evaluate(({ BrowserWindow }) => {
    const window = new BrowserWindow({ width: 1440, height: 900, show: false, webPreferences: {
      backgroundThrottling: false, sandbox: true, nodeIntegration: false, contextIsolation: true, webSecurity: true,
      autoplayPolicy: 'no-user-gesture-required'
    } });
    globalThis.hybridTestWindow = window;
    void window.loadURL('about:blank');
  });
  const page = await opened;
  if (!native) { await page.goto('birdscape://local/?saver' + (bundle ? '&metrics' : '')); await first.close(); }
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.waitForFunction(() => window.hybridAudit?.signals > 0, undefined, { timeout: 30_000 });
  if (native) {
    const full = await app.evaluate(async ({ BrowserWindow, screen }) => {
      const window = BrowserWindow.getAllWindows().find((item) => item.webContents.getURL().startsWith('birdscape://local/?saver'));
      if (!window) return false;
      const isFull = () => !window.isDestroyed() && (window.isFullScreen() || window.isSimpleFullScreen());
      for (let i = 0; i < 40 && !isFull() && !window.isDestroyed(); i++) await new Promise((done) => setTimeout(done, 100));
      return isFull() && JSON.stringify(window.getBounds()) === JSON.stringify(screen.getDisplayMatching(window.getBounds()).bounds);
    });
    assert.ok(full, 'The screensaver covers the display');
    await page.screenshot({ path: join(output, `${mode}-exhibit.png`) });
  }
  const cdp = await page.context().newCDPSession(page);
  const started = await page.evaluate(() => window.hybridAudit.lastTime);
  const wallStart = Date.now();
  const seen = new Set();
  let latest;
  do {
    latest = await page.evaluate(() => {
      const panel = document.querySelector('[data-exhibit]');
      const image = panel?.querySelector('img');
      return { ...window.hybridAudit, id: panel?.dataset.exhibit, voice: panel?.dataset.voiceSource,
        label: panel?.querySelector('.latin').textContent, image: image?.getAttribute('src'), width: image?.naturalWidth,
        owned: window.birdscapeMetrics?.() };
    });
    const exhibit = catalog.exhibits.find(({ id }) => id === latest.id);
    assert.ok(exhibit && latest.width > 0 && latest.image === exhibit.plate.file && latest.label === exhibit.scientific);
    assert.equal(latest.clipped + latest.pcmNonfinite + latest.mismatch, 0);
    assert.ok(latest.maxSampleNodes <= 8 && latest.maxLead <= 0.19);
    assert.ok(latest.maxDecoding <= 3);
    if (bundle) {
      assert.equal(latest.owned?.images.visible, 1);
      assert.ok(latest.owned.images.preload <= 1 && latest.owned.images.timers <= 1);
      assert.ok(latest.owned.audio.voices <= 8 && latest.owned.audio.scheduled <= 128);
      assert.ok((latest.owned.audio.cache?.bytes ?? 0) <= cacheLimit);
    }
    assert.deepEqual(errors, []);
    seen.add(latest.id);
    const metrics = await app.evaluate(({ app }) => app.getAppMetrics().map(({ pid, type, memory, cpu }) => ({
      pid, type, rssKiB: memory.workingSetSize, cpu: cpu.percentCPUUsage
    })));
    const memory = bundle ? await app.evaluate(() => process.getProcessMemoryInfo()) : undefined;
    const heap = await cdp.send('Runtime.getHeapUsage');
    console.log(JSON.stringify({ seconds: latest.lastTime - started, latest, metrics, memory, heap: heap.usedSize }));
    if (latest.lastTime - started >= duration) break;
    await new Promise((done) => setTimeout(done, duration >= 300 ? 12000 : 1000));
  } while (true);
  if (mode !== 'sample') assert.ok(latest.physical > 0);
  else assert.equal(latest.physical, 0);
  if (mode !== 'physical') assert.ok(latest.recorded > 0);
  else assert.equal(latest.recorded, 0);
  if (mode === 'mixed' && !solo) assert.ok(latest.overlap > 0 && latest.panning[0] < 0 && latest.panning[1] > 0 && latest.layers.every((count) => count > 0));
  if (hero) assert.deepEqual([...seen], [hero]);
  else if (duration >= 300) assert.ok(stays.every((id) => seen.has(id)));
  const wallSeconds = (Date.now() - wallStart) / 1000;
  assert.ok(Math.abs(wallSeconds - (latest.lastTime - started)) < 20, 'Uninterrupted audio and wall clocks diverged');
  if (native) {
    const ended = page.waitForEvent('close');
    const fullscreen = await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows().find((item) => item.isFullScreen() || item.isSimpleFullScreen());
      window?.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
      return Boolean(window);
    });
    assert.ok(fullscreen);
    await ended;
  } else {
    await page.evaluate(() => window.stopHybridTest());
    await page.waitForFunction(() => window.hybridAudit.closed === 1 && window.hybridAudit.liveSampleNodes === 0);
    const final = await page.evaluate(() => window.hybridAudit);
    assert.equal(final.released, final.recorded);
    if (bundle) {
      const released = await page.evaluate(() => window.birdscapeMetrics());
      assert.equal(released.audio.state, 'closed');
      assert.equal(released.audio.nodes + released.audio.scheduled + released.images.preload + released.images.timers, 0);
      assert.equal(released.audio.cache?.bytes ?? 0, 0);
    }
    await app.evaluate(() => globalThis.hybridTestWindow.close());
  }
  console.log(JSON.stringify({ result: 'PASS', mode, audioSeconds: latest.lastTime - started, wallSeconds, seen: [...seen], native }));
} finally {
  await app?.close();
  await rm(userData, { recursive: true, force: true });
}
