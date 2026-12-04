const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require('electron');
const { spawn } = require('child_process');
const http = require('http');
const https = require('https');
const path = require('path');
const fs = require('fs');
const os = require('os');

const REPO_OWNER = 'cruel-32';
const REPO_NAME = 'dea';

let mainWindow = null;

function createWindow() {
  const iconFile = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  const iconPath = path.join(__dirname, '..', 'build', iconFile);
  mainWindow = new BrowserWindow({
    width: 1080,
    height: 700,
    minWidth: 840,
    minHeight: 540,
    title: 'DEA — Data Engineer Anything',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#0b1120',
    titleBarStyle: 'hidden',
    ...(process.platform === 'win32'
      ? {
          titleBarOverlay: {
            color: '#111827',
            symbolColor: '#f1f5f9',
            height: 32,
          },
        }
      : {}),
    ...(process.platform === 'darwin'
      ? {
          trafficLightPosition: { x: 10, y: 9 },
        }
      : {}),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'build', 'renderer', 'index.html'));
  }

  // Unified in-app desktop menu bar (파일/편집/뷰/다이어그램/도구/창/도움말)
  Menu.setApplicationMenu(null);
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Native Save / Open File Dialogs
ipcMain.handle('dea:save-file', async (_event, opts) => {
  const res = await dialog.showSaveDialog(mainWindow, {
    defaultPath: opts.defaultPath,
    filters: opts.filters || [{ name: 'All Files', extensions: ['*'] }],
  });
  if (res.canceled || !res.filePath) return { canceled: true };
  try {
    if (opts.encoding === 'base64') {
      fs.writeFileSync(res.filePath, Buffer.from(opts.content, 'base64'));
    } else {
      fs.writeFileSync(res.filePath, opts.content, 'utf8');
    }
    return { canceled: false, filePath: res.filePath };
  } catch (err) {
    return { canceled: false, error: err.message };
  }
});

ipcMain.handle('dea:open-file', async (_event, opts) => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: opts.filters || [{ name: 'All Files', extensions: ['*'] }],
  });
  if (res.canceled || res.filePaths.length === 0) return { canceled: true };
  const filePath = res.filePaths[0];
  return { canceled: false, filePath };
});

// Native PDF Export via hidden BrowserWindow
ipcMain.handle('dea:export-pdf', async (_event, { html, defaultPath }) => {
  const saveRes = await dialog.showSaveDialog(mainWindow, {
    defaultPath: defaultPath || 'data-model-report.pdf',
    filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
  });
  if (saveRes.canceled || !saveRes.filePath) return { canceled: true };

  const printWin = new BrowserWindow({
    show: false,
    webPreferences: { offscreen: true },
  });
  try {
    await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    const pdfBuf = await printWin.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 },
    });
    fs.writeFileSync(saveRes.filePath, pdfBuf);
    return { canceled: false, filePath: saveRes.filePath };
  } catch (err) {
    return { canceled: false, error: err.message };
  } finally {
    printWin.destroy();
  }
});

// Live Database Helpers
function loadSqlite() {
  try {
    return require('node:sqlite');
  } catch {
    throw new Error('이 런타임에서는 내장 node:sqlite를 사용할 수 없습니다.');
  }
}

ipcMain.handle('dea:db-test', async (_event, cfg) => {
  try {
    if (cfg.type === 'sqlite') {
      if (!cfg.filePath || !fs.existsSync(cfg.filePath)) {
        return { ok: false, message: 'SQLite 파일 경로가 존재하지 않습니다.' };
      }
      const { DatabaseSync } = loadSqlite();
      const db = new DatabaseSync(cfg.filePath, { readOnly: true });
      const row = db.prepare('SELECT sqlite_version() AS ver').get();
      db.close();
      return { ok: true, message: `SQLite ${row.ver}` };
    }
    if (cfg.type === 'mysql') {
      const mysql = require('mysql2/promise');
      const conn = await mysql.createConnection({
        host: cfg.host || '127.0.0.1',
        port: cfg.port || 3306,
        user: cfg.user,
        password: cfg.password,
        database: cfg.database,
        connectTimeout: 5000,
      });
      const [rows] = await conn.query('SELECT VERSION() AS ver');
      await conn.end();
      return { ok: true, message: `MySQL ${rows[0]?.ver || ''}` };
    }
    if (cfg.type === 'postgresql') {
      const { Client } = require('pg');
      const client = new Client({
        host: cfg.host || '127.0.0.1',
        port: cfg.port || 5432,
        user: cfg.user,
        password: cfg.password,
        database: cfg.database,
        connectionTimeoutMillis: 5000,
      });
      await client.connect();
      const res = await client.query('SELECT version() AS ver');
      await client.end();
      return { ok: true, message: String(res.rows[0]?.ver || 'PostgreSQL').slice(0, 48) };
    }
    return { ok: false, message: '지원하지 않는 DB 유형입니다.' };
  } catch (err) {
    return { ok: false, message: err.message };
  }
});

