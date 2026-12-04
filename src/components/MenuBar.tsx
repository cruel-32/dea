import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpCircle, Check, Database, RefreshCw } from 'lucide-react';
import { DataModel, ModelType, NotationType, RoutingMode } from '../types/model';
import { UpdateCheckResult } from '../types/electron';
import { APP_VERSION } from '../utils/updater';

export interface MenuBarProps {
  isWelcome: boolean;
  model: DataModel;
  canUndo: boolean;
  canRedo: boolean;
  hasSelection: boolean;
  snapToGrid: boolean;
  showMinimap: boolean;
  showLeftSidebar: boolean;
  showRightSidebar: boolean;
  theme: 'dark' | 'light';
  onGoHome: () => void;
  onNewDiagram: () => void;
  onOpenFileClick: () => void;
  onSaveJson: () => void;
  onExportSql: () => void;
  onExportPng: () => void;
  onExportSvg: () => void;
  onExportPdf: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onDeleteSelected: () => void;
  onAddTable: () => void;
  onAddView: () => void;
  onAddNote: () => void;
  onAddLayer: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onToggleSnap: () => void;
  onToggleMinimap: () => void;
  onToggleLeftSidebar: () => void;
  onToggleRightSidebar: () => void;
  onResetLayout: () => void;
  onToggleTheme: () => void;
  onModelTypeChange: (mt: ModelType) => void;
  onNotationChange: (n: NotationType) => void;
  onRoutingChange: (r: RoutingMode) => void;
  onAutoLayout: () => void;
  onOpenDbConnect: () => void;
  onOpenAiSkill: () => void;
  onOpenMcpConnect: () => void;
  onOpenSqlImport: () => void;
  onOpenCompare: () => void;
  onLoadEcommerceSample: () => void;
  onSwitchDiagram: (id: string) => void;
  onOpenShortcuts: () => void;
  updateInfo: UpdateCheckResult | null;
  checkingUpdate: boolean;
  onOpenUpdate: () => void;
}

type MenuItem =
  | { type: 'separator' }
  | {
      type: 'action';
      label: string;
      shortcut?: string;
      checked?: boolean;
      disabled?: boolean;
      onClick: () => void;
    };

