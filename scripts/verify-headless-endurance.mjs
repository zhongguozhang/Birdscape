import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const duration = Number(process.env.BIRDSCAPE_ENDURANCE_MS ?? 1_800_000);
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const url = process.env.BIRDSCAPE_DEV_URL ?? 'http://127.0.0.1:5173';
  const context = await browser.newContext({ locale: 'en-US' });
  await context.route('**/*', (route) => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  const page = await context.newPage();
  await page.addInitScript(() => {
    const create = AudioContext.prototype.createAnalyser;
    AudioContext.prototype.createAnalyser = function () {
      const analyser = create.call(this);
      const state = { context: this, peak: 0, finite: true, signal: 0, readings: 0 };
      window.birdscapeAudit = state;
      const frame = new Float32Array(512);
      const timer = setInterval(() => {
        if (this.state === 'closed') { clearInterval(timer); return; }
        analyser.getFloatTimeDomainData(frame);
        let peak = 0;
        for (const sample of frame) {
          state.finite &&= Number.isFinite(sample);
          peak = Math.max(peak, Math.abs(sample));
        }
        state.peak = Math.max(state.peak, peak);
        state.readings++;
        if (peak > 0.0001) state.signal++;
      }, 40);
      return analyser;
    };
  });
  await page.goto(url);
  const cdp = await page.context().newCDPSession(page);
  await page.getByRole('button', { name: 'Play birdsong' }).click({ trial: true });
  await page.getByLabel('Soundscape birds').selectOption([
    'lonchura_striata', 'turdus_merula', 'parus_minor', 'strix_aluco', 'cuculus_canorus'
  ]);
  await page.getByLabel('Loudness').selectOption('high');
  await page.getByLabel('Volume', { exact: true }).fill('0.8');
  await page.getByLabel('Listening comparison').selectOption('scene');
  await page.getByRole('button', { name: 'Play birdsong' }).click();
  await page.waitForFunction(() => window.birdscapeAudit?.signal > 0);
  const start = performance.now();
  console.log(JSON.stringify({ started: new Date().toISOString(), duration }));
  do {
    await new Promise((resolve) => setTimeout(resolve, Math.min(duration, 15_000)));
    const audio = await page.evaluate(() => {
      const { context, ...sample } = window.birdscapeAudit;
      return { ...sample, state: context.state, audioTime: context.currentTime };
    });
    const heap = await cdp.send('Runtime.getHeapUsage');
    assert.equal(audio.state, 'running');
    assert.ok(audio.finite && audio.peak > 0 && audio.peak < 1);
    console.log(JSON.stringify({ elapsed: Math.round(performance.now() - start), audio, heap }));
  } while (performance.now() - start < duration);
  const final = await page.evaluate(() => window.birdscapeAudit.context.currentTime);
  const activity = await page.evaluate(() => ({ signal: window.birdscapeAudit.signal, readings: window.birdscapeAudit.readings }));
  assert.ok(activity.signal > 0 && activity.signal < activity.readings);
  assert.ok(final >= duration / 1000 - 1, 'The Chrome audio clock did not advance for the full duration');
  await page.getByRole('button', { name: 'Stop audition' }).click();
  await page.waitForFunction(() => window.birdscapeAudit.context.state === 'closed');
  console.log(JSON.stringify({ result: 'PASS', closed: true, audioTime: final }));
} finally { await browser.close(); }
