const { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, powerMonitor, protocol, screen, session, shell, systemPreferences, Tray } = require('electron');
const { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

if (process.platform === 'win32') app.setAppUserModelId('org.birdscape.desktop');

const words = require('../data/i18n.json');
const forestDefaults = require('../data/forest-defaults.json');
const museumDefaults = require('../data/museum-defaults.json');
const { birds, exhibits, personalMuseum, recordings } = require('../data/catalog.generated.json');
const personalMetadata = path.join(__dirname, '../data/personal-app.json');
const personal = app.isPackaged && personalMuseum && existsSync(personalMetadata);
const personalMac = personal && process.platform === 'darwin';
const packagedMac = app.isPackaged && process.platform === 'darwin';
if (personalMac) {
  app.setName('Birdscape');
  if (!app.commandLine.hasSwitch('user-data-dir')) {
    const directory = path.join(app.getPath('appData'), 'Birdscape Personal');
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    app.setPath('userData', directory);
  }
}
const exhibitIds = new Set(exhibits.map((item) => item.id));
const birdIds = new Set(birds.map((bird) => bird.id));
const origin = 'birdscape://local';
const build = path.resolve(__dirname, '../build');
const defaults = { ...museumDefaults, ...forestDefaults, idleMinutes: 5, volume: 0.18, muted: false, density: 1, maxVoices: 2, clock: true, auto: true, language: "system", mode: "forest", minutes: 0, interval: 1, loudness: "enhanced", birdIds: [], soloBird: "parus_minor", saverDisplays: 'primary' };
let settings = { ...defaults };
let settingsPath;
let settingsWindow;
let saver;
const mirrors = new Set();
let currentExhibit;
let lastMuseumExhibit;
let tray;
let locked = false;
let sleeping = false;
let displaysAsleep = false;
let stopping = false;
let quitting = false;
let openSettingsAfterSaver = false;
let menuOnly = false;
let armedAt = Date.now();
let inputTimer;
let idleTimer;
let saverArmed = false;
const displaySubscriptions = [];
const windowReadiness = new WeakMap();
const trace = (...details) => { if (process.env.BIRDSCAPE_TRACE === "1") console.info(...details); };

protocol.registerSchemesAsPrivileged([{
  scheme: 'birdscape',
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
}]);

function normalize(values) {
  const number = (key, min, max) => {
    const value = values?.[key];
    return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : defaults[key];
  };
  const boolean = (key) => typeof values?.[key] === 'boolean' ? values[key] : defaults[key];
  const validBird = (id) => birdIds.has(id);
  return {
    idleMinutes: number('idleMinutes', 1, 120),
    volume: number('volume', 0, 1),
    muted: boolean('muted'),
    density: number('density', 0.25, 2.5),
    maxVoices: Math.round(number('maxVoices', 1, 4)),
    clock: boolean('clock'),
    auto: boolean('auto'),
    saverDisplays: values?.saverDisplays === 'all' ? 'all' : 'primary',
    language: ['system', 'zh', 'en'].includes(values?.language) ? values.language : defaults.language,
    mode: ['single', 'forest', 'dawn', 'quiet'].includes(values?.mode) ? values.mode : defaults.mode,
    minutes: [0, 15, 30, 60].includes(values?.minutes) ? values.minutes : defaults.minutes,
    interval: number('interval', 0.5, 3),
    loudness: ['standard', 'enhanced', 'high'].includes(values?.loudness) ? values.loudness : defaults.loudness,
    soloBird: validBird(values?.soloBird) ? values.soloBird : defaults.soloBird,
    birdIds: Array.isArray(values?.birdIds) ? [...new Set(values.birdIds.filter(validBird))] : [],
    museum: boolean('museum'),
    museumCollection: personalMuseum && ['personal', 'all'].includes(values?.museumCollection) ? values.museumCollection : 'distribution',
    museumDuration: [30, 60, 120, 300, 600].includes(values?.museumDuration) ? values.museumDuration : defaults.museumDuration,
    museumOrder: ['sequence', 'random', 'favorites', 'fixed'].includes(values?.museumOrder) ? values.museumOrder : defaults.museumOrder,
    museumLanguage: ['zh', 'en', 'both'].includes(values?.museumLanguage) ? values.museumLanguage : defaults.museumLanguage,
    museumLayout: ['auto', 'center', 'wide'].includes(values?.museumLayout) ? values.museumLayout : defaults.museumLayout,
    museumBird: exhibitIds.has(values?.museumBird) ? values.museumBird : defaults.museumBird,
    museumFavorites: Array.isArray(values?.museumFavorites) ? [...new Set(values.museumFavorites.filter((id) => exhibitIds.has(id)))] : [],
    museumInfo: boolean('museumInfo'),
    museumWave: boolean('museumWave'),
    museumBrightness: number('museumBrightness', 0.25, 1),
    forestScene: ['dawn', 'afternoon', 'valley', 'night', 'solo'].includes(values?.forestScene) ? values.forestScene : defaults.forestScene,
    forestVoice: Object.keys(recordings ?? {}).length && ['physical', 'sample', 'mixed'].includes(values?.forestVoice) ? values.forestVoice : defaults.forestVoice,
    forestActivity: ['hushed', 'natural', 'lively'].includes(values?.forestActivity) ? values.forestActivity : defaults.forestActivity,
    forestHero: number('forestHero', 0, 1),
    forestBackground: number('forestBackground', 0, 1),
    forestDepth: number('forestDepth', 0, 1),
    forestVoices: Math.round(number('forestVoices', 4, 6))
  };
}

function createWindow(options) {
  const window = new BrowserWindow({
    show: false, backgroundColor: '#0d1a18', ...options,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true,
      autoplayPolicy: 'no-user-gesture-required'
    }
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  return window;
}

function systemLanguage() {
  try { return app.getPreferredSystemLanguages()[0] ?? app.getLocale(); }
  catch (error) { console.error('System language:', error); return app.getLocale(); }
}

function labels() {
  const language = settings.language === 'system' ? systemLanguage() : settings.language;
  return words[language?.toLowerCase().startsWith('zh') ? 'zh' : 'en'];
}

async function showAbout() {
  const text = labels();
  const result = await dialog.showMessageBox({ type: 'info', title: text.about, message: `${text.title} ${app.getVersion()}`,
    detail: text.aboutCredits, buttons: [text.aboutClose, text.aboutResources], defaultId: 0, cancelId: 0 });
  if (result.response === 1) {
    shell.showItemInFolder(path.join(app.getAppPath(), personal ? 'licenses' : 'THIRD_PARTY_LICENSES.md'));
  }
}

function updateMenu() {
  const text = labels();
  settingsWindow?.setTitle(text.title);
  tray.setToolTip(text.title);
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(Menu.buildFromTemplate([{
      label: text.title,
      submenu: [{ label: text.settings, click: showSettings }, { label: text.about, click: showAbout },
        { type: 'separator' }, { label: text.quit, role: 'quit' }]
    }]));
  }
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: text.preview, click: () => showSaver() },
    { label: text.previewLiving, click: () => showSaver(true) },
    { label: text.settings, click: showSettings },
    { label: text.about, click: showAbout },
    { type: 'separator' },
    { label: text.quit, role: 'quit' }
  ]));
}

