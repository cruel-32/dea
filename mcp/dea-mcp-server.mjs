#!/usr/bin/env node
/**
 * DEA MCP Server — Model Context Protocol (stdio JSON-RPC 2.0)
 * Exposes structured database modeling tools for Claude Code, Codex, and MCP clients.
 * License: MIT
 */
import fs from 'node:fs';
import readline from 'node:readline';
import { runCommand } from '../skills/dea-modeler/scripts/dea-cli.mjs';

let pkgVersion = '0.0.0';
try {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  if (pkg.version) pkgVersion = pkg.version;
} catch {
  // Ignore when packaged standalone
}

const SERVER_INFO = {
  name: 'dea-modeler-mcp',
  version: pkgVersion,
};

const TOOLS = [
  {
    name: 'dea_create_model',
    description: 'Create a new DEA .ndm.json data model file with target DBMS and version.',
    inputSchema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', description: 'Absolute or relative path to .ndm.json file' },
        name: { type: 'string' },
        dialect: { type: 'string', description: 'mysql, postgresql, mariadb, oracle, sqlserver, sqlite, mongodb, oceanbase, snowflake, clickhouse, cockroachdb, redis' },
        version: { type: 'string' },
        modelType: { type: 'string', enum: ['physical', 'logical', 'conceptual'] },
      },
    },
  },
  {
    name: 'dea_inspect_model',
    description: 'Inspect tables, columns, relations, and views inside a .ndm.json model.',
    inputSchema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string' },
        diagram: { type: 'string' },
      },
    },
  },
  {
    name: 'dea_validate_model',
    description: 'Validate a .ndm.json model for duplicate IDs, missing PKs, and broken foreign keys.',
    inputSchema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string' } },
    },
  },
  {
    name: 'dea_add_table',
    description: 'Add a new table entity to a .ndm.json diagram.',
    inputSchema: {
      type: 'object',
      required: ['file', 'table'],
      properties: {
        file: { type: 'string' },
        table: { type: 'string' },
        logical: { type: 'string' },
        comment: { type: 'string' },
        color: { type: 'string' },
        diagram: { type: 'string' },
      },
    },
  },
  {
    name: 'dea_drop_table',
    description: 'Delete a table and its attached foreign key relations from a .ndm.json diagram.',
    inputSchema: {
      type: 'object',
      required: ['file', 'table'],
      properties: { file: { type: 'string' }, table: { type: 'string' }, diagram: { type: 'string' } },
    },
  },
  {
    name: 'dea_add_column',
    description: 'Add a column to an existing table in a .ndm.json diagram.',
    inputSchema: {
      type: 'object',
      required: ['file', 'table', 'column', 'type'],
      properties: {
        file: { type: 'string' },
        table: { type: 'string' },
        column: { type: 'string' },
        type: { type: 'string' },
        length: { type: 'string' },
        pk: { type: 'boolean' },
        fk: { type: 'boolean' },
        nn: { type: 'boolean' },
        uq: { type: 'boolean' },
        ai: { type: 'boolean' },
        default: { type: 'string' },
        logical: { type: 'string' },
        comment: { type: 'string' },
        diagram: { type: 'string' },
      },
    },
  },
  {
    name: 'dea_modify_column',
    description: 'Modify an existing column definition (rename, type, length, constraints, default).',
    inputSchema: {
      type: 'object',
      required: ['file', 'table', 'column'],
      properties: {
        file: { type: 'string' },
        table: { type: 'string' },
        column: { type: 'string' },
        rename: { type: 'string' },
        type: { type: 'string' },
        length: { type: 'string' },
        pk: { type: 'boolean' },
        nn: { type: 'boolean' },
        uq: { type: 'boolean' },
        default: { type: 'string' },
        logical: { type: 'string' },
        comment: { type: 'string' },
      },
    },
  },
  {
    name: 'dea_drop_column',
    description: 'Remove a column and any attached FK relations from a table.',
    inputSchema: {
      type: 'object',
      required: ['file', 'table', 'column'],
      properties: { file: { type: 'string' }, table: { type: 'string' }, column: { type: 'string' } },
    },
  },
  {
    name: 'dea_add_index',
    description: 'Add an index (normal or unique) to a table.',
    inputSchema: {
      type: 'object',
      required: ['file', 'table', 'indexName', 'columns'],
      properties: {
        file: { type: 'string' },
        table: { type: 'string' },
        indexName: { type: 'string' },
        columns: { type: 'array', items: { type: 'string' } },
        unique: { type: 'boolean' },
      },
    },
  },
  {
    name: 'dea_add_relation',
    description: 'Create a foreign key relation between parentTable and childTable (auto-creates FK column if needed).',
    inputSchema: {
      type: 'object',
      required: ['file', 'parentTable', 'childTable'],
      properties: {
        file: { type: 'string' },
        parentTable: { type: 'string' },
        childTable: { type: 'string' },
        parentCol: { type: 'string' },
        childCol: { type: 'string' },
        name: { type: 'string' },
        cardinality: { type: 'string', enum: ['1:1', '1:N', '0..1:N', 'N:M'] },
        identifying: { type: 'boolean' },
        onDelete: { type: 'string', enum: ['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL'] },
        onUpdate: { type: 'string', enum: ['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL'] },
      },
    },
  },
  {
    name: 'dea_drop_relation',
    description: 'Remove a foreign key relation by name or ID.',
    inputSchema: {
      type: 'object',
      required: ['file', 'relation'],
      properties: { file: { type: 'string' }, relation: { type: 'string' } },
    },
  },
  {
    name: 'dea_add_view',
    description: 'Add a SQL VIEW entity to a .ndm.json diagram.',
    inputSchema: {
      type: 'object',
      required: ['file', 'viewName', 'sql'],
      properties: { file: { type: 'string' }, viewName: { type: 'string' }, sql: { type: 'string' } },
    },
  },
  {
    name: 'dea_auto_layout',
    description: 'Auto-arrange all tables in a diagram using dependency-level topological layout.',
    inputSchema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string' }, diagram: { type: 'string' } },
    },
  },
  {
    name: 'dea_export_ddl',
    description: 'Export SQL DDL script from a .ndm.json model.',
    inputSchema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string' }, dialect: { type: 'string' }, diagram: { type: 'string' } },
    },
  },
];

