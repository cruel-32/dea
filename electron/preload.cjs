const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('deaDesktop', {
  isElectron: true,
  platform: process.platform,
  saveFile: (options) => ipcRenderer.invoke('dea:save-file', options),
  openFile: (options) => ipcRenderer.invoke('dea:open-file', options),
  exportPdf: (html, defaultPath) => ipcRenderer.invoke('dea:export-pdf', { html, defaultPath }),
  testDbConnection: (config) => ipcRenderer.invoke('dea:db-test', config),
  introspectDb: (config) => ipcRenderer.invoke('dea:db-introspect', config),
  executeDdl: (config, sql) => ipcRenderer.invoke('dea:db-exec', { config, sql }),
  installAiSkill: (target) => ipcRenderer.invoke('dea:install-ai-skill', target),
  getMcpServerPath: () => ipcRenderer.invoke('dea:get-mcp-path'),
  watchModelFile: (filePath) => ipcRenderer.invoke('dea:watch-model-file', filePath),
  onModelFileChanged: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('dea:file-changed', handler);
    return () => ipcRenderer.removeListener('dea:file-changed', handler);
  },
  getAppInfo: () => ipcRenderer.invoke('dea:get-app-info'),
  setTitleBarTheme: (theme) => ipcRenderer.invoke('dea:set-titlebar-theme', theme),
  checkUpdate: () => ipcRenderer.invoke('dea:check-update'),
  downloadAndApplyUpdate: (opts) => ipcRenderer.invoke('dea:download-and-apply-update', opts),
  openExternal: (url) => ipcRenderer.invoke('dea:open-external', url),
  onUpdateProgress: (cb) => {
    const handler = (_event, payload) => cb(payload);
    ipcRenderer.on('dea:update-progress', handler);
    return () => ipcRenderer.removeListener('dea:update-progress', handler);
  },
});