ipcMain.handle('dea:db-introspect', async (_event, cfg) => {
  try {
    if (cfg.type === 'sqlite') {
      const { DatabaseSync } = loadSqlite();
      const db = new DatabaseSync(cfg.filePath, { readOnly: true });
      const tableRows = db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
        .all();
      const tables = [];
      const foreignKeys = [];
      for (const { name } of tableRows) {
        const cols = db.prepare(`PRAGMA table_info("${name.replace(/"/g, '""')}")`).all();
        tables.push({
          name,
          columns: cols.map((c) => ({
            name: c.name,
            type: c.type || 'TEXT',
            isPrimaryKey: c.pk > 0,
            isNotNull: c.notnull === 1 || c.pk > 0,
            defaultValue: c.dflt_value ?? undefined,
          })),
        });
        const fks = db.prepare(`PRAGMA foreign_key_list("${name.replace(/"/g, '""')}")`).all();
        fks.forEach((fk, i) => {
          foreignKeys.push({
            name: `fk_${name}_${fk.from}_${i}`,
            targetTable: name,
            targetColumn: fk.from,
            sourceTable: fk.table,
            sourceColumn: fk.to,
          });
        });
      }
      db.close();
      return { ok: true, tables, foreignKeys };
    }

    if (cfg.type === 'mysql') {
      const mysql = require('mysql2/promise');
      const conn = await mysql.createConnection({
        host: cfg.host || '127.0.0.1',
        port: cfg.port || 3306,
        user: cfg.user,
        password: cfg.password,
        database: cfg.database,
        connectTimeout: 8000,
      });
      const [colRows] = await conn.query(
        `SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE, COLUMN_KEY, COLUMN_DEFAULT
         FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME, ORDINAL_POSITION`,
        [cfg.database]
      );
      const [fkRows] = await conn.query(
        `SELECT CONSTRAINT_NAME, TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME
         FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME IS NOT NULL`,
        [cfg.database]
      );
      await conn.end();

      const map = new Map();
      for (const r of colRows) {
        if (!map.has(r.TABLE_NAME)) map.set(r.TABLE_NAME, { name: r.TABLE_NAME, columns: [] });
        map.get(r.TABLE_NAME).columns.push({
          name: r.COLUMN_NAME,
          type: String(r.DATA_TYPE).toUpperCase(),
          length: r.CHARACTER_MAXIMUM_LENGTH ? String(r.CHARACTER_MAXIMUM_LENGTH) : undefined,
          isPrimaryKey: r.COLUMN_KEY === 'PRI',
          isNotNull: r.IS_NULLABLE === 'NO',
          defaultValue: r.COLUMN_DEFAULT ?? undefined,
        });
      }
      const foreignKeys = fkRows.map((r) => ({
        name: r.CONSTRAINT_NAME,
        targetTable: r.TABLE_NAME,
        targetColumn: r.COLUMN_NAME,
        sourceTable: r.REFERENCED_TABLE_NAME,
        sourceColumn: r.REFERENCED_COLUMN_NAME,
      }));
      return { ok: true, tables: [...map.values()], foreignKeys };
    }

    if (cfg.type === 'postgresql') {
      const { Client } = require('pg');
      const client = new Client({
        host: cfg.host || '127.0.0.1',
        port: cfg.port || 5432,
        user: cfg.user,
        password: cfg.password,
        database: cfg.database,
        connectionTimeoutMillis: 8000,
      });
      await client.connect();
      const colRes = await client.query(
        `SELECT table_name, column_name, data_type, character_maximum_length, is_nullable, column_default
         FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`
      );
      const pkRes = await client.query(
        `SELECT tc.table_name, kcu.column_name
         FROM information_schema.table_constraints tc
         JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
         WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = 'public'`
      );
      const fkRes = await client.query(
        `SELECT tc.constraint_name, tc.table_name, kcu.column_name, ccu.table_name AS ref_table, ccu.column_name AS ref_col
         FROM information_schema.table_constraints tc
         JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
         JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
         WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'`
      );
      await client.end();

      const pkSet = new Set(pkRes.rows.map((r) => `${r.table_name}.${r.column_name}`));
      const map = new Map();
      for (const r of colRes.rows) {
        if (!map.has(r.table_name)) map.set(r.table_name, { name: r.table_name, columns: [] });
        map.get(r.table_name).columns.push({
          name: r.column_name,
          type: String(r.data_type).toUpperCase(),
          length: r.character_maximum_length ? String(r.character_maximum_length) : undefined,
          isPrimaryKey: pkSet.has(`${r.table_name}.${r.column_name}`),
          isNotNull: r.is_nullable === 'NO',
          defaultValue: r.column_default ?? undefined,
        });
      }
      const foreignKeys = fkRes.rows.map((r) => ({
        name: r.constraint_name,
        targetTable: r.table_name,
        targetColumn: r.column_name,
        sourceTable: r.ref_table,
        sourceColumn: r.ref_col,
      }));
      return { ok: true, tables: [...map.values()], foreignKeys };
    }

    return { ok: false, error: '지원하지 않는 DB 유형입니다.' };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('dea:db-exec', async (_event, { config, sql }) => {
  try {
    if (config.type === 'sqlite') {
      const { DatabaseSync } = loadSqlite();
      const db = new DatabaseSync(config.filePath);
      db.exec(sql);
      db.close();
      return { ok: true, message: 'SQLite DDL 실행 완료' };
    }
    if (config.type === 'mysql') {
      const mysql = require('mysql2/promise');
      const conn = await mysql.createConnection({
        host: config.host || '127.0.0.1',
        port: config.port || 3306,
        user: config.user,
        password: config.password,
        database: config.database,
        multipleStatements: true,
      });
      await conn.query(sql);
      await conn.end();
      return { ok: true, message: 'MySQL DDL 실행 완료' };
    }
    if (config.type === 'postgresql') {
      const { Client } = require('pg');
      const client = new Client({
        host: config.host || '127.0.0.1',
        port: config.port || 5432,
        user: config.user,
        password: config.password,
        database: config.database,
      });
      await client.connect();
      await client.query(sql);
      await client.end();
      return { ok: true, message: 'PostgreSQL DDL 실행 완료' };
    }
    return { ok: false, message: '지원하지 않는 DB 유형입니다.' };
  } catch (err) {
    return { ok: false, message: err.message };
  }
});

// Install bundled Claude Code / Codex skill folder recursively into user home directory
ipcMain.handle('dea:install-ai-skill', async (_event, target) => {
  try {
    const packagedDir = path.join(process.resourcesPath, 'skills', 'dea-modeler');
    const devDir = path.join(__dirname, '..', 'skills', 'dea-modeler');
    const sourceDir = fs.existsSync(packagedDir) ? packagedDir : devDir;

    if (!fs.existsSync(sourceDir)) {
      return { ok: false, error: '내장 skills/dea-modeler 폴더를 찾을 수 없습니다.' };
    }

    const home = os.homedir();
    const targets = [];
    if (target === 'claude' || target === 'both') {
      targets.push(path.join(home, '.claude', 'skills', 'dea-modeler'));
    }
    if (target === 'codex' || target === 'both') {
      targets.push(path.join(home, '.codex', 'skills', 'dea-modeler'));
    }

    for (const destDir of targets) {
      fs.mkdirSync(path.dirname(destDir), { recursive: true });
      fs.cpSync(sourceDir, destDir, { recursive: true, force: true });
    }

    return { ok: true, installedPaths: targets };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// Resolve bundled MCP server path
ipcMain.handle('dea:get-mcp-path', async () => {
  const packagedMcp = path.join(process.resourcesPath, 'mcp', 'dea-mcp-server.mjs');
  const devMcp = path.join(__dirname, '..', 'mcp', 'dea-mcp-server.mjs');
  const resolved = fs.existsSync(packagedMcp) ? packagedMcp : devMcp;
  return { ok: true, path: resolved };
});

// Real-time file watcher for .ndm.json Hot Reload
let activeWatcher = null;
let watchTimer = null;

ipcMain.handle('dea:watch-model-file', async (_event, filePath) => {
  if (activeWatcher) {
    activeWatcher.close();
    activeWatcher = null;
  }
  if (!filePath || !fs.existsSync(filePath)) return { ok: false };
  try {
    activeWatcher = fs.watch(filePath, () => {
      clearTimeout(watchTimer);
      watchTimer = setTimeout(() => {
        try {
          const content = fs.readFileSync(filePath, 'utf8');
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('dea:file-changed', { filePath, content });
          }
        } catch {
          // Ignore transient read while writing
        }
      }, 220);
    });
    return { ok: true };
  } catch {
    return { ok: false };
  }
});

// ============================================================================
// GitHub Release Auto-Update (Installer vs Portable aware)
// ============================================================================
function getInstallMode() {
  if (!app.isPackaged) return 'dev';
  if (process.platform === 'win32') {
    return process.env.PORTABLE_EXECUTABLE_FILE ? 'portable' : 'installer';
  }
  if (process.platform === 'darwin') return 'mac-dmg';
  return 'unknown';
}

function getAppInfo() {
  const pkgPath = path.join(__dirname, '..', 'package.json');
  let pkgVersion = app.getVersion();
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    if (pkg.version) pkgVersion = pkg.version;
  } catch {
    // fallback to app.getVersion()
  }
  return {
    version: app.isPackaged ? app.getVersion() : pkgVersion,
    platform: process.platform,
    arch: process.arch,
    isPackaged: app.isPackaged,
    installMode: getInstallMode(),
    portableExePath: process.env.PORTABLE_EXECUTABLE_FILE || null,
    repoOwner: REPO_OWNER,
    repoName: REPO_NAME,
  };
}

function normalizeVersion(raw) {
  return String(raw || '')
    .trim()
    .replace(/^(?:win-|mac-)?v/i, '');
}

function compareSemver(a, b) {
  const pa = normalizeVersion(a)
    .split('-')[0]
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b)
    .split('-')[0]
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length, 3); i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

function classifyReleaseAssets(assets) {
  const list = Array.isArray(assets) ? assets : [];
  const toInfo = (a) =>
    a
      ? {
          name: a.name,
          size: a.size,
          downloadUrl: a.browser_download_url,
        }
      : null;

  const winSetup = toInfo(
    list.find((a) => /\.exe$/i.test(a.name || '') && /setup/i.test(a.name || ''))
  );
  const winPortable = toInfo(
    list.find(
      (a) =>
        /\.exe$/i.test(a.name || '') &&
        !/setup/i.test(a.name || '') &&
        !/\.blockmap$/i.test(a.name || '')
    )
  );
  const macArm64 = toInfo(
    list.find((a) => /\.dmg$/i.test(a.name || '') && /arm64|aarch64/i.test(a.name || '')) ||
      list.find((a) => /\.zip$/i.test(a.name || '') && /arm64|aarch64/i.test(a.name || ''))
  );
  const macX64 = toInfo(
    list.find((a) => /\.dmg$/i.test(a.name || '') && !/arm64|aarch64/i.test(a.name || '')) ||
      list.find((a) => /\.zip$/i.test(a.name || '') && !/arm64|aarch64/i.test(a.name || ''))
  );

  return { winSetup, winPortable, macArm64, macX64 };
}

function pickMatchedAsset(allTargets, info) {
  if (info.platform === 'win32') {
    if (info.installMode === 'portable') return allTargets.winPortable;
    return allTargets.winSetup;
  }
  if (info.platform === 'darwin') {
    return info.arch === 'arm64' ? allTargets.macArm64 : allTargets.macX64;
  }
  return null;
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': `DEA-Modeler/${app.getVersion()}`,
          Accept: 'application/vnd.github+json',
          'Cache-Control': 'no-cache',
        },
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          fetchJson(res.headers.location).then(resolve, reject);
          return;
        }
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            try {
              resolve(JSON.parse(raw));
            } catch (e) {
              reject(new Error('GitHub 릴리스 응답을 파싱하지 못했습니다.'));
            }
          } else {
            reject(new Error(`GitHub API 오류 (HTTP ${res.statusCode})`));
          }
        });
      }
    );
    req.setTimeout(12000, () => {
      req.destroy(new Error('GitHub 서버 응답 시간이 초과되었습니다.'));
    });
    req.on('error', reject);
  });
}

