import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { _electron } from 'playwright';

const [mode = 'mixed', secondsText = '1800'] = process.argv.slice(2);
const duration = Number(secondsText);
const cacheLimit = Number(process.env.BIRDSCAPE_MAX_CACHE_MIB ?? '12') * 1024 * 1024;
assert.ok(['visual', 'physical', 'sample', 'mixed'].includes(mode) && Number.isFinite(duration) && duration > 0);
const bundle = resolve(process.env.BIRDSCAPE_APP ?? 'artifacts/v042/Birdscape.app');
const payload = join(bundle, 'Contents/Resources/app');
const { version } = JSON.parse(await readFile(join(payload, 'package.json')));
const catalog = JSON.parse(await readFile(join(payload, 'data/catalog.generated.json')));
const visual = mode === 'visual';
const traceGraph = process.argv.includes('--graph');
const drainWorklet = process.argv.includes('--drain-worklet');
const clearSources = process.argv.includes('--clear-sources');
const seed = process.env.BIRDSCAPE_RANDOM_SEED;
const common = ['turdus_merula', 'spilopelia_chinensis'];
const stays = process.env.BIRDSCAPE_EXHIBITS?.split(',') ?? (mode === 'sample' ? ['erithacus_rubecula', common[1]] : common);
const settings = { language: 'en', museumLanguage: 'both', auto: false, museum: true, museumCollection: 'all',
  museumOrder: stays.length === 1 ? 'fixed' : 'favorites', museumBird: stays[0], museumFavorites: stays,
  museumDuration: 60, forestScene: 'dawn', forestVoice: visual ? 'mixed' : mode, forestActivity: 'lively',
  volume: 0.8, loudness: 'high', museumWave: false };
const profile = await mkdtemp(join(tmpdir(), 'birdscape-memory-'));

function instrument({ settings, stays, drainWorklet, clearSources, seed }) {
  if (seed !== undefined) {
    let random = Number(seed);
    Math.random = () => {
      random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
      return random / 4294967296;
    };
  }
  const counts = window.memoryCounts = { contexts: 0, closedContexts: 0, decodes: 0, decoded: 0, decodedBytes: 0,
    sources: 0, disconnectedSources: 0, gains: 0, panners: 0, filters: 0, convolvers: 0, worklets: 0, closedPorts: 0,
    notes: 0, workletMessages: 0, reading: 0, active: 0, activeSquares: 0, activeFrames: 0, peak: 0, clipped: 0, invalid: 0, audioTime: 0 };
  window.birdscape = { ready() {}, async load() { return settings; }, async systemLanguage() { return 'en'; },
    dismiss() {}, async lastMuseumExhibit() {}, rememberMuseumExhibit() {}, onStop(callback) { window.stopMemoryRun = callback; },
    async currentMirrorExhibit() { return stays[0]; }, onMirrorExhibit(callback) {
      let index = 0;
      const handle = setInterval(() => callback(stays[++index % stays.length]), 60_000);
      window.stopMirrorRun = () => clearInterval(handle);
      return window.stopMirrorRun;
    } };
  const original = window.AudioContext;
  window.AudioContext = class extends original {
    constructor(...args) { super(...args); counts.contexts++; }
    async close() { await super.close(); counts.closedContexts++; }
    async decodeAudioData(data) {
      counts.decodes++;
      const buffer = await super.decodeAudioData(data);
      counts.decoded++;
      counts.decodedBytes += buffer.length * buffer.numberOfChannels * 4;
      return buffer;
    }
    createBufferSource() { counts.sources++; return super.createBufferSource(); }
    createGain() { counts.gains++; return super.createGain(); }
    createStereoPanner() { counts.panners++; return super.createStereoPanner(); }
    createBiquadFilter() { counts.filters++; return super.createBiquadFilter(); }
    createConvolver() { counts.convolvers++; return super.createConvolver(); }
    createAnalyser() {
      const node = super.createAnalyser();
      const frame = new Float32Array(1024);
      node.fftSize = frame.length;
      const monitor = setInterval(() => {
        if (this.state === 'closed') { clearInterval(monitor); return; }
        counts.audioTime = this.currentTime;
        node.getFloatTimeDomainData(frame);
        let energy = 0;
        for (const value of frame) {
          if (!Number.isFinite(value)) { counts.invalid++; continue; }
          if (Math.abs(value) >= 1) counts.clipped++;
          counts.peak = Math.max(counts.peak, Math.abs(value));
          energy += value * value;
        }
        counts.reading++;
        if (energy > 1e-6 * frame.length) {
          counts.active++;
          counts.activeSquares += energy;
          counts.activeFrames += frame.length;
        }
      }, 97);
      return node;
    }
  };
  const disconnected = new WeakSet();
  const disconnect = AudioNode.prototype.disconnect;
  AudioNode.prototype.disconnect = function (...args) {
    disconnect.apply(this, args);
    if (args.length === 0 && this instanceof AudioBufferSourceNode && !disconnected.has(this)) {
      if (clearSources) this.buffer = null;
      disconnected.add(this);
      counts.disconnectedSources++;
    }
  };
  const worklet = window.AudioWorkletNode;
  window.AudioWorkletNode = class extends worklet {
    constructor(...args) {
      super(...args);
      counts.worklets++;
      if (drainWorklet) this.port.onmessage = () => { counts.workletMessages++; };
      const post = this.port.postMessage.bind(this.port);
      this.port.postMessage = (message) => { if (message.type === 'note') counts.notes++; post(message); };
      const close = this.port.close.bind(this.port);
      this.port.close = () => { counts.closedPorts++; close(); };
    }
  };
}