function executeTool(name, args = {}) {
  switch (name) {
    case 'dea_create_model':
      return runCommand('init', [args.file], {
        name: args.name,
        dialect: args.dialect,
        version: args.version,
        type: args.modelType,
      });
    case 'dea_inspect_model':
      return runCommand('inspect', [args.file], { diagram: args.diagram });
    case 'dea_validate_model':
      return runCommand('validate', [args.file], {});
    case 'dea_add_table':
      return runCommand('add-table', [args.file, args.table], {
        logical: args.logical,
        comment: args.comment,
        color: args.color,
        diagram: args.diagram,
      });
    case 'dea_drop_table':
      return runCommand('drop-table', [args.file, args.table], { diagram: args.diagram });
    case 'dea_add_column':
      return runCommand('add-column', [args.file, args.table, args.column, args.type], {
        length: args.length,
        pk: args.pk,
        fk: args.fk,
        nn: args.nn,
        uq: args.uq,
        ai: args.ai,
        default: args.default,
        logical: args.logical,
        comment: args.comment,
        diagram: args.diagram,
      });
    case 'dea_modify_column':
      return runCommand('modify-column', [args.file, args.table, args.column], {
        rename: args.rename,
        type: args.type,
        length: args.length,
        pk: args.pk,
        nn: args.nn,
        uq: args.uq,
        default: args.default,
        logical: args.logical,
        comment: args.comment,
      });
    case 'dea_drop_column':
      return runCommand('drop-column', [args.file, args.table, args.column], {});
    case 'dea_add_index':
      return runCommand(
        'add-index',
        [args.file, args.table, args.indexName, Array.isArray(args.columns) ? args.columns.join(',') : ''],
        { unique: args.unique }
      );
    case 'dea_add_relation':
      return runCommand('add-relation', [args.file, args.parentTable, args.childTable], {
        'parent-col': args.parentCol,
        'child-col': args.childCol,
        name: args.name,
        card: args.cardinality,
        identifying: args.identifying,
        'on-delete': args.onDelete,
        'on-update': args.onUpdate,
      });
    case 'dea_drop_relation':
      return runCommand('drop-relation', [args.file, args.relation], {});
    case 'dea_add_view':
      return runCommand('add-view', [args.file, args.viewName, args.sql], {});
    case 'dea_auto_layout':
      return runCommand('auto-layout', [args.file], { diagram: args.diagram });
    case 'dea_export_ddl':
      return runCommand('export-ddl', [args.file], { dialect: args.dialect, diagram: args.diagram });
    default:
      throw new Error(`Unknown MCP tool: ${name}`);
  }
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }

  const { id, method, params } = req;

  if (method === 'notifications/initialized') return;

  if (method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        serverInfo: SERVER_INFO,
        capabilities: { tools: {} },
      },
    });
    return;
  }

  if (method === 'tools/list') {
    send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    return;
  }

  if (method === 'tools/call') {
    try {
      const output = executeTool(params?.name, params?.arguments || {});
      const text = typeof output === 'string' ? output : JSON.stringify(output, null, 2);
      send({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text }],
        },
      });
    } catch (err) {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: err.message }],
        },
      });
    }
    return;
  }

  if (id !== undefined) {
    send({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  }
});
