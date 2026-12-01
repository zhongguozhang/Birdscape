import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const context = await browser.newContext({ locale: 'zh-CN' });
  const external = [];
  await context.route('**/*', (route) => {
    if (new URL(route.request().url()).hostname === '127.0.0.1') return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const OriginalNode = AudioWorkletNode;
    window.statusReports = 0;
    window.AudioWorkletNode = class extends OriginalNode {
      constructor(...args) {
        super(...args);
        this.port.addEventListener('message', (event) => {
          if (event.data.type === 'state') window.statusReports++;
        });
      }
    };
  });
  await page.goto(process.env.BIRDSCAPE_DEV_URL ?? 'http://127.0.0.1:5173');
  await page.getByRole('button', { name: '播放鸟鸣' }).waitFor();
  const language = page.locator('select').filter({ has: page.locator('option[value=system]') });
  await language.selectOption('en');
  await page.getByRole('heading', { name: 'Birdscape', exact: true }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Play birdsong' }).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  await language.selectOption('zh');
  await page.getByText('日本山雀 · Japanese Tit', { exact: true }).first().waitFor({ state: 'attached' });
  await page.getByRole('button', { name: '播放鸟鸣' }).click();
  await page.getByRole('button', { name: '停止试听' }).waitFor();
  await page.getByRole('button', { name: '停止试听' }).click();
  const result = await page.evaluate(async () => {
    const { BirdscapeAudio, birds } = await import('/src/lib/audio.ts');
    const audio = await BirdscapeAudio.create();
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const inspect = async (volume, muted = false) => {
      audio.setVolume(volume, muted);
      await wait(160);
      const sample = new Float32Array(audio.analyser.fftSize);
      const first = audio.playRandom(2);
      const second = audio.playRandom(2);
      const capped = audio.playRandom(2) === undefined;
      let peak = 0, finite = true, simultaneous = 0;
      for (let i = 0; i < 28; i++) {
        await wait(15);
        audio.analyser.getFloatTimeDomainData(sample);
        for (const value of sample) {
          finite &&= Number.isFinite(value);
          peak = Math.max(peak, Math.abs(value));
        }
        simultaneous = Math.max(simultaneous, audio.activeBirds.length);
      }
      return { first, second, capped, peak, finite, simultaneous };
    };
    const high = await inspect(0.8);
    await audio.close();
    const quiet = await BirdscapeAudio.create();
    quiet.setVolume(0.2);
    const sample = new Float32Array(quiet.analyser.fftSize);
    const peakFor = async (volume, muted = false) => {
      quiet.setVolume(volume, muted);
      await wait(150);
      quiet.playBird(birds[10].id, 4);
      let peak = 0;
      for (let i = 0; i < 25; i++) {
        await wait(20);
        quiet.analyser.getFloatTimeDomainData(sample);
        for (const value of sample) peak = Math.max(peak, Math.abs(value));
      }
      return peak;
    };
    const lowPeak = await peakFor(0.2);
    const highPeak = await peakFor(0.8);
    const mutedPeak = await peakFor(0.8, true);
    await quiet.close();
    const compare = async (mode, count) => {
      const instance = await BirdscapeAudio.create();
      instance.setOutput(mode);
      instance.setVolume(1);
      await wait(160);
      for (const bird of [birds[10], birds[5], birds[7], birds[6]].slice(0, count)) {
        instance.playBird(bird.id, count, true);
      }
      const cap = instance.playBird(birds[0].id, count) === undefined;
      const buffer = new Float32Array(instance.analyser.fftSize);
      let peak = 0, square = 0, n = 0, voices = 0, finite = true;
      for (let i = 0; i < 75; i++) {
        await wait(25);
        instance.analyser.getFloatTimeDomainData(buffer);
        voices = Math.max(voices, instance.activeBirdIds.length);
        const frame = buffer.reduce((sum, value) => {
          finite &&= Number.isFinite(value);
          peak = Math.max(peak, Math.abs(value));
          return sum + value ** 2;
        }, 0);
        if (frame / buffer.length > 1e-8) { square += frame; n += buffer.length; }
      }
      const sink = instance.context.sinkId;
      await instance.close();
      return { peak, rms: Math.sqrt(square / n), voices, finite, cap, sink };
    };
    const original = await compare('original', 1);
    const boosted = await compare('enhanced', 1);
    const mix = await compare('high', 4);
    const { limiterCurve } = await import('/src/lib/output.ts');
    const offline = new OfflineAudioContext(1, 4096, 48000);
    const source = offline.createConstantSource();
    source.offset.value = 0.375;
    const shaper = offline.createWaveShaper();
    shaper.curve = limiterCurve();
    shaper.oversample = '2x';
    source.connect(shaper).connect(offline.destination);
    source.start();
    const limited = (await offline.startRendering()).getChannelData(0)[2048];
    return { high, lowPeak, highPeak, mutedPeak, original, boosted, mix, limited, statusReports: window.statusReports, released: quiet.context.state };
  });
  console.log(JSON.stringify(result, null, 2));
  assert.equal(external.length, 0);
  assert.equal(result.high.finite, true);
  assert.ok(result.high.peak > 0.00001 && result.high.peak < 1);
  assert.notEqual(result.high.first, result.high.second);
  assert.equal(result.high.simultaneous, 2);
  assert.equal(result.high.capped, true);
  assert.ok(result.lowPeak > 0 && result.highPeak > result.lowPeak * 1.3);
  assert.equal(result.mutedPeak, 0);
  assert.equal(result.released, 'closed');
  assert.ok(result.boosted.rms > result.original.rms * 1.5);
  assert.ok(result.mix.finite && result.mix.voices === 4 && result.mix.cap);
  assert.ok(result.mix.peak > 0 && result.mix.peak < 1);
  assert.ok(result.statusReports > 10);
  assert.ok(result.limited > 0.8 && result.limited < 0.95);
} finally { await browser.close(); }
