import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compareSchemas } from '../utils/schemaDiff';
import { parseSqlDDL } from '../utils/sqlParser';

const ROOT_DIR = path.resolve(__dirname, '../..');
const CLI_PATH = path.join(ROOT_DIR, 'skills', 'dea-modeler', 'scripts', 'dea-cli.mjs');
const MCP_PATH = path.join(ROOT_DIR, 'mcp', 'dea-mcp-server.mjs');
const PKG_VERSION: string = JSON.parse(
  fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8')
).version;

function runCli(args: string[]): string {
  return execFileSync(process.execPath, [CLI_PATH, ...args], {
    cwd: ROOT_DIR,
    encoding: 'utf8',
    timeout: 15000,
  });
}

class McpTestClient {
  private proc: ReturnType<typeof spawn>;
  private rl: readline.Interface;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

  constructor() {
    this.proc = spawn(process.execPath, [MCP_PATH], {
      cwd: ROOT_DIR,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.rl = readline.createInterface({ input: this.proc.stdout! });
    this.rl.on('line', (line) => {
      if (!line.trim()) return;
      try {
        const msg = JSON.parse(line);
        const entry = this.pending.get(msg.id);
        if (entry) {
          this.pending.delete(msg.id);
          if (msg.error) {
            entry.reject(new Error(msg.error.message || 'MCP error'));
          } else {
            entry.resolve(msg.result);
          }
        }
      } catch {
        // Ignore non-JSON lines
      }
    });
  }

  request<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`MCP request timed out: ${method}`));
      }, 10000);
      this.pending.set(id, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val as T);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this.proc.stdin!.write(
        JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'
      );
    });
  }

  close(): void {
    this.rl.close();
    this.proc.kill();
  }
}

