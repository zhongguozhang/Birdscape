import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron } from 'playwright';

const output = resolve(process.env.BIRDSCAPE_DATA_OUTPUT ?? 'artifacts/v042');
const bundle = resolve(process.env.BIRDSCAPE_APP ?? join(output, 'Birdscape.app'));
const mode = process.argv[2];
const profile = await mkdtemp(join(tmpdir(), 'birdscape-lifecycle-'));
const file = join(profile, 'settings.json');
const settings = { language: 'en', museumLanguage: 'both', museum: true, museumCollection: 'all',
  museumOrder: 'favorites', museumFavorites: ['turdus_merula', 'erithacus_rubecula'], museumDuration: 30, forestVoice: 'mixed' };
let app;

async function launch(switches = []) {
  const instance = await _electron.launch({ executablePath: join(bundle, 'Contents/MacOS/Birdscape'),
    args: ['--user-data-dir=' + profile, '--birdscape-metrics', ...switches],
    env: { ...process.env, BIRDSCAPE_TRACE: '1' } });
  instance.process().stderr.on('data', (chunk) => process.stderr.write(chunk));
  instance.process().stdout.on('data', (chunk) => process.stderr.write(chunk));
  await instance.evaluate(({ app }) => {
    app.on('browser-window-created', (_, window) => window.webContents.setAudioMuted(true));
  });
  return instance;
}

async function seededProfile() {
  const snapshot = JSON.parse(await readFile(join(bundle, 'Contents/Resources/app/data/personal-app.json'))).settings;
  app = await launch(['--menu-only']);
  const dock = await app.evaluate(async ({ app, BrowserWindow }) => {
    await app.whenReady();
    return { windows: BrowserWindow.getAllWindows().length, visible: app.dock.isVisible() };
  });
  assert.deepEqual(dock, { windows: 0, visible: false });
  const initial = JSON.parse(await readFile(file));
  for (const key of ['museumFavorites', 'museumDuration', 'museumOrder', 'forestVoice', 'volume']) {
    if (key in snapshot) assert.deepEqual(initial[key], snapshot[key]);
  }
  assert.equal('loginAtLaunch' in initial, false);
  const opened = app.waitForEvent('window');
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu().items[0].submenu.items[0].click());
  const page = await opened;
  await page.locator('h1').waitFor();
  assert.equal(await app.evaluate(({ app }) => app.dock.isVisible()), true);
  console.log(JSON.stringify({ result: 'PASS', seeded: true, menuOnlyWithoutLogin: true, opensDock: true }));
}

async function virtualDisplays() {
  await writeFile(file, JSON.stringify({ ...settings, auto: false, saverDisplays: 'all' }));
  app = await launch();
  const page = await app.firstWindow();
  const actual = await app.evaluate(({ screen }) => {
    const primary = screen.getPrimaryDisplay();
    const second = { ...primary, id: primary.id + 1, bounds: { ...primary.bounds, width: Math.floor(primary.bounds.width / 2) } };
    const count = screen.getAllDisplays().length;
    screen.getAllDisplays = () => [primary, second];
    return count;
  });
  await page.context().addInitScript(() => {
    window.audioContextsCreated = 0;
    window.AudioContext = class extends window.AudioContext {
      constructor(...args) { super(...args); window.audioContextsCreated++; }
    };
  });
  const primary = app.waitForEvent('window', (window) => window.waitForURL((url) => url.search === '?saver&metrics').then(() => true).catch(() => false));
  const second = app.waitForEvent('window', (window) => window.waitForURL((url) => url.search === '?saver&mirror').then(() => true).catch(() => false));
  await page.getByRole('button', { name: 'Preview screensaver' }).click();
  const [audio, mirror] = await Promise.all([primary, second]);
  const exhibit = (window) => window.locator('[data-exhibit]');
  const id = async (window) => {
    await exhibit(window).waitFor();
    return exhibit(window).getAttribute('data-exhibit');
  };
  const first = await id(audio);
  assert.equal(await id(mirror), first);
  await audio.waitForFunction((previous) => document.querySelector('[data-exhibit]')?.dataset.exhibit !== previous, first, { timeout: 45_000 });
  const next = await id(audio);
  await mirror.waitForFunction((current) => document.querySelector('[data-exhibit]')?.dataset.exhibit === current, next);
  assert.notEqual(first, next);
  assert.equal(await audio.evaluate(() => window.audioContextsCreated), 1);
  assert.equal(await mirror.evaluate(() => window.audioContextsCreated), 0);
  const closed = Promise.all([audio.waitForEvent('close'), mirror.waitForEvent('close')]);
  await app.evaluate(({ screen }) => screen.emit('display-removed', {}, { id: -1 }));
  await closed;
  console.log(JSON.stringify({ result: 'PASS', actualDisplays: actual, simulatedDisplays: 2, first, next, sharedAudioContexts: 1,
    closesOnSimulatedDisconnect: true }));
}

