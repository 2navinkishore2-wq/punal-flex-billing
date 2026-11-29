/* Punal Flex Billing — Electron main process (Windows EXE)
 *
 * The built web app (dist/) is served over a tiny local HTTP server on a FIXED
 * port (http://localhost:38991). A stable origin is required because Chromium
 * partitions localStorage / IndexedDB by origin INCLUDING the port: with a
 * random port the Firebase Auth session and the Firestore offline cache would
 * not survive a restart.
 *
 * The origin host must be `localhost` (not the 127.0.0.1 IP literal) so
 * Firebase Auth's authorized-domain check passes for the Google popup; the
 * listener itself stays bound to loopback.
 *
 * Auto update rules (electron-updater + GitHub Releases):
 *  - only in the packaged EXE, never in dev;
 *  - autoDownload is OFF; a download is explicit (startup or manual);
 *  - installing is only possible after the `update-downloaded` event;
 *  - one install at a time (a second click cannot restart twice / exit 2);
 *  - the updater verifies the downloaded file against the sha512 published in
 *    latest.yml before it ever reports "downloaded";
 *  - business data, auth, localStorage, IndexedDB and the offline queue are
 *    never touched by an update.
 */
'use strict';

const { app, BrowserWindow, shell, Menu, ipcMain, session, dialog } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

const DIST_DIR = path.join(__dirname, '..', 'dist');
const APP_PORT = 38991;
// Unique Windows identity. It must not collide with SK Flex Billing or Kalai
// Digital Billing: all three apps started from the same codebase, and the old
// shared `com.skflexbilling.app` id made Windows group them as one product
// (taskbar identity, notifications, installer). This id is independent of the
// Android applicationId and of the Electron userData directory, so no existing
// invoice, customer, Firebase session or local database is moved.
const APP_USER_MODEL_ID = 'com.punalflexbilling.app';

app.setAppUserModelId(APP_USER_MODEL_ID);

// ---------------------------------------------------------------------------
// Single instance: two copies would fight over the fixed port and over the
// per-user data directory. The second launch focuses the first window instead.
// ---------------------------------------------------------------------------
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
}

let win = null;
let mainServer = null;
/** True once we are deliberately quitting (update install / app quit). */
let isQuitting = false;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.webmanifest': 'application/manifest+json'
};

function startServer(port) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const url = new URL(req.url, 'http://127.0.0.1');
        let pathname = decodeURIComponent(url.pathname);
        if (pathname === '/' || pathname === '') pathname = '/index.html';
        const filePath = path.normalize(path.join(DIST_DIR, pathname));
        if (filePath !== DIST_DIR && !filePath.startsWith(DIST_DIR + path.sep)) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        fs.readFile(filePath, (err, data) => {
          if (err) {
            // HashRouter keeps real navigation in the fragment, but a deep
            // link without an extension still gets the app shell.
            if (!path.extname(pathname)) {
              fs.readFile(path.join(DIST_DIR, 'index.html'), (indexErr, indexData) => {
                if (indexErr) {
                  res.writeHead(404);
                  res.end('Not found');
                  return;
                }
                res.writeHead(200, {
                  'Content-Type': MIME['.html'],
                  'Cache-Control': 'no-store'
                });
                res.end(indexData);
              });
              return;
            }
            res.writeHead(404);
            res.end('Not found');
            return;
          }
          const ext = path.extname(filePath).toLowerCase();
          res.writeHead(200, {
            'Content-Type': MIME[ext] || 'application/octet-stream',
            // Never serve a stale bundle after an update.
            'Cache-Control': ext === '.html' ? 'no-store' : 'no-cache'
          });
          res.end(data);
        });
      } catch {
        res.writeHead(500);
        res.end('Server error');
      }
    });
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