describe('DEA E2E Suite — CLI, MCP Server & Roundtrip', () => {
  let tmpDir: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dea-e2e-'));
  });

  afterAll(() => {
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('executes full CLI modeling lifecycle and DDL roundtrip on .ndm.json', () => {
    const modelFile = path.join(tmpDir, 'cli-commerce.ndm.json');

    // 1. Init model
    runCli(['init', modelFile, '--name', 'E2E Commerce', '--dialect', 'postgresql', '--version', '19']);
    expect(fs.existsSync(modelFile)).toBe(true);

    // 2. Add tables & columns
    runCli(['add-table', modelFile, 'users', '--logical', '회원', '--comment', '사용자 마스터']);
    runCli(['add-column', modelFile, 'users', 'user_id', 'BIGSERIAL', '--pk', '--ai', '--logical', '회원 ID']);
    runCli(['add-column', modelFile, 'users', 'email', 'VARCHAR', '--length', '180', '--nn', '--uq']);
    runCli(['modify-column', modelFile, 'users', 'email', '--length', '255']);
    runCli(['add-index', modelFile, 'users', 'idx_users_email', 'email', '--unique']);

    runCli(['add-table', modelFile, 'orders', '--logical', '주문']);
    runCli(['add-column', modelFile, 'orders', 'order_id', 'BIGSERIAL', '--pk', '--ai']);
    runCli(['add-column', modelFile, 'orders', 'total_amount', 'NUMERIC', '--length', '12,2', '--nn']);

    // 3. Add relation, view, note, layer
    runCli(['add-relation', modelFile, 'users', 'orders', '--card', '1:N', '--on-delete', 'RESTRICT']);
    runCli(['add-view', modelFile, 'v_recent_orders', 'SELECT * FROM orders ORDER BY order_id DESC;']);
    runCli(['add-note', modelFile, '설계 메모', 'E2E 테스트용 메모']);
    runCli(['add-layer', modelFile, 'Core Domain', '--x', '20', '--y', '20', '--w', '500', '--h', '360']);

    // 4. Auto-layout, validate, inspect
    runCli(['auto-layout', modelFile]);
    const validateOut = runCli(['validate', modelFile]);
    expect(validateOut).toContain('ok');

    const inspectOut = runCli(['inspect', modelFile]);
    expect(inspectOut).toContain('users');
    expect(inspectOut).toContain('orders');
    expect(inspectOut).toContain('v_recent_orders');

    // 5. Export DDL & roundtrip parse/diff
    const pgDdl = runCli(['export-ddl', modelFile, '--dialect', 'postgresql']);
    expect(pgDdl).toContain('CREATE TABLE "users"');
    expect(pgDdl).toContain('CREATE TABLE "orders"');
    expect(pgDdl).toContain('FOREIGN KEY');
    expect(pgDdl).toContain('CREATE VIEW "v_recent_orders"');

    const parsed = parseSqlDDL(pgDdl);
    expect(parsed.tables.map((t) => t.name).sort()).toEqual(['orders', 'users']);
    expect(parsed.relations.length).toBeGreaterThanOrEqual(1);

    const rawModel = JSON.parse(fs.readFileSync(modelFile, 'utf8'));
    const diff = compareSchemas(rawModel.diagrams[0].tables, parsed.tables, 'postgresql');
    expect(diff.changes.filter((c) => c.kind === 'add_table' || c.kind === 'drop_table')).toHaveLength(0);

    // 6. Drop column & table cleanly
    runCli(['drop-column', modelFile, 'orders', 'total_amount']);
    runCli(['drop-table', modelFile, 'orders']);
    const afterDrop = JSON.parse(fs.readFileSync(modelFile, 'utf8'));
    expect(afterDrop.diagrams[0].tables.map((t: { name: string }) => t.name)).toEqual(['users']);
    expect(afterDrop.diagrams[0].relations).toHaveLength(0);
  });

  it('communicates end-to-end with DEA MCP server over stdio JSON-RPC 2.0', async () => {
    const client = new McpTestClient();
    const modelFile = path.join(tmpDir, 'mcp-hr.ndm.json');

    try {
      // 1. Initialize & check dynamic package version
      const initRes = await client.request<{
        serverInfo: { name: string; version: string };
      }>('initialize', {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'vitest-e2e', version: '1.0.0' },
      });
      expect(initRes.serverInfo.name).toBe('dea-modeler-mcp');
      expect(initRes.serverInfo.version).toBe(PKG_VERSION);

      // 2. List tools
      const listRes = await client.request<{ tools: Array<{ name: string }> }>('tools/list');
      expect(listRes.tools.length).toBe(14);
      expect(listRes.tools.some((t) => t.name === 'dea_create_model')).toBe(true);
      expect(listRes.tools.some((t) => t.name === 'dea_export_ddl')).toBe(true);

      // 3. Create model, add tables/columns/relations, validate, export DDL
      await client.request('tools/call', {
        name: 'dea_create_model',
        arguments: { file: modelFile, name: 'MCP HR', dialect: 'mysql', version: '9.7 LTS' },
      });
      await client.request('tools/call', {
        name: 'dea_add_table',
        arguments: { file: modelFile, table: 'departments', logical: '부서' },
      });
      await client.request('tools/call', {
        name: 'dea_add_column',
        arguments: { file: modelFile, table: 'departments', column: 'dept_id', type: 'BIGINT', pk: true, ai: true },
      });
      await client.request('tools/call', {
        name: 'dea_add_table',
        arguments: { file: modelFile, table: 'employees', logical: '직원' },
      });
      await client.request('tools/call', {
        name: 'dea_add_column',
        arguments: { file: modelFile, table: 'employees', column: 'emp_id', type: 'BIGINT', pk: true, ai: true },
      });
      await client.request('tools/call', {
        name: 'dea_add_relation',
        arguments: { file: modelFile, parentTable: 'departments', childTable: 'employees', card: '1:N' },
      });
      await client.request('tools/call', {
        name: 'dea_auto_layout',
        arguments: { file: modelFile },
      });

      const valRes = await client.request<{ content: Array<{ text: string }> }>('tools/call', {
        name: 'dea_validate_model',
        arguments: { file: modelFile },
      });
      expect(valRes.content[0].text).toContain('ok');

      const ddlRes = await client.request<{ content: Array<{ text: string }> }>('tools/call', {
        name: 'dea_export_ddl',
        arguments: { file: modelFile, dialect: 'mysql' },
      });
      expect(ddlRes.content[0].text).toContain('CREATE TABLE `departments`');
      expect(ddlRes.content[0].text).toContain('CREATE TABLE `employees`');
      expect(ddlRes.content[0].text).toContain('FOREIGN KEY');
    } finally {
      client.close();
    }
  });
});