function loadWindow(window, kind, show, in3D = false) {
  const mode = kind === 'mirror' ? '/?saver&mirror' : kind === 'saver' ? '/?saver' : '/';
  const url = origin + mode + (in3D ? '&living' : '') + (kind === 'saver' && process.argv.includes('--birdscape-metrics') ? '&metrics' : '');
  const contents = window.webContents;
  let painted = false;
  let hydrated = false;
  let shown = false;
  const deadline = setTimeout(() => fail('renderer readiness timed out'), 12_000);
  function fail(reason) {
    if (window.isDestroyed()) return;
    console.error(`[${kind}] ${url}: ${reason}`);
    if (kind !== 'mirror') saverArmed = false;
    if (!contents.isDestroyed()) contents.setAudioMuted(true);
    window.destroy();
    if (kind !== 'mirror' && !sessionBlocked()) dialog.showErrorBox(labels().title, labels().startupError);
  }
  function showWhenReady() {
    if (shown || !painted || !hydrated || window.isDestroyed()) return;
    shown = true;
    clearTimeout(deadline);
    trace(`[${kind}] first paint and renderer ready`);
    show();
  }
  windowReadiness.set(window, (reportedKind) => {
    if (reportedKind !== kind) return;
    hydrated = true;
    showWhenReady();
  });
  window.once('closed', () => {
    clearTimeout(deadline);
    windowReadiness.delete(window);
  });
  window.once('ready-to-show', () => { painted = true; showWhenReady(); });
  window.on('unresponsive', () => fail('renderer unresponsive'));
  contents.on('did-fail-load', (_event, code, message, target, mainFrame) => {
    if (mainFrame && code !== -3) fail(`did-fail-load ${code} ${message} ${target}`);
  });
  contents.on('render-process-gone', (_event, details) => fail(`render-process-gone ${details.reason} (${details.exitCode})`));
  contents.on('preload-error', (_event, file, error) => fail(`preload-error ${file}: ${error.message}`));
  contents.on('console-message', ({ level, message, lineNumber, sourceId }) => {
    if (level === 'error') console.error(`[${kind}] renderer: ${message} (${sourceId}:${lineNumber})`);
  });
  window.loadURL(url).catch((error) => {
    if (error.code !== 'ERR_ABORTED') fail(error.message);
  });
}

