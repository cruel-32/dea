import { InstallMode, ReleaseAssetInfo, ReleaseTargets, UpdateCheckResult } from '../types/electron';

export const APP_VERSION: string = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0';
export const REPO_OWNER = 'cruel-32';
export const REPO_NAME = 'dea';
export const RELEASES_PAGE_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`;

export function normalizeVersion(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^(?:win-|mac-)?v/i, '');
}

export function compareSemver(a: string, b: string): number {
  const pa = normalizeVersion(a)
    .split('-')[0]
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b)
    .split('-')[0]
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export function classifyReleaseAssets(
  assets: Array<{ name?: string; size?: number; browser_download_url?: string }>
): ReleaseTargets {
  const list = Array.isArray(assets) ? assets : [];
  const toInfo = (a?: { name?: string; size?: number; browser_download_url?: string }): ReleaseAssetInfo | null =>
    a && a.name && a.browser_download_url
      ? { name: a.name, size: a.size || 0, downloadUrl: a.browser_download_url }
      : null;

  const winSetup = toInfo(
    list.find((a) => /\.exe$/i.test(a.name || '') && /setup/i.test(a.name || ''))
  );
  const winPortable = toInfo(
    list.find(
      (a) =>
        /\.exe$/i.test(a.name || '') &&
        !/setup/i.test(a.name || '') &&
        !/\.blockmap$/i.test(a.name || '')
    )
  );
  const macArm64 = toInfo(
    list.find((a) => /\.dmg$/i.test(a.name || '') && /arm64|aarch64/i.test(a.name || '')) ||
      list.find((a) => /\.zip$/i.test(a.name || '') && /arm64|aarch64/i.test(a.name || ''))
  );
  const macX64 = toInfo(
    list.find((a) => /\.dmg$/i.test(a.name || '') && !/arm64|aarch64/i.test(a.name || '')) ||
      list.find((a) => /\.zip$/i.test(a.name || '') && !/arm64|aarch64/i.test(a.name || ''))
  );

  return { winSetup, winPortable, macArm64, macX64 };
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getInstallModeLabel(mode: InstallMode, arch?: string): string {
  switch (mode) {
    case 'installer':
      return 'Windows 설치 버전 (NSIS)';
    case 'portable':
      return 'Windows 포터블 버전';
    case 'mac-dmg':
      return arch === 'arm64' ? 'macOS (Apple Silicon)' : 'macOS (Intel)';
    case 'dev':
      return '개발 모드 (Electron Dev)';
    case 'web':
      return '웹 스튜디오 (Browser)';
    default:
      return '데스크톱 앱';
  }
}

export function getInstallModeGuide(mode: InstallMode): string {
  switch (mode) {
    case 'installer':
      return '최신 설치 프로그램(.exe)을 내려받은 뒤 자동으로 실행합니다. 기존 설정과 모델 파일은 그대로 유지됩니다.';
    case 'portable':
      return '최신 포터블 실행 파일(.exe)을 내려받은 뒤 현재 실행 파일을 자동으로 교체하고 앱을 다시 시작합니다.';
    case 'mac-dmg':
      return '현재 Mac 아키텍처에 맞는 DMG 이미지를 다운로드 폴더에 저장하고 바로 엽니다.';
    case 'dev':
      return '개발 모드로 실행 중입니다. 아래에서 설치 버전 또는 포터블 버전 패키지를 선택해 다운로드할 수 있습니다.';
    case 'web':
      return '웹 브라우저에서 실행 중입니다. 아래에서 OS와 배포 방식(설치/포터블)에 맞는 최신 버전을 내려받을 수 있습니다.';
    default:
      return 'GitHub 릴리스 페이지에서 현재 OS에 맞는 최신 버전을 내려받을 수 있습니다.';
  }
}

export async function checkForUpdates(): Promise<UpdateCheckResult> {
  if (window.deaDesktop?.checkUpdate) {
    return window.deaDesktop.checkUpdate();
  }

  // Web fallback: query GitHub Releases API directly
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`GitHub API 오류 (HTTP ${res.status})`);
    }
    const rel = await res.json();
    const latestTag = rel.tag_name || '';
    const latestVersion = normalizeVersion(latestTag);
    const allTargets = classifyReleaseAssets(rel.assets || []);
    const isMac = /Mac/i.test(navigator.platform || navigator.userAgent || '');

    return {
      ok: true,
      currentVersion: APP_VERSION,
      latestVersion,
      latestTag,
      releaseName: rel.name || latestTag,
      releaseNotes: rel.body || '',
      publishedAt: rel.published_at || '',
      releaseUrl: rel.html_url || `${RELEASES_PAGE_URL}/latest`,
      hasUpdate: compareSemver(latestVersion, APP_VERSION) > 0,
      installMode: 'web',
      platform: isMac ? 'darwin' : 'win32',
      arch: 'x64',
      portableExePath: null,
      matchedAsset: isMac ? allTargets.macArm64 : allTargets.winSetup,
      allTargets,
    };
  } catch (err) {
    return {
      ok: false,
      currentVersion: APP_VERSION,
      installMode: 'web',
      platform: 'web',
      arch: 'x64',
      portableExePath: null,
      error: err instanceof Error ? err.message : '릴리스 정보를 확인하지 못했습니다.',
    };
  }
}
