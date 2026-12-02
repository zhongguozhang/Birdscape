import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron } from 'playwright';

const output = resolve(process.env.BIRDSCAPE_DATA_OUTPUT ?? 'artifacts/v042');
const bundle = resolve(process.env.BIRDSCAPE_APP ?? join(output, 'Birdscape.app'));
const appResources = join(bundle, 'Contents', 'Resources', 'app');
const { version } = JSON.parse(await readFile(join(appResources, 'package.json')));
const catalog = JSON.parse(await readFile(join(appResources, 'data/catalog.generated.json')));
const scratch = await mkdtemp(join(tmpdir(), 'birdscape-mac-test-'));
const settingsFile = join(scratch, 'settings.json');
const loginLabel = 'Open Birdscape when I log in to this Mac';
const robin = 'erithacus_rubecula';
const settings = { language: 'en', museumLanguage: 'both', auto: false, museum: true, museumCollection: 'all',
  museumOrder: 'fixed', museumBird: robin, museumDuration: 60, museumFavorites: [robin], forestVoice: 'mixed' };
const errors = [];
let app;

async function launch(switches = []) {
  const instance = await _electron.launch({ executablePath: join(bundle, 'Contents/MacOS/Birdscape'),
    args: ['--user-data-dir=' + scratch, '--birdscape-metrics', ...switches],
    env: { ...process.env, BIRDSCAPE_TRACE: '1' } });
  instance.process().stdout.on('data', (chunk) => process.stderr.write(chunk));
  instance.process().stderr.on('data', (chunk) => process.stderr.write(chunk));
  instance.on('window', (page) => page.on('pageerror', (error) => errors.push(error.message)));
  return instance;
}

async function waitSettings(page, chinese = false) {
  await page.getByRole('heading', { name: chinese ? '鸟境 · Birdscape' : 'Birdscape', exact: true }).waitFor();
  await page.getByLabel(chinese ? '鸟鸣来源' : 'Birdsong source', { exact: true }).waitFor();
}

async function reopen() {
  const opened = app.waitForEvent('window');
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items[0].submenu.items[0].click());
  const page = await opened;
  await waitSettings(page);
  return page;
}