function downloadFileWithProgress(url, destPath, onProgress, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 6) {
      reject(new Error('리다이렉트 횟수가 너무 많습니다.'));
      return;
    }
    const client = url.startsWith('http://') ? http : https;
    const req = client.get(
      url,
      {
        headers: {
          'User-Agent': `DEA-Modeler/${app.getVersion()}`,
          Accept: 'application/octet-stream',
        },
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          downloadFileWithProgress(res.headers.location, destPath, onProgress, redirectCount + 1).then(
            resolve,
            reject
          );
          return;
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          reject(new Error(`다운로드 실패 (HTTP ${res.statusCode})`));
          return;
        }
        const total = parseInt(res.headers['content-length'] || '0', 10) || 0;
        let transferred = 0;
        const out = fs.createWriteStream(destPath);
        res.on('data', (chunk) => {
          transferred += chunk.length;
          if (onProgress) {
            const percent = total > 0 ? Math.min(100, Math.round((transferred / total) * 100)) : 0;
            onProgress({ transferred, total, percent });
          }
        });
        res.pipe(out);
        out.on('finish', () => {
          out.close(() => resolve(destPath));
        });
        out.on('error', (err) => {
          fs.unlink(destPath, () => {});
          reject(err);
        });
        res.on('error', (err) => {
          out.destroy();
          fs.unlink(destPath, () => {});
          reject(err);
        });
      }
    );
    req.setTimeout(30000, () => {
      req.destroy(new Error('다운로드 연결 시간이 초과되었습니다.'));
    });
    req.on('error', reject);
  });
}

