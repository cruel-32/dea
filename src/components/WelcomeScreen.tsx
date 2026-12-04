import React, { useRef, useState } from 'react';
import {
  Database,
  FilePlus2,
  FolderOpen,
  Upload,
  Plug,
  Clock,
  Sparkles,
  Trash2,
  ArrowRight,
  Layers,
  GitBranch,
  Bot,
  Server,
} from 'lucide-react';
import { DataModel, DbDialect, ModelType, NotationType } from '../types/model';
import { DIALECTS, getDialectDisplay } from '../data/dialects';
import { APP_VERSION } from '../utils/updater';

interface WelcomeScreenProps {
  recentModels: DataModel[];
  onCreateModel: (opts: {
    name: string;
    modelType: ModelType;
    dialect: DbDialect;
    dialectVersion: string;
    notation: NotationType;
  }) => void;
  onOpenRecent: (model: DataModel) => void;
  onDeleteRecent: (id: string) => void;
  onLoadSample: (kind: 'ecommerce' | 'hr') => void;
  onOpenFile: (file: File) => void;
  onQuickSqlImport: () => void;
  onQuickDbConnect: () => void;
  onOpenAiSkill: () => void;
  onOpenMcpConnect: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  recentModels,
  onCreateModel,
  onOpenRecent,
  onDeleteRecent,
  onLoadSample,
  onOpenFile,
  onQuickSqlImport,
  onQuickDbConnect,
  onOpenAiSkill,
  onOpenMcpConnect,
}) => {
  const [name, setName] = useState('Untitled Model');
  const [modelType, setModelType] = useState<ModelType>('physical');
  const [dialect, setDialect] = useState<DbDialect>('mysql');
  const [dialectVersion, setDialectVersion] = useState<string>(DIALECTS.mysql.defaultVersion);
  const [notation, setNotation] = useState<NotationType>('crowsfoot');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateModel({
      name: name.trim() || 'Untitled Model',
      modelType,
      dialect,
      dialectVersion,
      notation,
    });
  };

  return (
    <div className="welcome-shell">
      {/* Left Recent Models Panel */}
      <aside className="welcome-sidebar">
        <div className="welcome-brand">
          <div className="brand-badge lg">
            <Database size={20} />
          </div>
          <div>
            <div className="welcome-brand-title">DEA</div>
            <div className="welcome-brand-sub">Data Engineer Anything</div>
          </div>
        </div>

        <div className="welcome-side-section">
          <div className="welcome-side-heading">
            <Clock size={13} />
            <span>최근 모델 ({recentModels.length})</span>
          </div>

          {recentModels.length === 0 ? (
            <div className="welcome-empty-recent">최근에 연 모델이 없습니다.</div>
          ) : (
            <ul className="recent-list">
              {recentModels.map((m) => (
                <li key={m.id} className="recent-item" onClick={() => onOpenRecent(m)}>
                  <div className="recent-item-info">
                    <span className="recent-name">{m.name}</span>
                    <span className="recent-meta">
                      {getDialectDisplay(m.dialect, m.dialectVersion)} ·{' '}
                      {m.modelType === 'physical' ? '물리' : m.modelType === 'logical' ? '논리' : '개념'}
                    </span>
                  </div>
                  <button
                    className="tree-del-btn"
                    title="목록에서 제거"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteRecent(m.id);
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="welcome-side-section">
          <div className="welcome-side-heading">
            <Sparkles size={13} />
            <span>샘플 프로젝트</span>
          </div>
          <div className="sample-cards">
            <button className="sample-btn" onClick={() => onLoadSample('ecommerce')}>
              <Layers size={14} />
              <div>
                <div className="sample-title">이커머스 코어 스키마</div>
                <div className="sample-sub">MySQL · 6개 테이블 · 1개 뷰</div>
              </div>
            </button>
            <button className="sample-btn" onClick={() => onLoadSample('hr')}>
              <GitBranch size={14} />
              <div>
                <div className="sample-title">HR 인사/프로젝트 스키마</div>
                <div className="sample-sub">PostgreSQL · 3개 테이블</div>
              </div>
            </button>
          </div>
        </div>

        <div className="welcome-side-footer">
          <div className="welcome-brand-sub" style={{ textAlign: 'center' }}>
            DEA v{APP_VERSION} · MIT Open Source
          </div>
        </div>
      </aside>

      {/* Main Workspace Start Area */}
      <main className="welcome-main">
        <div className="welcome-hero">
          <h1>새 모델 시작하기</h1>
          <p>
            물리·논리·개념 데이터 모델을 새로 설계하거나, 기존 SQL 파일 및 라이브 데이터베이스에서 스키마를 역공학으로 가져올 수 있습니다.
          </p>
        </div>

        <div className="welcome-grid">
          {/* New Model Wizard Card */}
          <form className="wizard-card" onSubmit={handleSubmit}>
            <div className="wizard-header">
              <FilePlus2 size={18} className="wizard-icon" />
              <div>
                <h2>새 모델 마법사</h2>
                <span>모델 유형과 대상 데이터베이스를 선택하세요</span>
              </div>
            </div>

            <div className="field-group">
              <label>모델 이름</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예: Service Core ERD"
              />
            </div>

            <div className="field-group">
              <label>모델 유형 (Model Type)</label>
              <div className="type-selector-grid">
                {(
                  [
                    { id: 'physical', title: '물리 (Physical)', desc: '실제 DBMS 컬럼·타입·인덱스 설계' },
                    { id: 'logical', title: '논리 (Logical)', desc: '엔터티·속성 중심의 업무 모델링' },
                    { id: 'conceptual', title: '개념 (Conceptual)', desc: '핵심 도메인 개체 및 관계 개요' },
                  ] as const
                ).map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={modelType === item.id ? 'type-option active' : 'type-option'}
                    onClick={() => setModelType(item.id)}
                  >
                    <strong>{item.title}</strong>
                    <span>{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="col-edit-row" style={{ gap: 10 }}>
              <div className="field-group" style={{ flex: 1 }}>
                <label>대상 데이터베이스 (DBMS)</label>
                <select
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
              </div>
              <div className="field-group" style={{ flex: 1 }}>
                <label>버전 (Version)</label>
                <select
                  value={dialectVersion}
                  onChange={(e) => setDialectVersion(e.target.value)}
                >
                  {DIALECTS[dialect].versions.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field-group" style={{ flex: 1 }}>
                <label>다이어그램 표기법</label>
                <select
                  value={notation}
                  onChange={(e) => setNotation(e.target.value as NotationType)}
                >
                  <option value="crowsfoot">Crow&apos;s Foot (까마귀발)</option>
                  <option value="idef1x">IDEF1X</option>
                  <option value="uml">UML</option>
                </select>
              </div>
            </div>

            <button type="submit" className="wizard-submit-btn">
              <span>새 모델 생성 및 편집 시작</span>
              <ArrowRight size={15} />
            </button>
          </form>

          {/* Quick Open / Import Actions */}
          <div className="quick-actions-col">
            <button className="quick-action-card" onClick={() => fileRef.current?.click()}>
              <div className="qa-icon blue">
                <FolderOpen size={20} />
              </div>
              <div className="qa-text">
                <strong>기존 모델 파일 열기</strong>
                <span>저장해 둔 `.ndm.json` 모델 파일을 불러옵니다.</span>
              </div>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,.ndm.json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onOpenFile(f);
                e.target.value = '';
              }}
            />

            <button className="quick-action-card" onClick={onQuickSqlImport}>
              <div className="qa-icon emerald">
                <Upload size={20} />
              </div>
              <div className="qa-text">
                <strong>SQL 파일에서 가져오기 (역공학)</strong>
                <span>DDL 스크립트를 파싱해 자동으로 ER 다이어그램을 생성합니다.</span>
              </div>
            </button>

            <button className="quick-action-card" onClick={onQuickDbConnect}>
              <div className="qa-icon violet">
                <Plug size={20} />
              </div>
              <div className="qa-text">
                <strong>데이터베이스에서 가져오기</strong>
                <span>SQLite, MySQL, PostgreSQL 서버에 연결해 스키마를 가져옵니다.</span>
              </div>
            </button>

            <div className="ai-split-actions">
              <button className="quick-action-card" onClick={onOpenAiSkill}>
                <div className="qa-icon cyan">
                  <Bot size={19} />
                </div>
                <div className="qa-text">
                  <strong>AI · 스킬 설치</strong>
                  <span>Claude Code / Codex용 스킬 + CLI 설치</span>
                </div>
              </button>
              <button className="quick-action-card" onClick={onOpenMcpConnect}>
                <div className="qa-icon violet">
                  <Server size={19} />
                </div>
                <div className="qa-text">
                  <strong>AI · MCP 서버 연결</strong>
                  <span>14종 모델링 MCP 툴 연결 설정</span>
                </div>
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
