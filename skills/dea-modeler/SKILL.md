---
name: dea-modeler
description: Design, inspect, validate, and modify DEA (Data Engineer Anything) database models (.ndm.json), ER diagrams, tables, columns, indexes, relations, views, and multi-dialect SQL DDL. Use whenever the user asks to create or edit ERD tables/columns/relations for DEA, convert SQL/ORM schemas into .ndm.json, or export DDL across MySQL 9.7 LTS, PostgreSQL 19, MariaDB 12.2, Oracle 26ai, SQL Server 2025, SQLite, MongoDB, ClickHouse, Snowflake, CockroachDB, OceanBase, or Redis.
---

# DEA — Data Engineer Anything Skill

Use this skill to manipulate `.ndm.json` models deterministically without hand-editing raw JSON. When the user has the target `.ndm.json` file open in DEA Desktop, changes written by `scripts/dea-cli.mjs` or the DEA MCP server automatically hot-reload on the live canvas.

## Preferred Execution Path
1. **If the DEA MCP server is connected**, prefer calling the structured MCP tools (`dea_create_model`, `dea_add_table`, `dea_add_column`, `dea_modify_column`, `dea_drop_column`, `dea_add_relation`, `dea_auto_layout`, `dea_validate_model`, `dea_export_ddl`).
2. **Otherwise**, run the bundled zero-dependency CLI script `scripts/dea-cli.mjs` from this skill folder with Node.js.

## CLI Command Reference (`scripts/dea-cli.mjs`)
```bash
# Create a new model
node scripts/dea-cli.mjs init ./schema.ndm.json --name "Commerce" --dialect postgresql --version 19

# Inspect & validate an existing model
node scripts/dea-cli.mjs inspect ./schema.ndm.json
node scripts/dea-cli.mjs validate ./schema.ndm.json

# Table operations
node scripts/dea-cli.mjs add-table ./schema.ndm.json users --logical "회원" --comment "사용자 마스터"
node scripts/dea-cli.mjs rename-table ./schema.ndm.json users members
node scripts/dea-cli.mjs drop-table ./schema.ndm.json temp_logs

# Column operations
node scripts/dea-cli.mjs add-column ./schema.ndm.json users user_id BIGSERIAL --pk --ai --logical "회원 ID"
node scripts/dea-cli.mjs add-column ./schema.ndm.json users email VARCHAR --length 180 --nn --uq --logical "이메일"
node scripts/dea-cli.mjs modify-column ./schema.ndm.json users email --length 255 --nn true
node scripts/dea-cli.mjs drop-column ./schema.ndm.json users legacy_col

# Indexes, Foreign Key Relations, Views, Notes, Layers
node scripts/dea-cli.mjs add-index ./schema.ndm.json users idx_users_email email --unique
node scripts/dea-cli.mjs add-relation ./schema.ndm.json users orders --card 1:N --on-delete RESTRICT
node scripts/dea-cli.mjs add-view ./schema.ndm.json v_active_users "SELECT * FROM users WHERE status = 'ACTIVE';"
node scripts/dea-cli.mjs add-note ./schema.ndm.json "설계 메모" "Soft delete 적용"
node scripts/dea-cli.mjs add-layer ./schema.ndm.json "User Domain" --x 40 --y 40 --w 420 --h 320

# Auto-layout & DDL Export
node scripts/dea-cli.mjs auto-layout ./schema.ndm.json
node scripts/dea-cli.mjs export-ddl ./schema.ndm.json --dialect postgresql
```

## Quality Checklist Before Finishing
1. Always run `auto-layout` after adding multiple tables or relations so cards do not overlap.
2. Always run `validate` before reporting completion and fix any broken foreign keys or duplicate IDs.
3. For detailed `.ndm.json` structure and DBMS type mappings, read `references/ndm-schema.md`.