function sendUpdateProgress(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('dea:update-progress', payload);
  }
}

ipcMain.handle('dea:get-app-info', async () => getAppInfo());

ipcMain.handle('dea:set-titlebar-theme', async (_event, theme) => {
  if (mainWindow && !mainWindow.isDestroyed() && process.platform === 'win32' && typeof mainWindow.setTitleBarOverlay === 'function') {
    const isLight = theme === 'light';
    mainWindow.setTitleBarOverlay({
      color: isLight ? '#ffffff' : '#111827',
      symbolColor: isLight ? '#0f172a' : '#f1f5f9',
      height: 32,
    });
  }
  return { ok: true };
});

ipcMain.handle('dea:open-external', async (_event, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    await shell.openExternal(url);
    return { ok: true };
  }
  return { ok: false, error: '허용되지 않는 URL입니다.' };
});

ipcMain.handle('dea:check-update', async () => {
  const info = getAppInfo();
  try {
    const release = await fetchJson(
      `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`
    );
    const latestTag = release.tag_name || '';
    const latestVersion = normalizeVersion(latestTag);
    const hasUpdate = compareSemver(latestVersion, info.version) > 0;
    const allTargets = classifyReleaseAssets(release.assets);
    const matchedAsset = pickMatchedAsset(allTargets, info);

    return {
      ok: true,
      currentVersion: info.version,
      latestVersion,
      latestTag,
      releaseName: release.name || latestTag,
      releaseNotes: release.body || '',
      publishedAt: release.published_at || '',
      releaseUrl: release.html_url || `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases/latest`,
      hasUpdate,
      installMode: info.installMode,
      platform: info.platform,
      arch: info.arch,
      portableExePath: info.portableExePath,
      matchedAsset,
      allTargets,
    };
  } catch (err) {
    return {
      ok: false,
      currentVersion: info.version,
      installMode: info.installMode,
      platform: info.platform,
      arch: info.arch,
      portableExePath: info.portableExePath,
      error: err.message || '릴리스 정보를 확인하지 못했습니다.',
    };
  }
});

