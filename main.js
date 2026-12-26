// Haoo 工作台 Electron 主进程
const { app, BrowserWindow, shell, Menu, session, ipcMain, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

// 把 Chromium 日志（debug.log）重定向到用户数据目录，避免在安装目录残留文件导致卸载不干净
try {
  app.setPath('logs', path.join(app.getPath('userData'), 'logs'));
} catch {}

const APP_URL = process.env.HAAO_APP_URL || 'https://hao0.ccwu.cc/app/';
const APP_ORIGIN = (() => {
  try {
    return new URL(APP_URL).origin;
  } catch {
    return 'https://hao0.ccwu.cc';
  }
})();
const ICON = path.join(__dirname, 'build', 'icon.png');
const OFFLINE_PAGE = path.join(__dirname, 'offline.html');
const SETTINGS_PAGE = path.join(__dirname, 'settings.html');

let mainWindow = null;
let settingsWindow = null;
let saveTimer = null;

// ---------- 客户端设置（userData/client-settings.json） ----------
const settingsPath = () => path.join(app.getPath('userData'), 'client-settings.json');

function loadClientSettings() {
  try {
    const raw = fs.readFileSync(settingsPath(), 'utf8');
    const s = JSON.parse(raw);
    return { rememberWindow: true, ...(s && typeof s === 'object' ? s : {}) };
  } catch {
    return { rememberWindow: true };
  }
}

function saveClientSettings(next) {
  const cur = loadClientSettings();
  const merged = { ...cur, ...next };
  try {
    fs.writeFileSync(settingsPath(), JSON.stringify(merged, null, 2));
  } catch {}
  return merged;
}

// ---------- 窗口大小记忆（userData/window-state.json） ----------
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed()) saveState(mainWindow);
  }, 500);
}

const statePath = () => path.join(app.getPath('userData'), 'window-state.json');

function defaultState() {
  const wa = screen.getPrimaryDisplay().workAreaSize;
  return {
    width: Math.min(1280, Math.max(960, wa.width - 80)),
    height: Math.min(840, Math.max(640, wa.height - 80)),
    maximized: false,
  };
}

function loadState() {
  if (!loadClientSettings().rememberWindow) return defaultState();
  try {
    const raw = fs.readFileSync(statePath(), 'utf8');
    const s = JSON.parse(raw);
    if (s && Number.isFinite(s.width) && Number.isFinite(s.height)) {
      // 校验窗口是否还落在当前显示器范围内
      const displays = screen.getAllDisplays();
      const visible = displays.some((d) => {
        const b = d.workArea;
        return s.x < b.x + b.width - 80 && s.x + s.width > b.x + 80 && s.y < b.y + b.height - 80 && s.y + s.height > b.y + 80;
      });
      if (visible) return s;
      return { width: s.width, height: s.height, maximized: s.maximized };
    }
  } catch {}
  return defaultState();
}

function saveState(win) {
  if (!loadClientSettings().rememberWindow) return;
  try {
    const maximized = win.isMaximized();
    const b = maximized ? win.getNormalBounds() : win.getBounds();
    fs.writeFileSync(statePath(), JSON.stringify({ ...b, maximized }));
  } catch {}
}

function isInternalUrl(raw) {
  try {
    const u = new URL(raw);
    return (u.protocol === 'https:' || u.protocol === 'http:') && (u.origin === APP_ORIGIN || u.hostname === 'hao0.bbroot.com' || u.hostname === 'hao0.ccwu.cc');
  } catch {
    return false;
  }
}

// ---------- 全屏 ----------
function broadcastFullscreen() {
  const v = !!(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen());
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send('win:fullscreen', v);
  }
}

function setFullscreen(v) {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  mainWindow.setFullScreen(!!v);
  broadcastFullscreen();
  return mainWindow.isFullScreen();
}

