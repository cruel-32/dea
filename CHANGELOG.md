# Changelog

All notable changes to **DEA (Data Engineer Anything)** will be documented in this file.

## [0.1.4] - 2026-12-04

### Fixed
- **업데이트 확인 캐시 버그 수정**: 상단 버전 버튼이나 `도움말 → 업데이트 확인...`을 누를 때마다 기존 캐시 대신 GitHub 최신 릴리스를 항상 새로 조회하도록 수정 (`Cache-Control: no-cache` / `cache: 'no-store'` 적용)
- **업데이트 진행률 및 포터블 자동 교체 안정화**: 대용량 다운로드 진행률 IPC 스로틀링, 포터블 실행 파일 교체 재시도 루프(최대 8초), 업데이트 알림 토스트 자동 닫힘 적용

## [0.1.3] - 2026-12-04

### Added
- **캔버스 디자인 오브젝트 드래그 리사이즈**: 레이어·메모(8방향 가장자리/모서리) 및 테이블·SQL 뷰(좌·우 가장자리)에서 직접 드래그해 크기 조절 가능 (그리드 스냅·줌 보정·실시간 크기 배지 포함)
- **CLI & MCP 서버 자동화 E2E 테스트 스위트**: `npm run test:e2e`로 `dea-cli.mjs` 전체 모델링 라이프사이클, DDL 라운드트립, `dea-mcp-server.mjs` stdio JSON-RPC 2.0 연동 검증

### Fixed
- **동적 버전 동기화**: 시작 화면 하단과 MCP 서버가 `package.json` 버전을 자동으로 따라가도록 수정
- **`dea-cli.mjs` 한글/유니코드 경로 실행 버그 수정**: `fileURLToPath(import.meta.url)` 기반으로 메인 실행 판별 개선

## [0.1.2] - 2026-12-04

### Added
- **앱 내 GitHub 릴리스 업데이트 GUI**: 상단 메뉴바 및 `도움말 → 업데이트 확인...`에서 최신 릴리스를 확인하고, Windows 설치 버전(NSIS) / 포터블 버전 / macOS DMG를 자동 구분해 다운로드 및 업데이트 적용
- **랜딩 페이지 주요 기능 쇼케이스**: 코드 기반 데스크톱 UI 미리보기, 핵심 기능 벤토 그리드, OS 연동 설치·업데이트 안내 및 실시간 릴리스 노트 카드 추가

### Changed
- **통합 커스텀 타이틀바**: 기본 OS 타이틀바를 숨기고 상단 메뉴바를 창 타이틀바로 통합 (`titleBarStyle: 'hidden'`, Windows `titleBarOverlay` 다크/라이트 테마 연동)
- **기본 창 크기 최적화**: 기본 창 크기를 `1080×700` (최소 `840×540`)으로 조정

## [0.1.1] - 2026-12-04

### Added
- **macOS 데스크톱 빌드**: `npm run electron:build:mac` 스크립트와 electron-builder `mac` 타겟(DMG + ZIP, `x64` / `arm64`) 추가, macOS 앱 아이콘(`build/icon.icns`) 생성
- **릴리즈 워크플로 확장**: `v*` 태그는 Windows + macOS 빌드를 동시에 수행하고, `win-v*` / `mac-v*` 태그로 플랫폼별 릴리즈 가능 (`workflow_dispatch` 플랫폼 선택 입력 포함)
- **랜딩 페이지 OS 자동 감지**: 접속 OS(Windows / macOS)를 감지해 해당 플랫폼 다운로드 버튼을 기본 노출, macOS는 Apple Silicon / Intel 선택과 Gatekeeper 해제 안내 제공

### Changed
- `npm run electron:build` → 플랫폼별 스크립트(`electron:build:win`, `electron:build:mac`)로 분리
- Electron 창 아이콘을 플랫폼별(`icon.ico` / `icon.png`)로 선택
- README 다운로드 섹션을 다운로드 페이지 링크로 단순화

## [0.1.0] - 2026-12-04

### Added
- **시작 화면 & 새 모델 마법사**: 최근 모델 목록, 샘플 프로젝트(이커머스/HR), 모델 유형(물리/논리/개념) 및 DBMS·버전 선택
- **상단 데스크톱 메뉴바**: `파일 / 편집 / 뷰 / 다이어그램 / 도구 / AI / 창 / 도움말` 드롭다운 메뉴 및 반응형 툴바
- **인터랙티브 ERD 캔버스**: 테이블·뷰·관계선(곡선/직각선, 자가 참조)·레이어·메모·미니맵·다중 탭·자동 정렬, 컬럼/테이블명 더블클릭 인라인 상세 수정, 좌/우 사이드바 드래그 너비 조절
- **12개 DBMS 최신 LTS 및 메이저 버전 지원**: MySQL (`9.7 LTS`~`8.0`), PostgreSQL (`19`~`14`), MariaDB (`12.2 LTS`~`10.6 LTS`), Oracle (`26ai`~`12c`), SQL Server (`2025`~`2016`/Azure SQL), SQLite (`3.51`~`3.46`), MongoDB (`8.2`~`5.0`), OceanBase, Snowflake, ClickHouse, CockroachDB, Redis
- **SQL 정공학 / 역공학 / 스키마 비교 & 라이브 DB 연결**: SQLite 3, MySQL/MariaDB, PostgreSQL 직접 연결·역공학·동기화
- **AI 연동 (`AI → 스킬 설치 / MCP 서버 연결`)**:
  - `skills/dea-modeler/` 스킬 패키지 + 20종 CLI (`dea-cli.mjs`) 원클릭 설치
  - `mcp/dea-mcp-server.mjs` 표준 stdio MCP 서버 (14종 모델링 툴)
  - `.ndm.json` 실시간 파일 감시 (Hot Reload)
- **내보내기 & 패키징**: PNG(2x), SVG, A4 PDF 데이터 사전 리포트, 커스텀 Windows 앱 아이콘, GitHub Pages 자동 최신 릴리스 다운로드 랜딩 페이지 (`docs/index.html`)