function showSettings() {
  if (sessionBlocked()) return;
  if (saver) {
    openSettingsAfterSaver = true;
    stopSaver();
    return;
  }
  if (menuOnly) {
    menuOnly = false;
    void app.dock?.show().catch(console.warn);
  }
  if (settingsWindow) {
    if (settingsWindow.isMinimized()) settingsWindow.restore();
    settingsWindow.focus();
    return;
  }
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const window = createWindow({
    width: Math.min(820, display.workAreaSize.width),
    height: Math.min(760, display.workAreaSize.height), title: labels().title
  });
  settingsWindow = window;
  window.on('closed', () => { settingsWindow = undefined; });
  saverArmed = false;
  loadWindow(window, 'settings', () => {
    window.show();
    saverArmed = true;
    armedAt = Date.now();
  });
}

function sessionBlocked() {
  return quitting || locked || sleeping || displaysAsleep || powerMonitor.getSystemIdleState(60) === 'locked';
}

function destroyMirrors() {
  for (const window of mirrors) window.destroy();
  mirrors.clear();
}

function stopSaver(immediate = false) {
  if (!saver) return;
  const window = saver;
  if (immediate) {
    destroyMirrors();
    window.webContents.setAudioMuted(true);
    if (process.platform === 'darwin' && window.isSimpleFullScreen()) window.setSimpleFullScreen(false);
    window.destroy();
    return;
  }
  if (stopping) return;
  stopping = true;
  window.webContents.send('saver:stop');
  const timeout = setTimeout(() => finishSaver(window), 300);
  window.once('closed', () => clearTimeout(timeout));
}

function finishSaver(window) {
  if (window.isDestroyed() || window.exitingFullscreen) return;
  destroyMirrors();
  window.webContents.setAudioMuted(true);
  if (process.platform === 'darwin' && window.isSimpleFullScreen()) {
    window.setSimpleFullScreen(false);
    window.destroy();
    return;
  }
  if (!window.isFullScreen()) { window.destroy(); return; }
  window.exitingFullscreen = true;
  const close = () => { if (!window.isDestroyed()) window.destroy(); };
  const fallback = setTimeout(close, 1500);
  window.once('leave-full-screen', close);
  window.once('closed', () => clearTimeout(fallback));
  window.setFullScreen(false);
}

function watchSaverInput(window) {
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    event.preventDefault();
    trace('Saver keyboard input', input.key);
    stopSaver();
  });
}

function coveringWindow(display) {
  const window = createWindow({ ...display.bounds, frame: false, skipTaskbar: true,
    enableLargerThanScreen: true, fullscreenable: false, resizable: false, movable: false });
  window.setAlwaysOnTop(true, 'screen-saver');
  return window;
}