export const MenuBar: React.FC<MenuBarProps> = (props) => {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  const disabledInWelcome = props.isWelcome;
  const routing = props.model.routingMode ?? 'bezier';

  const menus: Array<{ id: string; label: string; items: MenuItem[] }> = [
    {
      id: 'file',
      label: '파일',
      items: [
        { type: 'action', label: '새 모델 / 시작 화면...', shortcut: 'Ctrl+N', onClick: props.onGoHome },
        {
          type: 'action',
          label: '새 다이어그램 탭',
          disabled: disabledInWelcome,
          onClick: props.onNewDiagram,
        },
        { type: 'separator' },
        { type: 'action', label: '모델 열기 (.ndm.json)...', shortcut: 'Ctrl+O', onClick: props.onOpenFileClick },
        {
          type: 'action',
          label: '모델 저장 (.ndm.json)',
          shortcut: 'Ctrl+S',
          disabled: disabledInWelcome,
          onClick: props.onSaveJson,
        },
        { type: 'separator' },
        {
          type: 'action',
          label: 'SQL DDL 내보내기...',
          disabled: disabledInWelcome,
          onClick: props.onExportSql,
        },
        {
          type: 'action',
          label: 'PNG 이미지로 내보내기...',
          disabled: disabledInWelcome,
          onClick: props.onExportPng,
        },
        {
          type: 'action',
          label: 'SVG 벡터로 내보내기...',
          disabled: disabledInWelcome,
          onClick: props.onExportSvg,
        },
        {
          type: 'action',
          label: 'PDF 데이터 사전 출력...',
          disabled: disabledInWelcome,
          onClick: props.onExportPdf,
        },
      ],
    },
    {
      id: 'edit',
      label: '편집',
      items: [
        {
          type: 'action',
          label: '실행 취소',
          shortcut: 'Ctrl+Z',
          disabled: disabledInWelcome || !props.canUndo,
          onClick: props.onUndo,
        },
        {
          type: 'action',
          label: '다시 실행',
          shortcut: 'Ctrl+Y',
          disabled: disabledInWelcome || !props.canRedo,
          onClick: props.onRedo,
        },
        { type: 'separator' },
        {
          type: 'action',
          label: '선택한 객체 삭제',
          shortcut: 'Del',
          disabled: disabledInWelcome || !props.hasSelection,
          onClick: props.onDeleteSelected,
        },
        { type: 'separator' },
        { type: 'action', label: '새 테이블 추가', shortcut: 'T', disabled: disabledInWelcome, onClick: props.onAddTable },
        { type: 'action', label: '새 뷰(VIEW) 추가', shortcut: 'W', disabled: disabledInWelcome, onClick: props.onAddView },
        { type: 'action', label: '새 메모 추가', shortcut: 'N', disabled: disabledInWelcome, onClick: props.onAddNote },
        { type: 'action', label: '새 레이어 추가', shortcut: 'L', disabled: disabledInWelcome, onClick: props.onAddLayer },
      ],
    },
    {
      id: 'view',
      label: '뷰',
      items: [
        { type: 'action', label: '확대', shortcut: 'Ctrl++', disabled: disabledInWelcome, onClick: props.onZoomIn },
        { type: 'action', label: '축소', shortcut: 'Ctrl+-', disabled: disabledInWelcome, onClick: props.onZoomOut },
        { type: 'action', label: '100% 실제 크기', shortcut: 'Ctrl+0', disabled: disabledInWelcome, onClick: props.onZoomReset },
        { type: 'separator' },
        {
          type: 'action',
          label: '그리드 스냅',
          checked: props.snapToGrid,
          disabled: disabledInWelcome,
          onClick: props.onToggleSnap,
        },
        {
          type: 'action',
          label: '미니맵 표시',
          checked: props.showMinimap,
          disabled: disabledInWelcome,
          onClick: props.onToggleMinimap,
        },
        {
          type: 'action',
          label: '좌측 모델 탐색기',
          checked: props.showLeftSidebar,
          disabled: disabledInWelcome,
          onClick: props.onToggleLeftSidebar,
        },
        {
          type: 'action',
          label: '우측 속성 검사기',
          checked: props.showRightSidebar,
          disabled: disabledInWelcome,
          onClick: props.onToggleRightSidebar,
        },
        { type: 'separator' },
        {
          type: 'action',
          label: props.theme === 'dark' ? '라이트 테마로 전환' : '다크 테마로 전환',
          onClick: props.onToggleTheme,
        },
      ],
    },
    {
      id: 'diagram',
      label: '다이어그램',
      items: [
        {
          type: 'action',
          label: '물리 모델 (Physical)',
          checked: props.model.modelType === 'physical',
          disabled: disabledInWelcome,
          onClick: () => props.onModelTypeChange('physical'),
        },
        {
          type: 'action',
          label: '논리 모델 (Logical)',
          checked: props.model.modelType === 'logical',
          disabled: disabledInWelcome,
          onClick: () => props.onModelTypeChange('logical'),
        },
        {
          type: 'action',
          label: '개념 모델 (Conceptual)',
          checked: props.model.modelType === 'conceptual',
          disabled: disabledInWelcome,
          onClick: () => props.onModelTypeChange('conceptual'),
        },
        { type: 'separator' },
        {
          type: 'action',
          label: "표기법: Crow's Foot",
          checked: props.model.notation === 'crowsfoot',
          disabled: disabledInWelcome,
          onClick: () => props.onNotationChange('crowsfoot'),
        },
        {
          type: 'action',
          label: '표기법: IDEF1X',
          checked: props.model.notation === 'idef1x',
          disabled: disabledInWelcome,
          onClick: () => props.onNotationChange('idef1x'),
        },
        {
          type: 'action',
          label: '표기법: UML',
          checked: props.model.notation === 'uml',
          disabled: disabledInWelcome,
          onClick: () => props.onNotationChange('uml'),
        },
        { type: 'separator' },
        {
          type: 'action',
          label: '관계선: 곡선 (Bezier)',
          checked: routing === 'bezier',
          disabled: disabledInWelcome,
          onClick: () => props.onRoutingChange('bezier'),
        },
        {
          type: 'action',
          label: '관계선: 직각선 (Orthogonal)',
          checked: routing === 'orthogonal',
          disabled: disabledInWelcome,
          onClick: () => props.onRoutingChange('orthogonal'),
        },
        { type: 'separator' },
        {
          type: 'action',
          label: '자동 레이아웃 정렬',
          disabled: disabledInWelcome,
          onClick: props.onAutoLayout,
        },
      ],
    },
    {
      id: 'tools',
      label: '도구',
      items: [
        { type: 'action', label: '데이터베이스에서 가져오기 / 동기화...', onClick: props.onOpenDbConnect },
        { type: 'action', label: 'SQL 파일에서 가져오기 (역공학)...', onClick: props.onOpenSqlImport },
        {
          type: 'action',
          label: 'SQL로 내보내기 (정공학)...',
          disabled: disabledInWelcome,
          onClick: props.onExportSql,
        },
        { type: 'separator' },
        {
          type: 'action',
          label: '스키마 비교 & 마이그레이션...',
          disabled: disabledInWelcome,
          onClick: props.onOpenCompare,
        },
        { type: 'separator' },
        { type: 'action', label: '이커머스 샘플 모델 불러오기', onClick: props.onLoadEcommerceSample },
      ],
    },
    {
      id: 'ai',
      label: 'AI',
      items: [
        { type: 'action', label: '스킬 설치 (Claude Code / Codex)...', onClick: props.onOpenAiSkill },
        { type: 'action', label: 'MCP 서버 연결...', onClick: props.onOpenMcpConnect },
      ],
    },
    {
      id: 'window',
      label: '창',
      items: [
        {
          type: 'action',
          label: '패널 레이아웃 초기화',
          disabled: disabledInWelcome,
          onClick: props.onResetLayout,
        },
        { type: 'separator' },
        ...props.model.diagrams.map<MenuItem>((d) => ({
          type: 'action',
          label: `다이어그램: ${d.name}`,
          checked: !disabledInWelcome && d.id === props.model.activeDiagramId,
          disabled: disabledInWelcome,
          onClick: () => props.onSwitchDiagram(d.id),
        })),
      ],
    },
    {
      id: 'help',
      label: '도움말',
      items: [
        { type: 'action', label: '키보드 단축키 안내', onClick: props.onOpenShortcuts },
        { type: 'separator' },
        { type: 'action', label: '업데이트 확인...', onClick: props.onOpenUpdate },
      ],
    },
  ];

  const desktopPlatform = window.deaDesktop?.isElectron ? window.deaDesktop.platform : null;
  const menubarClass =
    desktopPlatform === 'win32'
      ? 'menubar electron-win'
      : desktopPlatform === 'darwin'
        ? 'menubar electron-mac'
        : 'menubar';

  return (
    <nav className={menubarClass} ref={barRef}>
      <div className="menubar-brand" onClick={props.onGoHome} title="DEA — Data Engineer Anything">
        <Database size={14} />
        <span>DEA</span>
        <span className="menubar-tagline">Data Engineer Anything</span>
      </div>

      <div className="menubar-items">
        {menus.map((menu) => {
          const isOpen = openMenu === menu.id;
          return (
            <div key={menu.id} className="menubar-slot">
              <button
                className={isOpen ? 'menubar-trigger active' : 'menubar-trigger'}
                onClick={() => setOpenMenu(isOpen ? null : menu.id)}
                onMouseEnter={() => {
                  if (openMenu) setOpenMenu(menu.id);
                }}
              >
                {menu.label}
              </button>

              {isOpen && (
                <div className="menubar-dropdown">
                  {menu.items.map((item, idx) => {
                    if (item.type === 'separator') {
                      return <div key={`sep-${idx}`} className="menu-sep" />;
                    }
                    return (
                      <button
                        key={item.label}
                        className="menu-item-btn"
                        disabled={item.disabled}
                        onClick={() => {
                          setOpenMenu(null);
                          item.onClick();
                        }}
                      >
                        <span className="menu-check">
                          {item.checked ? <Check size={12} /> : null}
                        </span>
                        <span className="menu-label">{item.label}</span>
                        {item.shortcut && <span className="menu-shortcut">{item.shortcut}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="menubar-right">
        <button
          className={
            props.updateInfo?.ok && props.updateInfo.hasUpdate
              ? 'menubar-update-btn has-update'
              : 'menubar-update-btn'
          }
          onClick={props.onOpenUpdate}
          title={
            props.updateInfo?.ok && props.updateInfo.hasUpdate
              ? `새 버전 ${props.updateInfo.latestTag} 업데이트 가능`
              : 'GitHub 최신 버전 확인 및 업데이트'
          }
        >
          {props.checkingUpdate ? (
            <RefreshCw size={12} className="spin" />
          ) : (
            <ArrowUpCircle size={13} />
          )}
          <span>
            {props.updateInfo?.ok && props.updateInfo.hasUpdate
              ? `업데이트 ${props.updateInfo.latestTag}`
              : `v${props.updateInfo?.currentVersion || APP_VERSION}`}
          </span>
          {props.updateInfo?.ok && props.updateInfo.hasUpdate && <span className="update-dot" />}
        </button>
        <span className="menubar-status-pill">
          {props.isWelcome ? '시작 화면' : props.model.name}
        </span>
      </div>
    </nav>
  );
};
