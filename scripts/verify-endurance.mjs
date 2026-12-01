import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright';

const userData = await mkdtemp(join(tmpdir(), 'birdscape-endurance-'));
const duration = Number(process.env.BIRDSCAPE_ENDURANCE_MS ?? 1_800_000);
await writeFile(join(userData, 'settings.json'), JSON.stringify({
  auto: false, language: 'en', volume: 0.8, mode: 'forest', loudness: 'high',
  density: 1.5, maxVoices: 4, birdIds: ['lonchura_striata', 'turdus_merula', 'parus_minor', 'strix_aluco', 'cuculus_canorus']
}));
let electron;
try {
  electron = await _electron.launch({ args: ['.', '--user-data-dir=' + userData] });
  if (process.env.BIRDSCAPE_TRACE === '1') {
    electron.process().stdout?.on('data', (data) => process.stderr.write(data));
    electron.process().stderr?.on('data', (data) => process.stderr.write(data));
  }
  const page = await electron.firstWindow();
  await page.addInitScript(() => {
    const create = AudioContext.prototype.createAnalyser;
    AudioContext.prototype.createAnalyser = function () {
      const analyser = create.call(this);
      window.audit = { context: this, peak: 0, finite: true, audibleWindows: 0, readings: 0 };
      const audit = window.audit;
      const samples = new Float32Array(512);
      const timer = setInterval(() => {
        if (this.state === 'closed') { clearInterval(timer); return; }
        analyser.getFloatTimeDomainData(samples);
        let peak = 0;
        for (const sample of samples) {
          audit.finite &&= Number.isFinite(sample);
          peak = Math.max(peak, Math.abs(sample));
        }
        audit.peak = Math.max(audit.peak, peak);
        audit.readings++;
        if (peak > 0.0001) audit.audibleWindows++;
      }, 40);
      return analyser;
    };
  });
  await electron.evaluate(({ session }) => session.defaultSession.enableNetworkEmulation({ offline: true }));
  await page.reload();
  await page.getByLabel('Listening comparison').selectOption('scene');
  await page.getByRole('button', { name: 'Play birdsong' }).click();
  await page.waitForFunction(() => window.audit?.audibleWindows > 0);
  const start = performance.now();
  console.log(JSON.stringify({ start: new Date().toISOString(), duration }));
  do {
    await new Promise((resolve) => setTimeout(resolve, Math.min(15_000, duration)));
    const audio = await page.evaluate(() => {
      const { context, ...readings } = window.audit;
      return { ...readings, state: context.state, audioTime: context.currentTime };
    });
    assert.equal(audio.state, 'running');
    assert.equal(audio.finite, true);
    assert.ok(audio.peak > 0 && audio.peak < 1);
    const processes = await electron.evaluate(({ app }) => app.getAppMetrics().map((row) => ({
      type: row.type, cpu: row.cpu.percentCPUUsage, memoryKiB: row.memory.workingSetSize
    })));
    console.log(JSON.stringify({ elapsed: Math.round(performance.now() - start), audio, processes }));
  } while (performance.now() - start < duration);
  const audioTime = await page.evaluate(() => window.audit.context.currentTime);
  assert.ok(audioTime >= duration / 1000 - 1, 'The Electron audio clock did not advance for the full duration');
  await page.getByRole('button', { name: 'Stop audition' }).click();
  await page.waitForFunction(() => window.audit.context.state === 'closed');
  console.log(JSON.stringify({ result: 'PASS', stopped: true }));
} finally {
  if (electron) await electron.close();
  await rm(userData, { recursive: true, force: true });
}
