export type ModelType = 'physical' | 'logical' | 'conceptual';

export type DbDialect =
  | 'mysql'
  | 'postgresql'
  | 'mariadb'
  | 'oracle'
  | 'sqlserver'
  | 'sqlite'
  | 'mongodb'
  | 'oceanbase'
  | 'snowflake'
  | 'clickhouse'
  | 'cockroachdb'
  | 'redis';

export type NotationType = 'crowsfoot' | 'idef1x' | 'uml';

export type RoutingMode = 'bezier' | 'orthogonal';

export type ToolMode = 'select' | 'pan' | 'table' | 'view' | 'relation' | 'note' | 'layer';

export type Cardinality = '1:1' | '1:N' | '0..1:N' | 'N:M';

export type ReferentialAction = 'NO ACTION' | 'CASCADE' | 'SET NULL' | 'RESTRICT';

export interface ColumnDef {
  id: string;
  name: string;
  logicalName?: string;
  type: string;
  length?: string;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  isNotNull: boolean;
  isUnique: boolean;
  isAutoIncrement: boolean;
  defaultValue?: string;
  comment?: string;
}

export interface IndexDef {
  id: string;
  name: string;
  columns: string[];
  isUnique: boolean;
}

export interface TableEntity {
  id: string;
  name: string;
  logicalName: string;
  comment?: string;
  x: number;
  y: number;
  width: number;
  color: string;
  columns: ColumnDef[];
  indexes: IndexDef[];
}

export interface ViewEntity {
  id: string;
  name: string;
  comment?: string;
  sql: string;
  x: number;
  y: number;
  width: number;
  color: string;
}

export interface RelationDef {
  id: string;
  name: string;
  sourceTableId: string;
  sourceColumnId: string;
  targetTableId: string;
  targetColumnId: string;
  cardinality: Cardinality;
  identifying: boolean;
  onDelete: ReferentialAction;
  onUpdate: ReferentialAction;
}

export interface NoteBox {
  id: string;
  title: string;
  content: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export interface LayerBox {
  id: string;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export interface Diagram {
  id: string;
  name: string;
  tables: TableEntity[];
  views: ViewEntity[];
  relations: RelationDef[];
  notes: NoteBox[];
  layers: LayerBox[];
}

export interface DataModel {
  id: string;
  name: string;
  modelType: ModelType;
  dialect: DbDialect;
  dialectVersion?: string;
  notation: NotationType;
  routingMode?: RoutingMode;
  activeDiagramId: string;
  diagrams: Diagram[];
  updatedAt: string;
}

export type SelectionTarget =
  | { kind: 'table'; id: string }
  | { kind: 'view'; id: string }
  | { kind: 'relation'; id: string }
  | { kind: 'note'; id: string }
  | { kind: 'layer'; id: string }
  | null;

export interface DbConnectionConfig {
  type: 'mysql' | 'postgresql' | 'sqlite';
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
  filePath?: string;
}