async function createWindow() {
  let server;
  try {
    server = await startServer(APP_PORT);
  } catch (error) {
    if (error && error.code !== 'EADDRINUSE') throw error;
    // Another process holds the port. The single-instance lock should prevent
    // this, but never leave the user with no window.
    server = await startServer(0);
  }
  mainServer = server;
  const port = server.address().port;
  const url = 'http://localhost:' + port + '/';

  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'Punal Flex Billing',
    autoHideMenuBar: true,
    show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    backgroundColor: '#0f172a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  win.setMenuBarVisibility(false);
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => {
    if (win && !win.isDestroyed()) win.show();
  });

  // Allow Firebase/Google auth popups (they postMessage the result back);
  // everything else opens in the system browser.
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    const isAuth =
      target.includes('firebaseapp.com') ||
      target.includes('accounts.google.com') ||
      target.includes('googleapis.com') ||
      target.includes('google.com');
    if (isAuth) return { action: 'allow' };
    void shell.openExternal(target);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, target) => {
    if (!target.startsWith(url)) {
      event.preventDefault();
      void shell.openExternal(target);
    }
  });

  win.on('closed', () => {
    win = null;
  });

  await win.loadURL(url);
}

// ---------------------------------------------------------------------------
// Auto update (electron-updater)
// ---------------------------------------------------------------------------
let autoUpdater = null;
let updaterReady = false;
let installStarted = false;
const updateState = {
  state: 'idle',
  version: null,
  hash: null,
  size: null,
  percent: null,
  bytesPerSecond: null,
  message: null
};

function publishStatus() {
  const payload = { ...updateState };
  for (const window of BrowserWindow.getAllWindows()) {
    try {
      if (!window.isDestroyed()) window.webContents.send('punal:auto-update:status', payload);
    } catch {
      /* ignore a closing window */
    }
  }
}

function setUpdateState(patch) {
  Object.assign(updateState, patch);
  publishStatus();
}

function updaterUnavailableReason() {
  if (!app.isPackaged) return 'Auto update is only available in the installed Windows app.';
  if (!autoUpdater) return 'The updater is not available in this build.';
  return '';
}