async function observeGraph(cdp) {
  const live = new Map();
  const created = {};
  const destroyed = {};
  cdp.on('WebAudio.audioNodeCreated', ({ node }) => {
    if (!live.has(node.nodeId)) created[node.nodeType] = (created[node.nodeType] ?? 0) + 1;
    live.set(node.nodeId, node.nodeType);
  });
  cdp.on('WebAudio.audioNodeWillBeDestroyed', ({ nodeId }) => {
    const type = live.get(nodeId);
    if (!type) return;
    destroyed[type] = (destroyed[type] ?? 0) + 1;
    live.delete(nodeId);
  });
  await cdp.send('WebAudio.enable');
  return () => ({ created, destroyed, live: live.size });
}

function observeHost(metrics) {
  const probe = process.env.BIRDSCAPE_MEMORY_PROBE;
  assert.ok(probe, 'Set BIRDSCAPE_MEMORY_PROBE to the compiled macOS probe');
  const lines = execFileSync(probe, metrics.map(({ pid }) => String(pid)), { encoding: 'utf8', timeout: 4000 }).trim();
  const native = Object.fromEntries(lines.split('\n').filter(Boolean).map((line) => {
    const [pid, footprint, resident] = line.split(' ').map(Number);
    return [pid, { footprint, resident }];
  }));
  const pressure = execFileSync('/usr/bin/memory_pressure', ['-Q'], { encoding: 'utf8', timeout: 4000 });
  const freePercent = Number(pressure.match(/free percentage:\s*(\d+)%/i)?.[1]);
  assert.ok(Number.isFinite(freePercent), `Unrecognized memory pressure output: ${pressure.slice(0, 150)}`);
  const stats = execFileSync('/usr/sbin/ioreg', ['-r', '-c', 'AGXAccelerator', '-d', '1'], { encoding: 'utf8', timeout: 4000 });
  const device = stats.match(/"Device Utilization %"=(\d+)/)?.[1];
  return { metrics: metrics.map((item) => ({ ...item, ...native[item.pid] })), freePercent, gpuDevice: device ? Number(device) : null };
}

