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
}

declare global {
  interface Window {
    deaDesktop?: DeaDesktopAPI;
  }
}
