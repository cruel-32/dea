import { DbConnectionConfig } from './model';

export interface IntrospectedTable {
  name: string;
  columns: Array<{
    name: string;
    type: string;
    length?: string;
    isPrimaryKey: boolean;
    isNotNull: boolean;
    defaultValue?: string;
  }>;
}

export interface IntrospectedFk {
  name: string;
  targetTable: string;
  targetColumn: string;
  sourceTable: string;
  sourceColumn: string;
}

export interface DbIntrospectResult {
  ok: boolean;
  error?: string;
  tables?: IntrospectedTable[];
  foreignKeys?: IntrospectedFk[];
}

export type InstallMode = 'installer' | 'portable' | 'mac-dmg' | 'dev' | 'web' | 'unknown';

export interface ReleaseAssetInfo {
  name: string;
  size: number;
  downloadUrl: string;
}

export interface ReleaseTargets {
  winSetup: ReleaseAssetInfo | null;
  winPortable: ReleaseAssetInfo | null;
  macArm64: ReleaseAssetInfo | null;
  macX64: ReleaseAssetInfo | null;
}

export interface AppRuntimeInfo {
  version: string;
  platform: string;
  arch: string;
  isPackaged: boolean;
  installMode: InstallMode;
  portableExePath: string | null;
  repoOwner: string;
  repoName: string;
}

export interface UpdateCheckResult {
  ok: boolean;
  currentVersion: string;
  latestVersion?: string;
  latestTag?: string;
  releaseName?: string;
  releaseNotes?: string;
  publishedAt?: string;
  releaseUrl?: string;
  hasUpdate?: boolean;
  installMode: InstallMode;
  platform: string;
  arch: string;
  portableExePath: string | null;
  matchedAsset?: ReleaseAssetInfo | null;
  allTargets?: ReleaseTargets;
  error?: string;
}

export interface UpdateProgressPayload {
  status: 'downloading' | 'applying' | 'done' | 'error';
  percent: number;
  transferred: number;
  total: number;
  message: string;
}

export interface DeaDesktopAPI {
  isElectron: boolean;
  platform: string;
  saveFile: (options: {
    defaultPath: string;
    filters: Array<{ name: string; extensions: string[] }>;
    content: string;
    encoding?: 'utf8' | 'base64';
  }) => Promise<{ canceled: boolean; filePath?: string; error?: string }>;
  openFile: (options: {
    filters: Array<{ name: string; extensions: string[] }>;
  }) => Promise<{ canceled: boolean; filePath?: string; content?: string }>;
  exportPdf: (html: string, defaultPath: string) => Promise<{ canceled: boolean; filePath?: string; error?: string }>;
  testDbConnection: (config: DbConnectionConfig) => Promise<{ ok: boolean; message: string }>;
  introspectDb: (config: DbConnectionConfig) => Promise<DbIntrospectResult>;
  executeDdl: (config: DbConnectionConfig, sql: string) => Promise<{ ok: boolean; message: string }>;
  installAiSkill: (
    target: 'claude' | 'codex' | 'both'
  ) => Promise<{ ok: boolean; installedPaths?: string[]; error?: string }>;
  getMcpServerPath: () => Promise<{ ok: boolean; path?: string }>;
  watchModelFile: (filePath: string) => Promise<{ ok: boolean }>;
  onModelFileChanged: (cb: (payload: { filePath: string; content: string }) => void) => () => void;
  getAppInfo: () => Promise<AppRuntimeInfo>;
  setTitleBarTheme: (theme: 'dark' | 'light') => Promise<{ ok: boolean }>;
  checkUpdate: () => Promise<UpdateCheckResult>;
  downloadAndApplyUpdate: (opts: {
    downloadUrl: string;
    fileName: string;
    mode?: InstallMode | 'download-only';
  }) => Promise<{ ok: boolean; action?: string; filePath?: string; error?: string }>;
  openExternal: (url: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateProgress: (cb: (payload: UpdateProgressPayload) => void) => () => void;
}

declare global {
  const __APP_VERSION__: string;
  interface Window {
    deaDesktop?: DeaDesktopAPI;
  }
}
