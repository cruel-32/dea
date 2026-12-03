import React, { useMemo, useState } from 'react';
import { Copy, Check, Download, X } from 'lucide-react';
import { DataModel, DbDialect, Diagram } from '../types/model';
import { DIALECTS } from '../data/dialects';
import { generateDDL } from '../utils/sqlGenerator';

interface SqlExportModalProps {
  model: DataModel;
  diagram: Diagram;
  onClose: () => void;
}

export const SqlExportModal: React.FC<SqlExportModalProps> = ({ model, diagram, onClose }) => {
  const [dialect, setDialect] = useState<DbDialect>(model.dialect);
  const [dialectVersion, setDialectVersion] = useState<string>(
    model.dialectVersion || DIALECTS[model.dialect].defaultVersion
  );
  const [includeDrop, setIncludeDrop] = useState(true);
  const [includeComments, setIncludeComments] = useState(true);
  const [includeForeignKeys, setIncludeForeignKeys] = useState(true);
  const [includeIndexes, setIncludeIndexes] = useState(true);
  const [copied, setCopied] = useState(false);

  const ddl = useMemo(
    () =>
      generateDDL(model, diagram, {
        dialect,
        dialectVersion,
        includeDrop,
        includeComments,
        includeForeignKeys,
        includeIndexes,
      }),
    [model, diagram, dialect, dialectVersion, includeDrop, includeComments, includeForeignKeys, includeIndexes]
  );

  const handleCopy = async () => {
    await navigator.clipboard.writeText(ddl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const ext = dialect === 'mongodb' ? 'js' : 'sql';
    const blob = new Blob([ddl], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${model.name.toLowerCase().replace(/\s+/g, '_')}_${dialect}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel large" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>SQL 내보내기 (Forward Engineering)</h3>
            <p className="modal-sub">
              현재 다이어그램({diagram.name})을 선택한 DBMS 방언의 DDL 스크립트로 생성합니다.
            </p>
          </div>
          <button className="tb-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-options-bar">
          <select
            className="tb-select"
            value={dialect}
            onChange={(e) => {
              const next = e.target.value as DbDialect;
              setDialect(next);
              setDialectVersion(DIALECTS[next].defaultVersion);
            }}
          >
            {Object.values(DIALECTS).map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>

          <select
            className="tb-select"
            value={dialectVersion}
            onChange={(e) => setDialectVersion(e.target.value)}
          >
            {DIALECTS[dialect].versions.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>

          <label className="checkbox-inline">
            <input type="checkbox" checked={includeDrop} onChange={(e) => setIncludeDrop(e.target.checked)} />
            DROP TABLE 포함
          </label>
          <label className="checkbox-inline">
            <input type="checkbox" checked={includeForeignKeys} onChange={(e) => setIncludeForeignKeys(e.target.checked)} />
            외래 키 제약 포함
          </label>
          <label className="checkbox-inline">
            <input type="checkbox" checked={includeIndexes} onChange={(e) => setIncludeIndexes(e.target.checked)} />
            인덱스 포함
          </label>
          <label className="checkbox-inline">
            <input type="checkbox" checked={includeComments} onChange={(e) => setIncludeComments(e.target.checked)} />
            주석 포함
          </label>
        </div>

        <pre className="code-preview">{ddl}</pre>

        <div className="modal-footer">
          <button className="tb-btn" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? '복사됨' : '클립보드 복사'}</span>
          </button>
          <button className="tb-btn primary" onClick={handleDownload}>
            <Download size={14} />
            <span>파일 다운로드 (.{dialect === 'mongodb' ? 'js' : 'sql'})</span>
          </button>
        </div>
      </div>
    </div>
  );
};