function initAutoUpdater() {
  if (updaterReady) return { ok: true };
  if (!app.isPackaged) {
    return { ok: false, reason: 'Auto update is only available in the installed Windows app.' };
  }
  try {
    autoUpdater = require('electron-updater').autoUpdater;
  } catch (error) {
    setUpdateState({ state: 'unavailable', message: 'The updater could not be loaded.' });
    return { ok: false, reason: 'The updater could not be loaded.' };
  }

  autoUpdater.logger = console;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowDowngrade = false;
  autoUpdater.allowPrerelease = false;

  // Optional override (tests / self-hosted mirror). The packaged build uses the
  // GitHub Releases provider generated from package.json `build.publish`.
  const fixedFeed = process.env.PUNAL_UPDATE_FEED_URL;
  if (fixedFeed && /^https:\/\//i.test(fixedFeed)) {
    autoUpdater.setFeedURL({ provider: 'generic', url: fixedFeed });
  }

  autoUpdater.on('checking-for-update', () => {
    setUpdateState({ state: 'checking', percent: null, message: null });
  });

  autoUpdater.on('update-available', (info) => {
    installStarted = false;
    setUpdateState({
      state: 'update-available',
      version: info && info.version ? String(info.version) : updateState.version,
      percent: 0,
      message: null
    });
  });

  autoUpdater.on('update-not-available', () => {
    setUpdateState({ state: 'up-to-date', percent: null, message: 'You are on the latest version.' });
  });

  autoUpdater.on('download-progress', (progress) => {
    setUpdateState({
      state: 'downloading',
      percent: progress && typeof progress.percent === 'number' ? Math.round(progress.percent * 10) / 10 : null,
      bytesPerSecond: progress && typeof progress.bytesPerSecond === 'number' ? Math.round(progress.bytesPerSecond) : null,
      message: null
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    // The only place that may set `downloaded`. electron-updater has already
    // verified the file against latest.yml's sha512 at this point.
    installStarted = false;
    setUpdateState({
      state: 'downloaded',
      version: info && info.version ? String(info.version) : updateState.version,
      hash: info && info.sha512 ? String(info.sha512) : updateState.hash,
      size: info && info.size ? Number(info.size) : updateState.size,
      percent: 100,
      message: 'Update downloaded and verified. Restart to install.'
    });
  });

  autoUpdater.on('error', (error) => {
    const message = error && error.message ? String(error.message) : 'Update failed.';
    setUpdateState({ state: 'error', message });
  });

  updaterReady = true;
  return { ok: true };
}

async function checkForUpdates() {
  const reason = updaterUnavailableReason();
  if (reason) return { ok: false, error: reason };
  try {
    setUpdateState({ state: 'checking', percent: null, message: null });
    const result = await autoUpdater.checkForUpdates();
    const info = result && result.updateInfo;
    const available = !!result && !!info && String(info.version || '') !== String(app.getVersion());
    if (!available) {
      setUpdateState({ state: 'up-to-date', percent: null, message: 'You are on the latest version.' });
      return { ok: true, updateAvailable: false };
    }
    setUpdateState({
      state: 'update-available',
      version: info.version ? String(info.version) : null,
      percent: 0,
      message: null
    });
    return { ok: true, updateAvailable: true, version: info.version ? String(info.version) : null };
  } catch (error) {
    const message = error && error.message ? String(error.message) : 'Could not check for updates.';
    setUpdateState({ state: 'error', message });
    return { ok: false, error: message };
  }
}

async function downloadUpdate() {
  const reason = updaterUnavailableReason();
  if (reason) return { ok: false, error: reason };
  if (updateState.state === 'downloading') return { ok: false, error: 'The update is already downloading.' };
  if (updateState.state === 'downloaded') return { ok: true, readyToInstall: true, version: updateState.version };
  try {
    setUpdateState({ state: 'downloading', percent: 0, message: null });
    await autoUpdater.downloadUpdate();
    if (updateState.state !== 'downloaded') {
      // Be defensive: without the update-downloaded event we never claim a
      // verified download (that is what causes a premature restart).
      return { ok: false, error: 'The download did not complete. Please try again.' };
    }
    return { ok: true, readyToInstall: true, version: updateState.version };
  } catch (error) {
    const message = error && error.message ? String(error.message) : 'The update could not be downloaded.';
    setUpdateState({ state: 'error', message });
    return { ok: false, error: message };
  }
}

function quitAndInstall() {
  if (!autoUpdater) return { ok: false, error: 'The updater is not available in this build.' };
  if (updateState.state !== 'downloaded') {
    return { ok: false, error: 'The update has not finished downloading yet.' };
  }
  if (installStarted) return { ok: false, error: 'The installer is already starting.' };
  installStarted = true;
  isQuitting = true;
  setUpdateState({ state: 'installing', message: 'Restarting to install the update…' });
  // isSilent=true, isForceRunAfter=true: NSIS installs quietly and relaunches.
  setImmediate(() => {
    try {
      autoUpdater.quitAndInstall(true, true);
    } catch (error) {
      installStarted = false;
      isQuitting = false;
      setUpdateState({
        state: 'error',
        message: error && error.message ? String(error.message) : 'The installer could not be started.'
      });
    }
  });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Safe disposable cache (never business data)
// ---------------------------------------------------------------------------
const DISPOSABLE_CACHE_DIRS = [
  'Cache',
  'Code Cache',
  'GPUCache',
  'DawnCache',
  'DawnGraphiteCache',
  'DawnWebGPUCache',
  'GraphiteDawnCache',
  'ShaderCache',
  'GrShaderCache'
];

function cacheRoots() {
  const roots = new Set();
  try {
    roots.add(app.getPath('sessionData'));
  } catch {
    /* older Electron */
  }
  try {
    roots.add(app.getPath('userData'));
  } catch {
    /* ignore */
  }
  return [...roots];
}

function cacheTargets() {
  const targets = [];
  for (const root of cacheRoots()) {
    for (const name of DISPOSABLE_CACHE_DIRS) {
      targets.push(path.join(root, name));
    }
  }
  return targets.filter((dir) => {
    try {
      return fs.statSync(dir).isDirectory();
    } catch {
      return false;
    }
  });
}

function directorySize(dir) {
  let total = 0;
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const target = path.join(dir, entry.name);
      try {
        if (entry.isDirectory()) total += directorySize(target);
        else if (entry.isFile()) total += fs.statSync(target).size;
      } catch {
        /* locked / vanished */
      }
    }
  } catch {
    /* unreadable */
  }
  return total;
}

/**
 * Removes the CONTENTS of Chromium cache folders only, keeping the folders
 * themselves (Chromium may still hold handles). Locked files are skipped.
 * Never touches Local Storage, IndexedDB, Session Storage, Cookies, Network or
 * the app's own data directory.
 */
function clearDirectoryContents(dir) {
  let cleared = 0;
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const target = path.join(dir, entry.name);
      try {
        if (entry.isDirectory()) {
          cleared += clearDirectoryContents(target);
          try {
            fs.rmdirSync(target);
          } catch {
            /* in use — leave the empty folder */
          }
        } else if (entry.isFile()) {
          const size = fs.statSync(target).size;
          fs.unlinkSync(target);
          cleared += size;
        }
      } catch {
        /* locked file — skip it */
      }
    }
  } catch {
    /* unreadable folder */
  }
  return cleared;
}