async function displayPower() {
  await writeFile(file, JSON.stringify({ ...settings, auto: false }));
  app = await launch();
  const page = await app.firstWindow();
  const opened = app.waitForEvent('window');
  await page.getByRole('button', { name: 'Preview screensaver' }).click();
  const saver = await opened;
  await saver.waitForFunction(() => window.birdscapeMetrics?.()?.audio?.state === 'running');
  const closed = saver.waitForEvent('close');
  const notify = (name) => app.evaluate(({ systemPreferences }, event) => systemPreferences.postWorkspaceNotification(event, {}), name);
  const clickSettings = () => app.evaluate(({ Menu }) => Menu.getApplicationMenu().items[0].submenu.items[0].click());
  await notify('NSWorkspaceScreensDidSleepNotification');
  await closed;
  await clickSettings();
  const count = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
  assert.equal(await count(), 0);
  await notify('NSWorkspaceScreensDidWakeNotification');
  assert.equal(await count(), 0);
  const reopen = app.waitForEvent('window');
  await clickSettings();
  await (await reopen).locator('h1').waitFor();
  console.log(JSON.stringify({ result: 'PASS', simulatedWorkspacePower: true, saverStopped: true,
    startsWhileAsleep: false, playbackAfterWake: false, canReopenSettings: true }));
}

async function realIdle() {
  const minutes = Number(process.argv[3] ?? 5);
  assert.ok([1, 5].includes(minutes));
  await writeFile(file, JSON.stringify({ ...settings, auto: true, idleMinutes: minutes }));
  app = await launch(['--menu-only']);
  const started = Date.now();
  const whileTesting = () => app.evaluate(({ powerMonitor, BrowserWindow }) => ({
    seconds: powerMonitor.getSystemIdleTime(), state: powerMonitor.getSystemIdleState(60), windows: BrowserWindow.getAllWindows().length
  }));
  console.log(JSON.stringify({ phase: 'waiting', minutes, ...(await whileTesting()) }));
  const window = await app.waitForEvent('window', { timeout: (minutes + 4) * 60_000 });
  const atTrigger = await whileTesting();
  assert.ok(atTrigger.seconds >= minutes * 60 && Date.now() - started >= minutes * 60_000 - 3000);
  await window.locator('[data-exhibit]').waitFor();
  const event = window.waitForEvent('close');
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().find((window) => window.webContents.getURL().includes('?saver'))
      ?.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
  });
  await event;
  await new Promise((done) => setTimeout(done, 2000));
  assert.equal((await whileTesting()).windows, 0);
  console.log(JSON.stringify({ result: 'PASS', realOsIdle: true, minutes, atTrigger, dismiss: 'injected Escape', reopenedImmediately: false }));
}

try {
  if (mode === 'seed') await seededProfile();
  else if (mode === 'displays') await virtualDisplays();
  else if (mode === 'display-power') await displayPower();
  else if (mode === 'idle') await realIdle();
  else throw new Error('Select seed, displays, display-power or idle');
} finally {
  await app?.close();
  await rm(profile, { recursive: true, force: true });
}
