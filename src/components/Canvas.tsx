import React, { useRef, useState } from 'react';
import { Check, Eye, KeyRound, Link2, Plus, Trash2, X } from 'lucide-react';
import {
  ColumnDef,
  DbDialect,
  Diagram,
  LayerBox,
  ModelType,
  NotationType,
  NoteBox,
  RelationDef,
  RoutingMode,
  SelectionTarget,
  TableEntity,
  ToolMode,
  ViewEntity,
} from '../types/model';
import { DIALECTS } from '../data/dialects';
import { getTableHeight } from '../utils/layout';

interface CanvasProps {
  diagram: Diagram;
  dialect: DbDialect;
  modelType: ModelType;
  notation: NotationType;
  routingMode: RoutingMode;
  toolMode: ToolMode;
  zoom: number;
  pan: { x: number; y: number };
  snapToGrid: boolean;
  showMinimap?: boolean;
  selection: SelectionTarget;
  pendingRelationSource: string | null;
  onPanChange: (pan: { x: number; y: number }) => void;
  onZoomChange: (zoom: number) => void;
  onSelect: (target: SelectionTarget) => void;
  onMoveTable: (id: string, x: number, y: number) => void;
  onMoveView: (id: string, x: number, y: number) => void;
  onMoveNote: (id: string, x: number, y: number) => void;
  onMoveLayer: (id: string, x: number, y: number) => void;
  onResizeTable: (id: string, x: number, width: number) => void;
  onResizeView: (id: string, x: number, width: number) => void;
  onResizeNote: (id: string, x: number, y: number, width: number, height: number) => void;
  onResizeLayer: (id: string, x: number, y: number, width: number, height: number) => void;
  onCanvasCreate: (kind: 'table' | 'view' | 'note' | 'layer', x: number, y: number) => void;
  onRelationClickTable: (tableId: string) => void;
  onQuickAddColumn: (tableId: string) => void;
  onUpdateTable: (table: TableEntity) => void;
}