function showSaver(in3D = false) {
  if (!saverArmed || saver || sessionBlocked()) return;
  const display = screen.getPrimaryDisplay();
  const otherDisplays = (settings.museum || in3D) && settings.saverDisplays === 'all' ?
    screen.getAllDisplays().filter((item) => item.id !== display.id) : [];
  settingsWindow?.destroy();
  currentExhibit = undefined;
  const window = otherDisplays.length > 0 ? coveringWindow(display) :
    createWindow({ ...display.bounds, frame: false, skipTaskbar: true });
  saver = window;
  window.on('closed', () => {
    destroyMirrors();
    saver = undefined;
    stopping = false;
    clearInterval(inputTimer);
    inputTimer = undefined;
    armedAt = Date.now();
    if (openSettingsAfterSaver) {
      openSettingsAfterSaver = false;
      showSettings();
    }
  });
  watchSaverInput(window);
  loadWindow(window, 'saver', () => {
    const watchPointer = () => {
      if (inputTimer) return;
      const initial = screen.getCursorScreenPoint();
      inputTimer = setInterval(() => {
        const cursor = screen.getCursorScreenPoint();
        if (cursor.x !== initial.x || cursor.y !== initial.y) {
          trace('Saver pointer moved', initial, cursor);
          stopSaver();
        }
      }, 100);
    };
    if (otherDisplays.length) {
      for (const screen of otherDisplays) {
        const mirror = coveringWindow(screen);
        mirrors.add(mirror);
        mirror.once('closed', () => mirrors.delete(mirror));
        watchSaverInput(mirror);
        loadWindow(mirror, 'mirror', () => { if (!stopping) mirror.showInactive(); }, in3D);
      }
      window.show();
      watchPointer();
      return;
    }
    const fallback = process.platform === 'darwin' ? setTimeout(() => {
      if (window.isDestroyed() || stopping || window.isFullScreen()) return;
      // Some macOS sessions decline the Spaces transition for a newly opened saver.
      window.setFullScreen(false);
      window.setSimpleFullScreen(true);
      if (window.isSimpleFullScreen()) watchPointer();
    }, 1800) : undefined;
    window.once('closed', () => clearTimeout(fallback));
    window.once('enter-full-screen', () => { clearTimeout(fallback); watchPointer(); });
    window.show();
    window.setFullScreen(true);
  }, in3D);
}

function stopForPower() {
  trace("Saver power or quit event");
  openSettingsAfterSaver = false;
  stopSaver(true);
  if (settingsWindow) settingsWindow.destroy();
}

function trusted(event, window) {
  return window && event.sender === window.webContents &&
    event.senderFrame === event.sender.mainFrame &&
    event.senderFrame?.url.startsWith(origin + '/');
}

function mirrorSender(event) {
  return [...mirrors].find((window) => trusted(event, window));
}