try {
  assert.equal(catalog.birds.length, 41);
  assert.equal(catalog.exhibits.length, 40);
  assert.equal(Object.keys(catalog.recordings).length, 21);
  await writeFile(settingsFile, JSON.stringify(settings));
  for (let boot = 0; boot < 5; boot++) {
    app = await launch();
    const page = await app.firstWindow();
    const chinese = boot === 1;
    await waitSettings(page, chinese);
    assert.deepEqual(await app.evaluate(({ app }) => ({ name: app.getName(), version: app.getVersion(),
      packaged: app.isPackaged, arch: process.arch })), { name: 'Birdscape', version, packaged: true, arch: 'arm64' });
    await app.evaluate(({ app, session }) => {
      app.on('browser-window-created', (_, window) => window.webContents.setAudioMuted(true));
      session.defaultSession.enableNetworkEmulation({ offline: true });
    });
    if (boot === 0) {
      assert.equal(await page.getByLabel(loginLabel).isChecked(), false);
      const result = await page.evaluate(async (plates) => {
        const widths = [];
        for (const file of plates) {
          const image = new Image(); image.src = file;
          await image.decode(); widths.push(image.naturalWidth);
        }
        return widths;
      }, catalog.exhibits.map(({ plate }) => plate.file));
      assert.equal(result.length, 40);
      assert.ok(result.every(Boolean));
      await page.screenshot({ path: join(output, 'settings-en.png') });
      await page.locator('select').filter({ has: page.locator('option[value="system"]') }).selectOption('zh');
      await waitSettings(page, true);
    } else if (chinese) {
      await page.screenshot({ path: join(output, 'settings-zh.png') });
      await page.getByLabel('屏保显示器').selectOption('all');
      await page.locator('select').filter({ has: page.locator('option[value="system"]') }).selectOption('en');
      await waitSettings(page);
    } else {
      assert.equal(await page.getByLabel('Screensaver displays').inputValue(), 'all');
      const stored = JSON.parse(await readFile(settingsFile));
      assert.deepEqual(stored.museumFavorites, [robin]);
      assert.equal(stored.museumDuration, 60);
      assert.equal(stored.forestVoice, 'mixed');
      if (boot === 4) await page.getByLabel('Screensaver displays').selectOption('primary');
    }
    console.log(JSON.stringify({ coldStart: boot + 1, language: chinese ? 'zh' : 'en' }));
    if (boot !== 4) { await app.close(); app = undefined; }
  }

  let page = await app.firstWindow();
  await page.context().addInitScript(() => {
    const close = AudioContext.prototype.close;
    AudioContext.prototype.close = async function (...args) {
      const result = await close.apply(this, args);
      const audio = window.birdscapeMetrics?.()?.audio;
      if (audio) console.info(`Birdscape disposal ${JSON.stringify(audio)}`);
      return result;
    };
  });
  for (let cycle = 0; cycle < 20; cycle++) {
    const opened = app.waitForEvent('window');
    await page.getByRole('button', { name: 'Preview screensaver', exact: true }).click();
    const exhibit = await opened;
    const article = exhibit.locator(`[data-exhibit="${robin}"][data-voice-source="sample"]`);
    await article.waitFor();
    await exhibit.waitForFunction(() => window.birdscapeMetrics?.()?.audio?.state === 'running');
    if (cycle === 0) {
      await article.getByRole('heading', { name: '欧亚鸲', exact: true }).waitFor();
      await article.getByText('European Robin', { exact: true }).waitFor();
      const bounds = await app.evaluate(async ({ BrowserWindow, screen }) => {
        const window = BrowserWindow.getAllWindows().find((item) => item.webContents.getURL().includes('?saver'));
        for (let i = 0; i < 60 && !window.isFullScreen() && !window.isSimpleFullScreen(); i++) {
          await new Promise((done) => setTimeout(done, 100));
        }
        return { window: window.getBounds(), display: screen.getPrimaryDisplay().bounds,
          fullscreen: window.isFullScreen() || window.isSimpleFullScreen(), screens: screen.getAllDisplays().length,
          retina: screen.getPrimaryDisplay().scaleFactor };
      });
      assert.deepEqual(bounds.window, bounds.display);
      assert.ok(bounds.fullscreen);
      console.log(JSON.stringify(bounds));
      await exhibit.screenshot({ path: join(output, 'bilingual-exhibit.png') });
    }
    const disposal = exhibit.waitForEvent('console', (message) => message.text().startsWith('Birdscape disposal '));
    const closed = exhibit.waitForEvent('close');
    await app.evaluate(({ BrowserWindow }, mouse) => {
      const window = BrowserWindow.getAllWindows().find((item) => item.webContents.getURL().includes('?saver'));
      const input = mouse ? { type: 'mouseDown', x: 25, y: 25, button: 'left', clickCount: 1 } :
        { type: 'keyDown', keyCode: 'Escape' };
      window.webContents.sendInputEvent(input);
    }, cycle % 2 === 1);
    const event = await disposal;
    const released = JSON.parse(event.text().slice('Birdscape disposal '.length));
    assert.equal(released.state, 'closed');
    assert.equal(released.nodes + released.voices + released.scheduled + (released.cache?.bytes ?? 0), 0);
    await closed;
    assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 0);
    console.log(JSON.stringify({ cycle: cycle + 1, input: cycle % 2 ? 'injected click' : 'injected Escape', released }));
    if (cycle < 19) page = await reopen();
  }
  assert.deepEqual(errors, []);
  console.log('PASS five cold starts, 40 plates offline, bilingual UI and 20 native window cycles');
} finally {
  await app?.close();
  await rm(scratch, { recursive: true, force: true });
}
