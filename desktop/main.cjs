const { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, powerMonitor, protocol, screen, session, Tray } = require('electron');
const { readFileSync, writeFileSync, renameSync, existsSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

if (process.platform === 'win32') app.setAppUserModelId('org.birdscape.desktop');

const words = require('../data/i18n.json');
const forestDefaults = require('../data/forest-defaults.json');
const museumDefaults = require('../data/museum-defaults.json');
const { birds, exhibits, personalMuseum, recordings } = require('../data/catalog.generated.json');
const exhibitIds = new Set(exhibits.map((item) => item.id));
const birdIds = new Set(birds.map((bird) => bird.id));
const origin = 'birdscape://local';
const build = path.resolve(__dirname, '../build');
const defaults = { ...museumDefaults, ...forestDefaults, idleMinutes: 5, volume: 0.18, muted: false, density: 1, maxVoices: 2, clock: true, auto: true, language: "system", mode: "forest", minutes: 0, interval: 1, loudness: "enhanced", birdIds: [], soloBird: "parus_minor" };
let settings = { ...defaults };
let settingsPath;
let settingsWindow;
let saver;
let lastMuseumExhibit;
let tray;
let locked = false;
let sleeping = false;
let stopping = false;
let armedAt = Date.now();
let inputTimer;
let idleTimer;
let saverArmed = false;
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
    museumBrightness: number('museumBrightness', 0.55, 1),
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

function updateMenu() {
  const text = labels();
  settingsWindow?.setTitle(text.title);
  tray.setToolTip(text.title);
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(Menu.buildFromTemplate([{
      label: text.title,
      submenu: [{ label: text.settings, click: showSettings }, { label: text.quit, role: 'quit' }]
    }]));
  }
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: text.preview, click: showSaver },
    { label: text.settings, click: showSettings },
    { type: 'separator' },
    { label: text.quit, role: 'quit' }
  ]));
}

function loadWindow(window, kind, show) {
  const url = origin + (kind === 'saver' ? '/?saver' : '/');
  const contents = window.webContents;
  let painted = false;
  let hydrated = false;
  let shown = false;
  const deadline = setTimeout(() => fail('renderer readiness timed out'), 12_000);
  function fail(reason) {
    if (window.isDestroyed()) return;
    console.error(`[${kind}] ${url}: ${reason}`);
    saverArmed = false;
    if (!contents.isDestroyed()) contents.setAudioMuted(true);
    window.destroy();
    if (!locked && !sleeping) dialog.showErrorBox(labels().title, labels().startupError);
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

function stopSaver(immediate = false) {
  if (!saver) return;
  const window = saver;
  if (immediate) {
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

function showSaver() {
  if (!saverArmed || saver || locked || sleeping || powerMonitor.getSystemIdleState(60) === 'locked') return;
  const bounds = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).bounds;
  const window = createWindow({ ...bounds, frame: false, skipTaskbar: true });
  saver = window;
  window.on('closed', () => {
    saver = undefined;
    stopping = false;
    clearInterval(inputTimer);
    inputTimer = undefined;
    armedAt = Date.now();
  });
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    event.preventDefault();
    trace("Saver keyboard input", input.key);
    stopSaver();
  });
  loadWindow(window, 'saver', () => {
    settingsWindow?.close();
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
  });
}

function stopForPower() {
  trace("Saver power or quit event");
  stopSaver(true);
  if (settingsWindow) settingsWindow.destroy();
}

function trusted(event, window) {
  return window && event.sender === window.webContents &&
    event.senderFrame === event.sender.mainFrame &&
    event.senderFrame?.url.startsWith(origin + '/');
}

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(() => {
  if (!existsSync(path.join(build, 'index.html'))) throw new Error('Run pnpm build before launching Birdscape.');
  settingsPath = path.join(app.getPath('userData'), 'settings.json');
  if (existsSync(settingsPath)) {
    try { settings = normalize(JSON.parse(readFileSync(settingsPath, 'utf8'))); }
    catch (error) { console.error('Settings could not be read:', error); }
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
    if (!trusted(event, settingsWindow) && !trusted(event, saver)) throw new Error('Untrusted language request');
    return systemLanguage();
  });
  ipcMain.on('window:ready', (event, kind) => {
    const window = kind === 'settings' ? settingsWindow : kind === 'saver' ? saver : undefined;
    if (trusted(event, window)) windowReadiness.get(window)?.(kind);
  });
  ipcMain.handle('settings:load', (event) => {
    if (!trusted(event, settingsWindow) && !trusted(event, saver)) throw new Error('Untrusted settings request');
    return settings;
  });
  ipcMain.handle('settings:save', (event, values) => {
    if (!trusted(event, settingsWindow)) throw new Error('Untrusted settings change');
    const next = normalize(values);
    writeFileSync(settingsPath + '.tmp', JSON.stringify(next, null, 2), { mode: 0o600 });
    renameSync(settingsPath + '.tmp', settingsPath);
    const languageChanged = next.language !== settings.language;
    settings = next;
    if (languageChanged) updateMenu();
    armedAt = Date.now();
    return settings;
  });
  ipcMain.handle('saver:preview', (event) => {
    if (!trusted(event, settingsWindow)) throw new Error('Untrusted preview request');
    trace('[saver] manual preview requested');
    setImmediate(showSaver);
  });
  ipcMain.handle('museum:last-exhibit', (event) => {
    if (!trusted(event, saver)) throw new Error('Untrusted museum history request');
    return lastMuseumExhibit;
  });
  ipcMain.on('museum:shown', (event, id) => {
    if (trusted(event, saver) && exhibitIds.has(id)) lastMuseumExhibit = id;
  });
  ipcMain.on('saver:dismiss', (event) => {
    if (trusted(event, saver)) {
      if (stopping) finishSaver(saver);
      else { trace("Saver pointer event"); stopSaver(); }
    }
  });

  const icon = nativeImage.createFromPath(path.join(__dirname, 'tray.png'));
  if (process.platform === 'darwin') icon.setTemplateImage(true);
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
  idleTimer = setInterval(() => {
    if (powerMonitor.getSystemIdleState(60) === 'locked') { stopForPower(); return; }
    const threshold = settings.idleMinutes * 60;
    if (!saverArmed || !settings.auto || saver || Date.now() - armedAt < threshold * 1000) return;
    const idleSeconds = powerMonitor.getSystemIdleTime();
    if (idleSeconds >= threshold) {
      trace('[idle] native threshold met:', idleSeconds, 'seconds');
      showSaver();
    }
  }, 1000);
  app.on('activate', () => { if (!saver) showSettings(); });
  app.on('second-instance', () => { if (!saver) showSettings(); });
  showSettings();
}).catch((error) => { console.error(error); app.exit(1); });

app.on('window-all-closed', () => {});
app.on('before-quit', () => { clearInterval(idleTimer); stopForPower(); });