// ---------- 设置窗口 ----------
function openSettingsWindow() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    if (settingsWindow.isMinimized()) settingsWindow.restore();
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }
  settingsWindow = new BrowserWindow({
    width: 580,
    height: 700,
    minWidth: 480,
    minHeight: 560,
    resizable: true,
    maximizable: false,
    fullscreenable: false,
    show: false,
    title: '设置 · Haoo 工作台',
    icon: ICON,
    backgroundColor: '#eef1ff',
    autoHideMenuBar: true,
    parent: mainWindow || undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  settingsWindow.setMenu(null);
  settingsWindow.once('ready-to-show', () => settingsWindow && settingsWindow.show());
  settingsWindow.on('closed', () => (settingsWindow = null));
  settingsWindow.loadFile(SETTINGS_PAGE);
}

function buildMenu() {
  const template = [
    {
      label: '应用',
      submenu: [
        { label: '重新加载', accelerator: 'CmdOrCtrl+R', click: () => mainWindow && mainWindow.webContents.reload() },
        { label: '强制刷新', accelerator: 'CmdOrCtrl+Shift+R', click: () => mainWindow && mainWindow.webContents.reloadIgnoringCache() },
        {
          label: '返回工作台',
          accelerator: 'CmdOrCtrl+Shift+H',
          click: () => mainWindow && mainWindow.loadURL(APP_URL),
        },
        { type: 'separator' },
        { label: '全屏 / 退出全屏', accelerator: 'F11', click: () => mainWindow && mainWindow.setFullScreen(!mainWindow.isFullScreen()) },
        { label: '设置…', accelerator: 'CmdOrCtrl+,', click: () => openSettingsWindow() },
        { label: '开发者工具', accelerator: 'CmdOrCtrl+Shift+I', click: () => mainWindow && mainWindow.webContents.toggleDevTools() },
        { type: 'separator' },
        { label: '退出', role: 'quit' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', role: 'undo' },
        { label: '重做', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', role: 'cut' },
        { label: '复制', role: 'copy' },
        { label: '粘贴', role: 'paste' },
        { label: '全选', role: 'selectAll' },
      ],
    },
    {
      label: '视图',
      submenu: [
        { label: '实际大小', role: 'resetZoom' },
        { label: '放大', role: 'zoomIn' },
        { label: '缩小', role: 'zoomOut' },
        { type: 'separator' },
        { label: '开发者工具', click: () => mainWindow && mainWindow.webContents.toggleDevTools() },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const st = loadState();
  mainWindow = new BrowserWindow({
    x: st.x,
    y: st.y,
    width: Math.max(960, st.width || 1280),
    height: Math.max(640, st.height || 840),
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'Haoo 工作台',
    icon: ICON,
    backgroundColor: '#eaf3ff',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });
  if (st.maximized) mainWindow.maximize();

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('page-title-updated', (e) => e.preventDefault());
  mainWindow.on('close', () => {
    clearTimeout(saveTimer);
    saveState(mainWindow);
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
    if (settingsWindow && !settingsWindow.isDestroyed()) settingsWindow.close();
  });
  // 记忆窗口大小与位置：拖动/缩放后节流保存，最大化状态也会记录
  mainWindow.on('resize', scheduleSave);
  mainWindow.on('move', scheduleSave);
  mainWindow.on('maximize', scheduleSave);
  mainWindow.on('unmaximize', scheduleSave);
  mainWindow.on('enter-full-screen', broadcastFullscreen);
  mainWindow.on('leave-full-screen', broadcastFullscreen);

  const wc = mainWindow.webContents;
  wc.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(APP_ORIGIN + '/app/')) {
      mainWindow.loadURL(url);
    } else if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  wc.on('will-navigate', (event, url) => {
    if (url.startsWith('file://')) return;
    if (isInternalUrl(url)) return;
    event.preventDefault();
    if (url.startsWith('http://') || url.startsWith('https://')) shell.openExternal(url);
  });
  wc.on('did-fail-load', (_event, errorCode, _errorDesc, validatedURL, isMainFrame) => {
    if (!isMainFrame) return;
    if (errorCode === -3) return; // 主动取消的跳转不算失败
    if (validatedURL && validatedURL.startsWith('file://')) return;
    mainWindow.loadFile(OFFLINE_PAGE, { query: { target: APP_URL } });
  });

  mainWindow.loadURL(APP_URL);
}

function launchUninstaller() {
  // 安装目录里的独立卸载程序（与「应用和功能」的原生卸载并存）
  const dir = path.dirname(app.getPath('exe'));
  const candidates = ['卸载 Haoo 工作台.exe', 'unins000.exe'];
  for (const name of candidates) {
    const p = path.join(dir, name);
    if (fs.existsSync(p)) {
      try {
        spawn(p, [], { detached: true, stdio: 'ignore', cwd: dir }).unref();
        return { ok: true, path: p };
      } catch (e) {
        return { ok: false, error: String(e && e.message ? e.message : e) };
      }
    }
  }
  return { ok: false, error: '未找到卸载程序（开发模式或便携运行时不可用）' };
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    app.setAppUserModelId('com.hao0.workbench');
    // 允许通知（计时结束提醒）、剪贴板读写与全屏
    session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
      const allow = ['notifications', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'media', 'pointerLock'];
      callback(allow.includes(permission));
    });

    ipcMain.handle('app:version', () => app.getVersion());
    ipcMain.handle('app:open-external', (_e, url) => {
      if (typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'))) return shell.openExternal(url);
    });
    ipcMain.handle('app:open-settings', () => {
      openSettingsWindow();
      return true;
    });
    ipcMain.handle('app:clear-cache', async () => {
      try {
        await session.defaultSession.clearCache();
        await session.defaultSession.clearStorageData({ storages: ['serviceworkers', 'cachestorage'] });
      } catch {}
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.reloadIgnoringCache();
      return true;
    });
    ipcMain.handle('app:open-data-dir', () => shell.openPath(app.getPath('userData')));
    ipcMain.handle('app:uninstall', () => launchUninstaller());

    ipcMain.handle('win:fullscreen-get', () => !!(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen()));
    ipcMain.handle('win:fullscreen-set', (_e, v) => setFullscreen(!!v));
    ipcMain.handle('win:fullscreen-toggle', () => {
      if (!mainWindow || mainWindow.isDestroyed()) return false;
      return setFullscreen(!mainWindow.isFullScreen());
    });
    ipcMain.handle('win:maximize-toggle', () => {
      if (!mainWindow || mainWindow.isDestroyed()) return { maximized: false };
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
      return { maximized: mainWindow.isMaximized() };
    });
    ipcMain.handle('win:state', () => {
      if (!mainWindow || mainWindow.isDestroyed()) return { maximized: false, fullscreen: false };
      return { maximized: mainWindow.isMaximized(), fullscreen: mainWindow.isFullScreen(), bounds: mainWindow.getBounds() };
    });
    ipcMain.handle('win:reset', () => {
      if (!mainWindow || mainWindow.isDestroyed()) return false;
      const d = defaultState();
      if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      mainWindow.setSize(d.width, d.height);
      mainWindow.center();
      try {
        fs.unlinkSync(statePath());
      } catch {}
      return true;
    });

    ipcMain.handle('settings:get', () => loadClientSettings());
    ipcMain.handle('settings:set', (_e, patch) => {
      if (!patch || typeof patch !== 'object') return loadClientSettings();
      const next = {};
      if (typeof patch.rememberWindow === 'boolean') next.rememberWindow = patch.rememberWindow;
      return saveClientSettings(next);
    });

    buildMenu();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
