import React, { useState } from 'react';
import { Database, Play, Plug, X, RefreshCw } from 'lucide-react';
import { DataModel, DbConnectionConfig, Diagram, RelationDef, TableEntity } from '../types/model';
import { TABLE_COLORS } from '../data/dialects';
import { generateDDL } from '../utils/sqlGenerator';

interface DbConnectModalProps {
  model: DataModel;
  diagram: Diagram;
  onImportIntrospected: (tables: TableEntity[], relations: RelationDef[]) => void;
  onClose: () => void;
}

export const DbConnectModal: React.FC<DbConnectModalProps> = ({
  model,
  diagram,
  onImportIntrospected,
  onClose,
}) => {
  const isElectron = Boolean(window.deaDesktop?.isElectron);
  const [config, setConfig] = useState<DbConnectionConfig>({
    type: 'sqlite',
    host: '127.0.0.1',
    port: 3306,
    user: 'root',
    password: '',
    database: '',
    filePath: '',
  });
  const [status, setStatus] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const handleBrowseSqlite = async () => {
    if (!window.deaDesktop) return;
    const res = await window.deaDesktop.openFile({
      filters: [{ name: 'SQLite Database', extensions: ['db', 'sqlite', 'sqlite3'] }],
    });
    if (!res.canceled && res.filePath) {
      setConfig((c) => ({ ...c, filePath: res.filePath }));
    }
  };

  const handleTest = async () => {
    if (!window.deaDesktop) {
      setStatus('실제 DB 직접 연결은 Electron 데스크톱 앱 모드에서 동작합니다.');
      return;
    }
    setBusy(true);
    setStatus('연결 테스트 중...');
    const res = await window.deaDesktop.testDbConnection(config);
    setStatus(res.ok ? `연결 성공: ${res.message}` : `연결 실패: ${res.message}`);
    setBusy(false);
  };

  const handleReverseEngineer = async () => {
    if (!window.deaDesktop) {
      setStatus('실제 DB 역공학은 Electron 데스크톱 앱에서 실행해 주세요.');
      return;
    }
    setBusy(true);
    setStatus('데이터베이스 스키마 분석 중...');
    const res = await window.deaDesktop.introspectDb(config);
    setBusy(false);

    if (!res.ok || !res.tables) {
      setStatus(`역공학 실패: ${res.error || '알 수 없는 오류'}`);
      return;
    }

    const now = Date.now().toString(36);
    const tables: TableEntity[] = res.tables.map((t, idx) => ({
      id: `db-tbl-${now}-${idx}`,
      name: t.name,
      logicalName: t.name,
      x: 80 + (idx % 3) * 330,
      y: 80 + Math.floor(idx / 3) * 280,
      width: 265,
      color: TABLE_COLORS[idx % TABLE_COLORS.length],
      indexes: [],
      columns: t.columns.map((c, cIdx) => ({
        id: `db-col-${now}-${idx}-${cIdx}`,
        name: c.name,
        logicalName: c.name,
        type: c.type.toUpperCase(),
        length: c.length,
        isPrimaryKey: c.isPrimaryKey,
        isForeignKey: false,
        isNotNull: c.isNotNull,
        isUnique: c.isPrimaryKey,
        isAutoIncrement: false,
        defaultValue: c.defaultValue,
      })),
    }));

    const byName = new Map(tables.map((t) => [t.name.toLowerCase(), t]));
    const relations: RelationDef[] = [];
    (res.foreignKeys || []).forEach((fk, idx) => {
      const src = byName.get(fk.sourceTable.toLowerCase());
      const tgt = byName.get(fk.targetTable.toLowerCase());
      if (!src || !tgt) return;
      const srcCol = src.columns.find((c) => c.name.toLowerCase() === fk.sourceColumn.toLowerCase());
      const tgtCol = tgt.columns.find((c) => c.name.toLowerCase() === fk.targetColumn.toLowerCase());
      if (!srcCol || !tgtCol) return;
      tgtCol.isForeignKey = true;
      relations.push({
        id: `db-rel-${now}-${idx}`,
        name: fk.name || `fk_${tgt.name}_${tgtCol.name}`,
        sourceTableId: src.id,
        sourceColumnId: srcCol.id,
        targetTableId: tgt.id,
        targetColumnId: tgtCol.id,
        cardinality: '1:N',
        identifying: tgtCol.isPrimaryKey,
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      });
    });

    onImportIntrospected(tables, relations);
    setStatus(`역공학 완료: 테이블 ${tables.length}개, 관계 ${relations.length}개`);
    onClose();
  };

  const handleSyncToDb = async () => {
    if (!window.deaDesktop) {
      setStatus('실제 DB 동기화는 Electron 데스크톱 앱에서 실행해 주세요.');
      return;
    }
    setBusy(true);
    setStatus('DDL 동기화 실행 중...');
    const ddl = generateDDL(model, diagram, {
      dialect: config.type,
      includeDrop: false,
      includeComments: false,
      includeForeignKeys: true,
      includeIndexes: true,
    });
    const res = await window.deaDesktop.executeDdl(config, ddl);
    setStatus(res.ok ? `동기화 성공: ${res.message}` : `동기화 실패: ${res.message}`);
    setBusy(false);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Database size={18} />
            <div>
              <h3>라이브 DB 연결 & 동기화</h3>
              <p className="modal-sub">
                {isElectron
                  ? 'Electron 데스크톱 엔진으로 MySQL / PostgreSQL / SQLite에 직접 연결합니다.'
                  : '웹 미리보기 모드입니다. 실제 TCP/파일 DB 연결은 Windows Electron 앱에서 활성화됩니다.'}
              </p>
            </div>
          </div>
          <button className="tb-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="field-group">
          <label>데이터베이스 엔진</label>
          <select
            value={config.type}
            onChange={(e) => {
              const type = e.target.value as DbConnectionConfig['type'];
              setConfig((c) => ({
                ...c,
                type,
                port: type === 'postgresql' ? 5432 : type === 'mysql' ? 3306 : undefined,
              }));
            }}
          >
            <option value="sqlite">SQLite 3 (로컬 파일)</option>
            <option value="mysql">MySQL / MariaDB</option>
            <option value="postgresql">PostgreSQL</option>
          </select>
        </div>

        {config.type === 'sqlite' ? (
          <div className="field-group">
            <label>SQLite DB 파일 경로</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                style={{ flex: 1 }}
                value={config.filePath || ''}
                onChange={(e) => setConfig((c) => ({ ...c, filePath: e.target.value }))}
                placeholder="C:\path\to\database.sqlite"
              />
              <button className="tb-btn" onClick={handleBrowseSqlite}>
                파일 선택
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="col-edit-row">
              <div className="field-group" style={{ flex: 2 }}>
                <label>호스트</label>
                <input
                  value={config.host || ''}
                  onChange={(e) => setConfig((c) => ({ ...c, host: e.target.value }))}
                />
              </div>
              <div className="field-group" style={{ flex: 1 }}>
                <label>포트</label>
                <input
                  type="number"
                  value={config.port || 3306}
                  onChange={(e) => setConfig((c) => ({ ...c, port: Number(e.target.value) }))}
                />
              </div>
            </div>
            <div className="col-edit-row">
              <div className="field-group" style={{ flex: 1 }}>
                <label>사용자</label>
                <input
                  value={config.user || ''}
                  onChange={(e) => setConfig((c) => ({ ...c, user: e.target.value }))}
                />
              </div>
              <div className="field-group" style={{ flex: 1 }}>
                <label>비밀번호</label>
                <input
                  type="password"
                  value={config.password || ''}
                  onChange={(e) => setConfig((c) => ({ ...c, password: e.target.value }))}
                />
              </div>
            </div>
            <div className="field-group">
              <label>데이터베이스명</label>
              <input
                value={config.database || ''}
                onChange={(e) => setConfig((c) => ({ ...c, database: e.target.value }))}
                placeholder="my_database"
              />
            </div>
          </>
        )}

        {status && <div className="db-status-box">{status}</div>}

        <div className="modal-footer">
          <button className="tb-btn" disabled={busy} onClick={handleTest}>
            <Plug size={14} />
            <span>연결 테스트</span>
          </button>
          <button className="tb-btn accent" disabled={busy} onClick={handleReverseEngineer}>
            <RefreshCw size={14} />
            <span>DB에서 역공학 가져오기</span>
          </button>
          <button className="tb-btn primary" disabled={busy} onClick={handleSyncToDb}>
            <Play size={14} />
            <span>현재 모델 DB로 동기화</span>
          </button>
        </div>
      </div>
    </div>
  );
};
