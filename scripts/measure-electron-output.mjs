import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright';

const version = process.env.BIRDSCAPE_MEASURE_VERSION ?? 'v03';
const captureFolder = process.env.BIRDSCAPE_MEASURE_CAPTURE;
const auditionMs = Number(process.env.BIRDSCAPE_MEASURE_AUDITION_MS ?? 3500);
if (captureFolder) await mkdir(captureFolder, { recursive: true });
const profile = await mkdtemp(join(tmpdir(), 'birdscape-output-'));
const preferences = {
  language: 'en', auto: false, volume: 1, loudness: 'standard', soloBird: 'turdus_merula',
  museumOrder: 'fixed', museumBird: 'turdus_merula', forestScene: 'solo', museumWave: false
};
await writeFile(join(profile, 'settings.json'), JSON.stringify(preferences));
let app;
try {
  app = await _electron.launch({ args: ['.', '--user-data-dir=' + profile] });
  const mainWindow = await app.firstWindow();
  let settings = mainWindow;
  await app.evaluate(({ session }) => session.defaultSession.enableNetworkEmulation({ offline: true }));
  await settings.context().addInitScript(({ capture, preferences }) => {
    if (capture && location.protocol === 'birdscape:' && !window.birdscape) {
      localStorage.setItem('birdscape', JSON.stringify(preferences));
    }
    const original = AudioNode.prototype.connect;
    window.results = [];
    AudioNode.prototype.connect = function (...args) {
      const connected = original.apply(this, args);
      if (args[0] !== this.context.destination) return connected;
      const splitter = this.context.createChannelSplitter(2);
      original.call(this, splitter);
      const channels = [0, 1].map((channel) => {
        const analyser = this.context.createAnalyser();
        analyser.fftSize = 512;
        splitter.connect(analyser, channel);
        return { analyser, samples: new Float32Array(512), max: 0, square: 0, n: 0, clipped: 0 };
      });
      const output = { context: this.context, channels };
      if (capture) {
        const stream = this.context.createMediaStreamDestination();
        original.call(this, stream);
        const recorder = new MediaRecorder(stream.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 256000 });
        output.recording = new Promise((resolve) => {
          recorder.ondataavailable = (event) => resolve(event.data.arrayBuffer());
        });
        recorder.start();
        output.finishRecording = async () => {
          recorder.stop();
          return new Uint8Array(await output.recording).toBase64();
        };
      }
      window.results.push(output);
      const timer = setInterval(() => {
        if (output.context.state === 'closed') { clearInterval(timer); return; }
        for (const meter of channels) {
          meter.analyser.getFloatTimeDomainData(meter.samples);
          let square = 0;
          for (const value of meter.samples) {
            meter.max = Math.max(meter.max, Math.abs(value));
            if (Math.abs(value) >= 1) meter.clipped++;
            square += value * value;
          }
          if (square / meter.samples.length > 1e-7) { meter.square += square; meter.n += meter.samples.length; }
        }
      }, 10);
      return connected;
    };
  }, { capture: Boolean(captureFolder), preferences });
  const measure = async (page, label, ms) => {
    await page.waitForFunction(() => window.results.at(-1)?.channels.some((meter) => meter.n > 0));
    await new Promise((resolve) => setTimeout(resolve, ms));
    const data = await page.evaluate(() => window.results.at(-1).channels.map(({max, square, n, clipped}) =>
      ({ peak: max, rms: Math.sqrt(square / n), samples: n, clipped })));
    assert.ok(data.some((meter) => meter.samples > 0 && Number.isFinite(meter.rms)));
    assert.ok(data.every((meter) => meter.clipped === 0));
    console.log(JSON.stringify({ version, label, stereo: data }));
    if (captureFolder) {
      const bytes = await page.evaluate(() => window.results.at(-1).finishRecording());
      const name = label.replace(/ /g, '-') + '.webm';
      await writeFile(join(captureFolder, name), Buffer.from(bytes, 'base64'));
    }
  };
  if (captureFolder && version !== 'v02') {
    const opened = app.waitForEvent('window');
    await app.evaluate(async ({ BrowserWindow }) => {
      const window = new BrowserWindow({ width: 820, height: 760, show: false, webPreferences: {
        backgroundThrottling: false, sandbox: true, nodeIntegration: false, contextIsolation: true,
        webSecurity: true, autoplayPolicy: 'no-user-gesture-required'
      } });
      window.webContents.setAudioMuted(true);
      await window.loadURL('about:blank');
    });
    settings = await opened;
    await settings.goto('birdscape://local/');
    await mainWindow.close().catch(() => {});
  } else await settings.reload();
  const button = (name) => settings.getByRole('button', { name });
  const click = async (name) => {
    await button(name).evaluate(async (element) => {
      const deadline = performance.now() + 8000;
      while (element.disabled && performance.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      if (element.disabled) throw new Error('Audio control did not become enabled');
      element.click();
    });
  };
  if (version === 'v02') await settings.getByLabel('Listening comparison').selectOption('boosted');
  else {
    await settings.getByLabel('Listening comparison').selectOption('museumOld');
    await click('Play birdsong');
    await measure(settings, 'legacy reproduction', auditionMs);
    await click('Stop audition');
    await settings.getByLabel('Listening comparison').selectOption('livingSolo');
  }
  await click('Play birdsong');
  await measure(settings, 'settings audition', auditionMs);
  await click('Stop audition');
  if (captureFolder && version !== 'v02') {
    await settings.getByLabel('Listening comparison').selectOption('livingForest');
    await click('Play birdsong');
    await measure(settings, 'forest audition', auditionMs);
    await click('Stop audition');
  } else {
    const created = app.waitForEvent('window');
    await settings.getByRole('button', { name: 'Preview screensaver' }).click();
    const saver = await created;
    await saver.locator('[data-exhibit="turdus_merula"] img').waitFor();
    await measure(saver, 'museum', Number(process.env.BIRDSCAPE_MEASURE_MUSEUM_MS ?? 1600));
  }
} finally {
  if (app) await app.close();
  await rm(profile, { recursive: true, force: true });
}
