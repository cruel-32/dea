#!/usr/bin/env node
/**
 * DEA CLI — Deterministic Model Manipulation Tool for .ndm.json files
 * Part of DEA (Data Engineer Anything) — MIT License
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TABLE_COLORS = [
  '#2563eb', '#0891b2', '#059669', '#7c3aed',
  '#db2777', '#d97706', '#dc2626', '#475569',
];

const DEFAULT_VERSIONS = {
  mysql: '9.7 LTS',
  postgresql: '19',
  mariadb: '12.2 LTS',
  oracle: '26ai',
  sqlserver: '2025',
  sqlite: '3.51',
  mongodb: '8.2',
  oceanbase: '4.4 (MySQL)',
  snowflake: 'Cloud (2026)',
  clickhouse: '26.8 LTS',
  cockroachdb: '26.1',
  redis: '8.2',
};

const QUOTES = {
  mysql: ['`', '`'],
  mariadb: ['`', '`'],
  oceanbase: ['`', '`'],
  clickhouse: ['`', '`'],
  sqlserver: ['[', ']'],
  postgresql: ['"', '"'],
  oracle: ['"', '"'],
  sqlite: ['"', '"'],
  snowflake: ['"', '"'],
  cockroachdb: ['"', '"'],
  mongodb: ['"', '"'],
  redis: ['"', '"'],
};

const uid = (prefix) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

export function loadModel(filePath) {
  const abs = path.resolve(filePath);
  const raw = fs.readFileSync(abs, 'utf8');
  const model = JSON.parse(raw);
  if (!Array.isArray(model.diagrams) || model.diagrams.length === 0) {
    throw new Error('Invalid .ndm.json: missing diagrams[]');
  }
  for (const d of model.diagrams) {
    d.tables = d.tables || [];
    d.views = d.views || [];
    d.relations = d.relations || [];
    d.notes = d.notes || [];
    d.layers = d.layers || [];
  }
  return model;
}

export function saveModel(filePath, model) {
  const abs = path.resolve(filePath);
  model.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, JSON.stringify(model, null, 2) + '\n', 'utf8');
  return abs;
}

export function getActiveDiagram(model, diagramNameOrId) {
  if (diagramNameOrId) {
    const found = model.diagrams.find(
      (d) => d.id === diagramNameOrId || d.name.toLowerCase() === diagramNameOrId.toLowerCase()
    );
    if (!found) throw new Error(`Diagram not found: ${diagramNameOrId}`);
    return found;
  }
  return model.diagrams.find((d) => d.id === model.activeDiagramId) || model.diagrams[0];
}

export function createModelData({
  name = 'Untitled Model',
  dialect = 'postgresql',
  version,
  modelType = 'physical',
  notation = 'crowsfoot',
}) {
  const diagId = uid('diag');
  return {
    id: uid('model'),
    name,
    modelType,
    dialect,
    dialectVersion: version || DEFAULT_VERSIONS[dialect] || 'latest',
    notation,
    routingMode: 'bezier',
    activeDiagramId: diagId,
    updatedAt: new Date().toISOString(),
    diagrams: [
      {
        id: diagId,
        name: 'Main ERD',
        tables: [],
        views: [],
        relations: [],
        notes: [],
        layers: [],
      },
    ],
  };
}

export function autoLayoutDiagram(diag) {
  const tables = diag.tables;
  if (tables.length === 0) return diag;
  const inDeg = new Map(tables.map((t) => [t.id, 0]));
  const adj = new Map(tables.map((t) => [t.id, []]));
  for (const r of diag.relations) {
    if (r.sourceTableId === r.targetTableId) continue;
    adj.get(r.sourceTableId)?.push(r.targetTableId);
    inDeg.set(r.targetTableId, (inDeg.get(r.targetTableId) || 0) + 1);
  }
  const levels = new Map();
  const queue = [];
  for (const [id, deg] of inDeg.entries()) {
    if (deg === 0) {
      queue.push(id);
      levels.set(id, 0);
    }
  }
  while (queue.length > 0) {
    const curr = queue.shift();
    const lvl = levels.get(curr) || 0;
    for (const nxt of adj.get(curr) || []) {
      levels.set(nxt, Math.max(levels.get(nxt) || 0, lvl + 1));
      const rem = (inDeg.get(nxt) || 1) - 1;
      inDeg.set(nxt, rem);
      if (rem === 0) queue.push(nxt);
    }
  }
  for (const t of tables) if (!levels.has(t.id)) levels.set(t.id, 0);

  const grouped = new Map();
  for (const t of tables) {
    const l = levels.get(t.id) || 0;
    if (!grouped.has(l)) grouped.set(l, []);
    grouped.get(l).push(t);
  }

  const sortedLevels = [...grouped.keys()].sort((a, b) => a - b);
  sortedLevels.forEach((lvl, colIdx) => {
    let y = 80;
    for (const t of grouped.get(lvl)) {
      t.x = 80 + colIdx * 340;
      t.y = y;
      y += 40 + Math.max(1, t.columns.length) * 28 + 60;
    }
  });
  return diag;
}

export function validateModel(model) {
  const errors = [];
  const warnings = [];
  for (const d of model.diagrams) {
    const tableIds = new Set();
    const tableNames = new Set();
    const tableMap = new Map();
    for (const t of d.tables) {
      if (tableIds.has(t.id)) errors.push(`[${d.name}] Duplicate table id: ${t.id}`);
      if (tableNames.has(t.name.toLowerCase())) warnings.push(`[${d.name}] Duplicate table name: ${t.name}`);
      tableIds.add(t.id);
      tableNames.add(t.name.toLowerCase());
      tableMap.set(t.id, t);
      if (!t.columns.some((c) => c.isPrimaryKey)) {
        warnings.push(`[${d.name}] Table "${t.name}" has no PRIMARY KEY`);
      }
      const colIds = new Set();
      for (const c of t.columns) {
        if (colIds.has(c.id)) errors.push(`[${d.name}] Duplicate column id "${c.id}" in "${t.name}"`);
        colIds.add(c.id);
      }
    }
    for (const r of d.relations) {
      const src = tableMap.get(r.sourceTableId);
      const tgt = tableMap.get(r.targetTableId);
      if (!src) errors.push(`[${d.name}] Relation "${r.name}" references missing source table ${r.sourceTableId}`);
      if (!tgt) errors.push(`[${d.name}] Relation "${r.name}" references missing target table ${r.targetTableId}`);
      if (src && !src.columns.some((c) => c.id === r.sourceColumnId)) {
        errors.push(`[${d.name}] Relation "${r.name}" references missing source column ${r.sourceColumnId}`);
      }
      if (tgt && !tgt.columns.some((c) => c.id === r.targetColumnId)) {
        errors.push(`[${d.name}] Relation "${r.name}" references missing target column ${r.targetColumnId}`);
      }
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

export function exportBasicDDL(model, diag, dialectOverride) {
  const dialect = dialectOverride || model.dialect || 'postgresql';
  const [qs, qe] = QUOTES[dialect] || ['"', '"'];
  const q = (s) => `${qs}${s}${qe}`;
  const lines = [
    `-- DEA Generated DDL (${dialect} ${model.dialectVersion || ''})`,
    `-- Model: ${model.name} / Diagram: ${diag.name}`,
    '',
  ];
  const tableMap = new Map(diag.tables.map((t) => [t.id, t]));
  for (const t of diag.tables) {
    lines.push(`CREATE TABLE ${q(t.name)} (`);
    const cols = t.columns.map((c) => {
      const typeStr = c.length ? `${c.type}(${c.length})` : c.type;
      const parts = [`  ${q(c.name)}`, typeStr];
      if (c.isNotNull || c.isPrimaryKey) parts.push('NOT NULL');
      if (c.isAutoIncrement && (dialect === 'mysql' || dialect === 'mariadb')) parts.push('AUTO_INCREMENT');
      if (c.isUnique && !c.isPrimaryKey) parts.push('UNIQUE');
      if (c.defaultValue) parts.push(`DEFAULT ${c.defaultValue}`);
      return parts.join(' ');
    });
    const pks = t.columns.filter((c) => c.isPrimaryKey);
    if (pks.length > 0) cols.push(`  PRIMARY KEY (${pks.map((c) => q(c.name)).join(', ')})`);
    lines.push(cols.join(',\n'));
    lines.push(');\n');
  }
  for (const r of diag.relations) {
    const s = tableMap.get(r.sourceTableId);
    const t = tableMap.get(r.targetTableId);
    const sc = s?.columns.find((c) => c.id === r.sourceColumnId);
    const tc = t?.columns.find((c) => c.id === r.targetColumnId);
    if (s && t && sc && tc) {
      lines.push(
        `ALTER TABLE ${q(t.name)} ADD CONSTRAINT ${q(r.name)} FOREIGN KEY (${q(tc.name)}) REFERENCES ${q(s.name)} (${q(sc.name)}) ON DELETE ${r.onDelete || 'RESTRICT'} ON UPDATE ${r.onUpdate || 'CASCADE'};`
      );
    }
  }
  for (const v of diag.views || []) {
    lines.push(`\nCREATE VIEW ${q(v.name)} AS\n${v.sql.trim().replace(/;+$/, '')};`);
  }
  return lines.join('\n') + '\n';
}

export function runCommand(cmd, positional, flags) {
  if (!cmd || cmd === 'help' || cmd === '--help') {
    return {
      usage: 'node dea-cli.mjs <command> <file.ndm.json> [args...] [--flags]',
      commands: [
        'init <file> [--name ...] [--dialect postgresql] [--version 19] [--type physical]',
        'inspect <file> [--diagram ...]',
        'validate <file>',
        'add-diagram <file> <name>',
        'add-table <file> <table> [--logical ...] [--comment ...] [--color ...]',
        'rename-table <file> <oldName> <newName>',
        'drop-table <file> <table>',
        'add-column <file> <table> <col> <type> [--length ...] [--pk] [--fk] [--nn] [--uq] [--ai] [--default ...] [--logical ...] [--comment ...]',
        'modify-column <file> <table> <col> [--rename ...] [--type ...] [--length ...] [--pk true|false] [--nn true|false] [--uq true|false] [--default ...]',
        'drop-column <file> <table> <col>',
        'add-index <file> <table> <idxName> <col1,col2> [--unique]',
        'drop-index <file> <table> <idxName>',
        'add-relation <file> <parentTable> <childTable> [--parent-col ...] [--child-col ...] [--name ...] [--card 1:N] [--identifying] [--on-delete RESTRICT] [--on-update CASCADE]',
        'drop-relation <file> <relNameOrId>',
        'add-view <file> <viewName> <sql>',
        'drop-view <file> <viewName>',
        'add-note <file> <title> <content>',
        'add-layer <file> <title> [--x 40 --y 40 --w 420 --h 300]',
        'auto-layout <file>',
        'export-ddl <file> [--dialect ...]',
      ],
    };
  }

  const file = positional[0];
  if (!file) throw new Error('Missing <file.ndm.json> argument');

  if (cmd === 'init') {
    const model = createModelData({
      name: flags.name || path.basename(file, '.ndm.json'),
      dialect: flags.dialect || 'postgresql',
      version: flags.version,
      modelType: flags.type || 'physical',
      notation: flags.notation || 'crowsfoot',
    });
    const saved = saveModel(file, model);
    return { ok: true, file: saved, modelId: model.id, dialect: `${model.dialect} ${model.dialectVersion}` };
  }

  const model = loadModel(file);
  const diag = getActiveDiagram(model, flags.diagram);

  if (cmd === 'inspect') {
    return {
      name: model.name,
      dialect: model.dialect,
      dialectVersion: model.dialectVersion,
      modelType: model.modelType,
      activeDiagram: diag.name,
      diagrams: model.diagrams.map((d) => ({
        id: d.id,
        name: d.name,
        tables: d.tables.length,
        views: d.views.length,
        relations: d.relations.length,
      })),
      tables: diag.tables.map((t) => ({
        name: t.name,
        logicalName: t.logicalName,
        columns: t.columns.map((c) => ({
          name: c.name,
          type: c.length ? `${c.type}(${c.length})` : c.type,
          pk: c.isPrimaryKey,
          fk: c.isForeignKey,
          nn: c.isNotNull,
        })),
      })),
      relations: diag.relations.map((r) => ({
        id: r.id,
        name: r.name,
        cardinality: r.cardinality,
      })),
      views: diag.views.map((v) => v.name),
    };
  }

  if (cmd === 'validate') {
    return validateModel(model);
  }

  if (cmd === 'add-diagram') {
    const name = positional[1];
    if (!name) throw new Error('Missing diagram name');
    const newDiag = { id: uid('diag'), name, tables: [], views: [], relations: [], notes: [], layers: [] };
    model.diagrams.push(newDiag);
    model.activeDiagramId = newDiag.id;
    saveModel(file, model);
    return { ok: true, diagram: newDiag.name, id: newDiag.id };
  }

  if (cmd === 'add-table') {
    const tableName = positional[1];
    if (!tableName) throw new Error('Missing table name');
    if (diag.tables.some((t) => t.name.toLowerCase() === tableName.toLowerCase())) {
      throw new Error(`Table already exists: ${tableName}`);
    }
    const idx = diag.tables.length;
    const tbl = {
      id: uid('tbl'),
      name: tableName,
      logicalName: flags.logical || tableName,
      comment: flags.comment || '',
      x: Number(flags.x) || 80 + (idx % 3) * 340,
      y: Number(flags.y) || 80 + Math.floor(idx / 3) * 280,
      width: 265,
      color: flags.color || TABLE_COLORS[idx % TABLE_COLORS.length],
      columns: [],
      indexes: [],
    };
    diag.tables.push(tbl);
    saveModel(file, model);
    return { ok: true, table: tbl.name, id: tbl.id };
  }

  if (cmd === 'rename-table') {
    const [, oldName, newName] = positional;
    const tbl = diag.tables.find((t) => t.name.toLowerCase() === oldName?.toLowerCase());
    if (!tbl) throw new Error(`Table not found: ${oldName}`);
    tbl.name = newName;
    if (flags.logical) tbl.logicalName = flags.logical;
    saveModel(file, model);
    return { ok: true, oldName, newName };
  }

  if (cmd === 'drop-table') {
    const tableName = positional[1];
    const tbl = diag.tables.find((t) => t.name.toLowerCase() === tableName?.toLowerCase());
    if (!tbl) throw new Error(`Table not found: ${tableName}`);
    diag.tables = diag.tables.filter((t) => t.id !== tbl.id);
    diag.relations = diag.relations.filter((r) => r.sourceTableId !== tbl.id && r.targetTableId !== tbl.id);
    saveModel(file, model);
    return { ok: true, dropped: tbl.name };
  }

  if (cmd === 'add-column') {
    const [, tableName, colName, colType] = positional;
    const tbl = diag.tables.find((t) => t.name.toLowerCase() === tableName?.toLowerCase());
    if (!tbl) throw new Error(`Table not found: ${tableName}`);
    if (!colName || !colType) throw new Error('Usage: add-column <file> <table> <col> <type>');
    const col = {
      id: uid('col'),
      name: colName,
      logicalName: flags.logical || colName,
      type: colType.toUpperCase(),
      length: flags.length ? String(flags.length) : undefined,
      isPrimaryKey: Boolean(flags.pk),
      isForeignKey: Boolean(flags.fk),
      isNotNull: Boolean(flags.nn || flags.pk),
      isUnique: Boolean(flags.uq || flags.pk),
      isAutoIncrement: Boolean(flags.ai),
      defaultValue: flags.default ? String(flags.default) : undefined,
      comment: flags.comment ? String(flags.comment) : undefined,
    };
    tbl.columns.push(col);
    saveModel(file, model);
    return { ok: true, table: tbl.name, column: col.name, id: col.id };
  }

  if (cmd === 'modify-column') {
    const [, tableName, colName] = positional;
    const tbl = diag.tables.find((t) => t.name.toLowerCase() === tableName?.toLowerCase());
    if (!tbl) throw new Error(`Table not found: ${tableName}`);
    const col = tbl.columns.find((c) => c.name.toLowerCase() === colName?.toLowerCase());
    if (!col) throw new Error(`Column not found: ${tableName}.${colName}`);
    if (flags.rename) col.name = String(flags.rename);
    if (flags.type) col.type = String(flags.type).toUpperCase();
    if (flags.length !== undefined) col.length = flags.length === '' ? undefined : String(flags.length);
    if (flags.pk !== undefined) col.isPrimaryKey = flags.pk === true || flags.pk === 'true';
    if (flags.fk !== undefined) col.isForeignKey = flags.fk === true || flags.fk === 'true';
    if (flags.nn !== undefined) col.isNotNull = flags.nn === true || flags.nn === 'true';
    if (flags.uq !== undefined) col.isUnique = flags.uq === true || flags.uq === 'true';
    if (flags.ai !== undefined) col.isAutoIncrement = flags.ai === true || flags.ai === 'true';
    if (flags.default !== undefined) col.defaultValue = String(flags.default);
    if (flags.logical !== undefined) col.logicalName = String(flags.logical);
    if (flags.comment !== undefined) col.comment = String(flags.comment);
    saveModel(file, model);
    return { ok: true, table: tbl.name, column: col.name };
  }

  if (cmd === 'drop-column') {
    const [, tableName, colName] = positional;
    const tbl = diag.tables.find((t) => t.name.toLowerCase() === tableName?.toLowerCase());
    if (!tbl) throw new Error(`Table not found: ${tableName}`);
    const col = tbl.columns.find((c) => c.name.toLowerCase() === colName?.toLowerCase());
    if (!col) throw new Error(`Column not found: ${tableName}.${colName}`);
    tbl.columns = tbl.columns.filter((c) => c.id !== col.id);
    diag.relations = diag.relations.filter((r) => r.sourceColumnId !== col.id && r.targetColumnId !== col.id);
    saveModel(file, model);
    return { ok: true, dropped: `${tbl.name}.${col.name}` };
  }

  if (cmd === 'add-index') {
    const [, tableName, idxName, colsCsv] = positional;
    const tbl = diag.tables.find((t) => t.name.toLowerCase() === tableName?.toLowerCase());
    if (!tbl) throw new Error(`Table not found: ${tableName}`);
    const cols = String(colsCsv || '').split(',').map((s) => s.trim()).filter(Boolean);
    tbl.indexes.push({ id: uid('idx'), name: idxName, columns: cols, isUnique: Boolean(flags.unique) });
    saveModel(file, model);
    return { ok: true, table: tbl.name, index: idxName, columns: cols };
  }

  if (cmd === 'drop-index') {
    const [, tableName, idxName] = positional;
    const tbl = diag.tables.find((t) => t.name.toLowerCase() === tableName?.toLowerCase());
    if (!tbl) throw new Error(`Table not found: ${tableName}`);
    tbl.indexes = tbl.indexes.filter((i) => i.name !== idxName);
    saveModel(file, model);
    return { ok: true, dropped: idxName };
  }

  if (cmd === 'add-relation') {
    const [, parentName, childName] = positional;
    const src = diag.tables.find((t) => t.name.toLowerCase() === parentName?.toLowerCase());
    const tgt = diag.tables.find((t) => t.name.toLowerCase() === childName?.toLowerCase());
    if (!src || !tgt) throw new Error(`Table not found: ${parentName} -> ${childName}`);
    const srcCol = flags['parent-col']
      ? src.columns.find((c) => c.name.toLowerCase() === String(flags['parent-col']).toLowerCase())
      : src.columns.find((c) => c.isPrimaryKey) || src.columns[0];
    if (!srcCol) throw new Error(`No parent column found on ${src.name}`);

    const childColName = flags['child-col'] ? String(flags['child-col']) : `${src.name.replace(/s$/, '')}_${srcCol.name}`;
    let tgtCol = tgt.columns.find((c) => c.name.toLowerCase() === childColName.toLowerCase());
    if (!tgtCol) {
      tgtCol = {
        id: uid('col'),
        name: childColName,
        logicalName: `${src.logicalName || src.name} ID`,
        type: srcCol.type.replace('SERIAL', 'INT'),
        length: srcCol.length,
        isPrimaryKey: false,
        isForeignKey: true,
        isNotNull: true,
        isUnique: false,
        isAutoIncrement: false,
      };
      tgt.columns.push(tgtCol);
    } else {
      tgtCol.isForeignKey = true;
    }

    const rel = {
      id: uid('rel'),
      name: flags.name || `fk_${tgt.name}_${tgtCol.name}`,
      sourceTableId: src.id,
      sourceColumnId: srcCol.id,
      targetTableId: tgt.id,
      targetColumnId: tgtCol.id,
      cardinality: flags.card || '1:N',
      identifying: Boolean(flags.identifying),
      onDelete: flags['on-delete'] || 'RESTRICT',
      onUpdate: flags['on-update'] || 'CASCADE',
    };
    diag.relations.push(rel);
    saveModel(file, model);
    return { ok: true, relation: rel.name, from: `${src.name}.${srcCol.name}`, to: `${tgt.name}.${tgtCol.name}` };
  }

  if (cmd === 'drop-relation') {
    const target = positional[1];
    const before = diag.relations.length;
    diag.relations = diag.relations.filter((r) => r.id !== target && r.name !== target);
    if (diag.relations.length === before) throw new Error(`Relation not found: ${target}`);
    saveModel(file, model);
    return { ok: true, dropped: target };
  }

  if (cmd === 'add-view') {
    const [, viewName, sql] = positional;
    const view = {
      id: uid('view'),
      name: viewName,
      sql: sql || 'SELECT 1;',
      x: 80 + diag.views.length * 300,
      y: 560,
      width: 265,
      color: '#0e7490',
    };
    diag.views.push(view);
    saveModel(file, model);
    return { ok: true, view: view.name, id: view.id };
  }

  if (cmd === 'drop-view') {
    const viewName = positional[1];
    diag.views = diag.views.filter((v) => v.name.toLowerCase() !== viewName?.toLowerCase());
    saveModel(file, model);
    return { ok: true, dropped: viewName };
  }

  if (cmd === 'add-note') {
    const [, title, content] = positional;
    const note = {
      id: uid('note'),
      title: title || 'Note',
      content: content || '',
      x: Number(flags.x) || 60,
      y: Number(flags.y) || 60,
      width: 260,
      height: 110,
      color: '#fef3c7',
    };
    diag.notes.push(note);
    saveModel(file, model);
    return { ok: true, note: note.title, id: note.id };
  }

  if (cmd === 'add-layer') {
    const title = positional[1] || 'Domain Layer';
    const layer = {
      id: uid('layer'),
      title,
      x: Number(flags.x) || 40,
      y: Number(flags.y) || 40,
      width: Number(flags.w) || 420,
      height: Number(flags.h) || 300,
      color: 'rgba(37, 99, 235, 0.08)',
    };
    diag.layers.push(layer);
    saveModel(file, model);
    return { ok: true, layer: layer.title, id: layer.id };
  }

  if (cmd === 'auto-layout') {
    autoLayoutDiagram(diag);
    saveModel(file, model);
    return { ok: true, laidOutTables: diag.tables.length };
  }

  if (cmd === 'export-ddl') {
    return { ok: true, ddl: exportBasicDDL(model, diag, flags.dialect) };
  }

  throw new Error(`Unknown command: ${cmd}`);
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  try {
    const [cmd, ...rest] = process.argv.slice(2);
    const { positional, flags } = parseArgs(rest);
    const result = runCommand(cmd, positional, flags);
    if (cmd === 'export-ddl' && result.ddl) {
      process.stdout.write(result.ddl);
    } else {
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    }
  } catch (err) {
    process.stderr.write(JSON.stringify({ ok: false, error: err.message }) + '\n');
    process.exit(1);
  }
}
