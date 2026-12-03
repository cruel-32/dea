import React, { useState } from 'react';
import { Bot, Check, Copy, Download, FolderCheck, Sparkles, X } from 'lucide-react';

interface AiConnectModalProps {
  onClose: () => void;
}

const CLAUDE_INSTALL_PS = `$dir = "$env:USERPROFILE\\.claude\\skills\\dea-modeler"; New-Item -ItemType Directory -Force -Path $dir | Out-Null; Copy-Item "<DEA설치경로>\\resources\\skills\\dea-modeler\\SKILL.md" "$dir\\SKILL.md"`;
const CODEX_INSTALL_PS = `$dir = "$env:USERPROFILE\\.codex\\skills\\dea-modeler"; New-Item -ItemType Directory -Force -Path $dir | Out-Null; Copy-Item "<DEA설치경로>\\resources\\skills\\dea-modeler\\SKILL.md" "$dir\\SKILL.md"`;

export const AiConnectModal: React.FC<AiConnectModalProps> = ({ onClose }) => {
  const isElectron = Boolean(window.deaDesktop?.isElectron);
  const [target, setTarget] = useState<'claude' | 'codex'>('claude');
  const [status, setStatus] = useState<string>('');
  const [installing, setInstalling] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleInstall = async (agent: 'claude' | 'codex' | 'both') => {
    if (!window.deaDesktop?.installAiSkill) {
      setStatus('원클릭 자동 설치는 Windows 데스크톱 앱에서 동작합니다. 아래 명령어를 복사해 실행하세요.');
      return;
    }
    setInstalling(true);
    setStatus('스킬 파일을 설치하는 중...');
    const res = await window.deaDesktop.installAiSkill(agent);
    setInstalling(false);
    if (res.ok) {
      setStatus(`설치 완료: ${(res.installedPaths || []).join(' , ')}`);
    } else {
      setStatus(`설치 실패: ${res.error || '알 수 없는 오류'}`);
    }
  };

  const activeCmd = target === 'claude' ? CLAUDE_INSTALL_PS : CODEX_INSTALL_PS;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeCmd);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel large" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="qa-icon violet" style={{ width: 34, height: 34 }}>
              <Bot size={18} />
            </div>
            <div>
              <h3>AI 연결 — Claude Code / Codex 스킬 설치</h3>
              <p className="modal-sub">
                AI 코딩 에이전트가 DEA (.ndm.json) 모델과 SQL 스키마를 직접 설계·편집할 수 있도록 전용 스킬을 설치합니다.
              </p>
            </div>
          </div>
          <button className="tb-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="ai-agent-tabs">
          <button
            className={target === 'claude' ? 'ai-tab active' : 'ai-tab'}
            onClick={() => setTarget('claude')}
          >
            <Sparkles size={14} />
            <span>Claude Code</span>
            <small>~/.claude/skills/dea-modeler</small>
          </button>
          <button
            className={target === 'codex' ? 'ai-tab active' : 'ai-tab'}
            onClick={() => setTarget('codex')}
          >
            <Bot size={14} />
            <span>OpenAI Codex</span>
            <small>~/.codex/skills/dea-modeler</small>
          </button>
        </div>

        <div className="ai-guide-box">
          <h4>1. 원클릭 자동 설치 {isElectron ? '(권장)' : '(데스크톱 앱 전용)'}</h4>
          <p>
            빌드에 내장된 <code>dea-modeler/SKILL.md</code>를 사용자 홈 디렉터리의 스킬 경로에 자동으로 복사합니다.
          </p>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button
              className="tb-btn primary"
              disabled={installing}
              onClick={() => handleInstall(target)}
            >
              <Download size={14} />
              <span>{target === 'claude' ? 'Claude Code에 설치' : 'Codex에 설치'}</span>
            </button>
            <button
              className="tb-btn accent"
              disabled={installing}
              onClick={() => handleInstall('both')}
            >
              <FolderCheck size={14} />
              <span>Claude Code + Codex 모두 설치</span>
            </button>
          </div>
        </div>

        <div className="ai-guide-box">
          <h4>2. 수동 설치 명령어 (PowerShell)</h4>
          <p>터미널에서 직접 설치하려면 아래 명령어를 복사해 실행하세요.</p>
          <div className="cmd-copy-row">
            <code>{activeCmd}</code>
            <button className="tb-btn" onClick={handleCopy}>
              {copied ? <Check size={13} /> : <Copy size={13} />}
              <span>{copied ? '복사됨' : '복사'}</span>
            </button>
          </div>
        </div>

        <div className="ai-guide-box">
          <h4>3. 설치 후 사용 예시</h4>
          <ul className="ai-examples">
            <li>&ldquo;커머스 주문/결제 ERD를 DEA `.ndm.json` 파일로 만들어줘&rdquo;</li>
            <li>&ldquo;이 프로젝트의 Prisma 스키마를 DEA 모델 파일로 변환해줘&rdquo;</li>
            <li>&ldquo;`schema.ndm.json`에서 인덱스 누락이나 정규화 개선점을 찾아줘&rdquo;</li>
          </ul>
        </div>

        {status && <div className="db-status-box">{status}</div>}

        <div className="modal-footer">
          <button className="tb-btn primary" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
};
