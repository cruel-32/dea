import React, { useEffect, useRef, useState } from 'react';
import {
  Home,
  MousePointer2,
  Hand,
  Table2,
  Eye,
  GitBranch,
  StickyNote,
  SquareDashed,
  LayoutGrid,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Undo2,
  Redo2,
  FileCode2,
  Plug,
  Bot,
  ChevronDown,
  Sparkles,
  Server,
  Save,
} from 'lucide-react';
import { DbDialect, ModelType, ToolMode } from '../types/model';
import { DIALECTS } from '../data/dialects';

interface ToolbarProps {
  modelName: string;
  onModelNameChange: (name: string) => void;
  modelType: ModelType;
  onModelTypeChange: (type: ModelType) => void;
  dialect: DbDialect;
  dialectVersion: string;
  onDialectChange: (d: DbDialect) => void;
  onDialectVersionChange: (v: string) => void;
  toolMode: ToolMode;
  onToolModeChange: (m: ToolMode) => void;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onAutoLayout: () => void;
  onGoHome: () => void;
  onSaveJson: () => void;
  onOpenAiSkill: () => void;
  onOpenMcpConnect: () => void;
  onOpenDbConnect: () => void;
  onOpenSqlExport: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  modelName,
  onModelNameChange,
  modelType,
  onModelTypeChange,
  dialect,
  dialectVersion,
  onDialectChange,
  onDialectVersionChange,
  toolMode,
  onToolModeChange,
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onAutoLayout,
  onGoHome,
  onSaveJson,
  onOpenAiSkill,
  onOpenMcpConnect,
  onOpenDbConnect,
  onOpenSqlExport,
}) => {
  const [aiOpen, setAiOpen] = useState(false);
  const aiMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (aiMenuRef.current && !aiMenuRef.current.contains(e.target as Node)) {
        setAiOpen(false);
      }
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);
  const tools: Array<{ id: ToolMode; label: string; icon: React.ReactNode }> = [
    { id: 'select', label: '선택 (V)', icon: <MousePointer2 size={14} /> },
    { id: 'pan', label: '이동 (H)', icon: <Hand size={14} /> },
    { id: 'table', label: '테이블 (T)', icon: <Table2 size={14} /> },
    { id: 'view', label: '뷰 (W)', icon: <Eye size={14} /> },
    { id: 'relation', label: '관계선 (R)', icon: <GitBranch size={14} /> },
    { id: 'note', label: '메모 (N)', icon: <StickyNote size={14} /> },
    { id: 'layer', label: '레이어 (L)', icon: <SquareDashed size={14} /> },
  ];

  return (
    <header className="toolbar">
      <div className="toolbar-row toolbar-compact">
        {/* Left: Home, Save, Model Name, Type & Dialect */}
        <div className="toolbar-group">
          <button className="tb-icon-btn" onClick={onGoHome} title="시작 화면 (Home)">
            <Home size={15} />
          </button>
          <button className="tb-icon-btn" onClick={onSaveJson} title="저장 (Ctrl+S)">
            <Save size={15} />
          </button>
          <input
            className="model-name-input"
            value={modelName}
            onChange={(e) => onModelNameChange(e.target.value)}
            aria-label="모델 이름"
          />
          <span className="divider" />
          <div className="segmented" title="모델 유형">
            {(['physical', 'logical', 'conceptual'] as ModelType[]).map((mt) => (
              <button
                key={mt}
                className={modelType === mt ? 'seg-btn active' : 'seg-btn'}
                onClick={() => onModelTypeChange(mt)}
              >
                {mt === 'physical' ? '물리' : mt === 'logical' ? '논리' : '개념'}
              </button>
            ))}
          </div>
          <select
            className="tb-select"
            value={dialect}
            onChange={(e) => onDialectChange(e.target.value as DbDialect)}
            title="대상 데이터베이스"
          >
            {Object.values(DIALECTS).map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
          <select
            className="tb-select tb-select-ver"
            value={dialectVersion}
            onChange={(e) => onDialectVersionChange(e.target.value)}
            title="데이터베이스 버전"
          >
            {DIALECTS[dialect].versions.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>

        {/* Center: Clean Drawing Tools */}
        <div className="toolbar-group">
          {tools.map((t) => (
            <button
              key={t.id}
              className={toolMode === t.id ? 'tool-btn active' : 'tool-btn'}
              onClick={() => onToolModeChange(t.id)}
              title={t.label}
            >
              {t.icon}
              <span>{t.label.split(' ')[0]}</span>
            </button>
          ))}
        </div>

        {/* Right: Undo/Redo, Layout, Zoom, Primary Actions */}
        <div className="toolbar-group">
          <button className="tb-icon-btn" onClick={onUndo} disabled={!canUndo} title="실행 취소 (Ctrl+Z)">
            <Undo2 size={14} />
          </button>
          <button className="tb-icon-btn" onClick={onRedo} disabled={!canRedo} title="다시 실행 (Ctrl+Y)">
            <Redo2 size={14} />
          </button>
          <button className="tb-icon-btn" onClick={onAutoLayout} title="자동 정렬">
            <LayoutGrid size={14} />
          </button>
          <span className="divider" />
          <button className="tb-icon-btn" onClick={onZoomOut} title="축소">
            <ZoomOut size={14} />
          </button>
          <span className="zoom-label">{Math.round(zoom * 100)}%</span>
          <button className="tb-icon-btn" onClick={onZoomIn} title="확대">
            <ZoomIn size={14} />
          </button>
          <button className="tb-icon-btn" onClick={onZoomReset} title="100% 맞춤">
            <Maximize2 size={13} />
          </button>
          <span className="divider" />
          <div className="ai-dropdown-wrap" ref={aiMenuRef}>
            <button
              className={aiOpen ? 'tb-btn active-subtle' : 'tb-btn'}
              onClick={() => setAiOpen((v) => !v)}
              title="AI 연동 (스킬 설치 / MCP 서버 연결)"
            >
              <Bot size={14} />
              <span>AI</span>
              <ChevronDown size={12} />
            </button>
            {aiOpen && (
              <div className="menubar-dropdown ai-toolbar-drop">
                <button
                  className="menu-item-btn"
                  onClick={() => {
                    setAiOpen(false);
                    onOpenAiSkill();
                  }}
                >
                  <Sparkles size={13} />
                  <span className="menu-label">스킬 설치 (Claude Code / Codex)</span>
                </button>
                <button
                  className="menu-item-btn"
                  onClick={() => {
                    setAiOpen(false);
                    onOpenMcpConnect();
                  }}
                >
                  <Server size={13} />
                  <span className="menu-label">MCP 서버 연결</span>
                </button>
              </div>
            )}
          </div>
          <button className="tb-btn accent" onClick={onOpenDbConnect} title="DB 연결 및 동기화">
            <Plug size={14} />
            <span>DB 연결</span>
          </button>
          <button className="tb-btn primary" onClick={onOpenSqlExport} title="SQL DDL 내보내기">
            <FileCode2 size={14} />
            <span>SQL 내보내기</span>
          </button>
        </div>
      </div>
    </header>
  );
};
