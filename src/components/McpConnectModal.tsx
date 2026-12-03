import React, { useEffect, useState } from 'react';
import { Check, Copy, Server, Terminal, X } from 'lucide-react';

interface McpConnectModalProps {
  onClose: () => void;
}

export const McpConnectModal: React.FC<McpConnectModalProps> = ({ onClose }) => {
  const [mcpPath, setMcpPath] = useState('<DEA설치경로>\\resources\\mcp\\dea-mcp-server.mjs');
  const [client, setClient] = useState<'claude' | 'codex'>('claude');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    window.deaDesktop?.getMcpServerPath?.().then((res) => {
      if (res?.ok && res.path) setMcpPath(res.path);
    });
  }, []);

  const escapedPath = mcpPath.replace(/\\/g, '\\\\');
  const claudeCliCmd = `claude mcp add dea-modeler -- node "${mcpPath}"`;
  const claudeJson = JSON.stringify(
    {
      mcpServers: {
        'dea-modeler': {
          command: 'node',
          args: [mcpPath],
        },
      },
    },
    null,
    2
  );
  const codexToml = `[mcp_servers.dea-modeler]\ncommand = "node"\nargs = ["${escapedPath}"]`;

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel large" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="qa-icon cyan" style={{ width: 34, height: 34 }}>
              <Server size={18} />
            </div>
            <div>
              <h3>MCP 서버 연결 — DEA Model Context Protocol</h3>
              <p className="modal-sub">
                외부 AI가 14개의 구조화된 MCP 툴로 테이블·컬럼·관계·뷰를 직접 조작하고, DEA 캔버스에 실시간 반영합니다.
              </p>
            </div>
          </div>
          <button className="tb-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="ai-agent-tabs">
          <button
            className={client === 'claude' ? 'ai-tab active' : 'ai-tab'}
            onClick={() => setClient('claude')}
          >
            <Terminal size={14} />
            <span>Claude Code</span>
            <small>.mcp.json / claude mcp add</small>
          </button>
          <button
            className={client === 'codex' ? 'ai-tab active' : 'ai-tab'}
            onClick={() => setClient('codex')}
          >
            <Server size={14} />
            <span>OpenAI Codex</span>
            <small>~/.codex/config.toml</small>
          </button>
        </div>

        {client === 'claude' ? (
          <>
            <div className="ai-guide-box">
              <h4>1. Claude Code CLI로 한 번에 등록</h4>
              <div className="cmd-copy-row">
                <code>{claudeCliCmd}</code>
                <button className="tb-btn" onClick={() => copyText('cli', claudeCliCmd)}>
                  {copiedId === 'cli' ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedId === 'cli' ? '복사됨' : '복사'}</span>
                </button>
              </div>
            </div>
            <div className="ai-guide-box">
              <h4>2. 또는 프로젝트 `.mcp.json`에 추가</h4>
              <pre className="code-preview" style={{ minHeight: 115, maxHeight: 150, marginTop: 8 }}>
                {claudeJson}
              </pre>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
                <button className="tb-btn" onClick={() => copyText('json', claudeJson)}>
                  {copiedId === 'json' ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedId === 'json' ? '복사됨' : 'JSON 복사'}</span>
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="ai-guide-box">
            <h4>`~/.codex/config.toml`에 아래 설정 추가</h4>
            <pre className="code-preview" style={{ minHeight: 90, maxHeight: 130, marginTop: 8 }}>
              {codexToml}
            </pre>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
              <button className="tb-btn" onClick={() => copyText('toml', codexToml)}>
                {copiedId === 'toml' ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedId === 'toml' ? '복사됨' : 'TOML 복사'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="ai-guide-box">
          <h4>제공되는 MCP 툴 (14종)</h4>
          <p style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, marginTop: 4 }}>
            dea_create_model · dea_inspect_model · dea_validate_model · dea_add_table · dea_drop_table ·
            dea_add_column · dea_modify_column · dea_drop_column · dea_add_index · dea_add_relation ·
            dea_drop_relation · dea_add_view · dea_auto_layout · dea_export_ddl
          </p>
        </div>

        <div className="modal-footer">
          <button className="tb-btn primary" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
};