function loginState() {
  if (!packagedMac) return 'unavailable';
  const { status, openAtLogin } = app.getLoginItemSettings();
  return status === 'requires-approval' ? 'approval' : openAtLogin ? 'on' : 'off';
}

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(() => {
  if (!existsSync(path.join(build, 'index.html'))) throw new Error('Run pnpm build before launching Birdscape.');
  settingsPath = path.join(app.getPath('userData'), 'settings.json');
  if (existsSync(settingsPath)) {
    try { settings = normalize(JSON.parse(readFileSync(settingsPath, 'utf8'))); }
    catch (error) { console.error('Settings could not be read:', error); }
  } else if (personalMac) {
    try {
      const { scope, settings: seed } = JSON.parse(readFileSync(personalMetadata, 'utf8'));
      if (scope !== 'personal-local-only') throw new Error('Invalid personal settings scope');
      settings = normalize({ ...defaults, museumCollection: 'all', forestVoice: 'mixed', museumDuration: 60, ...seed });
      persistSettings(settings);
    } catch (error) { console.error('Could not initialize personal settings:', error); }
  }
  function localAsset(request) {
    const url = new URL(request.url);
    if (url.host !== 'local' || request.method !== 'GET') return new Response(null, { status: 404 });
    const pathname = decodeURIComponent(url.pathname);
    const file = path.resolve(build, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(build + path.sep)) return new Response(null, { status: 403 });
    return net.fetch(pathToFileURL(file).href);
  }
  protocol.handle('birdscape', localAsset);
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (_details, callback) => callback({ cancel: true }));

  ipcMain.handle('settings:language', (event) => {
    if (!trusted(event, settingsWindow) && !trusted(event, saver) && !mirrorSender(event)) throw new Error('Untrusted language request');
    return systemLanguage();
  });
  ipcMain.on('window:ready', (event, kind) => {
    const window = kind === 'settings' ? settingsWindow : kind === 'saver' ? saver : kind === 'mirror' ? mirrorSender(event) : undefined;
    if (trusted(event, window)) windowReadiness.get(window)?.(kind);
  });
  ipcMain.handle('settings:load', (event) => {
    if (!trusted(event, settingsWindow) && !trusted(event, saver) && !mirrorSender(event)) throw new Error('Untrusted settings request');
    return settings;
  });
  ipcMain.handle('settings:save', (event, values) => {
    if (!trusted(event, settingsWindow)) throw new Error('Untrusted settings change');
    const next = normalize(values);
    persistSettings(next);
    const languageChanged = next.language !== settings.language;
    settings = next;
    if (languageChanged) updateMenu();
    armedAt = Date.now();
    return settings;
  });
  ipcMain.handle('login:state', (event) => {
    return trusted(event, settingsWindow) ? loginState() : 'unavailable';
  });
  ipcMain.handle('login:set', (event, open) => {
    if (!packagedMac || !trusted(event, settingsWindow) || typeof open !== 'boolean') throw new Error('Untrusted login item change');
    app.setLoginItemSettings({ openAtLogin: open });
    return loginState();
  });
  ipcMain.handle('saver:preview', (event, in3D) => {
    if (!trusted(event, settingsWindow)) throw new Error('Untrusted preview request');
    trace('[saver] manual preview requested');
    setImmediate(() => showSaver(in3D === true));
  });
  ipcMain.handle('museum:last-exhibit', (event) => {
    if (!trusted(event, saver)) throw new Error('Untrusted museum history request');
    return lastMuseumExhibit;
  });
  ipcMain.on('museum:shown', (event, id) => {
    if (!trusted(event, saver) || !exhibitIds.has(id)) return;
    lastMuseumExhibit = currentExhibit = id;
    for (const mirror of mirrors) mirror.webContents.send('museum:mirror', id);
  });
  ipcMain.handle('museum:mirror-current', (event) => {
    if (!mirrorSender(event)) throw new Error('Untrusted mirror request');
    return currentExhibit;
  });
  ipcMain.on('saver:dismiss', (event) => {
    if (trusted(event, saver)) {
      if (stopping) finishSaver(saver);
      else { trace("Saver pointer event"); stopSaver(); }
    } else if (mirrorSender(event)) stopSaver();
  });

  const icon = nativeImage.createFromPath(path.join(__dirname, process.platform === 'darwin' ? 'trayTemplate.png' : 'tray.png'));
  tray = new Tray(icon);
  if (process.platform === 'win32') {
    Menu.setApplicationMenu(null);
    tray.on('double-click', showSettings);
  }
  updateMenu();
  powerMonitor.on('lock-screen', () => { locked = true; stopForPower(); });
  powerMonitor.on('unlock-screen', () => { locked = false; armedAt = Date.now(); });
  powerMonitor.on('suspend', () => { sleeping = true; stopForPower(); });
  powerMonitor.on('resume', () => { sleeping = false; armedAt = Date.now(); });
  if (process.platform === 'darwin') {
    displaySubscriptions.push(systemPreferences.subscribeWorkspaceNotification('NSWorkspaceScreensDidSleepNotification', () => {
      displaysAsleep = true;
      trace('[power] displays asleep');
      stopForPower();
    }), systemPreferences.subscribeWorkspaceNotification('NSWorkspaceScreensDidWakeNotification', () => {
      displaysAsleep = false;
      armedAt = Date.now();
      trace('[power] displays awake');
    }));
  }
  const displaysChanged = () => { if (saver) stopSaver(); };
  screen.on('display-added', displaysChanged);
  screen.on('display-removed', displaysChanged);
  screen.on('display-metrics-changed', (_event, _display, changes) => {
    if (changes.some((change) => ['bounds', 'scaleFactor', 'rotation'].includes(change))) displaysChanged();
  });
  idleTimer = setInterval(() => {
    if (sessionBlocked()) { if (saver || settingsWindow) stopForPower(); return; }
    const threshold = settings.idleMinutes * 60;
    if (!saverArmed || !settings.auto || saver || Date.now() - armedAt < threshold * 1000) return;
    const idleSeconds = powerMonitor.getSystemIdleTime();
    if (idleSeconds >= threshold) {
      trace('[idle] native threshold met:', idleSeconds, 'seconds');
      showSaver();
    }
  }, 1000);
  menuOnly = packagedMac && (app.commandLine.hasSwitch('menu-only') || app.getLoginItemSettings().wasOpenedAtLogin);
  app.on('activate', () => { if (!menuOnly && !saver) showSettings(); });
  app.on('second-instance', showSettings);
  if (menuOnly) {
    app.dock?.hide();
    saverArmed = true;
    armedAt = Date.now();
  } else showSettings();
}).catch((error) => { console.error(error); app.exit(1); });

function persistSettings(value) {
  writeFileSync(settingsPath + '.tmp', JSON.stringify(value, null, 2), { mode: 0o600 });
  renameSync(settingsPath + '.tmp', settingsPath);
}

app.on('window-all-closed', () => {});
app.on('before-quit', () => {
  quitting = true;
  clearInterval(idleTimer);
  for (const id of displaySubscriptions) systemPreferences.unsubscribeWorkspaceNotification(id);
  stopForPower();
});