let app;
let started;
try {
  await writeFile(join(profile, 'settings.json'), JSON.stringify(settings));
  app = await _electron.launch({ executablePath: join(bundle, 'Contents/MacOS/Birdscape'), args: ['--user-data-dir=' + profile] });
  await app.evaluate(({ app, session }) => {
    app.dock.hide();
    app.on('browser-window-created', (_event, window) => window.webContents.setAudioMuted(true));
    session.defaultSession.enableNetworkEmulation({ offline: true });
  });
  assert.equal(await app.evaluate(({ app }) => app.getVersion()), version);
  const first = await app.firstWindow();
  await first.getByRole('heading', { name: 'Birdscape', exact: true }).waitFor();
  await first.context().addInitScript(instrument, { settings, stays, drainWorklet, clearSources, seed });
  const opened = app.waitForEvent('window');
  await app.evaluate(({ BrowserWindow }) => {
    globalThis.memoryWindow = new BrowserWindow({ width: 1440, height: 900, show: false, webPreferences: {
      backgroundThrottling: false, sandbox: true, nodeIntegration: false, contextIsolation: true, webSecurity: true,
      autoplayPolicy: 'no-user-gesture-required'
    } });
    void globalThis.memoryWindow.loadURL('about:blank');
  });
  const page = await opened;
  const cdp = await page.context().newCDPSession(page);
  const graph = traceGraph ? await observeGraph(cdp) : undefined;
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('birdscape://local/?saver&metrics' + (visual ? '&mirror' : ''));
  await first.close();
  await page.waitForFunction((silent) => document.querySelector('[data-exhibit] img')?.naturalWidth > 0 &&
    (silent || window.memoryCounts.active > 0), visual, { timeout: 30_000 });
  const rendererPid = await app.evaluate(() => globalThis.memoryWindow.webContents.getOSProcessId());
  const seen = new Set();
  started = performance.now();
  let latest;
  let previousId;
  let changes = 0;
  let audioStart;
  let pressureWarnings = 0;
  do {
    latest = await page.evaluate(() => {
      const exhibit = document.querySelector('[data-exhibit]');
      return { owned: window.birdscapeMetrics(), counts: window.memoryCounts, id: exhibit?.dataset.exhibit,
        voice: exhibit?.dataset.voiceSource, image: exhibit?.querySelector('img')?.getAttribute('src') };
    });
    const { id, voice, image, counts, owned } = latest;
    assert.equal(image, catalog.exhibits.find((entry) => entry.id === id)?.plate.file);
    assert.ok(stays.includes(id) && (visual || voice === 'sample' || voice === 'physical'));
    assert.equal(counts.invalid + counts.clipped, 0);
    assert.ok((owned.audio?.voices ?? 0) <= 8 && (owned.audio?.scheduled ?? 0) <= 128);
    assert.ok((owned.audio?.cache?.bytes ?? 0) <= cacheLimit && (owned.audio?.cache?.loading ?? 0) <= 3);
    assert.ok(owned.images.preload <= 1 && owned.images.timers <= 1);
    assert.deepEqual(errors, []);
    seen.add(id);
    if (previousId && previousId !== id) changes++;
    previousId = id;
    audioStart ??= counts.audioTime;
    const processes = await app.evaluate(({ app, BrowserWindow }) => ({
      windows: BrowserWindow.getAllWindows().length,
      memory: app.getAppMetrics().map(({ pid, type, cpu, memory }) => ({ pid, type, rssKiB: memory.workingSetSize, cpu: cpu.percentCPUUsage }))
    }));
    assert.equal(processes.windows, 1);
    const host = observeHost(processes.memory);
    assert.ok(host.metrics.find(({ pid }) => pid === rendererPid)?.footprint > 0, 'Unable to measure renderer footprint');
    console.log(JSON.stringify({ mode, version, rendererPid, seconds: (performance.now() - started) / 1000,
      ...latest, ...host, graph: graph?.(), privateMain: await app.evaluate(() => process.getProcessMemoryInfo()), heap: await cdp.send('Runtime.getHeapUsage') }));
    pressureWarnings = host.freePercent <= 10 ? pressureWarnings + 1 : 0;
    assert.ok(pressureWarnings < 2, 'Stopped after two consecutive macOS memory-pressure readings at or below 10% free');
    assert.ok(host.metrics.reduce((sum, item) => sum + item.rssKiB, 0) < 2 * 1024 ** 2, 'Stopped at 2 GiB combined process RSS');
    assert.ok(host.metrics.find(({ pid }) => pid === rendererPid).footprint < 1024 ** 3, 'Stopped at 1 GiB renderer footprint');
    if (performance.now() - started >= duration * 1000) break;
    await wait(Math.min(12000, Math.max(500, duration * 1000 - (performance.now() - started))));
  } while (true);
  const elapsed = (performance.now() - started) / 1000;
  if (duration >= 60 * stays.length) assert.equal(seen.size, stays.length);
  if (!visual) assert.ok(Math.abs(elapsed - (latest.counts.audioTime - audioStart)) < 10, 'Audio clock did not keep pace with elapsed time');
  assert.equal(latest.counts.contexts, visual ? 0 : 1);
  assert.equal(latest.counts.decodes > 0, !visual && mode !== 'physical');
  assert.equal(latest.counts.worklets > 0, !visual && mode !== 'sample');
  await page.evaluate((silent) => { if (silent) window.stopMirrorRun(); window.stopMemoryRun(); }, visual);
  await page.waitForFunction((silent) => {
    const audio = window.birdscapeMetrics()?.audio;
    return silent || audio?.state === 'closed' && !audio.nodes && !audio.scheduled && !audio.cache?.bytes;
  }, visual);
  const closed = await page.evaluate(() => window.memoryCounts);
  assert.equal(closed.contexts, closed.closedContexts);
  assert.equal(closed.worklets, closed.closedPorts);
  assert.equal(closed.sources, closed.disconnectedSources);
  const rmsDbfs = closed.activeFrames ? 10 * Math.log10(closed.activeSquares / closed.activeFrames) : null;
  console.log(JSON.stringify({ result: 'PASS', seconds: elapsed, mode, version, changes, seen: [...seen], closed, rmsDbfs }));
} catch (error) {
  console.log(JSON.stringify({ result: 'STOPPED', mode, seconds: started ? (performance.now() - started) / 1000 : 0, reason: error.message }));
  throw error;
} finally {
  await app?.close();
  await rm(profile, { recursive: true, force: true });
}
