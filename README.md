# DEA (Data Engineer Anything)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**DEA (Data Engineer Anything)**는 Windows · macOS 데스크톱(Electron) 및 웹 환경에서 사용할 수 있는 **오픈소스(MIT License)** 데이터 모델링 스튜디오입니다.  
ER 다이어그램 설계, 12개 DBMS 최신 버전 DDL 정공학/역공학, 스키마 비교, 라이브 DB 동기화, 그리고 **Claude Code / Codex 전용 스킬 & MCP 서버**를 기본 내장하고 있습니다.

## 오픈소스 & 라이선스

이 프로젝트는 **[MIT License](LICENSE)** 로 공개된 오픈소스 소프트웨어입니다. 누구나 자유롭게 사용, 수정, 배포 및 기여할 수 있습니다.

## 다운로드

### 👉 **[DEA 다운로드 페이지 열기](https://cruel-32.github.io/dea/)**

접속한 운영체제(Windows / macOS)를 자동으로 감지해 알맞은 최신 설치 파일을 안내합니다.
설치 방법과 플랫폼별 보안 경고 해제 방법도 다운로드 페이지에 정리되어 있습니다.

전체 릴리즈 목록은 **[GitHub Releases](https://github.com/cruel-32/dea/releases)**,
변경 이력은 **[CHANGELOG.md](CHANGELOG.md)** 를 참고하세요.

## 주요 기능 (v0.1.0)

- **ERD 캔버스 & 모델링**: 물리 / 논리 / 개념 모델 전환, Crow's Foot / IDEF1X / UML 표기법, 곡선/직각선 라우팅, 자가 참조 관계, SQL 뷰(VIEW), 레이어, 메모, 미니맵, 다중 다이어그램 탭, Undo/Redo, 자동 정렬, 캔버스 컬럼/테이블명 더블클릭 인라인 수정
- **12개 DBMS & 2026 최신 버전 지원**: MySQL (`9.7 LTS`~`8.0`), PostgreSQL (`19`~`14`), MariaDB (`12.2 LTS`~`10.6 LTS`), Oracle (`26ai`~`12c`), SQL Server (`2025`~`2016`/Azure SQL), SQLite (`3.51`~`3.46`), MongoDB (`8.2`~`5.0`), OceanBase, Snowflake, ClickHouse, CockroachDB, Redis
- **AI 에이전트 네이티브 연동 (`AI → 스킬 설치 / MCP 서버 연결`)**:
  - **Skill + CLI (`skills/dea-modeler/`)**: 20개 전용 조작 명령을 제공하는 `dea-cli.mjs` + Claude Code / Codex 원클릭 설치
  - **MCP 서버 (`mcp/dea-mcp-server.mjs`)**: 14종 구조화된 모델링 툴을 제공하는 표준 stdio MCP 서버
  - **실시간 파일 감시 (Hot Reload)**: 외부 AI가 `.ndm.json`을 수정하면 열려 있는 DEA 캔버스에 즉시 반영
- **정공학 · 역공학 · 스키마 비교 · 라이브 DB**: SQL DDL 생성 및 역공학 파싱, 마이그레이션 `ALTER TABLE` 비교 생성, SQLite / MySQL / PostgreSQL 직접 연결 및 동기화
- **내보내기 & UI**: 고해상도 PNG(2x), SVG 벡터, A4 PDF 데이터 사전 리포트, 좌·우 사이드바 드래그 너비 조절, 다크/라이트 테마

## 실행 및 개발

```bash
npm install
npm run dev            # 웹 개발 서버 (http://localhost:5173)
npm test               # Vitest 자동화 테스트 실행
npm run build          # TypeScript 검사 + 렌더러 번들 빌드 (build/renderer)
npm run electron:start # Electron 데스크톱 앱 실행
npm run electron:build:win # Windows 패키징: NSIS 설치 파일 + 포터블 (dist/v{version})
npm run electron:build:mac # macOS 패키징: DMG + ZIP, x64 & arm64 (dist/v{version})
```

> 플랫폼별 패키징은 해당 OS에서 실행해야 합니다. GitHub Actions는 `v*` 태그를 푸시하면 Windows와 macOS 빌드를
> 동시에 수행하며, `win-v*` / `mac-v*` 태그로 한쪽 플랫폼만 릴리즈할 수도 있습니다.
