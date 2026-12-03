# Changelog

All notable changes to **DEA (Data Engineer Anything)** will be documented in this file.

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
