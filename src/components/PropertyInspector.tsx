import React, { useState } from 'react';
import { Plus, Trash2, KeyRound, Link2 } from 'lucide-react';
import {
  Cardinality,
  ColumnDef,
  DbDialect,
  Diagram,
  LayerBox,
  NoteBox,
  ReferentialAction,
  RelationDef,
  SelectionTarget,
  TableEntity,
  ViewEntity,
} from '../types/model';
import { DIALECTS, LAYER_COLORS, NOTE_COLORS, TABLE_COLORS } from '../data/dialects';

interface PropertyInspectorProps {
  diagram: Diagram;
  dialect: DbDialect;
  selection: SelectionTarget;
  width?: number;
  onUpdateTable: (table: TableEntity) => void;
  onUpdateView: (view: ViewEntity) => void;
  onUpdateRelation: (rel: RelationDef) => void;
  onUpdateNote: (note: NoteBox) => void;
  onUpdateLayer: (layer: LayerBox) => void;
  onDeleteSelection: (target: NonNullable<SelectionTarget>) => void;
}

export const PropertyInspector: React.FC<PropertyInspectorProps> = ({
  diagram,
  dialect,
  selection,
  width = 300,
  onUpdateTable,
  onUpdateView,
  onUpdateRelation,
  onUpdateNote,
  onUpdateLayer,
  onDeleteSelection,
}) => {
  const [tab, setTab] = useState<'columns' | 'indexes'>('columns');

  if (!selection) {
    return (
      <aside className="sidebar-right" style={{ width }}>
        <div className="sidebar-header">
          <span>속성 검사기</span>
        </div>
        <div className="inspector-empty">
          <p className="empty-title">선택된 객체 없음</p>
          <p className="empty-desc">
            캔버스에서 테이블, 관계선, 메모 또는 레이어를 클릭하면 속성을 편집할 수 있습니다.
          </p>
          <div className="summary-grid">
            <div className="stat-card">
              <span className="stat-val">{diagram.tables.length}</span>
              <span className="stat-lbl">테이블</span>
            </div>
            <div className="stat-card">
              <span className="stat-val">{diagram.relations.length}</span>
              <span className="stat-lbl">관계</span>
            </div>
            <div className="stat-card">
              <span className="stat-val">
                {diagram.tables.reduce((acc, t) => acc + t.columns.length, 0)}
              </span>
              <span className="stat-lbl">전체 컬럼</span>
            </div>
            <div className="stat-card">
              <span className="stat-val">{DIALECTS[dialect].label.split(' ')[0]}</span>
              <span className="stat-lbl">대상 DB</span>
            </div>
          </div>
        </div>
      </aside>
    );
  }

  if (selection.kind === 'table') {
    const table = diagram.tables.find((t) => t.id === selection.id);
    if (!table) return null;

    const updateCol = (colId: string, patch: Partial<ColumnDef>) => {
      onUpdateTable({
        ...table,
        columns: table.columns.map((c) => (c.id === colId ? { ...c, ...patch } : c)),
      });
    };

    const addColumn = () => {
      const next: ColumnDef = {
        id: `col-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        name: `column_${table.columns.length + 1}`,
        logicalName: `컬럼 ${table.columns.length + 1}`,
        type: DIALECTS[dialect].defaultStringType,
        length: DIALECTS[dialect].defaultStringType.includes('CHAR') ? '100' : undefined,
        isPrimaryKey: false,
        isForeignKey: false,
        isNotNull: false,
        isUnique: false,
        isAutoIncrement: false,
      };
      onUpdateTable({ ...table, columns: [...table.columns, next] });
    };

    const removeCol = (colId: string) => {
      onUpdateTable({
        ...table,
        columns: table.columns.filter((c) => c.id !== colId),
      });
    };

    const addIndex = () => {
      const firstCol = table.columns[0]?.name;
      onUpdateTable({
        ...table,
        indexes: [
          ...table.indexes,
          {
            id: `idx-${Date.now().toString(36)}`,
            name: `idx_${table.name}_${table.indexes.length + 1}`,
            columns: firstCol ? [firstCol] : [],
            isUnique: false,
          },
        ],
      });
    };

    return (
      <aside className="sidebar-right" style={{ width }}>
        <div className="sidebar-header">
          <span>테이블 속성</span>
          <button
            className="mini-btn danger"
            onClick={() => onDeleteSelection(selection)}
            title="테이블 삭제"
          >
            <Trash2 size={13} />
          </button>
        </div>

        <div className="inspector-scroll">
          <div className="field-group">
            <label>물리 테이블명</label>
            <input
              value={table.name}
              onChange={(e) => onUpdateTable({ ...table, name: e.target.value })}
            />
          </div>

          <div className="field-group">
            <label>논리 엔터티명</label>
            <input
              value={table.logicalName}
              onChange={(e) => onUpdateTable({ ...table, logicalName: e.target.value })}
            />
          </div>

          <div className="field-group">
            <label>설명 (Comment)</label>
            <input
              value={table.comment || ''}
              onChange={(e) => onUpdateTable({ ...table, comment: e.target.value })}
              placeholder="테이블 설명 입력..."
            />
          </div>

          <div className="field-group">
            <label>헤더 색상</label>
            <div className="swatch-row">
              {TABLE_COLORS.map((c) => (
                <button
                  key={c}
                  className={table.color === c ? 'swatch active' : 'swatch'}
                  style={{ backgroundColor: c }}
                  onClick={() => onUpdateTable({ ...table, color: c })}
                />
              ))}
            </div>
          </div>

          <div className="inspector-tabs">
            <button
              className={tab === 'columns' ? 'itab active' : 'itab'}
              onClick={() => setTab('columns')}
            >
              컬럼 ({table.columns.length})
            </button>
            <button
              className={tab === 'indexes' ? 'itab active' : 'itab'}
              onClick={() => setTab('indexes')}
            >
              인덱스 ({table.indexes.length})
            </button>
          </div>

          {tab === 'columns' ? (
            <div className="columns-editor">
              {table.columns.map((col) => (
                <div key={col.id} className="col-edit-card">
                  <div className="col-edit-top">
                    <input
                      className="col-name-in"
                      value={col.name}
                      onChange={(e) => updateCol(col.id, { name: e.target.value })}
                      placeholder="컬럼명"
                    />
                    <button className="mini-btn danger" onClick={() => removeCol(col.id)} title="컬럼 삭제">
                      <Trash2 size={12} />
                    </button>
                  </div>
                  <div className="col-edit-row">
                    <select
                      value={col.type}
                      onChange={(e) => updateCol(col.id, { type: e.target.value })}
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
                      onChange={(e) => updateCol(col.id, { length: e.target.value })}
                      placeholder="길이"
                    />
                  </div>
                  <div className="col-edit-row">
                    <input
                      className="col-meta-in"
                      value={col.logicalName || ''}
                      onChange={(e) => updateCol(col.id, { logicalName: e.target.value })}
                      placeholder="논리명"
                    />
                    <input
                      className="col-meta-in"
                      value={col.defaultValue || ''}
                      onChange={(e) => updateCol(col.id, { defaultValue: e.target.value })}
                      placeholder="기본값"
                    />
                  </div>
                  <div className="col-flags">
                    <button
                      className={col.isPrimaryKey ? 'flag-btn active pk' : 'flag-btn'}
                      onClick={() =>
                        updateCol(col.id, {
                          isPrimaryKey: !col.isPrimaryKey,
                          isNotNull: !col.isPrimaryKey ? true : col.isNotNull,
                        })
                      }
                    >
                      <KeyRound size={10} /> PK
                    </button>
                    <button
                      className={col.isForeignKey ? 'flag-btn active fk' : 'flag-btn'}
                      onClick={() => updateCol(col.id, { isForeignKey: !col.isForeignKey })}
                    >
                      <Link2 size={10} /> FK
                    </button>
                    <button
                      className={col.isNotNull ? 'flag-btn active' : 'flag-btn'}
                      onClick={() => updateCol(col.id, { isNotNull: !col.isNotNull })}
                    >
                      NN
                    </button>
                    <button
                      className={col.isUnique ? 'flag-btn active' : 'flag-btn'}
                      onClick={() => updateCol(col.id, { isUnique: !col.isUnique })}
                    >
                      UQ
                    </button>
                    <button
                      className={col.isAutoIncrement ? 'flag-btn active' : 'flag-btn'}
                      onClick={() => updateCol(col.id, { isAutoIncrement: !col.isAutoIncrement })}
                    >
                      AI
                    </button>
                  </div>
                </div>
              ))}
              <button className="add-row-btn" onClick={addColumn}>
                <Plus size={14} /> 컬럼 추가
              </button>
            </div>
          ) : (
            <div className="columns-editor">
              {table.indexes.map((idx) => (
                <div key={idx.id} className="col-edit-card">
                  <div className="col-edit-top">
                    <input
                      className="col-name-in"
                      value={idx.name}
                      onChange={(e) =>
                        onUpdateTable({
                          ...table,
                          indexes: table.indexes.map((i) =>
                            i.id === idx.id ? { ...i, name: e.target.value } : i
                          ),
                        })
                      }
                    />
                    <button
                      className="mini-btn danger"
                      onClick={() =>
                        onUpdateTable({
                          ...table,
                          indexes: table.indexes.filter((i) => i.id !== idx.id),
                        })
                      }
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                  <input
                    className="col-meta-in"
                    value={idx.columns.join(', ')}
                    onChange={(e) =>
                      onUpdateTable({
                        ...table,
                        indexes: table.indexes.map((i) =>
                          i.id === idx.id
                            ? {
                                ...i,
                                columns: e.target.value
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              }
                            : i
                        ),
                      })
                    }
                    placeholder="컬럼 목록 (쉼표 구분)"
                  />
                  <label className="checkbox-inline">
                    <input
                      type="checkbox"
                      checked={idx.isUnique}
                      onChange={(e) =>
                        onUpdateTable({
                          ...table,
                          indexes: table.indexes.map((i) =>
                            i.id === idx.id ? { ...i, isUnique: e.target.checked } : i
                          ),
                        })
                      }
                    />
                    Unique Index
                  </label>
                </div>
              ))}
              <button className="add-row-btn" onClick={addIndex}>
                <Plus size={14} /> 인덱스 추가
              </button>
            </div>
          )}
        </div>
      </aside>
    );
  }

  if (selection.kind === 'view') {
    const view = (diagram.views || []).find((v) => v.id === selection.id);
    if (!view) return null;
    return (
      <aside className="sidebar-right" style={{ width }}>
        <div className="sidebar-header">
          <span>뷰(VIEW) 속성</span>
          <button className="mini-btn danger" onClick={() => onDeleteSelection(selection)}>
            <Trash2 size={13} />
          </button>
        </div>
        <div className="inspector-scroll">
          <div className="field-group">
            <label>뷰 이름</label>
            <input
              value={view.name}
              onChange={(e) => onUpdateView({ ...view, name: e.target.value })}
            />
          </div>
          <div className="field-group">
            <label>설명</label>
            <input
              value={view.comment || ''}
              onChange={(e) => onUpdateView({ ...view, comment: e.target.value })}
              placeholder="뷰 설명..."
            />
          </div>
          <div className="field-group">
            <label>SELECT SQL 정의</label>
            <textarea
              rows={9}
              style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5 }}
              value={view.sql}
              onChange={(e) => onUpdateView({ ...view, sql: e.target.value })}
            />
          </div>
          <div className="field-group">
            <label>헤더 색상</label>
            <div className="swatch-row">
              {TABLE_COLORS.map((c) => (
                <button
                  key={c}
                  className={view.color === c ? 'swatch active' : 'swatch'}
                  style={{ backgroundColor: c }}
                  onClick={() => onUpdateView({ ...view, color: c })}
                />
              ))}
            </div>
          </div>
        </div>
      </aside>
    );
  }

  if (selection.kind === 'relation') {
    const rel = diagram.relations.find((r) => r.id === selection.id);
    if (!rel) return null;
    const srcTable = diagram.tables.find((t) => t.id === rel.sourceTableId);
    const tgtTable = diagram.tables.find((t) => t.id === rel.targetTableId);

    const actions: ReferentialAction[] = ['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL'];
    const cards: Cardinality[] = ['1:1', '1:N', '0..1:N', 'N:M'];

    return (
      <aside className="sidebar-right" style={{ width }}>
        <div className="sidebar-header">
          <span>관계 속성</span>
          <button className="mini-btn danger" onClick={() => onDeleteSelection(selection)}>
            <Trash2 size={13} />
          </button>
        </div>
        <div className="inspector-scroll">
          <div className="field-group">
            <label>제약 조건명 (FK Name)</label>
            <input
              value={rel.name}
              onChange={(e) => onUpdateRelation({ ...rel, name: e.target.value })}
            />
          </div>

          <div className="field-group">
            <label>부모 테이블 → 자식 테이블</label>
            <div className="readonly-box">
              {srcTable?.name || '?'} → {tgtTable?.name || '?'}
            </div>
          </div>

          <div className="field-group">
            <label>부모 참조 컬럼</label>
            <select
              value={rel.sourceColumnId}
              onChange={(e) => onUpdateRelation({ ...rel, sourceColumnId: e.target.value })}
            >
              {srcTable?.columns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.type})
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label>자식 외래 키 컬럼</label>
            <select
              value={rel.targetColumnId}
              onChange={(e) => onUpdateRelation({ ...rel, targetColumnId: e.target.value })}
            >
              {tgtTable?.columns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.type})
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label>카디널리티 (Cardinality)</label>
            <select
              value={rel.cardinality}
              onChange={(e) =>
                onUpdateRelation({ ...rel, cardinality: e.target.value as Cardinality })
              }
            >
              {cards.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <label className="checkbox-inline">
            <input
              type="checkbox"
              checked={rel.identifying}
              onChange={(e) => onUpdateRelation({ ...rel, identifying: e.target.checked })}
            />
            식별 관계 (실선 / Identifying)
          </label>

          <div className="field-group">
            <label>ON DELETE</label>
            <select
              value={rel.onDelete}
              onChange={(e) =>
                onUpdateRelation({ ...rel, onDelete: e.target.value as ReferentialAction })
              }
            >
              {actions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label>ON UPDATE</label>
            <select
              value={rel.onUpdate}
              onChange={(e) =>
                onUpdateRelation({ ...rel, onUpdate: e.target.value as ReferentialAction })
              }
            >
              {actions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        </div>
      </aside>
    );
  }

  if (selection.kind === 'note') {
    const note = diagram.notes.find((n) => n.id === selection.id);
    if (!note) return null;
    return (
      <aside className="sidebar-right" style={{ width }}>
        <div className="sidebar-header">
          <span>메모 속성</span>
          <button className="mini-btn danger" onClick={() => onDeleteSelection(selection)}>
            <Trash2 size={13} />
          </button>
        </div>
        <div className="inspector-scroll">
          <div className="field-group">
            <label>제목</label>
            <input
              value={note.title}
              onChange={(e) => onUpdateNote({ ...note, title: e.target.value })}
            />
          </div>
          <div className="field-group">
            <label>내용</label>
            <textarea
              rows={6}
              value={note.content}
              onChange={(e) => onUpdateNote({ ...note, content: e.target.value })}
            />
          </div>
          <div className="field-group">
            <label>색상</label>
            <div className="swatch-row">
              {NOTE_COLORS.map((c) => (
                <button
                  key={c}
                  className={note.color === c ? 'swatch active' : 'swatch'}
                  style={{ backgroundColor: c }}
                  onClick={() => onUpdateNote({ ...note, color: c })}
                />
              ))}
            </div>
          </div>
        </div>
      </aside>
    );
  }

  const layer = diagram.layers.find((l) => l.id === selection.id);
  if (!layer) return null;
  return (
    <aside className="sidebar-right">
      <div className="sidebar-header">
        <span>레이어 속성</span>
        <button className="mini-btn danger" onClick={() => onDeleteSelection(selection)}>
          <Trash2 size={13} />
        </button>
      </div>
      <div className="inspector-scroll">
        <div className="field-group">
          <label>도메인 / 레이어 제목</label>
          <input
            value={layer.title}
            onChange={(e) => onUpdateLayer({ ...layer, title: e.target.value })}
          />
        </div>
        <div className="col-edit-row">
          <div className="field-group">
            <label>너비</label>
            <input
              type="number"
              value={layer.width}
              onChange={(e) => onUpdateLayer({ ...layer, width: Math.max(160, Number(e.target.value)) })}
            />
          </div>
          <div className="field-group">
            <label>높이</label>
            <input
              type="number"
              value={layer.height}
              onChange={(e) => onUpdateLayer({ ...layer, height: Math.max(120, Number(e.target.value)) })}
            />
          </div>
        </div>
        <div className="field-group">
          <label>배경색</label>
          <div className="swatch-row">
            {LAYER_COLORS.map((c) => (
              <button
                key={c}
                className={layer.color === c ? 'swatch active' : 'swatch'}
                style={{ backgroundColor: c, border: '1px solid #64748b' }}
                onClick={() => onUpdateLayer({ ...layer, color: c })}
              />
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
};
