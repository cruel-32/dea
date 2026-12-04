import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  DataModel,
  DbDialect,
  Diagram,
  LayerBox,
  ModelType,
  NotationType,
  NoteBox,
  RelationDef,
  SelectionTarget,
  TableEntity,
  ToolMode,
  ViewEntity,
} from './types/model';
import { createEcommerceModel, SAMPLE_IMPORT_SQL } from './data/samples';
import { DIALECTS, getDialectDisplay, LAYER_COLORS, NOTE_COLORS, TABLE_COLORS } from './data/dialects';
import {
  autoLayoutTables,
  buildPrintableReportHtml,
  exportDiagramAsPngBlob,
  exportDiagramAsSvg,
} from './utils/layout';
import { ParsedSqlResult, parseSqlDDL } from './utils/sqlParser';
import { MenuBar } from './components/MenuBar';
import { WelcomeScreen } from './components/WelcomeScreen';
import { Toolbar } from './components/Toolbar';
import { SidebarExplorer } from './components/SidebarExplorer';
import { Canvas } from './components/Canvas';
import { PropertyInspector } from './components/PropertyInspector';
import { SqlExportModal } from './components/SqlExportModal';
import { SqlImportModal } from './components/SqlImportModal';
import { SchemaCompareModal } from './components/SchemaCompareModal';
import { DbConnectModal } from './components/DbConnectModal';
import { AiConnectModal } from './components/AiConnectModal';
import { McpConnectModal } from './components/McpConnectModal';
import { UpdateModal } from './components/UpdateModal';
import { UpdateCheckResult } from './types/electron';
import { checkForUpdates } from './utils/updater';

const STORAGE_KEY = 'dea-modeler-state-v1';
const RECENT_KEY = 'dea-modeler-recent-v1';

const uid = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

function normalizeModel(m: DataModel): DataModel {
  return {
    ...m,
    routingMode: m.routingMode || 'bezier',
    diagrams: m.diagrams.map((d) => ({
      ...d,
      views: d.views || [],
      layers: d.layers || [],
      notes: d.notes || [],
      tables: d.tables || [],
      relations: d.relations || [],
    })),
  };
}

function loadRecentModels(): DataModel[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DataModel[];
      if (Array.isArray(parsed)) return parsed.map(normalizeModel);
    }
  } catch {
    // Ignore
  }
  return [];
}

function loadLastModel(): DataModel {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DataModel;
      if (parsed && Array.isArray(parsed.diagrams) && parsed.diagrams.length > 0) {
        return normalizeModel(parsed);
      }
    }
  } catch {
    // Ignore
  }
  return createEcommerceModel();
}

function createEmptyModel(opts: {
  name: string;
  modelType: ModelType;
  dialect: DbDialect;
  dialectVersion?: string;
  notation: NotationType;
}): DataModel {
  const diagId = uid('diag');
  return {
    id: uid('model'),
    name: opts.name,
    modelType: opts.modelType,
    dialect: opts.dialect,
    dialectVersion: opts.dialectVersion || DIALECTS[opts.dialect].defaultVersion,
    notation: opts.notation,
    routingMode: 'bezier',
    activeDiagramId: diagId,
    updatedAt: new Date().toISOString(),
    diagrams: [
      {
        id: diagId,
        name: 'Diagram 1',
        tables: [],
        views: [],
        relations: [],
        notes: [],
        layers: [],
      },
    ],
  };
}

function createHrSampleModel(): DataModel {
  const parsed = parseSqlDDL(SAMPLE_IMPORT_SQL);
  const diagId = uid('diag');
  const diag: Diagram = {
    id: diagId,
    name: 'HR Schema',
    tables: parsed.tables,
    views: parsed.views,
    relations: parsed.relations,
    notes: [],
    layers: [],
  };
  diag.tables = autoLayoutTables(diag);
  return {
    id: 'model-hr-sample',
    name: 'HR Organization Schema',
    modelType: 'physical',
    dialect: 'postgresql',
    notation: 'crowsfoot',
    routingMode: 'bezier',
    activeDiagramId: diagId,
    updatedAt: new Date().toISOString(),
    diagrams: [diag],
  };
}

