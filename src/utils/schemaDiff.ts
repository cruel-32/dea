import { DbDialect, Diagram, TableEntity } from '../types/model';
import { DIALECTS } from '../data/dialects';

export interface DiffChange {
  kind: 'add_table' | 'drop_table' | 'add_column' | 'drop_column' | 'modify_column';
  tableName: string;
  columnName?: string;
  detail: string;
  sql: string;
}

export interface SchemaDiffResult {
  changes: DiffChange[];
  migrationSql: string;
}

const q = (name: string, dialect: DbDialect): string => {
  const { quoteStart, quoteEnd } = DIALECTS[dialect];
  return `${quoteStart}${name}${quoteEnd}`;
};

const colTypeStr = (type: string, length?: string) => (length ? `${type}(${length})` : type);

export function compareSchemas(
  sourceTables: TableEntity[],
  targetTables: TableEntity[],
  dialect: DbDialect
): SchemaDiffResult {
  const changes: DiffChange[] = [];
  const srcMap = new Map(sourceTables.map((t) => [t.name.toLowerCase(), t]));
  const tgtMap = new Map(targetTables.map((t) => [t.name.toLowerCase(), t]));

  // Tables present in source (current model) but missing in target -> CREATE TABLE
  for (const [key, src] of srcMap.entries()) {
    if (!tgtMap.has(key)) {
      const colDefs = src.columns.map((c) => {
        const parts = [`  ${q(c.name, dialect)}`, colTypeStr(c.type, c.length)];
        if (c.isNotNull || c.isPrimaryKey) parts.push('NOT NULL');
        if (c.defaultValue) parts.push(`DEFAULT ${c.defaultValue}`);
        return parts.join(' ');
      });
      const pks = src.columns.filter((c) => c.isPrimaryKey);
      if (pks.length > 0) {
        colDefs.push(`  PRIMARY KEY (${pks.map((c) => q(c.name, dialect)).join(', ')})`);
      }
      const sql = `CREATE TABLE ${q(src.name, dialect)} (\n${colDefs.join(',\n')}\n);`;
      changes.push({
        kind: 'add_table',
        tableName: src.name,
        detail: `새 테이블 추가 (${src.columns.length}개 컬럼)`,
        sql,
      });
      continue;
    }

    // Both exist -> compare columns
    const tgt = tgtMap.get(key)!;
    const srcCols = new Map(src.columns.map((c) => [c.name.toLowerCase(), c]));
    const tgtCols = new Map(tgt.columns.map((c) => [c.name.toLowerCase(), c]));

    for (const [cKey, sc] of srcCols.entries()) {
      const tc = tgtCols.get(cKey);
      if (!tc) {
        const nullability = sc.isNotNull ? ' NOT NULL' : '';
        const def = sc.defaultValue ? ` DEFAULT ${sc.defaultValue}` : '';
        const sql = `ALTER TABLE ${q(src.name, dialect)} ADD COLUMN ${q(sc.name, dialect)} ${colTypeStr(sc.type, sc.length)}${nullability}${def};`;
        changes.push({
          kind: 'add_column',
          tableName: src.name,
          columnName: sc.name,
          detail: `컬럼 추가: ${sc.name} (${colTypeStr(sc.type, sc.length)})`,
          sql,
        });
      } else {
        const sSig = `${sc.type.toUpperCase()}(${sc.length || ''})|${sc.isNotNull}`;
        const tSig = `${tc.type.toUpperCase()}(${tc.length || ''})|${tc.isNotNull}`;
        if (sSig !== tSig) {
          const nullability = sc.isNotNull ? ' NOT NULL' : ' NULL';
          let sql: string;
          if (dialect === 'postgresql') {
            sql = `ALTER TABLE ${q(src.name, dialect)} ALTER COLUMN ${q(sc.name, dialect)} TYPE ${colTypeStr(sc.type, sc.length)};`;
          } else if (dialect === 'sqlserver') {
            sql = `ALTER TABLE ${q(src.name, dialect)} ALTER COLUMN ${q(sc.name, dialect)} ${colTypeStr(sc.type, sc.length)}${nullability};`;
          } else {
            sql = `ALTER TABLE ${q(src.name, dialect)} MODIFY COLUMN ${q(sc.name, dialect)} ${colTypeStr(sc.type, sc.length)}${nullability};`;
          }
          changes.push({
            kind: 'modify_column',
            tableName: src.name,
            columnName: sc.name,
            detail: `${colTypeStr(tc.type, tc.length)} → ${colTypeStr(sc.type, sc.length)}`,
            sql,
          });
        }
      }
    }

    for (const [cKey, tc] of tgtCols.entries()) {
      if (!srcCols.has(cKey)) {
        const sql = `ALTER TABLE ${q(src.name, dialect)} DROP COLUMN ${q(tc.name, dialect)};`;
        changes.push({
          kind: 'drop_column',
          tableName: src.name,
          columnName: tc.name,
          detail: `컬럼 삭제: ${tc.name}`,
          sql,
        });
      }
    }
  }

  // Tables in target but not in source -> DROP TABLE
  for (const [key, tgt] of tgtMap.entries()) {
    if (!srcMap.has(key)) {
      const sql = `DROP TABLE IF EXISTS ${q(tgt.name, dialect)};`;
      changes.push({
        kind: 'drop_table',
        tableName: tgt.name,
        detail: `테이블 삭제`,
        sql,
      });
    }
  }

  const header = [
    `-- Schema Migration Script (${DIALECTS[dialect].label})`,
    `-- Total changes: ${changes.length}`,
    '',
  ];
  const migrationSql =
    changes.length === 0
      ? '-- 두 스키마가 동일합니다. 변경 사항이 없습니다.\n'
      : [...header, ...changes.map((c) => `-- [${c.kind}] ${c.tableName}${c.columnName ? '.' + c.columnName : ''}\n${c.sql}`), ''].join('\n\n');

  return { changes, migrationSql };
}

export function diffDiagrams(source: Diagram, target: Diagram, dialect: DbDialect): SchemaDiffResult {
  return compareSchemas(source.tables, target.tables, dialect);
}
