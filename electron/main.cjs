const { app, BrowserWindow, dialog, ipcMain, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

let mainWindow = null;

function createWindow() {
  const iconFile = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  const iconPath = path.join(__dirname, '..', 'build', iconFile);
  mainWindow = new BrowserWindow({
    width: 1460,
    height: 920,
    minWidth: 1080,
    minHeight: 680,
    title: 'DEA — Data Engineer Anything',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#0b1120',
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
