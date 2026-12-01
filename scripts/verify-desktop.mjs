import assert from 'node:assert/strict';
import { mkdtemp, readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright';

const userData = await mkdtemp(join(tmpdir(), 'birdscape-test-'));
await writeFile(join(userData, 'settings.json'), JSON.stringify({ language: 'zh', museum: false }));
const executablePath = process.env.BIRDSCAPE_ELECTRON;
const evidence = process.env.BIRDSCAPE_EVIDENCE;
const launch = () => _electron.launch({
  executablePath,
  args: ['.', '--user-data-dir=' + userData],
  timeout: 30_000
});
let electron;
function traceProcess(instance) {
  if (process.env.BIRDSCAPE_TRACE !== '1') return;
  instance.process().stdout.on('data', (data) => process.stderr.write(data));
  instance.process().stderr.on('data', (data) => process.stderr.write(data));
}
try {
  electron = await launch();
  traceProcess(electron);
  const settings = await electron.firstWindow();
  const dataPath = await electron.evaluate(({ app }) => app.getPath('userData'));
  assert.equal(dataPath.replace(/^\/private/, ''), userData.replace(/^\/private/, ''));
  await settings.getByRole('button', { name: '播放鸟鸣' }).waitFor();
  await settings.getByLabel('语言').selectOption('en');
  await settings.getByRole('heading', { name: 'Birdscape', exact: true }).waitFor();
  await settings.waitForFunction(() => document.title === 'Birdscape');
  await settings.reload();
  await settings.getByLabel('Language').selectOption('zh');
  await settings.getByRole('heading', { name: '鸟境 · Birdscape', exact: true }).waitFor();
  await settings.addInitScript(() => {
    const original = AudioContext.prototype.createAnalyser;
    AudioContext.prototype.createAnalyser = function () {
      const analyser = original.call(this);
      window.testAnalyser = analyser;
      return analyser;
    };
  });
  await electron.evaluate(({ session }) => session.defaultSession.enableNetworkEmulation({ offline: true }));
  await settings.reload();
  await settings.getByRole('button', { name: '播放鸟鸣' }).click();
  await settings.waitForFunction(() => {
    if (!window.testAnalyser) return false;
    const values = new Float32Array(window.testAnalyser.fftSize);
    window.testAnalyser.getFloatTimeDomainData(values);
    return values.every(Number.isFinite) && values.some((value) => Math.abs(value) > 0.0001);
  });
  await settings.getByRole('button', { name: '停止试听' }).click();
  const idle = settings.getByRole('spinbutton', { name: '空闲时间（分钟）' });
  await idle.fill('1');
  await idle.press('Tab');
  const config = JSON.parse(await readFile(join(userData, 'settings.json'), 'utf8'));
  assert.equal(config.idleMinutes, 1);
  await electron.close();

  electron = await launch();
  traceProcess(electron);
  const restored = await electron.firstWindow();
  await restored.waitForFunction(() => document.querySelector('input[type=number]')?.value === '1');
  const preview = async (window) => {
    const arrival = electron.waitForEvent('window');
    await window.getByRole('button', { name: '预览屏保' }).click();
    const saver = await arrival;
    await saver.waitForURL('**/?saver');
    await saver.waitForFunction(() => document.querySelector('main')?.classList.contains('saver'));
    const isFullscreen = () => electron.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().some((w) => w.isFullScreen()));
    const deadline = Date.now() + 5000;
    while (!await isFullscreen() && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    assert.equal(await isFullscreen(), true);
    return saver;
  };
  if (evidence) {
    await mkdir(evidence, { recursive: true });
    await restored.screenshot({ path: join(evidence, 'settings.png') });
  }
  const saver = await preview(restored);
  await saver.waitForFunction(() => document.querySelector('.birds')?.textContent?.trim());
  if (evidence) await saver.screenshot({ path: join(evidence, 'saver.png') });
  const metrics = [];
  const duration = Number(process.env.BIRDSCAPE_SAMPLE_MS ?? 10_000);
  const deadline = Date.now() + duration;
  do {
    await saver.waitForTimeout(1000);
    metrics.push(await electron.evaluate(({ app }) => app.getAppMetrics().map((m) => ({
      type: m.type, cpu: m.cpu.percentCPUUsage, workingSetKiB: m.memory.workingSetSize
    }))));
  } while (Date.now() < deadline);
  assert.equal(saver.isClosed(), false);
  const keyboardExit = async () => {
    await electron.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows().find((item) => item.isFullScreen());
      window.focus();
      window.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    });
  };
  const closed = saver.waitForEvent('close', { timeout: 5000 });
  await keyboardExit();
  await closed;
  const reopenSettings = async () => {
    // macOS animates the Space transition after destroying a fullscreen window.
    await new Promise((resolve) => setTimeout(resolve, 800));
    const next = electron.waitForEvent('window');
    await electron.evaluate(({ app }) => app.emit('activate'));
    return next;
  };
  const clickSaver = await preview(await reopenSettings());
  const clicked = clickSaver.waitForEvent('close');
  await clickSaver.mouse.click(40, 40);
  await clicked;
  const powerCases = [['lock-screen', 'unlock-screen'], ['suspend', 'resume']];
  for (const [suspend, resume] of powerCases) {
    const active = await preview(await reopenSettings());
    const ended = active.waitForEvent('close');
    await electron.evaluate(({ powerMonitor }, event) => powerMonitor.emit(event), suspend);
    await ended;
    await electron.evaluate(({ powerMonitor }, event) => powerMonitor.emit(event), resume);
  }
  let systemIdleSeconds;
  if (process.env.BIRDSCAPE_VERIFY_IDLE === '1') {
    const automatic = await electron.waitForEvent('window', { timeout: 80_000 });
    await automatic.waitForURL('**/?saver');
    systemIdleSeconds = await electron.evaluate(({ powerMonitor }) => powerMonitor.getSystemIdleTime());
    assert.ok(systemIdleSeconds >= 60);
    const ended = automatic.waitForEvent('close');
    await keyboardExit();
    await ended;
  }
  console.log(JSON.stringify({ electron: await electron.evaluate(() => process.versions.electron), duration, metrics, systemIdleSeconds, networkEmulatedOffline: true, keyboardExit: true, clickExit: true, simulatedPowerEvents: powerCases }, null, 2));
} finally {
  if (electron) await electron.close().catch(() => {});
  await rm(userData, { recursive: true, force: true });
}
