import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, createWriteStream, statSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.argv[2] ?? 'artifacts/audio-expansion-pilot/listening');
const seconds = Number(process.argv[3] ?? 1800);
const output = resolve(process.argv[4] ?? 'artifacts/audio-expansion-pilot/benchmark');
assert.ok(Number.isFinite(seconds) && seconds >= 5);
await mkdir(output, { recursive: true });
const types = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json',
  '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png' };
const server = createServer((req, res) => {
  try {
    const reqPath = new URL(req.url, 'http://127.0.0.1').pathname;
    const file = resolve(root, '.' + decodeURIComponent(reqPath === '/' ? '/index.html' : reqPath));
    if (!file.startsWith(root + sep) || !statSync(file).isFile()) throw new Error('Not found');
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'content-length': statSync(file).size });
    createReadStream(file).pipe(res);
  } catch { res.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise((done) => server.once('listening', done));
const url = 'http://127.0.0.1:' + server.address().port + '/';

function processRows() {
  return execFileSync('/bin/ps', ['-axo', 'pid=,ppid=,time=,rss='], { encoding: 'utf8' }).trim().split(/\n/).map((line) => {
    const [pid, parent, cpu, rss] = line.trim().split(/\s+/);
    const value = cpu.split(':').reduce((sum, part) => sum * 60 + Number(part.replace('-', ':')), 0);
    return { pid: Number(pid), parent: Number(parent), cpu: value, rss: Number(rss) };
  });
}

function usage(rootPID, rows) {
  const descendants = new Set([rootPID]);
  for (let prev = 0; prev !== descendants.size;) {
    prev = descendants.size;
    for (const row of rows) if (descendants.has(row.parent)) descendants.add(row.pid);
  }
  const group = rows.filter((row) => descendants.has(row.pid));
  return { cpuSeconds: group.reduce((sum, node) => sum + node.cpu, 0), rssMiB: group.reduce((sum, node) => sum + node.rss / 1024, 0), processes: group.length };
}

const sessions = [];
const failures = [];
try {
  for (const mode of ['synth', 'recorded', 'hybrid']) {
    const launched = await chromium.launchServer({ channel: 'chrome', headless: true, args: [
      '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'
    ] });
    const browser = await chromium.connect(launched.wsEndpoint());
    const context = await browser.newContext();
    await context.route('**/*', (route) => route.request().url().startsWith(url) ? route.continue() : route.abort());
    const page = await context.newPage();
    page.on('pageerror', (error) => failures.push(mode + ' ' + error.message));
    await page.goto(url);
    await page.waitForFunction(() => window.birdPilot);
    const log = createWriteStream(resolve(output, mode + '.ndjson'));
    sessions.push({ mode, launched, browser, page, log, pid: launched.process().pid });
  }
  const initial = processRows();
  await Promise.all(sessions.map(({ page, mode }) => page.evaluate((mode) => window.birdPilot.start(mode), mode)));
  const start = performance.now();
  while (true) {
    const wallSeconds = (performance.now() - start) / 1000;
    const rows = processRows();
    for (const session of sessions) {
      const state = await session.page.evaluate(() => window.birdPilot.snapshot());
      assert.equal(state.state, 'running');
      assert.ok(state.peakVoices <= 4 && state.maxLookahead <= 0.17 && state.cacheBytes <= 12 * 1024 * 1024);
      assert.ok(!state.meter?.clipped && !state.meter?.invalid);
      session.log.write(JSON.stringify({ wallSeconds, ...usage(session.pid, rows), state }) + '\n');
      session.state = state;
      session.measure = usage(session.pid, rows);
    }
    if (wallSeconds >= seconds) {
      for (const session of sessions) {
        const { mode, state } = session;
        assert.ok(state.audioSeconds > seconds - 2 && state.meter.frames / 48000 > seconds - 2, JSON.stringify(state));
        assert.ok(state.meter.peak > 0.001 && state.meter.active > 0);
        assert.equal(Object.keys(state.bySpecies).length, 4);
        if (mode === 'recorded') assert.ok(state.recorded > 0 && state.physical === 0);
        if (mode === 'synth') assert.ok(state.physical > 0 && state.recorded === 0);
        if (mode === 'hybrid') assert.ok(state.both > 0 && state.physical > 0 && state.recorded > 0);
        const stopped = await session.page.evaluate(() => window.birdPilot.stop());
        assert.equal(stopped.state, 'closed');
        assert.equal(stopped.cacheCount + stopped.sources + stopped.pending, 0);
        const result = { result: 'PASS', mode, wallSeconds, audioSeconds: state.audioSeconds,
          averageCpuPercent: (session.measure.cpuSeconds - usage(session.pid, initial).cpuSeconds) / wallSeconds * 100,
          rssMiB: session.measure.rssMiB, stopped };
        session.log.write(JSON.stringify(result) + '\n');
        console.log(JSON.stringify(result));
      }
      assert.deepEqual(failures, []);
      break;
    }
    await new Promise((done) => setTimeout(done, Math.min(5000, seconds * 1000 - wallSeconds * 1000)));
  }
  if (process.argv.includes('--verify-listening')) {
    const page = sessions[0].page;
    const media = await page.locator('audio').evaluateAll(async (items) => {
      for (const media of items) {
        await new Promise((resolve, reject) => {
          if (media.readyState > 0) { resolve(); return; }
          const timer = setTimeout(() => reject(Error('Failed to decode ' + media.getAttribute('src'))), 6000);
          media.addEventListener('loadedmetadata', () => { clearTimeout(timer); resolve(); }, { once: true });
          media.addEventListener('error', () => { clearTimeout(timer); reject(Error(media.getAttribute('src'))); }, { once: true });
          media.load();
        });
      }
      return items.map(({ duration }) => duration);
    });
    const pictures = await page.locator('img').evaluateAll(async (images) => {
      await Promise.all(images.map((image) => { image.loading = 'eager'; return image.decode(); }));
      return [...new Set(images.filter(({ naturalWidth }) => naturalWidth > 0).map(({ src }) => src))];
    });
    assert.ok(media.length >= 45 && media.every((duration) => duration > 0 && Number.isFinite(duration)));
    assert.equal(pictures.length, 8);
    await page.locator('#comparisons audio').first().evaluate(async (audio) => { await audio.play(); audio.pause(); });
    await page.locator('#upstream audio').first().evaluate(async (audio) => { await audio.play(); audio.pause(); });
    await page.getByLabel('声音来源').selectOption('recorded');
    await page.getByLabel('声景范围').selectOption('spilopelia_chinensis');
    await page.getByRole('button', { name: '播放声景' }).click();
    await page.waitForFunction(() => window.birdPilot.snapshot()?.bySpecies.spilopelia_chinensis?.phrases > 0);
    await page.getByRole('button', { name: '停止' }).click();
    await page.getByText('已停止').waitFor();
    assert.deepEqual(failures, []);
    const screenshot = resolve(output, 'listening.png');
    await page.screenshot({ path: screenshot, fullPage: true });
    console.log(JSON.stringify({ result: 'PASS', media: media.length, plates: pictures.length, singleRecordedDove: true, screenshot }));
  }
} finally {
  for (const session of sessions) {
    await session.browser.close().catch(console.error);
    await session.launched.close().catch(console.error);
    await new Promise((done) => session.log.end(done));
  }
  server.close();
}
