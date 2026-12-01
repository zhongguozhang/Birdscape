import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron } from 'playwright';

const folder = resolve(process.env.BIRDSCAPE_EVIDENCE ?? 'artifacts/forest');
await mkdir(folder, { recursive: true });
const profile = await mkdtemp(join(tmpdir(), 'birdscape-forest-'));
await writeFile(join(profile, 'settings.json'), JSON.stringify({
  language: 'en', auto: false, density: 2.5, interval: 0.5, volume: 1, loudness: 'high',
  forestScene: 'dawn', forestDepth: 1, forestHero: 1, forestBackground: 1, forestVoices: 6,
  soloBird: 'turdus_merula'
}));
let app;
try {
  app = await _electron.launch({ args: ['.', '--user-data-dir=' + profile] });
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await app.evaluate(({ BrowserWindow, session }) => {
    for (const window of BrowserWindow.getAllWindows()) window.webContents.setAudioMuted(true);
    session.defaultSession.enableNetworkEmulation({ offline: true });
  });
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    const Worklet = AudioWorkletNode;
    window.meters = [];
    window.worklets = [];
    window.AudioWorkletNode = class extends Worklet {
      constructor(...args) {
        super(...args);
        const port = this.port;
        const send = port.postMessage.bind(port);
        const entry = { context: this.context, pending: [], max: 0, count: 0, pan: [1, -1] };
        window.worklets.push(entry);
        port.postMessage = (message) => {
          if (message.type === 'panic') entry.pending = [];
          if (message.type === 'note') {
            entry.count++;
            entry.pan[0] = Math.min(entry.pan[0], message.pan);
            entry.pan[1] = Math.max(entry.pan[1], message.pan);
            entry.pending = entry.pending.filter(({ end }) => end > this.context.currentTime);
            entry.pending.push({ start: message.when, end: message.when + message.syllable.dur + 0.02 });
            const notes = window.worklets.filter((layer) => layer.context === this.context).flatMap((layer) => layer.pending);
            entry.max = Math.max(entry.max, ...notes.map(({ start }) =>
              notes.filter((note) => note.start <= start && note.end > start).length));
          }
          send(message);
        };
      }
    };
    AudioNode.prototype.connect = function (destination, ...args) {
      const result = connect.call(this, destination, ...args);
      const preLimiter = destination instanceof WaveShaperNode;
      if (destination === this.context.destination || this instanceof BiquadFilterNode || preLimiter) {
        const scale = preLimiter && this.gain?.value > 0 ? 1 / this.gain.value : 1;
        const splitter = this.context.createChannelSplitter(2);
        connect.call(this, splitter);
        const channels = [0, 1].map((index) => {
          const analyser = this.context.createAnalyser();
          analyser.fftSize = 512;
          splitter.connect(analyser, index);
          return { analyser, values: new Float32Array(512), n: 0, clips: 0, rmsSquare: 0, peak: 0, aboveKnee: 0 };
        });
        window.meters.push({ node: this, channels, preLimiter });
        const timer = setInterval(() => {
          if (this.context.state === 'closed') { clearInterval(timer); return; }
          for (const channel of channels) {
            channel.analyser.getFloatTimeDomainData(channel.values);
            let sum = 0;
            for (const value of channel.values) {
              const sample = value * scale;
              if (!Number.isFinite(sample) || Math.abs(sample) >= 1) channel.clips++;
              if (Math.abs(sample) > 0.6) channel.aboveKnee++;
              channel.peak = Math.max(channel.peak, Math.abs(sample));
              sum += sample * sample;
            }
            if (sum / channel.values.length > 1e-7) {
              channel.rmsSquare += sum / channel.values.length;
              channel.n++;
            }
          }
        }, 12);
      }
      return result;
    };
  });
  await page.reload();
  const play = page.getByRole('button', { name: 'Play birdsong' });
  const stop = page.getByRole('button', { name: 'Stop audition' });
  const click = async (locator) => {
    await locator.evaluate(async (button) => {
      const deadline = performance.now() + 8000;
      while (button.disabled && performance.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      if (button.disabled) throw new Error('Control did not become enabled');
      button.click();
    });
  };
  const comparisons = page.getByLabel('Listening comparison');
  const waitAudio = () => page.waitForFunction(() =>
    window.meters.filter(({ node, preLimiter }) => !preLimiter && node.context.state === 'running').some(({ channels }) => channels[0].n > 10)
  );
  const output = () => page.evaluate(() => {
    const active = window.meters.filter(({ node }) => node.context.state === 'running');
    const report = ({ channels }) => channels.map(({ peak, n, clips, rmsSquare, aboveKnee }) =>
      ({ peak, n, clips, aboveKnee, rms: Math.sqrt(rmsSquare / n) }));
    return {
      output: report(active.find(({ node }) => node instanceof AnalyserNode)),
      preLimiter: report(active.find(({ preLimiter }) => preLimiter)),
      filters: active.filter(({ node }) => node instanceof BiquadFilterNode)
        .map((entry) => ({ cutoff: entry.node.frequency.value, stereo: report(entry) })),
      worklets: window.worklets.filter(({ context }) => context.state === 'running').map(({ max, count, pan }) => ({ max, count, pan }))
    };
  });

  await comparisons.selectOption('livingForest');
  const activity = page.getByLabel('Forest activity');
  await activity.selectOption('lively');
  await click(play);
  await waitAudio();
  await page.waitForFunction(() => window.worklets.length === 3 && window.worklets.every((layer) => layer.count > 8));
  await new Promise((resolve) => setTimeout(resolve, 17_000));
  const forest = await output();
  assert.deepEqual(forest.filters.map(({ cutoff }) => cutoff), [18000, 5400, 2500]);
  assert.ok(forest.filters.every(({ stereo }) => stereo.every((channel) => channel.rms > 0)));
  assert.ok(forest.worklets.some(({ pan }) => pan[0] < -0.1));
  assert.ok(forest.worklets.some(({ pan }) => pan[1] > 0.1));
  const max = Math.max(...forest.worklets.map(({ max }) => max));
  assert.ok(max >= 3 && max <= 8, `Unexpected overlap of ${max} worklet voices`);
  assert.ok(forest.output.every(({ peak, clips }) => peak > 0.1 && peak < 1 && clips === 0));
  console.log(JSON.stringify({ test: 'lively forest, high gain', ...forest, max }));

  await page.screenshot({ path: join(folder, 'electron-settings-playing.png'), fullPage: true });
  await click(page.getByLabel('Mute', { exact: true }));
  await page.waitForFunction(() => {
    const meter = window.meters.find(({ node }) => node instanceof AnalyserNode).channels[0];
    meter.analyser.getFloatTimeDomainData(meter.values);
    return meter.values.every((value) => value === 0);
  });
  await click(stop);
  await page.waitForFunction(() => window.worklets.every(({ context, pending }) => context.state === 'closed' && pending.length === 0));
  assert.equal(await page.getByLabel('Mute', { exact: true }).isChecked(), true);
  await click(page.getByLabel('Mute', { exact: true }));

  for (const [preset, ceiling] of [['hushed', 2], ['natural', 6]]) {
    await activity.selectOption(preset);
    await click(play);
    await waitAudio();
    await page.waitForFunction(() => {
      const layers = window.worklets.filter(({ context }) => context.state === 'running');
      return layers.length === 3 && layers.every(({ count }) => count > 8);
    });
    if (preset === 'natural') await page.waitForFunction(() => window.worklets.some(({ context, max }) =>
      context.state === 'running' && max >= 4));
    const result = await output();
    const max = Math.max(...result.worklets.map(({ max }) => max));
    assert.ok(max >= 2 && max <= ceiling, `${preset}: ${max} simultaneous voices for cap ${ceiling}`);
    assert.ok(result.output.every(({ clips }) => clips === 0));
    console.log(JSON.stringify({ test: preset, ...result, max }));
    await click(stop);
  }

  for (const scene of ['afternoon', 'valley', 'night']) {
    await page.getByLabel(/^Forest soundscape/).selectOption(scene);
    await click(play);
    await waitAudio();
    await page.waitForFunction(() => {
      const active = window.worklets.filter(({ context }) => context.state === 'running');
      return active.length === 3 && active.every(({ count }) => count > 1);
    });
    const result = await output();
    assert.ok(result.output.every(({ clips }) => clips === 0));
    console.log(JSON.stringify({ test: scene, ...result }));
    await click(stop);
  }

  await page.getByRole('combobox', { name: /^Language/ }).selectOption('zh');
  await page.getByRole('heading', { name: '鸟境 · Birdscape' }).waitFor();
  await page.getByLabel(/^森林声景/).selectOption('solo');
  await page.getByLabel('主角鸟鸣音量', { exact: true }).fill('0.8');
  await page.waitForFunction(() => document.documentElement.lang === 'zh-CN');
  let settings;
  for (let attempt = 0; attempt < 30; attempt++) {
    settings = JSON.parse(await readFile(join(profile, 'settings.json'), 'utf8'));
    if (settings.forestScene === 'solo' && settings.forestHero === 0.8) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.equal(settings.forestScene, 'solo');
  assert.equal(settings.forestHero, 0.8);
  assert.equal(settings.forestActivity, 'natural');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ test: 'cleanup and settings', result: 'PASS' }));
} finally {
  if (app) await app.close();
  await rm(profile, { recursive: true, force: true });
}
