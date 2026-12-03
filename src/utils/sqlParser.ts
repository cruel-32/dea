import { ColumnDef, RelationDef, TableEntity, ViewEntity } from '../types/model';
import { TABLE_COLORS } from '../data/dialects';

export interface ParsedSqlResult {
  tables: TableEntity[];
  views: ViewEntity[];
  relations: RelationDef[];
  warnings: string[];
}

const stripQuotes = (s: string): string => s.trim().replace(/^[`"\[]|[`"\]]$/g, '');

const uid = (prefix: string, idx: number): string =>
  `${prefix}-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 6)}`;

function splitTopLevelCommas(body: string): string[] {
  const result: string[] = [];
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let current = '';

  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) {
        if (current.trim()) result.push(current.trim());
        current = '';
        continue;
      }
    }
    current += ch;
  }
  if (current.trim()) result.push(current.trim());
  return result;
}

export function parseSqlDDL(sql: string): ParsedSqlResult {
  const warnings: string[] = [];
  const cleaned = sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/--.*$/gm, '');

  const tables: TableEntity[] = [];
  const pendingFks: Array<{
    name?: string;
    targetTable: string;
    targetCol: string;
    sourceTable: string;
    sourceCol: string;
    onDelete?: string;
    onUpdate?: string;
  }> = [];

  const createTableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([`"\[\w.\]]+)\s*\(([\s\S]*?)\)\s*(?:ENGINE\s*=[^;]*)?;/gi;
  let match: RegExpExecArray | null;
  let tIdx = 0;

  while ((match = createTableRegex.exec(cleaned)) !== null) {
    const rawTableName = match[1].split('.').pop() || match[1];
    const tableName = stripQuotes(rawTableName);
    const body = match[2];
    const parts = splitTopLevelCommas(body);

    const columns: ColumnDef[] = [];
    const tablePks = new Set<string>();

    parts.forEach((rawLine, cIdx) => {
      const line = rawLine.trim();
      if (!line) return;

      // Table-level PRIMARY KEY
      const pkMatch = line.match(/^(?:CONSTRAINT\s+[`"\[\w\]]+\s+)?PRIMARY\s+KEY\s*\(([^)]+)\)/i);
      if (pkMatch) {
        pkMatch[1].split(',').forEach((c) => tablePks.add(stripQuotes(c).toLowerCase()));
        return;
      }

      // Table-level FOREIGN KEY
      const fkMatch = line.match(
        /^(?:CONSTRAINT\s+([`"\[\w\]]+)\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s+REFERENCES\s+([`"\[\w.\]]+)\s*\(([^)]+)\)(.*)$/i
      );
      if (fkMatch) {
        const rest = fkMatch[5] || '';
        const onDel = rest.match(/ON\s+DELETE\s+(CASCADE|SET\s+NULL|RESTRICT|NO\s+ACTION)/i)?.[1]?.toUpperCase();
        const onUpd = rest.match(/ON\s+UPDATE\s+(CASCADE|SET\s+NULL|RESTRICT|NO\s+ACTION)/i)?.[1]?.toUpperCase();
        pendingFks.push({
          name: fkMatch[1] ? stripQuotes(fkMatch[1]) : undefined,
          targetTable: tableName,
          targetCol: stripQuotes(fkMatch[2].split(',')[0]),
          sourceTable: stripQuotes((fkMatch[3].split('.').pop() || fkMatch[3])),
          sourceCol: stripQuotes(fkMatch[4].split(',')[0]),
          onDelete: onDel,
          onUpdate: onUpd,
        });
        return;
      }

      // Skip standalone UNIQUE/KEY/INDEX/CHECK constraints
      if (/^(?:CONSTRAINT\s+\S+\s+)?(?:UNIQUE|INDEX|KEY|CHECK)\b/i.test(line)) {
        return;
      }

      // Column definition
      const colMatch = line.match(/^([`"\[\w\]]+)\s+([A-Za-z0-9_ ]+?(?:\([^)]+\))?)(?:\s+(.*))?$/);
      if (!colMatch) {
        warnings.push(`Skipped unrecognized line in ${tableName}: ${line.slice(0, 60)}`);
        return;
      }

      const colName = stripQuotes(colMatch[1]);
      const rawTypeToken = colMatch[2].trim();
      const rest = (colMatch[3] || '').trim();

      // Split base type and optional length
      const typeLenMatch = rawTypeToken.match(/^([A-Za-z0-9_]+(?:\s+PRECISION)?)\s*(?:\(([^)]+)\))?/i);
      const baseType = typeLenMatch ? typeLenMatch[1].toUpperCase() : rawTypeToken.toUpperCase();
      const length = typeLenMatch?.[2];

      const isPrimaryKey = /\bPRIMARY\s+KEY\b/i.test(rest);
      const isNotNull = isPrimaryKey || /\bNOT\s+NULL\b/i.test(rest);
      const isUnique = isPrimaryKey || /\bUNIQUE\b/i.test(rest);
      const isAutoIncrement =
        /\b(AUTO_INCREMENT|AUTOINCREMENT|IDENTITY|SERIAL|BIGSERIAL)\b/i.test(line);

      const defaultMatch = rest.match(/\bDEFAULT\s+('(?:[^']|'')*'|\S+)/i);
      const commentMatch = rest.match(/\bCOMMENT\s+'((?:[^']|'')*)'/i);

      // Inline REFERENCES
      const inlineRef = rest.match(/REFERENCES\s+([`"\[\w.\]]+)\s*\(([^)]+)\)/i);
      if (inlineRef) {
        pendingFks.push({
          targetTable: tableName,
          targetCol: colName,
          sourceTable: stripQuotes(inlineRef[1].split('.').pop() || inlineRef[1]),
          sourceCol: stripQuotes(inlineRef[2]),
        });
      }

      columns.push({
        id: uid('col', cIdx),
        name: colName,
        logicalName: commentMatch ? commentMatch[1].replace(/''/g, "'") : colName,
        type: baseType,
        length,
        isPrimaryKey,
        isForeignKey: Boolean(inlineRef),
        isNotNull,
        isUnique,
        isAutoIncrement,
        defaultValue: defaultMatch ? defaultMatch[1] : undefined,
        comment: commentMatch ? commentMatch[1].replace(/''/g, "'") : undefined,
      });
    });

    for (const col of columns) {
      if (tablePks.has(col.name.toLowerCase())) {
        col.isPrimaryKey = true;
        col.isNotNull = true;
      }
    }

    const colCount = 3;
    const gridX = 80 + (tIdx % colCount) * 330;
    const gridY = 80 + Math.floor(tIdx / colCount) * 280;

    tables.push({
      id: uid('tbl', tIdx),
      name: tableName,
      logicalName: tableName,
      x: gridX,
      y: gridY,
      width: 265,
      color: TABLE_COLORS[tIdx % TABLE_COLORS.length],
      columns,
      indexes: [],
    });
    tIdx++;
  }

  // Parse ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY
  const alterFkRegex =
    /ALTER\s+TABLE\s+([`"\[\w.\]]+)\s+ADD\s+(?:CONSTRAINT\s+([`"\[\w\]]+)\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s+REFERENCES\s+([`"\[\w.\]]+)\s*\(([^)]+)\)([^;]*);/gi;
  let alterMatch: RegExpExecArray | null;
  while ((alterMatch = alterFkRegex.exec(cleaned)) !== null) {
    const rest = alterMatch[6] || '';
    pendingFks.push({
      name: alterMatch[2] ? stripQuotes(alterMatch[2]) : undefined,
      targetTable: stripQuotes(alterMatch[1].split('.').pop() || alterMatch[1]),
      targetCol: stripQuotes(alterMatch[3].split(',')[0]),
      sourceTable: stripQuotes(alterMatch[4].split('.').pop() || alterMatch[4]),
      sourceCol: stripQuotes(alterMatch[5].split(',')[0]),
      onDelete: rest.match(/ON\s+DELETE\s+(CASCADE|SET\s+NULL|RESTRICT|NO\s+ACTION)/i)?.[1]?.toUpperCase(),
      onUpdate: rest.match(/ON\s+UPDATE\s+(CASCADE|SET\s+NULL|RESTRICT|NO\s+ACTION)/i)?.[1]?.toUpperCase(),
    });
  }

  const byName = new Map(tables.map((t) => [t.name.toLowerCase(), t]));
  const relations: RelationDef[] = [];

  pendingFks.forEach((fk, idx) => {
    const srcTable = byName.get(fk.sourceTable.toLowerCase());
    const tgtTable = byName.get(fk.targetTable.toLowerCase());
    if (!srcTable || !tgtTable) {
      warnings.push(`FK skipped: could not resolve ${fk.targetTable}.${fk.targetCol} -> ${fk.sourceTable}.${fk.sourceCol}`);
      return;
    }
    const srcCol = srcTable.columns.find((c) => c.name.toLowerCase() === fk.sourceCol.toLowerCase());
    const tgtCol = tgtTable.columns.find((c) => c.name.toLowerCase() === fk.targetCol.toLowerCase());
    if (!srcCol || !tgtCol) return;

    tgtCol.isForeignKey = true;
    relations.push({
      id: uid('rel', idx),
      name: fk.name || `fk_${tgtTable.name}_${tgtCol.name}`,
      sourceTableId: srcTable.id,
      sourceColumnId: srcCol.id,
      targetTableId: tgtTable.id,
      targetColumnId: tgtCol.id,
      cardinality: tgtCol.isUnique ? '1:1' : '1:N',
      identifying: tgtCol.isPrimaryKey,
      onDelete: (fk.onDelete as RelationDef['onDelete']) || 'RESTRICT',
      onUpdate: (fk.onUpdate as RelationDef['onUpdate']) || 'CASCADE',
    });
  });

  const views: ViewEntity[] = [];
  const createViewRegex =
    /CREATE\s+(?:OR\s+REPLACE\s+)?VIEW\s+([`"\[\w.\]]+)\s+AS\s+([\s\S]*?);/gi;
  let vMatch: RegExpExecArray | null;
  let vIdx = 0;
  while ((vMatch = createViewRegex.exec(cleaned)) !== null) {
    const rawV = vMatch[1].split('.').pop() || vMatch[1];
    views.push({
      id: uid('view', vIdx),
      name: stripQuotes(rawV),
      sql: `${vMatch[2].trim()};`,
      x: 80 + vIdx * 300,
      y: 620,
      width: 265,
      color: '#0e7490',
    });
    vIdx++;
  }

  return { tables, views, relations, warnings };
}
