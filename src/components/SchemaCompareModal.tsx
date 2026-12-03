import React, { useMemo, useState } from 'react';
import { X, Copy, Check, Download, GitCompare } from 'lucide-react';
import { DataModel, Diagram } from '../types/model';
import { parseSqlDDL } from '../utils/sqlParser';
import { compareSchemas } from '../utils/schemaDiff';

interface SchemaCompareModalProps {
  model: DataModel;
  diagram: Diagram;
  onClose: () => void;
}

export const SchemaCompareModal: React.FC<SchemaCompareModalProps> = ({
  model,
  diagram,
  onClose,
}) => {
  const [mode, setMode] = useState<'sql' | 'diagram'>('sql');
  const [targetDiagramId, setTargetDiagramId] = useState(
    model.diagrams.find((d) => d.id !== diagram.id)?.id ?? diagram.id
  );
  const [targetSql, setTargetSql] = useState(
    `-- 비교 기준(현재 DB에 배포된) SQL 스키마를 붙여넣으세요\nCREATE TABLE users (\n  user_id BIGINT PRIMARY KEY,\n  email VARCHAR(120) NOT NULL\n);`
  );
  const [copied, setCopied] = useState(false);

  const diff = useMemo(() => {
    if (mode === 'diagram') {
      const tgt = model.diagrams.find((d) => d.id === targetDiagramId);
      return compareSchemas(diagram.tables, tgt ? tgt.tables : [], model.dialect);
    }
    const parsed = parseSqlDDL(targetSql);
    return compareSchemas(diagram.tables, parsed.tables, model.dialect);
  }, [mode, targetDiagramId, targetSql, diagram.tables, model.diagrams, model.dialect]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(diff.migrationSql);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownload = () => {
    const blob = new Blob([diff.migrationSql], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `migration_${diagram.name.toLowerCase().replace(/\s+/g, '_')}.sql`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel large" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <GitCompare size={18} />
            <div>
              <h3>스키마 비교 & 동기화 (Schema Compare)</h3>
              <p className="modal-sub">
                현재 다이어그램({diagram.name})과 기준 스키마를 비교해 마이그레이션 ALTER SQL을 생성합니다.
              </p>
            </div>
          </div>
          <button className="tb-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-options-bar">
          <div className="segmented">
            <button
              className={mode === 'sql' ? 'seg-btn active' : 'seg-btn'}
              onClick={() => setMode('sql')}
            >
              기준 SQL과 비교
            </button>
            <button
              className={mode === 'diagram' ? 'seg-btn active' : 'seg-btn'}
              onClick={() => setMode('diagram')}
            >
              다른 다이어그램과 비교
            </button>
          </div>

          {mode === 'diagram' && (
            <select
              className="tb-select"
              value={targetDiagramId}
              onChange={(e) => setTargetDiagramId(e.target.value)}
            >
              {model.diagrams.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.tables.length} tables)
                </option>
              ))}
            </select>
          )}

          <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-muted)' }}>
            감지된 변경: <strong>{diff.changes.length}건</strong>
          </span>
        </div>

        {mode === 'sql' && (
          <textarea
            className="sql-input-area"
            style={{ minHeight: 130, maxHeight: 170 }}
            value={targetSql}
            onChange={(e) => setTargetSql(e.target.value)}
            spellCheck={false}
          />
        )}

        <div className="diff-split">
          <div className="diff-changes-list">
            {diff.changes.length === 0 ? (
              <div className="diff-empty">변경 사항이 없습니다.</div>
            ) : (
              diff.changes.map((c, i) => (
                <div key={i} className={`diff-row kind-${c.kind}`}>
                  <span className="diff-tag">{c.kind.replace('_', ' ')}</span>
                  <strong>
                    {c.tableName}
                    {c.columnName ? `.${c.columnName}` : ''}
                  </strong>
                  <span className="diff-detail">{c.detail}</span>
                </div>
              ))
            )}
          </div>
          <pre className="code-preview" style={{ minHeight: 200, maxHeight: 240 }}>
            {diff.migrationSql}
          </pre>
        </div>

        <div className="modal-footer">
          <button className="tb-btn" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? '복사됨' : 'SQL 복사'}</span>
          </button>
          <button className="tb-btn primary" onClick={handleDownload}>
            <Download size={14} />
            <span>마이그레이션 .sql 저장</span>
          </button>
        </div>
      </div>
    </div>
  );
};
