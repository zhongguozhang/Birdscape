import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron } from 'playwright';

const evidence = resolve(process.env.BIRDSCAPE_EVIDENCE ?? 'artifacts/hotfix');
const executablePath = resolve('node_modules/electron/dist/Electron.app/Contents/MacOS/Electron');
const existing = join(homedir(), 'Library/Application Support/birdscape/settings.json');
const original = await readFile(existing).catch((error) => {
  if (error.code !== 'ENOENT') throw error;
  return null;
});
const legacy = original ?? Buffer.from(JSON.stringify({ idleMinutes: 5, volume: 0.33, maxVoices: 3 }));
await mkdir(evidence, { recursive: true });

async function waitEnabled(control) {
  await control.waitFor();
  const deadline = Date.now() + 5000;
  while (!await control.isEnabled() && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.equal(await control.isEnabled(), true);
}

async function launchFixture(data, verify) {
  const profile = await mkdtemp(join(tmpdir(), 'birdscape-startup-'));
  if (data) await writeFile(join(profile, 'settings.json'), data);
  const app = await _electron.launch({ executablePath, args: ['.', '--user-data-dir=' + profile], env: { ...process.env, BIRDSCAPE_TRACE: '1' } });
  const errors = [];
  const dialogs = [];
  let mainLog = '';
  app.process().stdout.on('data', (chunk) => {
    mainLog += chunk.toString();
    process.stdout.write(chunk);
  });
  app.process().stderr.on('data', (chunk) => {
    const message = chunk.toString();
    if (/preload-error|render-process-gone|did-fail-load|readiness timed out|\] renderer:/.test(message)) errors.push(message);
    if (!message.includes('Debugger')) process.stderr.write(message);
  });
  app.on('window', (page) => {
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('dialog', (dialog) => { dialogs.push(dialog.message()); void dialog.dismiss(); });
  });
  try {
    const page = await app.firstWindow();
    const preview = page.getByRole('button', { name: /^(预览屏保|Preview screensaver)$/ });
    await waitEnabled(preview);
    await page.waitForFunction(() => document.querySelector('main section h1')?.textContent?.includes('Birdscape'));
    const window = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((win) => ({
      visible: win.isVisible(), full: win.isFullScreen(), url: win.webContents.getURL()
    })));
    assert.deepEqual(window, [{ visible: true, full: false, url: 'birdscape://local/' }]);
    await verify(app, page, profile, preview, () => mainLog);
    assert.deepEqual(errors, []);
    assert.deepEqual(dialogs, []);
  } finally {
    await app.close();
    await rm(profile, { recursive: true, force: true });
  }
}

