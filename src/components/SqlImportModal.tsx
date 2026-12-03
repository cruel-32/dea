import React, { useMemo, useState } from 'react';
import { Upload, X, Sparkles, AlertTriangle } from 'lucide-react';
import { ParsedSqlResult, parseSqlDDL } from '../utils/sqlParser';
import { SAMPLE_IMPORT_SQL } from '../data/samples';

interface SqlImportModalProps {
  onImport: (result: ParsedSqlResult, replaceExisting: boolean) => void;
  onClose: () => void;
}

export const SqlImportModal: React.FC<SqlImportModalProps> = ({ onImport, onClose }) => {
  const [sql, setSql] = useState(SAMPLE_IMPORT_SQL);
  const [replaceExisting, setReplaceExisting] = useState(false);

  const parsed = useMemo(() => parseSqlDDL(sql), [sql]);

  const handleFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setSql(reader.result);
    };
    reader.readAsText(file);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel large" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>SQL 가져오기 (Reverse Engineering)</h3>
            <p className="modal-sub">
              CREATE TABLE / FOREIGN KEY / ALTER TABLE DDL 문을 파싱해 ER 다이어그램으로 자동 변환합니다.
            </p>
          </div>
          <button className="tb-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-options-bar">
          <button className="tb-btn" onClick={() => setSql(SAMPLE_IMPORT_SQL)}>
            <Sparkles size={14} />
            <span>HR 샘플 SQL 넣기</span>
          </button>
          <label className="tb-btn" style={{ cursor: 'pointer' }}>
            <Upload size={14} />
            <span>.sql 파일 열기</span>
            <input
              type="file"
              accept=".sql,.txt"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileUpload(f);
              }}
            />
          </label>
          <label className="checkbox-inline" style={{ marginLeft: 'auto' }}>
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
            />
            현재 다이어그램 교체 (체크 해제 시 기존에 추가)
          </label>
        </div>

        <textarea
          className="sql-input-area"
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          placeholder="CREATE TABLE ... SQL 문을 붙여넣으세요"
          spellCheck={false}
        />

        <div className="parse-summary">
          <span>
            인식된 테이블: <strong>{parsed.tables.length}개</strong>
          </span>
          <span>
            인식된 관계(FK): <strong>{parsed.relations.length}개</strong>
          </span>
          {parsed.warnings.length > 0 && (
            <span className="warn-badge">
              <AlertTriangle size={13} /> 경고 {parsed.warnings.length}건
            </span>
          )}
        </div>

        <div className="modal-footer">
          <button className="tb-btn" onClick={onClose}>
            취소
          </button>
          <button
            className="tb-btn primary"
            disabled={parsed.tables.length === 0}
            onClick={() => {
              onImport(parsed, replaceExisting);
              onClose();
            }}
          >
            다이어그램에 반영 ({parsed.tables.length}개 테이블)
          </button>
        </div>
      </div>
    </div>
  );
};
