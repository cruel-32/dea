import React, { useState } from 'react';
import {
  Table2,
  Eye,
  GitBranch,
  StickyNote,
  SquareDashed,
  Plus,
  Trash2,
  Search,
  ChevronDown,
  ChevronRight,
  KeyRound,
} from 'lucide-react';
import { Diagram, ModelType, SelectionTarget } from '../types/model';

interface SidebarExplorerProps {
  diagram: Diagram;
  modelType: ModelType;
  selection: SelectionTarget;
  width?: number;
  onSelect: (target: SelectionTarget) => void;
  onAddTable: () => void;
  onDeleteSelection: (target: NonNullable<SelectionTarget>) => void;
}

export const SidebarExplorer: React.FC<SidebarExplorerProps> = ({
  diagram,
  modelType,
  selection,
  width = 245,
  onSelect,
  onAddTable,
  onDeleteSelection,
}) => {
  const [query, setQuery] = useState('');
  const [openSections, setOpenSections] = useState({
    tables: true,
    views: true,
    relations: true,
    layers: true,
    notes: true,
  });

  const q = query.trim().toLowerCase();
  const filteredTables = diagram.tables.filter(
    (t) =>
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.logicalName.toLowerCase().includes(q) ||
      t.columns.some((c) => c.name.toLowerCase().includes(q))
  );

  const tableNameMap = new Map(diagram.tables.map((t) => [t.id, t.name]));

  const toggle = (key: keyof typeof openSections) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <aside className="sidebar-left" style={{ width }}>
      <div className="sidebar-header">
        <span>모델 탐색기</span>
        <button className="mini-btn" onClick={onAddTable} title="새 테이블 추가">
          <Plus size={14} />
        </button>
      </div>

      <div className="sidebar-search">
        <Search size={13} />
        <input
          placeholder="테이블 / 컬럼 검색..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="sidebar-scroll">
        {/* Tables */}
        <div className="tree-section">
          <button className="tree-section-head" onClick={() => toggle('tables')}>
            {openSections.tables ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <Table2 size={13} />
            <span>테이블 ({filteredTables.length})</span>
          </button>
          {openSections.tables && (
            <ul className="tree-list">
              {filteredTables.map((t) => {
                const isSel = selection?.kind === 'table' && selection.id === t.id;
                const pkCount = t.columns.filter((c) => c.isPrimaryKey).length;
                return (
                  <li
                    key={t.id}
                    className={isSel ? 'tree-item active' : 'tree-item'}
                    onClick={() => onSelect({ kind: 'table', id: t.id })}
                  >
                    <span className="color-dot" style={{ background: t.color }} />
                    <div className="tree-item-text">
                      <span className="tree-item-name">
                        {modelType === 'physical' ? t.name : t.logicalName || t.name}
                      </span>
                      <span className="tree-item-sub">
                        {t.columns.length} cols
                        {pkCount > 0 && (
                          <span className="pk-mini">
                            <KeyRound size={10} />
                            {pkCount}
                          </span>
                        )}
                      </span>
                    </div>
                    <button
                      className="tree-del-btn"
                      title="삭제"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSelection({ kind: 'table', id: t.id });
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Views */}
        <div className="tree-section">
          <button className="tree-section-head" onClick={() => toggle('views')}>
            {openSections.views ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <Eye size={13} />
            <span>뷰 ({(diagram.views || []).length})</span>
          </button>
          {openSections.views && (
            <ul className="tree-list">
              {(diagram.views || []).map((v) => {
                const isSel = selection?.kind === 'view' && selection.id === v.id;
                return (
                  <li
                    key={v.id}
                    className={isSel ? 'tree-item active' : 'tree-item'}
                    onClick={() => onSelect({ kind: 'view', id: v.id })}
                  >
                    <span className="color-dot" style={{ background: v.color }} />
                    <span className="tree-item-name">{v.name}</span>
                    <button
                      className="tree-del-btn"
                      title="삭제"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSelection({ kind: 'view', id: v.id });
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Relations */}
        <div className="tree-section">
          <button className="tree-section-head" onClick={() => toggle('relations')}>
            {openSections.relations ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <GitBranch size={13} />
            <span>관계 ({diagram.relations.length})</span>
          </button>
          {openSections.relations && (
            <ul className="tree-list">
              {diagram.relations.map((r) => {
                const isSel = selection?.kind === 'relation' && selection.id === r.id;
                const src = tableNameMap.get(r.sourceTableId) ?? '?';
                const tgt = tableNameMap.get(r.targetTableId) ?? '?';
                return (
                  <li
                    key={r.id}
                    className={isSel ? 'tree-item active' : 'tree-item'}
                    onClick={() => onSelect({ kind: 'relation', id: r.id })}
                  >
                    <GitBranch size={12} className="muted-icon" />
                    <div className="tree-item-text">
                      <span className="tree-item-name">{r.name}</span>
                      <span className="tree-item-sub">
                        {src} → {tgt} ({r.cardinality})
                      </span>
                    </div>
                    <button
                      className="tree-del-btn"
                      title="삭제"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSelection({ kind: 'relation', id: r.id });
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Layers */}
        <div className="tree-section">
          <button className="tree-section-head" onClick={() => toggle('layers')}>
            {openSections.layers ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <SquareDashed size={13} />
            <span>레이어 ({diagram.layers.length})</span>
          </button>
          {openSections.layers && (
            <ul className="tree-list">
              {diagram.layers.map((l) => {
                const isSel = selection?.kind === 'layer' && selection.id === l.id;
                return (
                  <li
                    key={l.id}
                    className={isSel ? 'tree-item active' : 'tree-item'}
                    onClick={() => onSelect({ kind: 'layer', id: l.id })}
                  >
                    <SquareDashed size={12} className="muted-icon" />
                    <span className="tree-item-name">{l.title}</span>
                    <button
                      className="tree-del-btn"
                      title="삭제"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSelection({ kind: 'layer', id: l.id });
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Notes */}
        <div className="tree-section">
          <button className="tree-section-head" onClick={() => toggle('notes')}>
            {openSections.notes ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <StickyNote size={13} />
            <span>메모 ({diagram.notes.length})</span>
          </button>
          {openSections.notes && (
            <ul className="tree-list">
              {diagram.notes.map((n) => {
                const isSel = selection?.kind === 'note' && selection.id === n.id;
                return (
                  <li
                    key={n.id}
                    className={isSel ? 'tree-item active' : 'tree-item'}
                    onClick={() => onSelect({ kind: 'note', id: n.id })}
                  >
                    <StickyNote size={12} className="muted-icon" />
                    <span className="tree-item-name">{n.title || '메모'}</span>
                    <button
                      className="tree-del-btn"
                      title="삭제"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSelection({ kind: 'note', id: n.id });
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
};
