import React, { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  ExternalLink,
  FolderDown,
  Package,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  InstallMode,
  ReleaseAssetInfo,
  UpdateCheckResult,
  UpdateProgressPayload,
} from '../types/electron';
import {
  APP_VERSION,
  formatBytes,
  getInstallModeGuide,
  getInstallModeLabel,
  RELEASES_PAGE_URL,
} from '../utils/updater';

interface UpdateModalProps {
  updateInfo: UpdateCheckResult | null;
  checking: boolean;
  onCheckNow: () => Promise<void>;
  onClose: () => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  updateInfo,
  checking,
  onCheckNow,
  onClose,
}) => {
  const isElectron = Boolean(window.deaDesktop?.isElectron);
  const [progress, setProgress] = useState<UpdateProgressPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState('');

  useEffect(() => {
    if (!window.deaDesktop?.onUpdateProgress) return;
    return window.deaDesktop.onUpdateProgress((payload) => {
      setProgress(payload);
      if (payload.status === 'done' || payload.status === 'error') {
        setBusy(false);
      }
    });
  }, []);

  const installMode: InstallMode = updateInfo?.installMode || (isElectron ? 'dev' : 'web');
  const currentVersion = updateInfo?.currentVersion || APP_VERSION;
  const hasUpdate = Boolean(updateInfo?.ok && updateInfo.hasUpdate);
  const matchedAsset = updateInfo?.matchedAsset || null;
  const targets = updateInfo?.allTargets;

  const openUrl = (url: string) => {
    if (window.deaDesktop?.openExternal) {
      window.deaDesktop.openExternal(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleApplyUpdate = async (
    asset: ReleaseAssetInfo,
    modeOverride?: InstallMode | 'download-only'
  ) => {
    if (!window.deaDesktop?.downloadAndApplyUpdate) {
      openUrl(asset.downloadUrl);
      return;
    }
    setBusy(true);
    setActionMsg('');
    setProgress({
      status: 'downloading',
      percent: 0,
      transferred: 0,
      total: asset.size || 0,
      message: `${asset.name} 다운로드 준비 중...`,
    });
    const res = await window.deaDesktop.downloadAndApplyUpdate({
      downloadUrl: asset.downloadUrl,
      fileName: asset.name,
      mode: modeOverride || installMode,
    });
    if (!res.ok) {
      setBusy(false);
      setActionMsg(`업데이트 실패: ${res.error || '알 수 없는 오류'}`);
    } else if (res.action === 'downloaded') {
      setBusy(false);
      setActionMsg(`다운로드 완료: ${res.filePath}`);
    } else if (res.action === 'dmg-opened') {
      setBusy(false);
      setActionMsg('DMG 이미지를 열었습니다. DEA.app을 Applications 폴더로 드래그해 덮어쓰세요.');
    }
  };

  const primaryActionLabel = (() => {
    if (installMode === 'installer') return '설치 파일 다운로드 후 업데이트';
    if (installMode === 'portable') return '포터블 자동 교체 및 재시작';
    if (installMode === 'mac-dmg') return 'DMG 다운로드 및 열기';
    return '최신 버전 다운로드';
  })();

  const publishedDate = updateInfo?.publishedAt
    ? new Date(updateInfo.publishedAt).toLocaleDateString('ko-KR')
    : '';

  const showEditionPicker =
    updateInfo?.ok &&
    targets &&
    (installMode === 'dev' || installMode === 'web' || !matchedAsset);

  return (
    <div className="modal-backdrop" onClick={busy ? undefined : onClose}>
      <div className="modal-panel large" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="qa-icon blue" style={{ width: 34, height: 34 }}>
              <Sparkles size={18} />
            </div>
            <div>
              <h3>소프트웨어 업데이트</h3>
              <p className="modal-sub">
                GitHub 릴리스에서 새 버전을 확인하고 현재 배포 방식(설치/포터블)에 맞게 업데이트합니다.
              </p>
            </div>
          </div>
          <button className="tb-icon-btn" onClick={onClose} disabled={busy} title="닫기">
            <X size={16} />
          </button>
        </div>

        {/* Version & Edition Summary */}
        <div className="update-summary-grid">
          <div className="update-info-card">
            <span className="update-card-label">현재 버전</span>
            <strong className="update-version-num">v{currentVersion}</strong>
            <span className={`update-edition-badge mode-${installMode}`}>
              <Package size={12} />
              <span>{getInstallModeLabel(installMode, updateInfo?.arch)}</span>
            </span>
          </div>

          <div className="update-info-card">
            <span className="update-card-label">GitHub 최신 릴리스</span>
            <strong className="update-version-num">
              {checking
                ? '확인 중...'
                : updateInfo?.ok && updateInfo.latestTag
                  ? updateInfo.latestTag
                  : '확인 필요'}
            </strong>
            <span className="update-meta-sub">
              {checking
                ? 'GitHub Releases 조회 중'
                : updateInfo?.ok
                  ? hasUpdate
                    ? `새 버전 사용 가능${publishedDate ? ` · ${publishedDate}` : ''}`
                    : `최신 버전을 사용 중입니다${publishedDate ? ` · ${publishedDate}` : ''}`
                  : updateInfo?.error || '네트워크 연결을 확인하세요.'}
            </span>
          </div>
        </div>

        {/* Edition-specific update guide */}
        <div className="ai-guide-box">
          <h4>
            {hasUpdate ? '업데이트 적용 방식' : '현재 배포 환경 안내'}
          </h4>
          <p>{getInstallModeGuide(installMode)}</p>
          {installMode === 'portable' && updateInfo?.portableExePath && (
            <div className="update-path-line">
              실행 경로: <code>{updateInfo.portableExePath}</code>
            </div>
          )}
          {matchedAsset && (installMode === 'installer' || installMode === 'portable' || installMode === 'mac-dmg') && (
            <div className="update-asset-pill">
              <span>매칭된 패키지:</span>
              <code>{matchedAsset.name}</code>
              {matchedAsset.size > 0 && <small>({formatBytes(matchedAsset.size)})</small>}
            </div>
          )}
        </div>

        {/* Progress Bar */}
        {progress && (
          <div className="update-progress-box">
            <div className="update-progress-head">
              <span>{progress.message}</span>
              <span>
                {progress.total > 0
                  ? `${formatBytes(progress.transferred)} / ${formatBytes(progress.total)} (${progress.percent}%)`
                  : `${progress.percent}%`}
              </span>
            </div>
            <div className="update-progress-track">
              <div
                className={`update-progress-fill ${progress.status}`}
                style={{ width: `${Math.max(4, progress.percent)}%` }}
              />
            </div>
          </div>
        )}

        {/* Release Notes */}
        {updateInfo?.ok && updateInfo.releaseNotes && (
          <div className="ai-guide-box">
            <h4>릴리스 노트 ({updateInfo.releaseName || updateInfo.latestTag})</h4>
            <pre className="update-release-notes">{updateInfo.releaseNotes}</pre>
          </div>
        )}

        {/* Manual / Edition Picker (for dev, web, or alternative package download) */}
        {showEditionPicker && targets && (
          <div className="ai-guide-box">
            <h4>배포 방식별 직접 다운로드</h4>
            <div className="update-edition-list">
              {targets.winSetup && (
                <button
                  className="update-edition-btn"
                  disabled={busy}
                  onClick={() => handleApplyUpdate(targets.winSetup!, 'download-only')}
                >
                  <ArrowDownToLine size={14} />
                  <div>
                    <strong>Windows 설치 버전 (NSIS)</strong>
                    <small>
                      {targets.winSetup.name} ({formatBytes(targets.winSetup.size)})
                    </small>
                  </div>
                </button>
              )}
              {targets.winPortable && (
                <button
                  className="update-edition-btn"
                  disabled={busy}
                  onClick={() => handleApplyUpdate(targets.winPortable!, 'download-only')}
                >
                  <FolderDown size={14} />
                  <div>
                    <strong>Windows 포터블 버전</strong>
                    <small>
                      {targets.winPortable.name} ({formatBytes(targets.winPortable.size)})
                    </small>
                  </div>
                </button>
              )}
              {targets.macArm64 && (
                <button
                  className="update-edition-btn"
                  disabled={busy}
                  onClick={() => handleApplyUpdate(targets.macArm64!, 'download-only')}
                >
                  <ArrowDownToLine size={14} />
                  <div>
                    <strong>macOS Apple Silicon (arm64)</strong>
                    <small>
                      {targets.macArm64.name} ({formatBytes(targets.macArm64.size)})
                    </small>
                  </div>
                </button>
              )}
              {targets.macX64 && (
                <button
                  className="update-edition-btn"
                  disabled={busy}
                  onClick={() => handleApplyUpdate(targets.macX64!, 'download-only')}
                >
                  <ArrowDownToLine size={14} />
                  <div>
                    <strong>macOS Intel (x64)</strong>
                    <small>
                      {targets.macX64.name} ({formatBytes(targets.macX64.size)})
                    </small>
                  </div>
                </button>
              )}
            </div>
          </div>
        )}

        {actionMsg && <div className="db-status-box">{actionMsg}</div>}

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              className="tb-btn"
              disabled={checking || busy}
              onClick={() => void onCheckNow()}
            >
              <RefreshCw size={13} className={checking ? 'spin' : ''} />
              <span>{checking ? '확인 중...' : '다시 확인'}</span>
            </button>
            <button
              className="tb-btn"
              onClick={() => openUrl(updateInfo?.releaseUrl || RELEASES_PAGE_URL)}
            >
              <ExternalLink size={13} />
              <span>GitHub 릴리스</span>
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            {hasUpdate && matchedAsset && (installMode === 'installer' || installMode === 'portable' || installMode === 'mac-dmg') ? (
              <>
                {installMode === 'portable' && (
                  <button
                    className="tb-btn"
                    disabled={busy}
                    onClick={() => void handleApplyUpdate(matchedAsset, 'download-only')}
                    title="자동 교체 없이 다운로드 폴더에만 저장"
                  >
                    <FolderDown size={14} />
                    <span>파일만 받기</span>
                  </button>
                )}
                <button
                  className="tb-btn primary"
                  disabled={busy}
                  onClick={() => void handleApplyUpdate(matchedAsset)}
                >
                  <ArrowDownToLine size={14} />
                  <span>{busy ? '진행 중...' : primaryActionLabel}</span>
                </button>
              </>
            ) : (
              <button className="tb-btn primary" onClick={onClose} disabled={busy}>
                {updateInfo?.ok && !hasUpdate ? <CheckCircle2 size={14} /> : null}
                <span>닫기</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
