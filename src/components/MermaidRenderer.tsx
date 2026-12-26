import React, { useEffect, useId, useState } from 'react';
import mermaid from 'mermaid';
import { Check, Code2, Copy, Download } from 'lucide-react';

interface Props {
  code: string;
  dark?: boolean;
}

export const MermaidRenderer: React.FC<Props> = ({ code, dark = false }) => {
  const uid = useId().replace(/:/g, '');
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function renderDiagram() {
      if (!code.trim()) return;
      try {
        mermaid.initialize({
          startOnLoad: false,
          theme: dark ? 'dark' : 'neutral',
          securityLevel: 'loose',
          fontFamily: '"Noto Sans SC", sans-serif',
        });
        const renderId = `mmd-${uid}-${Date.now()}`;
        const { svg: out } = await mermaid.render(renderId, code.trim());
        if (!cancelled) {
          setSvg(out);
          setError('');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Mermaid 语法渲染失败');
        }
      }
    }
    renderDiagram();
    return () => {
      cancelled = true;
    };
  }, [code, dark, uid]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadSvg = () => {
    if (!svg) return;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `researchforge-diagram-${Date.now()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="rounded-xl border overflow-hidden my-4"
      style={{
        borderColor: 'var(--border-subtle)',
        background: 'var(--bg-surface)',
      }}
    >
      <div
        className="flex items-center justify-between px-4 py-2.5 border-b text-xs"
        style={{
          borderColor: 'var(--border-subtle)',
          background: 'var(--bg-subtle)',
          color: 'var(--text-secondary)',
        }}
      >
        <span className="font-medium">Mermaid 可视化导图预览</span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowCode((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:opacity-80 cursor-pointer"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}
          >
            <Code2 className="w-3.5 h-3.5" />
            {showCode ? '看图形' : '看源码'}
          </button>
          <button
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:opacity-80 cursor-pointer"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? '已复制' : '复制代码'}
          </button>
          {svg && (
            <button
              onClick={handleDownloadSvg}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium text-white cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              <Download className="w-3.5 h-3.5" />
              导出 SVG 配图
            </button>
          )}
        </div>
      </div>

      {showCode ? (
        <pre className="p-4 text-xs font-mono-code overflow-x-auto m-0">{code}</pre>
      ) : error ? (
        <div className="p-4 text-xs" style={{ color: 'var(--accent)' }}>
          <div className="font-medium mb-2">导图正在生成或语法需微调：{error}</div>
          <pre
            className="p-3 rounded-lg font-mono-code overflow-x-auto"
            style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
          >
            {code}
          </pre>
        </div>
      ) : svg ? (
        <div
          className="p-6 overflow-x-auto flex justify-center"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <div className="p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          正在渲染导图…
        </div>
      )}
    </div>
  );
};