export default function App() {
  const [screen, setScreen] = useState<'welcome' | 'editor'>('welcome');
  const [model, setModel] = useState<DataModel>(loadLastModel);
  const [recentModels, setRecentModels] = useState<DataModel[]>(loadRecentModels);
  const [history, setHistory] = useState<DataModel[]>([]);
  const [future, setFuture] = useState<DataModel[]>([]);
  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [selection, setSelection] = useState<SelectionTarget>(null);
  const [pendingRelationSource, setPendingRelationSource] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 30, y: 20 });
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [showMinimap, setShowMinimap] = useState(true);
  const [showLeftSidebar, setShowLeftSidebar] = useState(true);
  const [showRightSidebar, setShowRightSidebar] = useState(true);
  const [leftWidth, setLeftWidth] = useState(245);
  const [rightWidth, setRightWidth] = useState(300);
  const [resizingSide, setResizingSide] = useState<'left' | 'right' | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [showSqlExport, setShowSqlExport] = useState(false);
  const [showSqlImport, setShowSqlImport] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const [showDbConnect, setShowDbConnect] = useState(false);
  const [showAiSkill, setShowAiSkill] = useState(false);
  const [showMcpConnect, setShowMcpConnect] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const globalFileInputRef = useRef<HTMLInputElement>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2600);
  }, []);

  const handleCheckUpdate = useCallback(async (silent = false) => {
    setCheckingUpdate(true);
    try {
      const res = await checkForUpdates();
      setUpdateInfo(res);
      if (!silent) {
        if (res.ok && res.hasUpdate && res.latestTag) {
          notify(`새 버전 ${res.latestTag} 업데이트가 있습니다.`);
        } else if (res.ok) {
          notify(`현재 최신 버전(v${res.currentVersion})을 사용 중입니다.`);
        } else if (res.error) {
          notify(`업데이트 확인 실패: ${res.error}`);
        }
      }
    } finally {
      setCheckingUpdate(false);
    }
  }, [notify]);

  useEffect(() => {
    void handleCheckUpdate(true);
  }, [handleCheckUpdate]);

  const activeDiagram =
    model.diagrams.find((d) => d.id === model.activeDiagramId) ?? model.diagrams[0];
  const routingMode = model.routingMode ?? 'bezier';

  const upsertRecent = useCallback((target: DataModel) => {
    setRecentModels((prev) => {
      const next = [target, ...prev.filter((m) => m.id !== target.id)].slice(0, 12);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (screen === 'editor') {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(model));
      } catch {
        // Ignore
      }
      upsertRecent(model);
    }
  }, [model, screen, upsertRecent]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    void window.deaDesktop?.setTitleBarTheme?.(theme);
  }, [theme]);

  // Real-time Hot Reload when an external AI (Skill CLI / MCP) updates the active .ndm.json file
  useEffect(() => {
    if (!window.deaDesktop?.onModelFileChanged) return;
    return window.deaDesktop.onModelFileChanged(({ content }) => {
      try {
        const parsed = JSON.parse(content) as DataModel;
        if (parsed && Array.isArray(parsed.diagrams) && parsed.diagrams.length > 0) {
          setModel(normalizeModel(parsed));
          notify('외부 AI 변경 사항을 실시간으로 반영했습니다.');
        }
      } catch {
        // Ignore partial writes
      }
    });
  }, [notify]);

  useEffect(() => {
    if (!resizingSide) return;
    const onMove = (e: MouseEvent) => {
      if (resizingSide === 'left') {
        setLeftWidth(Math.min(480, Math.max(180, e.clientX)));
      } else {
        setRightWidth(Math.min(540, Math.max(240, window.innerWidth - e.clientX)));
      }
    };
    const onUp = () => setResizingSide(null);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizingSide]);

  const openEditorWithModel = useCallback(
    (nextModel: DataModel) => {
      const normalized = normalizeModel(nextModel);
      setModel(normalized);
      setHistory([]);
      setFuture([]);
      setSelection(null);
      setToolMode('select');
      setZoom(1);
      setPan({ x: 30, y: 20 });
      setScreen('editor');
      upsertRecent(normalized);
    },
    [upsertRecent]
  );

  const commitModel = useCallback((updater: (prev: DataModel) => DataModel) => {
    setModel((prev) => {
      const next = { ...updater(prev), updatedAt: new Date().toISOString() };
      setHistory((h) => [...h.slice(-39), prev]);
      setFuture([]);
      return next;
    });
  }, []);

  const updateActiveDiagram = useCallback(
    (updater: (diag: Diagram) => Diagram, recordHistory = true) => {
      const apply = (prev: DataModel): DataModel => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        diagrams: prev.diagrams.map((d) =>
          d.id === prev.activeDiagramId ? updater(d) : d
        ),
      });
      if (recordHistory) {
        commitModel(apply);
      } else {
        setModel(apply);
      }
    },
    [commitModel]
  );

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setFuture((f) => [model, ...f.slice(0, 39)]);
      setModel(previous);
      return h.slice(0, -1);
    });
  }, [model]);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setHistory((h) => [...h.slice(-39), model]);
      setModel(next);
      return f.slice(1);
    });
  }, [model]);

  const handleDeleteSelection = useCallback(
    (target: NonNullable<SelectionTarget>) => {
      updateActiveDiagram((diag) => {
        if (target.kind === 'table') {
          return {
            ...diag,
            tables: diag.tables.filter((t) => t.id !== target.id),
            relations: diag.relations.filter(
              (r) => r.sourceTableId !== target.id && r.targetTableId !== target.id
            ),
          };
        }
        if (target.kind === 'view') {
          return { ...diag, views: (diag.views || []).filter((v) => v.id !== target.id) };
        }
        if (target.kind === 'relation') {
          return { ...diag, relations: diag.relations.filter((r) => r.id !== target.id) };
        }
        if (target.kind === 'note') {
          return { ...diag, notes: diag.notes.filter((n) => n.id !== target.id) };
        }
        return { ...diag, layers: diag.layers.filter((l) => l.id !== target.id) };
      });
      setSelection((sel) => (sel && sel.id === target.id ? null : sel));
    },
    [updateActiveDiagram]
  );

  const handleSaveJson = useCallback(async () => {
    const json = JSON.stringify(model, null, 2);
    const filename = `${model.name.toLowerCase().replace(/\s+/g, '_')}.ndm.json`;
    if (window.deaDesktop) {
      const res = await window.deaDesktop.saveFile({
        defaultPath: filename,
        filters: [{ name: 'DEA Model', extensions: ['json'] }],
        content: json,
      });
      if (!res.canceled) {
        if (res.filePath) window.deaDesktop.watchModelFile?.(res.filePath);
        notify('모델 파일 저장 완료 (실시간 AI 감시 활성화)');
      }
      return;
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    notify('모델 파일(.ndm.json)을 저장했습니다.');
  }, [model, notify]);

  const handleLoadJson = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result)) as DataModel;
          if (!parsed.diagrams || !Array.isArray(parsed.diagrams)) throw new Error('Invalid');
          openEditorWithModel(parsed);
          notify(`모델 불러오기 완료: ${parsed.name}`);
        } catch {
          notify('유효한 .ndm.json 모델 파일이 아닙니다.');
        }
      };
      reader.readAsText(file);
    },
    [openEditorWithModel, notify]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setScreen('welcome');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        globalFileInputRef.current?.click();
        return;
      }
      if (screen !== 'editor') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveJson();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault();
        setZoom(1);
        setPan({ x: 30, y: 20 });
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selection) {
          e.preventDefault();
          handleDeleteSelection(selection);
        }
      } else if (e.key === 'Escape') {
        setToolMode('select');
        setPendingRelationSource(null);
      } else if (e.key.toLowerCase() === 'v') setToolMode('select');
      else if (e.key.toLowerCase() === 'h') setToolMode('pan');
      else if (e.key.toLowerCase() === 't') setToolMode('table');
      else if (e.key.toLowerCase() === 'w') setToolMode('view');
      else if (e.key.toLowerCase() === 'r') setToolMode('relation');
      else if (e.key.toLowerCase() === 'n') setToolMode('note');
      else if (e.key.toLowerCase() === 'l') setToolMode('layer');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, handleUndo, handleRedo, handleDeleteSelection, handleSaveJson, selection]);

  const createTableAt = (x: number, y: number) => {
    const idx = activeDiagram.tables.length + 1;
    const idType = DIALECTS[model.dialect].defaultIdType;
    const strType = DIALECTS[model.dialect].defaultStringType;
    const tbl: TableEntity = {
      id: uid('tbl'),
      name: `new_table_${idx}`,
      logicalName: `새 테이블 ${idx}`,
      x,
      y,
      width: 260,
      color: TABLE_COLORS[idx % TABLE_COLORS.length],
      indexes: [],
      columns: [
        {
          id: uid('col'),
          name: 'id',
          logicalName: 'ID',
          type: idType,
          isPrimaryKey: true,
          isForeignKey: false,
          isNotNull: true,
          isUnique: true,
          isAutoIncrement: true,
        },
        {
          id: uid('col'),
          name: 'name',
          logicalName: '이름',
          type: strType,
          length: strType.includes('CHAR') ? '100' : undefined,
          isPrimaryKey: false,
          isForeignKey: false,
          isNotNull: true,
          isUnique: false,
          isAutoIncrement: false,
        },
      ],
    };
    updateActiveDiagram((d) => ({ ...d, tables: [...d.tables, tbl] }));
    setSelection({ kind: 'table', id: tbl.id });
    setToolMode('select');
  };

  const handleCanvasCreate = (
    kind: 'table' | 'view' | 'note' | 'layer',
    x: number,
    y: number
  ) => {
    if (kind === 'table') {
      createTableAt(x, y);
      return;
    }
    if (kind === 'view') {
      const idx = (activeDiagram.views || []).length + 1;
      const view: ViewEntity = {
        id: uid('view'),
        name: `v_summary_${idx}`,
        sql: "SELECT *\nFROM users\nWHERE status = 'ACTIVE';",
        x,
        y,
        width: 265,
        color: '#0e7490',
      };
      updateActiveDiagram((d) => ({ ...d, views: [...(d.views || []), view] }));
      setSelection({ kind: 'view', id: view.id });
      setToolMode('select');
      return;
    }
    if (kind === 'note') {
      const note: NoteBox = {
        id: uid('note'),
        title: '새 메모',
        content: '설계 메모를 입력하세요...',
        x,
        y,
        width: 240,
        height: 110,
        color: NOTE_COLORS[activeDiagram.notes.length % NOTE_COLORS.length],
      };
      updateActiveDiagram((d) => ({ ...d, notes: [...d.notes, note] }));
      setSelection({ kind: 'note', id: note.id });
      setToolMode('select');
      return;
    }
    const layer: LayerBox = {
      id: uid('layer'),
      title: `Domain Layer ${activeDiagram.layers.length + 1}`,
      x,
      y,
      width: 420,
      height: 300,
      color: LAYER_COLORS[activeDiagram.layers.length % LAYER_COLORS.length],
    };
    updateActiveDiagram((d) => ({ ...d, layers: [...d.layers, layer] }));
    setSelection({ kind: 'layer', id: layer.id });
    setToolMode('select');
  };

  const handleRelationClickTable = (tableId: string) => {
    if (!pendingRelationSource) {
      setPendingRelationSource(tableId);
      return;
    }
    const srcTable = activeDiagram.tables.find((t) => t.id === pendingRelationSource);
    const tgtTable = activeDiagram.tables.find((t) => t.id === tableId);
    if (!srcTable || !tgtTable) {
      setPendingRelationSource(null);
      return;
    }

    const srcPk = srcTable.columns.find((c) => c.isPrimaryKey) ?? srcTable.columns[0];
    if (!srcPk) {
      notify('원본 테이블에 컬럼이 없습니다.');
      setPendingRelationSource(null);
      return;
    }

    const isSelf = srcTable.id === tgtTable.id;
    const fkColName = isSelf
      ? `parent_${srcPk.name}`
      : `${srcTable.name.replace(/s$/, '')}_${srcPk.name}`;
    const existingFk = tgtTable.columns.find((c) => c.name === fkColName);
    const newFkId = existingFk?.id ?? uid('col');

    updateActiveDiagram((diag) => {
      const updatedTables = diag.tables.map((t) => {
        if (t.id !== tgtTable.id) return t;
        if (existingFk) {
          return {
            ...t,
            columns: t.columns.map((c) =>
              c.id === existingFk.id ? { ...c, isForeignKey: true } : c
            ),
          };
        }
        return {
          ...t,
          columns: [
            ...t.columns,
            {
              id: newFkId,
              name: fkColName,
              logicalName: isSelf ? '상위 ID' : `${srcTable.logicalName || srcTable.name} ID`,
              type: srcPk.type.replace('SERIAL', 'INT'),
              length: srcPk.length,
              isPrimaryKey: false,
              isForeignKey: true,
              isNotNull: !isSelf,
              isUnique: false,
              isAutoIncrement: false,
            },
          ],
        };
      });

      const rel: RelationDef = {
        id: uid('rel'),
        name: `fk_${tgtTable.name}_${fkColName}`,
        sourceTableId: srcTable.id,
        sourceColumnId: srcPk.id,
        targetTableId: tgtTable.id,
        targetColumnId: newFkId,
        cardinality: '1:N',
        identifying: false,
        onDelete: isSelf ? 'SET NULL' : 'RESTRICT',
        onUpdate: 'CASCADE',
      };

      return {
        ...diag,
        tables: updatedTables,
        relations: [...diag.relations, rel],
      };
    });

    setPendingRelationSource(null);
    setToolMode('select');
    notify(`관계 생성 완료: ${srcTable.name} → ${tgtTable.name}`);
  };

  const handleQuickAddColumn = (tableId: string) => {
    const strType = DIALECTS[model.dialect].defaultStringType;
    updateActiveDiagram((d) => ({
      ...d,
      tables: d.tables.map((t) =>
        t.id === tableId
          ? {
              ...t,
              columns: [
                ...t.columns,
                {
                  id: uid('col'),
                  name: `col_${t.columns.length + 1}`,
                  logicalName: `컬럼 ${t.columns.length + 1}`,
                  type: strType,
                  length: strType.includes('CHAR') ? '100' : undefined,
                  isPrimaryKey: false,
                  isForeignKey: false,
                  isNotNull: false,
                  isUnique: false,
                  isAutoIncrement: false,
                },
              ],
            }
          : t
      ),
    }));
    setSelection({ kind: 'table', id: tableId });
  };

  const handleSqlImport = (result: ParsedSqlResult, replaceExisting: boolean) => {
    if (screen === 'welcome') {
      const fresh = createEmptyModel({
        name: 'Imported SQL Schema',
        modelType: 'physical',
        dialect: 'mysql',
        notation: 'crowsfoot',
      });
      const diag = fresh.diagrams[0];
      diag.tables = result.tables;
      diag.views = result.views;
      diag.relations = result.relations;
      diag.tables = autoLayoutTables(diag);
      openEditorWithModel(fresh);
      notify(`SQL 역공학 완료: 테이블 ${result.tables.length}개, 관계 ${result.relations.length}개`);
      return;
    }

    updateActiveDiagram((d) => {
      const merged: Diagram = replaceExisting
        ? {
            ...d,
            tables: result.tables,
            views: result.views,
            relations: result.relations,
            notes: [],
            layers: [],
          }
        : {
            ...d,
            tables: [...d.tables, ...result.tables],
            views: [...(d.views || []), ...result.views],
            relations: [...d.relations, ...result.relations],
          };
      return { ...merged, tables: autoLayoutTables(merged) };
    });
    setSelection(null);
    notify(
      `SQL 역공학 완료: 테이블 ${result.tables.length}개, 뷰 ${result.views.length}개, 관계 ${result.relations.length}개`
    );
  };

  const handleExportSvg = async () => {
    const svg = exportDiagramAsSvg(activeDiagram, model.modelType);
    const filename = `${model.name.toLowerCase().replace(/\s+/g, '_')}_${activeDiagram.name}.svg`;
    if (window.deaDesktop) {
      const res = await window.deaDesktop.saveFile({
        defaultPath: filename,
        filters: [{ name: 'SVG Image', extensions: ['svg'] }],
        content: svg,
      });
      if (!res.canceled) notify('SVG 파일 저장 완료');
      return;
    }
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    notify('SVG 다이어그램을 내보냈습니다.');
  };

  const handleExportPng = async () => {
    try {
      const blob = await exportDiagramAsPngBlob(activeDiagram, model.modelType);
      const filename = `${model.name.toLowerCase().replace(/\s+/g, '_')}_${activeDiagram.name}.png`;
      if (window.deaDesktop) {
        const buffer = await blob.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        const res = await window.deaDesktop.saveFile({
          defaultPath: filename,
          filters: [{ name: 'PNG Image', extensions: ['png'] }],
          content: btoa(binary),
          encoding: 'base64',
        });
        if (!res.canceled) notify('PNG 이미지 저장 완료');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      notify('고해상도 PNG(2x) 이미지를 저장했습니다.');
    } catch {
      notify('PNG 변환 중 오류가 발생했습니다.');
    }
  };

  const handleExportPdf = async () => {
    const html = buildPrintableReportHtml(model, activeDiagram);
    const filename = `${model.name.toLowerCase().replace(/\s+/g, '_')}_report.pdf`;
    if (window.deaDesktop) {
      const res = await window.deaDesktop.exportPdf(html, filename);
      if (!res.canceled) notify(res.error ? `PDF 오류: ${res.error}` : 'PDF 리포트 저장 완료');
      return;
    }
    const win = window.open('', '_blank', 'width=960,height=780');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 300);
    }
  };

  const handleAddDiagramTab = () => {
    const newDiag: Diagram = {
      id: uid('diag'),
      name: `Diagram ${model.diagrams.length + 1}`,
      tables: [],
      views: [],
      relations: [],
      notes: [],
      layers: [],
    };
    commitModel((prev) => ({
      ...prev,
      activeDiagramId: newDiag.id,
      diagrams: [...prev.diagrams, newDiag],
    }));
    setSelection(null);
  };

  const handleCloseDiagramTab = (diagId: string) => {
    if (model.diagrams.length <= 1) return;
    commitModel((prev) => {
      const remaining = prev.diagrams.filter((d) => d.id !== diagId);
      return {
        ...prev,
        activeDiagramId:
          prev.activeDiagramId === diagId ? remaining[0].id : prev.activeDiagramId,
        diagrams: remaining,
      };
    });
    setSelection(null);
  };

  return (
    <div className="app-shell">
      <input
        ref={globalFileInputRef}
        type="file"
        accept=".json,.ndm.json"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleLoadJson(f);
          e.target.value = '';
        }}
      />

      <MenuBar
        isWelcome={screen === 'welcome'}
        model={model}
        canUndo={history.length > 0}
        canRedo={future.length > 0}
        hasSelection={Boolean(selection)}
        snapToGrid={snapToGrid}
        showMinimap={showMinimap}
        showLeftSidebar={showLeftSidebar}
        showRightSidebar={showRightSidebar}
        theme={theme}
        onGoHome={() => setScreen('welcome')}
        onNewDiagram={handleAddDiagramTab}
        onOpenFileClick={() => globalFileInputRef.current?.click()}
        onSaveJson={handleSaveJson}
        onExportSql={() => setShowSqlExport(true)}
        onExportPng={handleExportPng}
        onExportSvg={handleExportSvg}
        onExportPdf={handleExportPdf}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onDeleteSelected={() => selection && handleDeleteSelection(selection)}
        onAddTable={() => createTableAt(160, 120)}
        onAddView={() => handleCanvasCreate('view', 200, 160)}
        onAddNote={() => handleCanvasCreate('note', 220, 180)}
        onAddLayer={() => handleCanvasCreate('layer', 140, 100)}
        onZoomIn={() => setZoom((z) => Math.min(2, Number((z + 0.1).toFixed(2))))}
        onZoomOut={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))}
        onZoomReset={() => {
          setZoom(1);
          setPan({ x: 30, y: 20 });
        }}
        onToggleSnap={() => setSnapToGrid((s) => !s)}
        onToggleMinimap={() => setShowMinimap((m) => !m)}
        onToggleLeftSidebar={() => setShowLeftSidebar((s) => !s)}
        onToggleRightSidebar={() => setShowRightSidebar((s) => !s)}
        onResetLayout={() => {
          setShowLeftSidebar(true);
          setShowRightSidebar(true);
          setShowMinimap(true);
          setLeftWidth(245);
          setRightWidth(300);
          setZoom(1);
          setPan({ x: 30, y: 20 });
        }}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onModelTypeChange={(modelType) => commitModel((m) => ({ ...m, modelType }))}
        onNotationChange={(notation) => commitModel((m) => ({ ...m, notation }))}
        onRoutingChange={(rm) => commitModel((m) => ({ ...m, routingMode: rm }))}
        onAutoLayout={() => {
          updateActiveDiagram((d) => ({ ...d, tables: autoLayoutTables(d) }));
          notify('테이블 자동 정렬을 적용했습니다.');
        }}
        onOpenDbConnect={() => setShowDbConnect(true)}
        onOpenAiSkill={() => setShowAiSkill(true)}
        onOpenMcpConnect={() => setShowMcpConnect(true)}
        onOpenSqlImport={() => setShowSqlImport(true)}
        onOpenCompare={() => setShowCompare(true)}
        onLoadEcommerceSample={() => {
          openEditorWithModel(createEcommerceModel());
          notify('이커머스 기본 샘플 모델을 불러왔습니다.');
        }}
        onSwitchDiagram={(id) => {
          setModel((m) => ({ ...m, activeDiagramId: id }));
          setSelection(null);
        }}
        onOpenShortcuts={() => setShowShortcuts(true)}
        updateInfo={updateInfo}
        checkingUpdate={checkingUpdate}
        onOpenUpdate={() => {
          setShowUpdateModal(true);
          if (!checkingUpdate) {
            void handleCheckUpdate(true);
          }
        }}
      />

      {screen === 'welcome' ? (
        <WelcomeScreen
          recentModels={recentModels}
          onCreateModel={(opts) => {
            openEditorWithModel(createEmptyModel(opts));
            notify(`새 모델 생성: ${opts.name}`);
          }}
          onOpenRecent={(m) => openEditorWithModel(m)}
          onDeleteRecent={(id) => {
            setRecentModels((prev) => {
              const next = prev.filter((m) => m.id !== id);
              localStorage.setItem(RECENT_KEY, JSON.stringify(next));
              return next;
            });
          }}
          onLoadSample={(kind) => {
            openEditorWithModel(kind === 'ecommerce' ? createEcommerceModel() : createHrSampleModel());
          }}
          onOpenFile={handleLoadJson}
          onQuickSqlImport={() => setShowSqlImport(true)}
          onQuickDbConnect={() => setShowDbConnect(true)}
          onOpenAiSkill={() => setShowAiSkill(true)}
          onOpenMcpConnect={() => setShowMcpConnect(true)}
        />
      ) : (
        <>
          <Toolbar
            modelName={model.name}
            onModelNameChange={(name) => setModel((m) => ({ ...m, name }))}
            modelType={model.modelType}
            onModelTypeChange={(modelType) => commitModel((m) => ({ ...m, modelType }))}
            dialect={model.dialect}
            dialectVersion={model.dialectVersion || DIALECTS[model.dialect].defaultVersion}
            onDialectChange={(dialect) =>
              commitModel((m) => ({
                ...m,
                dialect,
                dialectVersion: DIALECTS[dialect].defaultVersion,
              }))
            }
            onDialectVersionChange={(dialectVersion) =>
              commitModel((m) => ({ ...m, dialectVersion }))
            }
            toolMode={toolMode}
            onToolModeChange={(m) => {
              setToolMode(m);
              if (m !== 'relation') setPendingRelationSource(null);
            }}
            zoom={zoom}
            onZoomIn={() => setZoom((z) => Math.min(2, Number((z + 0.1).toFixed(2))))}
            onZoomOut={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))}
            onZoomReset={() => {
              setZoom(1);
              setPan({ x: 30, y: 20 });
            }}
            canUndo={history.length > 0}
            canRedo={future.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onAutoLayout={() => {
              updateActiveDiagram((d) => ({ ...d, tables: autoLayoutTables(d) }));
              notify('테이블 자동 정렬을 적용했습니다.');
            }}
            onGoHome={() => setScreen('welcome')}
            onSaveJson={handleSaveJson}
            onOpenAiSkill={() => setShowAiSkill(true)}
            onOpenMcpConnect={() => setShowMcpConnect(true)}
            onOpenDbConnect={() => setShowDbConnect(true)}
            onOpenSqlExport={() => setShowSqlExport(true)}
          />

          <main className="workspace-main">
            {showLeftSidebar && (
              <>
                <SidebarExplorer
                  diagram={activeDiagram}
                  modelType={model.modelType}
                  selection={selection}
                  width={leftWidth}
                  onSelect={setSelection}
                  onAddTable={() =>
                    createTableAt(
                      140 + (activeDiagram.tables.length % 4) * 60,
                      120 + (activeDiagram.tables.length % 4) * 50
                    )
                  }
                  onDeleteSelection={handleDeleteSelection}
                />
                <div
                  className={resizingSide === 'left' ? 'resize-handle active' : 'resize-handle'}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setResizingSide('left');
                  }}
                  title="드래그하여 좌측 패널 너비 조절"
                />
              </>
            )}

            <section className="canvas-column">
              <Canvas
                diagram={activeDiagram}
                dialect={model.dialect}
                modelType={model.modelType}
                notation={model.notation}
                routingMode={routingMode}
                toolMode={toolMode}
                zoom={zoom}
                pan={pan}
                snapToGrid={snapToGrid}
                showMinimap={showMinimap}
                selection={selection}
                pendingRelationSource={pendingRelationSource}
                onPanChange={setPan}
                onZoomChange={setZoom}
                onSelect={setSelection}
                onMoveTable={(id, x, y) =>
                  updateActiveDiagram(
                    (d) => ({
                      ...d,
                      tables: d.tables.map((t) => (t.id === id ? { ...t, x, y } : t)),
                    }),
                    false
                  )
                }
                onMoveView={(id, x, y) =>
                  updateActiveDiagram(
                    (d) => ({
                      ...d,
                      views: (d.views || []).map((v) => (v.id === id ? { ...v, x, y } : v)),
                    }),
                    false
                  )
                }
                onMoveNote={(id, x, y) =>
                  updateActiveDiagram(
                    (d) => ({
                      ...d,
                      notes: d.notes.map((n) => (n.id === id ? { ...n, x, y } : n)),
                    }),
                    false
                  )
                }
                onMoveLayer={(id, x, y) =>
                  updateActiveDiagram(
                    (d) => ({
                      ...d,
                      layers: d.layers.map((l) => (l.id === id ? { ...l, x, y } : l)),
                    }),
                    false
                  )
                }
                onResizeTable={(id, x, width) =>
                  updateActiveDiagram(
                    (d) => ({
                      ...d,
                      tables: d.tables.map((t) => (t.id === id ? { ...t, x, width } : t)),
                    }),
                    false
                  )
                }
                onResizeView={(id, x, width) =>
                  updateActiveDiagram(
                    (d) => ({
                      ...d,
                      views: (d.views || []).map((v) => (v.id === id ? { ...v, x, width } : v)),
                    }),
                    false
                  )
                }
                onResizeNote={(id, x, y, width, height) =>
                  updateActiveDiagram(
                    (d) => ({
                      ...d,
                      notes: d.notes.map((n) => (n.id === id ? { ...n, x, y, width, height } : n)),
                    }),
                    false
                  )
                }
                onResizeLayer={(id, x, y, width, height) =>
                  updateActiveDiagram(
                    (d) => ({
                      ...d,
                      layers: d.layers.map((l) => (l.id === id ? { ...l, x, y, width, height } : l)),
                    }),
                    false
                  )
                }
                onCanvasCreate={handleCanvasCreate}
                onRelationClickTable={handleRelationClickTable}
                onQuickAddColumn={handleQuickAddColumn}
                onUpdateTable={(updated) =>
                  updateActiveDiagram((d) => ({
                    ...d,
                    tables: d.tables.map((t) => (t.id === updated.id ? updated : t)),
                  }))
                }
              />

              <footer className="diagram-tabs-bar">
                <div className="tabs-list">
                  {model.diagrams.map((d) => (
                    <div
                      key={d.id}
                      className={d.id === activeDiagram.id ? 'diagram-tab active' : 'diagram-tab'}
                      onClick={() => {
                        setModel((m) => ({ ...m, activeDiagramId: d.id }));
                        setSelection(null);
                      }}
                    >
                      <span>{d.name}</span>
                      {model.diagrams.length > 1 && (
                        <button
                          className="tab-close"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCloseDiagramTab(d.id);
                          }}
                        >
                          <X size={11} />
                        </button>
                      )}
                    </div>
                  ))}
                  <button className="tab-add" onClick={handleAddDiagramTab} title="새 다이어그램 탭 추가">
                    <Plus size={13} />
                  </button>
                </div>
                <div className="status-info">
                  <span>{window.deaDesktop?.isElectron ? 'Desktop App' : 'Web Studio'}</span>
                  <span>•</span>
                  <span>{getDialectDisplay(model.dialect, model.dialectVersion)}</span>
                  <span>•</span>
                  <span>테이블 {activeDiagram.tables.length}</span>
                  <span>•</span>
                  <span>뷰 {(activeDiagram.views || []).length}</span>
                  <span>•</span>
                  <span>관계 {activeDiagram.relations.length}</span>
                </div>
              </footer>
            </section>

            {showRightSidebar && (
              <>
                <div
                  className={resizingSide === 'right' ? 'resize-handle active' : 'resize-handle'}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setResizingSide('right');
                  }}
                  title="드래그하여 우측 패널 너비 조절"
                />
                <PropertyInspector
                  diagram={activeDiagram}
                  dialect={model.dialect}
                  selection={selection}
                  width={rightWidth}
                  onUpdateTable={(updated) =>
                    updateActiveDiagram((d) => ({
                      ...d,
                      tables: d.tables.map((t) => (t.id === updated.id ? updated : t)),
                    }))
                  }
                  onUpdateView={(updated) =>
                    updateActiveDiagram((d) => ({
                      ...d,
                      views: (d.views || []).map((v) => (v.id === updated.id ? updated : v)),
                    }))
                  }
                  onUpdateRelation={(updated) =>
                    updateActiveDiagram((d) => ({
                      ...d,
                      relations: d.relations.map((r) => (r.id === updated.id ? updated : r)),
                    }))
                  }
                  onUpdateNote={(updated) =>
                    updateActiveDiagram((d) => ({
                      ...d,
                      notes: d.notes.map((n) => (n.id === updated.id ? updated : n)),
                    }))
                  }
                  onUpdateLayer={(updated) =>
                    updateActiveDiagram((d) => ({
                      ...d,
                      layers: d.layers.map((l) => (l.id === updated.id ? updated : l)),
                    }))
                  }
                  onDeleteSelection={handleDeleteSelection}
                />
              </>
            )}
          </main>
        </>
      )}

      {showSqlExport && (
        <SqlExportModal
          model={model}
          diagram={activeDiagram}
          onClose={() => setShowSqlExport(false)}
        />
      )}
      {showSqlImport && (
        <SqlImportModal
          onImport={handleSqlImport}
          onClose={() => setShowSqlImport(false)}
        />
      )}
      {showCompare && (
        <SchemaCompareModal
          model={model}
          diagram={activeDiagram}
          onClose={() => setShowCompare(false)}
        />
      )}
      {showDbConnect && (
        <DbConnectModal
          model={model}
          diagram={activeDiagram}
          onImportIntrospected={(tables, relations) => {
            if (screen === 'welcome') {
              const fresh = createEmptyModel({
                name: 'Database Reverse Engineered',
                modelType: 'physical',
                dialect: model.dialect,
                notation: 'crowsfoot',
              });
              fresh.diagrams[0].tables = tables;
              fresh.diagrams[0].relations = relations;
              fresh.diagrams[0].tables = autoLayoutTables(fresh.diagrams[0]);
              openEditorWithModel(fresh);
            } else {
              updateActiveDiagram((d) => {
                const merged = { ...d, tables, relations };
                return { ...merged, tables: autoLayoutTables(merged) };
              });
            }
            notify(`DB 역공학 완료: 테이블 ${tables.length}개, 관계 ${relations.length}개`);
          }}
          onClose={() => setShowDbConnect(false)}
        />
      )}
      {showAiSkill && <AiConnectModal onClose={() => setShowAiSkill(false)} />}
      {showMcpConnect && <McpConnectModal onClose={() => setShowMcpConnect(false)} />}
      {showUpdateModal && (
        <UpdateModal
          updateInfo={updateInfo}
          checking={checkingUpdate}
          onCheckNow={() => handleCheckUpdate(false)}
          onClose={() => setShowUpdateModal(false)}
        />
      )}

      {showShortcuts && (
        <div className="modal-backdrop" onClick={() => setShowShortcuts(false)}>
          <div className="modal-panel" style={{ width: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>키보드 단축키</h3>
              <button className="tb-icon-btn" onClick={() => setShowShortcuts(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="shortcuts-list">
              {[
                ['Ctrl + N', '새 모델 / 시작 화면'],
                ['Ctrl + O', '모델 파일 열기'],
                ['Ctrl + S', '모델 저장 (.ndm.json)'],
                ['Ctrl + Z / Ctrl + Y', '실행 취소 / 다시 실행'],
                ['V / H', '선택 도구 / 캔버스 이동'],
                ['T / W / R / N / L', '테이블 / 뷰 / 관계선 / 메모 / 레이어'],
                ['Delete', '선택한 객체 삭제'],
                ['Ctrl + 휠 / Ctrl + 0', '확대·축소 / 100% 맞춤'],
              ].map(([k, desc]) => (
                <div key={k} className="shortcut-row">
                  <kbd>{k}</kbd>
                  <span>{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