const GRID_SIZE = 20;

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
const ALL_RESIZE_DIRS: ResizeDir[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
const HORIZONTAL_RESIZE_DIRS: ResizeDir[] = ['e', 'w'];

const MIN_SIZES = {
  layer: { w: 140, h: 100 },
  note: { w: 140, h: 80 },
  table: { w: 180, h: 0 },
  view: { w: 180, h: 0 },
} as const;

const snap = (v: number, enabled: boolean) => (enabled ? Math.round(v / GRID_SIZE) * GRID_SIZE : Math.round(v));

function getAnchorPoints(
  src: TableEntity,
  tgt: TableEntity,
  modelType: ModelType
): { x1: number; y1: number; x2: number; y2: number; dir1: number; dir2: number; selfLoop?: boolean } {
  const sh = getTableHeight(src, modelType);
  if (src.id === tgt.id) {
    return {
      x1: src.x + src.width,
      y1: src.y + 36,
      x2: src.x + src.width,
      y2: src.y + Math.min(sh - 16, 86),
      dir1: 1,
      dir2: 1,
      selfLoop: true,
    };
  }
  const th = getTableHeight(tgt, modelType);
  const scx = src.x + src.width / 2;
  const scy = src.y + sh / 2;
  const tcx = tgt.x + tgt.width / 2;
  const tcy = tgt.y + th / 2;

  if (scx + src.width / 2 < tgt.x - 16) {
    return { x1: src.x + src.width, y1: scy, x2: tgt.x, y2: tcy, dir1: 1, dir2: -1 };
  }
  if (tcx + tgt.width / 2 < src.x - 16) {
    return { x1: src.x, y1: scy, x2: tgt.x + tgt.width, y2: tcy, dir1: -1, dir2: 1 };
  }
  if (scy <= tcy) {
    return { x1: scx, y1: src.y + sh, x2: tcx, y2: tgt.y, dir1: 0, dir2: 0 };
  }
  return { x1: scx, y1: src.y, x2: tcx, y2: tgt.y + th, dir1: 0, dir2: 0 };
}

function buildRelationPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dir1: number,
  dir2: number,
  routingMode: RoutingMode,
  selfLoop?: boolean
): string {
  if (selfLoop) {
    const outX = x1 + 48;
    return `M ${x1} ${y1} L ${outX} ${y1} L ${outX} ${y2} L ${x2} ${y2}`;
  }
  if (routingMode === 'orthogonal') {
    if (dir1 !== 0) {
      const midX = (x1 + x2) / 2;
      return `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
    }
    const midY = (y1 + y2) / 2;
    return `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`;
  }
  if (dir1 !== 0) {
    const dx = Math.max(40, Math.abs(x2 - x1) * 0.45);
    return `M ${x1} ${y1} C ${x1 + dir1 * dx} ${y1}, ${x2 + dir2 * dx} ${y2}, ${x2} ${y2}`;
  }
  const dy = Math.max(40, Math.abs(y2 - y1) * 0.45);
  const sign = y2 >= y1 ? 1 : -1;
  return `M ${x1} ${y1} C ${x1} ${y1 + sign * dy}, ${x2} ${y2 - sign * dy}, ${x2} ${y2}`;
}

export const Canvas: React.FC<CanvasProps> = ({
  diagram,
  dialect,
  modelType,
  notation,
  routingMode,
  toolMode,
  zoom,
  pan,
  snapToGrid,
  showMinimap = true,
  selection,
  pendingRelationSource,
  onPanChange,
  onZoomChange,
  onSelect,
  onMoveTable,
  onMoveView,
  onMoveNote,
  onMoveLayer,
  onResizeTable,
  onResizeView,
  onResizeNote,
  onResizeLayer,
  onCanvasCreate,
  onRelationClickTable,
  onQuickAddColumn,
  onUpdateTable,
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [editingCol, setEditingCol] = useState<{ tableId: string; colId: string } | null>(null);
  const [editingTableTitleId, setEditingTableTitleId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<
    | { kind: 'pan'; startX: number; startY: number; origPanX: number; origPanY: number }
    | {
        kind: 'table' | 'view' | 'note' | 'layer';
        id: string;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
        moved: boolean;
      }
    | {
        kind: 'resize';
        targetKind: 'table' | 'view' | 'note' | 'layer';
        id: string;
        dir: ResizeDir;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
        origW: number;
        origH: number;
      }
    | null
  >(null);

  const screenToWorld = (clientX: number, clientY: number) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  };

  const handleViewportMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button === 1 || toolMode === 'pan') {
      e.preventDefault();
      setDragState({
        kind: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      });
      return;
    }

    if (toolMode === 'table' || toolMode === 'view' || toolMode === 'note' || toolMode === 'layer') {
      const pt = screenToWorld(e.clientX, e.clientY);
      onCanvasCreate(toolMode, snap(pt.x, snapToGrid), snap(pt.y, snapToGrid));
      return;
    }

    onSelect(null);
    setEditingCol(null);
    setEditingTableTitleId(null);
    setDragState({
      kind: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragState) return;
    if (dragState.kind === 'pan') {
      onPanChange({
        x: dragState.origPanX + (e.clientX - dragState.startX),
        y: dragState.origPanY + (e.clientY - dragState.startY),
      });
      return;
    }
    if (dragState.kind === 'resize') {
      const dx = (e.clientX - dragState.startX) / zoom;
      const dy = (e.clientY - dragState.startY) / zoom;
      const { targetKind, id, dir, origX, origY, origW, origH } = dragState;
      const min = MIN_SIZES[targetKind];

      let nx = origX;
      let ny = origY;
      let nw = origW;
      let nh = origH;

      if (dir.includes('e')) {
        nw = Math.max(min.w, snap(origW + dx, snapToGrid));
      }
      if (dir.includes('w')) {
        const rightEdge = origX + origW;
        const proposedX = snap(origX + dx, snapToGrid);
        nx = Math.min(proposedX, rightEdge - min.w);
        nw = rightEdge - nx;
      }
      if (dir.includes('s')) {
        nh = Math.max(min.h, snap(origH + dy, snapToGrid));
      }
      if (dir.includes('n')) {
        const bottomEdge = origY + origH;
        const proposedY = snap(origY + dy, snapToGrid);
        ny = Math.min(proposedY, bottomEdge - min.h);
        nh = bottomEdge - ny;
      }

      if (targetKind === 'layer') onResizeLayer(id, nx, ny, nw, nh);
      else if (targetKind === 'note') onResizeNote(id, nx, ny, nw, nh);
      else if (targetKind === 'table') onResizeTable(id, nx, nw);
      else if (targetKind === 'view') onResizeView(id, nx, nw);
      return;
    }
    const rawDx = e.clientX - dragState.startX;
    const rawDy = e.clientY - dragState.startY;
    if (!dragState.moved && Math.hypot(rawDx, rawDy) < 4) {
      return;
    }
    if (!dragState.moved) {
      setDragState({ ...dragState, moved: true });
    }
    const dx = rawDx / zoom;
    const dy = rawDy / zoom;
    const nx = snap(dragState.origX + dx, snapToGrid);
    const ny = snap(dragState.origY + dy, snapToGrid);
    if (dragState.kind === 'table') onMoveTable(dragState.id, nx, ny);
    else if (dragState.kind === 'view') onMoveView(dragState.id, nx, ny);
    else if (dragState.kind === 'note') onMoveNote(dragState.id, nx, ny);
    else if (dragState.kind === 'layer') onMoveLayer(dragState.id, nx, ny);
  };

  const handleMouseUp = () => setDragState(null);

  const updateInlineCol = (table: TableEntity, colId: string, patch: Partial<ColumnDef>) => {
    onUpdateTable({
      ...table,
      columns: table.columns.map((c) => (c.id === colId ? { ...c, ...patch } : c)),
    });
  };

  const removeInlineCol = (table: TableEntity, colId: string) => {
    onUpdateTable({
      ...table,
      columns: table.columns.filter((c) => c.id !== colId),
    });
    setEditingCol(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      onZoomChange(Math.min(2, Math.max(0.35, Number((zoom + delta).toFixed(2)))));
    } else {
      onPanChange({
        x: pan.x - e.deltaX,
        y: pan.y - e.deltaY,
      });
    }
  };

  const startDragItem = (
    e: React.MouseEvent,
    kind: 'table' | 'view' | 'note' | 'layer',
    item: TableEntity | ViewEntity | NoteBox | LayerBox
  ) => {
    e.stopPropagation();
    if (kind === 'table' && toolMode === 'relation') {
      onRelationClickTable(item.id);
      return;
    }
    onSelect({ kind, id: item.id });
    if (toolMode === 'pan') return;
    setDragState({
      kind,
      id: item.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: item.x,
      origY: item.y,
      moved: false,
    });
  };

  const startResizeItem = (
    e: React.MouseEvent,
    targetKind: 'table' | 'view' | 'note' | 'layer',
    item: TableEntity | ViewEntity | NoteBox | LayerBox,
    dir: ResizeDir
  ) => {
    e.stopPropagation();
    e.preventDefault();
    onSelect({ kind: targetKind, id: item.id });
    setDragState({
      kind: 'resize',
      targetKind,
      id: item.id,
      dir,
      startX: e.clientX,
      startY: e.clientY,
      origX: item.x,
      origY: item.y,
      origW: item.width,
      origH: 'height' in item ? item.height : 0,
    });
  };

  const renderResizeHandles = (
    targetKind: 'table' | 'view' | 'note' | 'layer',
    item: TableEntity | ViewEntity | NoteBox | LayerBox,
    dirs: ResizeDir[],
    isSelected: boolean
  ) => {
    const isResizingThis =
      dragState?.kind === 'resize' && dragState.targetKind === targetKind && dragState.id === item.id;
    return (
      <>
        {dirs.map((dir) => (
          <div
            key={dir}
            className={`obj-resize-handle dir-${dir}${isSelected ? ' visible' : ''}`}
            onMouseDown={(e) => startResizeItem(e, targetKind, item, dir)}
            title="드래그하여 크기 조절"
          />
        ))}
        {isResizingThis && (
          <div className="obj-resize-badge">
            {'height' in item ? `${item.width} × ${item.height}` : `${item.width}px`}
          </div>
        )}
      </>
    );
  };

  const tableMap = new Map(diagram.tables.map((t) => [t.id, t]));

  const renderCardinalityLabel = (rel: RelationDef) => {
    if (notation === 'uml') {
      return rel.cardinality === '1:1'
        ? ['1', '1']
        : rel.cardinality === '1:N'
          ? ['1', '0..*']
          : rel.cardinality === '0..1:N'
            ? ['0..1', '0..*']
            : ['*', '*'];
    }
    if (notation === 'idef1x') {
      return rel.cardinality === '1:1' ? ['1', 'Z'] : ['P', '•'];
    }
    return rel.cardinality === '1:1'
      ? ['||', '||']
      : rel.cardinality === '1:N'
        ? ['||', '∈']
        : rel.cardinality === '0..1:N'
          ? ['o|', '∈']
          : ['∋', '∈'];
  };

  return (
    <div
      ref={viewportRef}
      className={`canvas-viewport tool-${toolMode}`}
      onMouseDown={handleViewportMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onWheel={handleWheel}
    >
      {toolMode === 'relation' && (
        <div className="canvas-banner">
          {pendingRelationSource
            ? '대상(자식) 테이블을 클릭해 외래 키 관계를 생성하세요.'
            : '원본(부모) 테이블을 클릭해 관계 연결을 시작하세요.'}
        </div>
      )}

      <div
        className="canvas-world"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
        }}
      >
        {/* Layers */}
        {diagram.layers.map((layer) => {
          const isSel = selection?.kind === 'layer' && selection.id === layer.id;
          return (
            <div
              key={layer.id}
              className={isSel ? 'layer-box selected' : 'layer-box'}
              style={{
                left: layer.x,
                top: layer.y,
                width: layer.width,
                height: layer.height,
                backgroundColor: layer.color,
              }}
              onMouseDown={(e) => startDragItem(e, 'layer', layer)}
            >
              <div className="layer-title">{layer.title}</div>
              {renderResizeHandles('layer', layer, ALL_RESIZE_DIRS, isSel)}
            </div>
          );
        })}

        {/* SVG Relations Layer */}
        <svg className="relations-svg" width="4000" height="4000">
          <defs>
            <marker
              id="arrow-end"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--rel-stroke)" />
            </marker>
          </defs>
          {diagram.relations.map((rel) => {
            const src = tableMap.get(rel.sourceTableId);
            const tgt = tableMap.get(rel.targetTableId);
            if (!src || !tgt) return null;
            const { x1, y1, x2, y2, dir1, dir2, selfLoop } = getAnchorPoints(src, tgt, modelType);
            const d = buildRelationPath(x1, y1, x2, y2, dir1, dir2, routingMode, selfLoop);
            const isSel = selection?.kind === 'relation' && selection.id === rel.id;
            const [startSym, endSym] = renderCardinalityLabel(rel);
            const midX = selfLoop ? x1 + 48 : (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;

            return (
              <g
                key={rel.id}
                className={isSel ? 'relation-group selected' : 'relation-group'}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  onSelect({ kind: 'relation', id: rel.id });
                }}
              >
                <path d={d} className="relation-hit" />
                <path
                  d={d}
                  className="relation-path"
                  strokeDasharray={rel.identifying ? undefined : '6 4'}
                  markerEnd="url(#arrow-end)"
                />
                <text x={x1 + (dir1 || 0) * 14} y={y1 - 8} className="rel-symbol">
                  {startSym}
                </text>
                <text x={x2 + (dir2 || 0) * 18} y={y2 - 8} className="rel-symbol">
                  {endSym}
                </text>
                <rect x={midX - 42} y={midY - 11} width="84" height="20" rx="5" className="rel-label-bg" />
                <text x={midX} y={midY + 3} textAnchor="middle" className="rel-label-text">
                  {rel.cardinality}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Notes */}
        {diagram.notes.map((note) => {
          const isSel = selection?.kind === 'note' && selection.id === note.id;
          return (
            <div
              key={note.id}
              className={isSel ? 'note-card selected' : 'note-card'}
              style={{
                left: note.x,
                top: note.y,
                width: note.width,
                height: note.height,
                backgroundColor: note.color,
              }}
              onMouseDown={(e) => startDragItem(e, 'note', note)}
            >
              <div className="note-title">{note.title}</div>
              <div className="note-body">{note.content}</div>
              {renderResizeHandles('note', note, ALL_RESIZE_DIRS, isSel)}
            </div>
          );
        })}

        {/* SQL Views */}
        {(diagram.views || []).map((view) => {
          const isSel = selection?.kind === 'view' && selection.id === view.id;
          return (
            <div
              key={view.id}
              className={`view-card ${isSel ? 'selected' : ''}`}
              style={{ left: view.x, top: view.y, width: view.width }}
              onMouseDown={(e) => startDragItem(e, 'view', view)}
            >
              <div className="view-header" style={{ backgroundColor: view.color }}>
                <Eye size={13} />
                <span className="table-title">{view.name}</span>
                <span className="view-pill">VIEW</span>
              </div>
              <pre className="view-sql-preview">{view.sql}</pre>
              {renderResizeHandles('view', view, HORIZONTAL_RESIZE_DIRS, isSel)}
            </div>
          );
        })}

        {/* Tables */}
        {diagram.tables.map((table) => {
          const isSel = selection?.kind === 'table' && selection.id === table.id;
          const isPendingSrc = pendingRelationSource === table.id;
          const title =
            modelType === 'physical' ? table.name : table.logicalName || table.name;
          const subtitle =
            modelType === 'physical' && table.logicalName && table.logicalName !== table.name
              ? table.logicalName
              : modelType === 'logical'
                ? table.name
                : undefined;

          return (
            <div
              key={table.id}
              className={`table-card ${isSel ? 'selected' : ''} ${isPendingSrc ? 'pending-source' : ''}`}
              style={{ left: table.x, top: table.y, width: table.width }}
              onMouseDown={(e) => startDragItem(e, 'table', table)}
            >
              <div
                className="table-header"
                style={{ backgroundColor: table.color }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setEditingCol(null);
                  setEditingTableTitleId(table.id);
                }}
              >
                <div className="table-header-titles">
                  {editingTableTitleId === table.id ? (
                    <input
                      className="inline-table-title-input"
                      autoFocus
                      value={modelType === 'physical' ? table.name : table.logicalName}
                      onMouseDown={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        onUpdateTable(
                          modelType === 'physical'
                            ? { ...table, name: e.target.value }
                            : { ...table, logicalName: e.target.value }
                        )
                      }
                      onBlur={() => setEditingTableTitleId(null)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Escape') setEditingTableTitleId(null);
                      }}
                    />
                  ) : (
                    <>
                      <span className="table-title" title="더블클릭하여 테이블명 수정">
                        {title}
                      </span>
                      {subtitle && <span className="table-subtitle">{subtitle}</span>}
                    </>
                  )}
                </div>
                {modelType !== 'conceptual' && (
                  <button
                    className="table-add-col"
                    title="컬럼 빠른 추가"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={() => onQuickAddColumn(table.id)}
                  >
                    <Plus size={13} />
                  </button>
                )}
              </div>

              {modelType !== 'conceptual' && (
                <div className="table-columns">
                  {table.columns.map((col) => {
                    const colName = modelType === 'logical' ? col.logicalName || col.name : col.name;
                    const typeDisplay = col.length ? `${col.type}(${col.length})` : col.type;
                    const isEditingThis =
                      editingCol?.tableId === table.id && editingCol?.colId === col.id;

                    if (isEditingThis) {
                      return (
                        <div
                          key={col.id}
                          className="inline-col-editor"
                          onMouseDown={(e) => e.stopPropagation()}
                          onDoubleClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-col-head">
                            <span>컬럼 상세 수정</span>
                            <div style={{ display: 'flex', gap: 4 }}>
                              <button
                                className="mini-btn danger"
                                title="컬럼 삭제"
                                onClick={() => removeInlineCol(table, col.id)}
                              >
                                <Trash2 size={11} />
                              </button>
                              <button
                                className="mini-btn"
                                title="닫기 (Esc)"
                                onClick={() => setEditingCol(null)}
                              >
                                <X size={11} />
                              </button>
                            </div>
                          </div>
                          <div className="col-edit-row">
                            <input
                              className="col-name-in"
                              autoFocus
                              value={col.name}
                              placeholder="컬럼명"
                              onChange={(e) => updateInlineCol(table, col.id, { name: e.target.value })}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape' || e.key === 'Enter') setEditingCol(null);
                              }}
                            />
                          </div>
                          <div className="col-edit-row">
                            <select
                              value={col.type}
                              onChange={(e) => updateInlineCol(table, col.id, { type: e.target.value })}
                            >
                              {!DIALECTS[dialect].types.includes(col.type) && (
                                <option value={col.type}>{col.type}</option>
                              )}
                              {DIALECTS[dialect].types.map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                            </select>
                            <input
                              className="col-len-in"
                              value={col.length || ''}
                              placeholder="길이"
                              onChange={(e) => updateInlineCol(table, col.id, { length: e.target.value })}
                            />
                          </div>
                          <div className="col-edit-row">
                            <input
                              className="col-meta-in"
                              value={col.logicalName || ''}
                              placeholder="논리명"
                              onChange={(e) => updateInlineCol(table, col.id, { logicalName: e.target.value })}
                            />
                            <input
                              className="col-meta-in"
                              value={col.defaultValue || ''}
                              placeholder="기본값"
                              onChange={(e) => updateInlineCol(table, col.id, { defaultValue: e.target.value })}
                            />
                          </div>
                          <div className="col-flags">
                            <button
                              className={col.isPrimaryKey ? 'flag-btn active pk' : 'flag-btn'}
                              onClick={() =>
                                updateInlineCol(table, col.id, {
                                  isPrimaryKey: !col.isPrimaryKey,
                                  isNotNull: !col.isPrimaryKey ? true : col.isNotNull,
                                })
                              }
                            >
                              <KeyRound size={10} /> PK
                            </button>
                            <button
                              className={col.isForeignKey ? 'flag-btn active fk' : 'flag-btn'}
                              onClick={() => updateInlineCol(table, col.id, { isForeignKey: !col.isForeignKey })}
                            >
                              <Link2 size={10} /> FK
                            </button>
                            <button
                              className={col.isNotNull ? 'flag-btn active' : 'flag-btn'}
                              onClick={() => updateInlineCol(table, col.id, { isNotNull: !col.isNotNull })}
                            >
                              NN
                            </button>
                            <button
                              className={col.isUnique ? 'flag-btn active' : 'flag-btn'}
                              onClick={() => updateInlineCol(table, col.id, { isUnique: !col.isUnique })}
                            >
                              UQ
                            </button>
                            <button
                              className={col.isAutoIncrement ? 'flag-btn active' : 'flag-btn'}
                              onClick={() => updateInlineCol(table, col.id, { isAutoIncrement: !col.isAutoIncrement })}
                            >
                              AI
                            </button>
                            <button
                              className="flag-btn active"
                              style={{ marginLeft: 'auto' }}
                              onClick={() => setEditingCol(null)}
                            >
                              <Check size={10} /> 완료
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={col.id}
                        className="table-col-row editable-row"
                        title="더블클릭하여 컬럼 상세 수정"
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          onSelect({ kind: 'table', id: table.id });
                          setEditingTableTitleId(null);
                          setEditingCol({ tableId: table.id, colId: col.id });
                        }}
                      >
                        <span className="col-badges">
                          {col.isPrimaryKey && (
                            <span className="badge pk" title="Primary Key">
                              <KeyRound size={10} />
                            </span>
                          )}
                          {col.isForeignKey && (
                            <span className="badge fk" title="Foreign Key">
                              <Link2 size={10} />
                            </span>
                          )}
                        </span>
                        <span className={col.isPrimaryKey ? 'col-name is-pk' : 'col-name'}>
                          {colName}
                        </span>
                        <span className="col-type">{typeDisplay}</span>
                        {col.isNotNull && <span className="col-nn">NN</span>}
                      </div>
                    );
                  })}
                </div>
              )}
              {renderResizeHandles('table', table, HORIZONTAL_RESIZE_DIRS, isSel)}
            </div>
          );
        })}
      </div>

      {/* Minimap */}
      {showMinimap && (
        <div className="minimap">
          <div className="minimap-title">미니맵</div>
          <svg viewBox="0 0 1400 950" className="minimap-svg">
            {diagram.layers.map((l) => (
              <rect
                key={l.id}
                x={l.x}
                y={l.y}
                width={l.width}
                height={l.height}
                fill={l.color}
                stroke="#475569"
                strokeWidth="6"
              />
            ))}
            {diagram.tables.map((t) => (
              <rect
                key={t.id}
                x={t.x}
                y={t.y}
                width={t.width}
                height={getTableHeight(t, modelType)}
                rx="12"
                fill={t.color}
                opacity="0.85"
              />
            ))}
            {(diagram.views || []).map((v) => (
              <rect key={v.id} x={v.x} y={v.y} width={v.width} height={100} rx="12" fill={v.color} opacity="0.85" />
            ))}
          </svg>
        </div>
      )}
    </div>
  );
};