ipcMain.handle('dea:download-and-apply-update', async (_event, { downloadUrl, fileName, mode }) => {
  if (
    typeof downloadUrl !== 'string' ||
    !/^https:\/\/(github\.com\/cruel-32\/dea\/|objects\.githubusercontent\.com\/|release-assets\.githubusercontent\.com\/)/i.test(
      downloadUrl
    )
  ) {
    return { ok: false, error: '신뢰할 수 없는 다운로드 주소입니다.' };
  }

  const info = getAppInfo();
  const safeName = path.basename(fileName || 'DEA-update.bin').replace(/[<>:"/\\|?*]/g, '_');
  const applyMode = mode || info.installMode;

  try {
    let destPath = path.join(os.tmpdir(), safeName);
    if (applyMode === 'mac-dmg' || applyMode === 'download-only') {
      destPath = path.join(app.getPath('downloads'), safeName);
    } else if (applyMode === 'portable' && info.portableExePath) {
      const portableDir = path.dirname(info.portableExePath);
      try {
        fs.accessSync(portableDir, fs.constants.W_OK);
        destPath = path.join(portableDir, `${safeName}.new`);
      } catch {
        destPath = path.join(app.getPath('downloads'), safeName);
      }
    }

    sendUpdateProgress({
      status: 'downloading',
      percent: 0,
      transferred: 0,
      total: 0,
      message: `${safeName} 다운로드 중...`,
    });

    let lastEmitTime = 0;
    let lastEmitPercent = -1;
    await downloadFileWithProgress(downloadUrl, destPath, ({ transferred, total, percent }) => {
      const now = Date.now();
      if (percent !== lastEmitPercent || now - lastEmitTime >= 150) {
        lastEmitPercent = percent;
        lastEmitTime = now;
        sendUpdateProgress({
          status: 'downloading',
          percent,
          transferred,
          total,
          message: `${safeName} 다운로드 중 (${percent}%)`,
        });
      }
    });

    if (applyMode === 'installer' && process.platform === 'win32') {
      sendUpdateProgress({
        status: 'applying',
        percent: 100,
        transferred: 0,
        total: 0,
        message: '설치 프로그램을 실행하고 앱을 종료합니다...',
      });
      const child = spawn(destPath, [], { detached: true, stdio: 'ignore' });
      child.unref();
      setTimeout(() => app.quit(), 450);
      return { ok: true, action: 'installer-launched', filePath: destPath };
    }

    if (applyMode === 'portable' && process.platform === 'win32' && info.portableExePath && destPath.endsWith('.new')) {
      sendUpdateProgress({
        status: 'applying',
        percent: 100,
        transferred: 0,
        total: 0,
        message: '포터블 실행 파일을 교체하고 재시작합니다...',
      });
      const batchPath = path.join(os.tmpdir(), `dea-portable-update-${Date.now()}.cmd`);
      const targetExe = info.portableExePath;
      const script = [
        '@echo off',
        'chcp 65001 >nul',
        'set RETRIES=0',
        ':retry',
        'timeout /t 1 /nobreak >nul',
        `move /y "${destPath}" "${targetExe}" >nul 2>&1`,
        'if errorlevel 1 (',
        '  set /a RETRIES+=1',
        '  if %RETRIES% lss 8 goto retry',
        ')',
        `start "" "${targetExe}"`,
        'del "%~f0"',
      ].join('\r\n');
      fs.writeFileSync(batchPath, script, 'utf8');
      const child = spawn('cmd.exe', ['/c', batchPath], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();
      setTimeout(() => app.quit(), 450);
      return { ok: true, action: 'portable-replaced', filePath: targetExe };
    }

    if (applyMode === 'mac-dmg' && process.platform === 'darwin') {
      sendUpdateProgress({
        status: 'done',
        percent: 100,
        transferred: 0,
        total: 0,
        message: 'DMG 이미지를 여는 중...',
      });
      await shell.openPath(destPath);
      return { ok: true, action: 'dmg-opened', filePath: destPath };
    }

    sendUpdateProgress({
      status: 'done',
      percent: 100,
      transferred: 0,
      total: 0,
      message: `다운로드 완료: ${destPath}`,
    });
    shell.showItemInFolder(destPath);
    return { ok: true, action: 'downloaded', filePath: destPath };
  } catch (err) {
    sendUpdateProgress({
      status: 'error',
      percent: 0,
      transferred: 0,
      total: 0,
      message: err.message || '업데이트 다운로드 실패',
    });
    return { ok: false, error: err.message || '업데이트 다운로드 실패' };
  }
});
