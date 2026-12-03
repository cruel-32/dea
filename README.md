# DEA — Data Engineer Anything

> **Open Source (MIT License)** · Version `0.1.0`

**DEA (Data Engineer Anything)**는 Windows 데스크톱(Electron) 및 웹 환경에서 사용할 수 있는 오픈소스 데이터 모델링 스튜디오입니다.  
ER 다이어그램 설계, 12개 DBMS 최신 버전 DDL 정공학/역공학, 스키마 비교, 라이브 DB 동기화, 그리고 **Claude Code / Codex 전용 스킬 & MCP 서버**를 기본 내장하고 있습니다.

## 주요 기능
- **ERD 캔버스 & 모델링**: 물리 / 논리 / 개념 모델 전환, Crow's Foot / IDEF1X / UML 표기법, 곡선/직각선 라우팅, 자가 참조 관계, SQL 뷰(VIEW), 레이어, 메모, 미니맵, 다중 다이어그램 탭, Undo/Redo, 자동 정렬
- **12개 DBMS & 2026 최신 버전 지원**: MySQL (`9.7 LTS`~`8.0`), PostgreSQL (`19`~`14`), MariaDB (`12.2 LTS`~`10.6 LTS`), Oracle (`26ai`~`12c`), SQL Server (`2025`~`2016`/Azure SQL), SQLite (`3.51`~`3.46`), MongoDB (`8.2`~`5.0`), OceanBase, Snowflake, ClickHouse, CockroachDB, Redis
- **AI 에이전트 네이티브 연동**:
  - **Skill + CLI (`skills/dea-modeler/`)**: 20개 전용 조작 명령을 제공하는 `dea-cli.mjs` + Claude Code/Codex 원클릭 설치
  - **MCP 서버 (`mcp/dea-mcp-server.mjs`)**: 14종 구조화된 모델링 툴을 제공하는 표준 stdio MCP 서버
  - **실시간 파일 감시 (Hot Reload)**: AI가 `.ndm.json`을 수정하면 열려 있는 DEA 캔버스에 즉시 반영
- **라이브 DB 연결 & 내보내기**: SQLite / MySQL / PostgreSQL 직접 연결, 스키마 비교 마이그레이션, PNG(2x) / SVG / PDF 데이터 사전 리포트 출력

## 개발 및 실행
```powershell
npm install
npm run dev            # 웹 개발 서버 (http://localhost:5173)
npm test               # Vitest 자동화 테스트 실행
npm run build          # TypeScript 검사 + 렌더러 번들 빌드 (build/renderer)
npm run electron:start # Electron 데스크톱 앱 실행
npm run electron:build # Windows 실행 파일 패키징 (dist/v{version})
```

## GitHub Pages 랜딩 페이지
`docs/index.html`이 포함되어 있으며, GitHub Pages 배포 시 **최신 GitHub Release를 자동으로 감지해 원클릭 다운로드** 버튼을 제공합니다.

## 라이선스
본 프로젝트는 **[MIT License](./LICENSE)** 하에 자유롭게 사용·수정·배포할 수 있는 오픈소스 소프트웨어입니다.