if (process.env.BIRDSCAPE_IDLE_ONLY !== '1') {
  for (const [index, data] of [null, legacy, legacy, null, legacy].entries()) {
    await launchFixture(data, async (_app, page) => {
      const value = await page.getByRole('spinbutton', { name: /空闲时间|Idle time/ }).inputValue();
      if (data) {
        assert.equal(Number(value), JSON.parse(data).idleMinutes);
        assert.equal(Number(await page.locator('input[type=range][max="1"][step="0.01"]').inputValue()), JSON.parse(data).volume);
      }
      if (index === 0) await page.screenshot({ path: join(evidence, 'after-settings.png') });
      console.log(`Cold launch ${index + 1}: ${data ? 'existing settings copy' : 'new profile'} rendered, ${await page.title()}`);
    });
  }

  await launchFixture(JSON.stringify({ language: 'zh', auto: false, volume: 0.25, museum: false }), async (app, page, profile, preview) => {
    await page.getByLabel('语言').selectOption('en');
    await page.getByRole('heading', { name: 'Birdscape', exact: true }).waitFor();
    await page.addInitScript(() => {
      const original = AudioContext.prototype.createAnalyser;
      AudioContext.prototype.createAnalyser = function () {
        const analyser = original.call(this);
        window.audit = { analyser, audio: this };
        return analyser;
      };
    });
    await page.reload();
    await waitEnabled(preview);
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    await page.getByLabel('Audition bird').selectOption('turdus_merula');
    await page.getByLabel('Listening comparison').selectOption('solo');
    for (const level of ['standard', 'enhanced', 'high']) {
      await page.getByLabel('Loudness').selectOption(level);
      await page.getByRole('button', { name: 'Play birdsong' }).click();
      await page.waitForFunction(() => {
        if (!window.audit || window.audit.audio.state !== 'running') return false;
        const frame = new Float32Array(window.audit.analyser.fftSize);
        window.audit.analyser.getFloatTimeDomainData(frame);
        return frame.every(Number.isFinite) && frame.some((value) => Math.abs(value) > 0.0001);
      });
      const state = JSON.parse(await readFile(join(profile, 'settings.json')));
      assert.equal(state.loudness, level);
      assert.equal(state.soloBird, 'turdus_merula');
      assert.equal(state.language, 'en');
      if (level === 'high') {
        await page.getByText('Common Blackbird · 欧乌鸫', { exact: true }).first().waitFor({ state: 'attached' });
        await page.screenshot({ path: join(evidence, 'after-playback.png'), fullPage: true });
        const end = Date.now() + 16_000;
        await page.waitForFunction(() => window.audit.audio.currentTime >= 15, undefined, { timeout: 19000 });
        await page.waitForFunction(() => {
          const frame = new Float32Array(window.audit.analyser.fftSize);
          window.audit.analyser.getFloatTimeDomainData(frame);
          return frame.some((value) => Math.abs(value) > 0.0001);
        }, undefined, { timeout: 20000 });
        assert.ok(Date.now() >= end - 2500);
      }
      await page.getByRole('button', { name: 'Stop audition' }).click();
      await page.waitForFunction(() => window.audit.audio.state === 'closed');
      console.log('Electron audio:', level, 'nonzero and stopped');
    }
    await page.getByLabel('Language').selectOption('zh');
    await page.getByRole('heading', { name: '鸟境 · Birdscape', exact: true }).waitFor();

    const isFull = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((win) => win.isFullScreen()));
    async function waitFull() {
      const timeout = Date.now() + 8000;
      while (!await isFull() && Date.now() < timeout) await new Promise((resolve) => setTimeout(resolve, 80));
      assert.equal(await isFull(), true);
    }
    let current = page;
    for (const input of ['keyboard', 'click']) {
      const arrival = app.waitForEvent('window');
      await current.getByRole('button', { name: '预览屏保' }).click();
      const saver = await arrival;
      await saver.locator('main.saver canvas').waitFor();
      await waitFull();
      await saver.waitForFunction(() => document.querySelector('time')?.textContent?.trim());
      if (input === 'keyboard') await saver.screenshot({ path: join(evidence, 'after-fullscreen.png') });
      const closed = saver.waitForEvent('close', { timeout: 6000 });
      if (input === 'keyboard') {
        await app.evaluate(({ BrowserWindow }) => {
          const win = BrowserWindow.getAllWindows().find((item) => item.isFullScreen());
          win.focus();
          win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
        });
      } else await saver.mouse.click(30, 30);
      await closed;
      const returned = app.waitForEvent('window');
      await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items[0].submenu.items[0].click());
      current = await returned;
      await current.getByRole('heading', { name: '鸟境 · Birdscape', exact: true }).waitFor();
      await waitEnabled(current.getByRole('button', { name: '预览屏保' }));
      console.log('Fullscreen exit and settings reopen:', input);
    }
  });

} // Cold launches and interactive checks

await launchFixture(JSON.stringify({ language: 'zh', auto: false, idleMinutes: 1, muted: true, museum: false }), async (app, page, profile, _preview, log) => {
  const auto = page.getByRole('checkbox', { name: '空闲自动启动' });
  assert.equal(await auto.isChecked(), false);
  await page.getByRole('button', { name: '设为屏保', exact: true }).click();
  const notice = page.getByRole('status').filter({ hasText: '电脑空闲 1 分钟后自动启动' });
  await notice.waitFor();
  assert.equal(await auto.isChecked(), true);
  const saved = JSON.parse(await readFile(join(profile, 'settings.json'), 'utf8'));
  assert.equal(saved.auto, true);
  assert.equal(saved.idleMinutes, 1);
  assert.equal(saved.museum, false);
  assert.equal(saved.muted, true);
  await page.getByRole('button', { name: '取消屏保', exact: true }).click();
  await page.getByRole('status').filter({ hasText: '空闲自动启动已关闭' }).waitFor();
  assert.equal(await auto.isChecked(), false);
  assert.equal(JSON.parse(await readFile(join(profile, 'settings.json'), 'utf8')).auto, false);
  await page.getByRole('button', { name: '设为屏保', exact: true }).click();
  await notice.waitFor();
  await page.locator('.lead').screenshot({ path: join(evidence, 'set-screensaver.png') });
  const closed = page.waitForEvent('close');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await closed;
  console.log('Set as screensaver saved the idle policy. Settings closed, app still running.');
  const status = () => app.evaluate(({ powerMonitor }) => ({
    seconds: powerMonitor.getSystemIdleTime(), state: powerMonitor.getSystemIdleState(60)
  }));
  const monitor = setInterval(() => void status().then((sample) => console.log('Native idle sample:', sample)).catch(console.error), 10_000);
  try {
    console.log('Native idle initial:', await status());
    const saver = await app.waitForEvent('window', { timeout: 160_000 });
    await saver.locator('main.saver canvas').waitFor();
    const shown = Date.now() + 8000;
    while (!log().includes('[saver] first paint and renderer ready') && Date.now() < shown) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const trigger = log().match(/\[idle\] native threshold met: (\d+) seconds/);
    assert.ok(trigger && Number(trigger[1]) >= 60, 'Expected a native idle trigger before displaying the saver');
    console.log('Real idle auto-start:', trigger[1], 'seconds of macOS idle at eligibility check');
  } finally {
    clearInterval(monitor);
  }
});
if (original) {
  assert.deepEqual(await readFile(existing), original);
  console.log('Original settings bytes unchanged.');
}
