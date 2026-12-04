import { describe, expect, it } from 'vitest';
import { classifyReleaseAssets, compareSemver } from '../utils/updater';
import { createEcommerceModel, SAMPLE_IMPORT_SQL } from '../data/samples';
import { generateDDL } from '../utils/sqlGenerator';
import { parseSqlDDL } from '../utils/sqlParser';
import { compareSchemas } from '../utils/schemaDiff';
import { autoLayoutTables, buildPrintableReportHtml, exportDiagramAsSvg } from '../utils/layout';
import { DbDialect } from '../types/model';

describe('DEA Modeler Core Engine', () => {
  it('generates valid DDL for all 7 supported dialects including views and foreign keys', () => {
    const model = createEcommerceModel();
    const diagram = model.diagrams[0];
    const dialects: DbDialect[] = [
      'mysql',
      'postgresql',
      'mariadb',
      'oracle',
      'sqlserver',
      'sqlite',
      'mongodb',
      'oceanbase',
      'snowflake',
      'clickhouse',
      'cockroachdb',
      'redis',
    ];

    for (const dialect of dialects) {
      const ddl = generateDDL(model, diagram, {
        dialect,
        includeDrop: true,
        includeComments: true,
        includeForeignKeys: true,
        includeIndexes: true,
      });
      expect(ddl.length).toBeGreaterThan(100);
      if (dialect === 'mongodb') {
        expect(ddl).toContain('db.createCollection("users"');
        expect(ddl).toContain('$jsonSchema');
      } else if (dialect === 'redis') {
        expect(ddl).toContain('HSET users:{user_id}');
      } else {
        expect(ddl).toContain('CREATE TABLE');
        expect(ddl).toContain('users');
        expect(ddl).toContain('CREATE VIEW');
        expect(ddl).toContain('v_active_orders');
      }
    }
  });

  it('parses SQL DDL with tables, PKs, FKs, ALTER TABLE constraints, and views', () => {
    const sql = `${SAMPLE_IMPORT_SQL}
CREATE VIEW v_emp_dept AS
SELECT e.full_name, d.dept_name FROM employees e JOIN departments d ON e.dept_id = d.dept_id;
`;
    const parsed = parseSqlDDL(sql);
    expect(parsed.tables.length).toBe(3);
    expect(parsed.relations.length).toBe(2);
    expect(parsed.views.length).toBe(1);
    expect(parsed.views[0].name).toBe('v_emp_dept');

    const emp = parsed.tables.find((t) => t.name === 'employees');
    expect(emp).toBeDefined();
    expect(emp?.columns.find((c) => c.name === 'emp_id')?.isPrimaryKey).toBe(true);
    expect(emp?.columns.find((c) => c.name === 'dept_id')?.isForeignKey).toBe(true);
  });

  it('round-trips generated MySQL DDL back through parseSqlDDL without losing tables or relations', () => {
    const model = createEcommerceModel();
    const diagram = model.diagrams[0];
    const ddl = generateDDL(model, diagram, {
      dialect: 'mysql',
      includeDrop: false,
      includeComments: true,
      includeForeignKeys: true,
      includeIndexes: true,
    });
    const parsed = parseSqlDDL(ddl);
    expect(parsed.tables.length).toBe(diagram.tables.length);
    expect(parsed.relations.length).toBe(diagram.relations.length);
    expect(parsed.views.length).toBe(diagram.views.length);
  });

  it('computes schema diff and generates migration ALTER SQL accurately', () => {
    const model = createEcommerceModel();
    const sourceTables = model.diagrams[0].tables;
    const oldSql = `
      CREATE TABLE users (
        user_id BIGINT PRIMARY KEY,
        email VARCHAR(120) NOT NULL,
        legacy_flag TINYINT
      );
      CREATE TABLE deprecated_logs (
        id BIGINT PRIMARY KEY
      );
    `;
    const targetTables = parseSqlDDL(oldSql).tables;
    const diff = compareSchemas(sourceTables, targetTables, 'mysql');

    expect(diff.changes.some((c) => c.kind === 'add_table' && c.tableName === 'orders')).toBe(true);
    expect(diff.changes.some((c) => c.kind === 'drop_table' && c.tableName === 'deprecated_logs')).toBe(true);
    expect(diff.changes.some((c) => c.kind === 'modify_column' && c.columnName === 'email')).toBe(true);
    expect(diff.changes.some((c) => c.kind === 'drop_column' && c.columnName === 'legacy_flag')).toBe(true);
    expect(diff.migrationSql).toContain('ALTER TABLE');
    expect(diff.migrationSql).toContain('DROP TABLE IF EXISTS `deprecated_logs`');
  });

  it('auto-layouts tables and exports valid SVG & printable HTML report', () => {
    const model = createEcommerceModel();
    const diagram = model.diagrams[0];
    const laidOut = autoLayoutTables(diagram);
    expect(laidOut.length).toBe(diagram.tables.length);
    for (const t of laidOut) {
      expect(Number.isFinite(t.x)).toBe(true);
      expect(Number.isFinite(t.y)).toBe(true);
    }

    const svg = exportDiagramAsSvg(diagram, 'physical');
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('users');
    expect(svg).toContain('v_active_orders');

    const html = buildPrintableReportHtml(model, diagram);
    expect(html).toContain('Data Dictionary');
    expect(html).toContain('E-Commerce Core Schema');
  });

  it('compares release semver tags and separates installer vs portable assets', () => {
    expect(compareSemver('v0.1.2', '0.1.1')).toBe(1);
    expect(compareSemver('win-v0.2.0', 'v0.1.9')).toBe(1);
    expect(compareSemver('v0.1.1', '0.1.1')).toBe(0);
    expect(compareSemver('v0.1.0', '0.1.1')).toBe(-1);

    const targets = classifyReleaseAssets([
      { name: 'DEA Setup 0.1.2.exe', size: 82_000_000, browser_download_url: 'https://example.com/setup.exe' },
      { name: 'DEA 0.1.2.exe', size: 78_000_000, browser_download_url: 'https://example.com/portable.exe' },
      { name: 'DEA Setup 0.1.2.exe.blockmap', size: 120_000, browser_download_url: 'https://example.com/setup.blockmap' },
      { name: 'DEA-0.1.2-mac-arm64.dmg', size: 95_000_000, browser_download_url: 'https://example.com/mac-arm64.dmg' },
      { name: 'DEA-0.1.2-mac-x64.dmg', size: 98_000_000, browser_download_url: 'https://example.com/mac-x64.dmg' },
    ]);

    expect(targets.winSetup?.name).toBe('DEA Setup 0.1.2.exe');
    expect(targets.winPortable?.name).toBe('DEA 0.1.2.exe');
    expect(targets.macArm64?.name).toBe('DEA-0.1.2-mac-arm64.dmg');
    expect(targets.macX64?.name).toBe('DEA-0.1.2-mac-x64.dmg');
  });
});