function registerIpc() {
  ipcMain.handle('punal:app-version', () => app.getVersion());

  ipcMain.handle('punal:auto-update:init', () => {
    const result = initAutoUpdater();
    if (!result.ok) return result;
    return { ok: true };
  });

  ipcMain.handle('punal:auto-update:check', () => checkForUpdates());
  ipcMain.handle('punal:auto-update:download', () => downloadUpdate());
  ipcMain.handle('punal:auto-update:quit-and-install', () => quitAndInstall());
  ipcMain.handle('punal:auto-update:status', () => ({ ...updateState }));

  ipcMain.handle('punal:cache-info', () => {
    const targets = cacheTargets();
    let cachedBytes = 0;
    for (const dir of targets) cachedBytes += directorySize(dir);
    return { cachedBytes };
  });

  ipcMain.handle('punal:clear-disposable-cache', () => {
    try {
      const targets = cacheTargets();
      let clearedBytes = 0;
      for (const dir of targets) clearedBytes += clearDirectoryContents(dir);
      return { ok: true, clearedBytes };
    } catch (error) {
      return { ok: false, error: error && error.message ? String(error.message) : 'Could not clear the cache.' };
    }
  });
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------
if (gotTheLock) {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });

  app.whenReady().then(async () => {
    // Drop any PWA service-worker registration left by an older build. A
    // worker from the previous version could otherwise serve the old bundle
    // from its precache after an update (stale assets). This clears ONLY
    // service workers: localStorage, IndexedDB, cookies and business data are
    // untouched.
    try {
      await session.defaultSession.clearStorageData({ storages: ['serviceworkers'] });
    } catch {
      /* nothing to clear / older Electron */
    }
    registerIpc();
    createWindow().catch((error) => {
      console.error('[punal] could not create the main window:', error && error.message);
    });
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow().catch(() => undefined);
      }
    });
  });
}

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (mainServer) {
    try {
      mainServer.close();
      if (typeof mainServer.closeAllConnections === 'function') mainServer.closeAllConnections();
    } catch {
      /* already closed */
    }
    mainServer = null;
  }
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  if (mainServer) {
    try {
      mainServer.close();
    } catch {
      /* already closed */
    }
    mainServer = null;
  }
});
