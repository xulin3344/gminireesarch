import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AtomCard,
  ReportSummary,
  TransformerPlugin,
} from '@shared/types';
import { api } from '@/lib/api';
import { PLATFORM_META } from '@/lib/constants';
import { MarkdownView } from '@/components/MarkdownView';
import { MermaidRenderer } from '@/components/MermaidRenderer';
import { PluginEditorModal } from '@/components/PluginEditorModal';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  Edit3,
  Layers,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Square,
  Wand2,
} from 'lucide-react';

interface Props {
  initialReportId?: string | null;
  initialMode?: 'report' | 'basket';
  basket: AtomCard[];
  dark: boolean;
  llmConfigured: boolean;
  refreshKey: number;
  onGoSettings: () => void;
  onSavedOutput: () => void;
  onOpenBasket: () => void;
}

export const TransformStudioView: React.FC<Props> = ({
  initialReportId,
  initialMode,
  basket,
  dark,
  llmConfigured,
  refreshKey,
  onGoSettings,
  onSavedOutput,
  onOpenBasket,
}) => {
  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [plugins, setPlugins] = useState<TransformerPlugin[]>([]);
  const [sourceMode, setSourceMode] = useState<'report' | 'basket'>(
    initialMode || (basket.length > 0 && !initialReportId ? 'basket' : 'report')
  );
  const [selectedReportIds, setSelectedReportIds] = useState<string[]>(
    initialReportId ? [initialReportId] : []
  );
  const [selectedPluginId, setSelectedPluginId] = useState<string>('');
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [customInstruction, setCustomInstruction] = useState('');

  const [streaming, setStreaming] = useState(false);
  const [outputText, setOutputText] = useState('');
  const [outputTitle, setOutputTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState('');
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [threadView, setThreadView] = useState(true);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPlugin, setEditingPlugin] = useState<TransformerPlugin | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const loadData = async () => {
    const [rRes, pRes] = await Promise.all([api.listReports(), api.listPlugins()]);
    setReports(rRes.reports);
    const enabled = pRes.plugins.filter((p) => p.enabled);
    setPlugins(enabled);

    if (!selectedPluginId && enabled.length > 0) {
      setSelectedPluginId(enabled[0].id);
    }
    if (selectedReportIds.length === 0 && !initialReportId && rRes.reports.length > 0) {
      setSelectedReportIds([rRes.reports[0].id]);
    }
  };

  useEffect(() => {
    loadData();
  }, [refreshKey]);

  useEffect(() => {
    if (initialReportId) {
      setSourceMode('report');
      setSelectedReportIds([initialReportId]);
    } else if (initialMode === 'basket') {
      setSourceMode('basket');
    }
  }, [initialReportId, initialMode]);

  const activePlugin = useMemo(
    () => plugins.find((p) => p.id === selectedPluginId) || plugins[0] || null,
    [plugins, selectedPluginId]
  );

  useEffect(() => {
    if (!activePlugin) return;
    const defaults: Record<string, string> = {};
    for (const p of activePlugin.params) {
      defaults[p.key] = p.defaultValue;
    }
    setParamValues(defaults);
  }, [activePlugin?.id]);

  const toggleReportSelect = (id: string) => {
    setSelectedReportIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleGenerate = async () => {
    if (!activePlugin) return;
    setError('');
    setSavedToast('');
    setOutputText('');

    const reportIds = sourceMode === 'report' ? selectedReportIds : [];
    const atomIds = sourceMode === 'basket' ? basket.map((b) => b.id) : [];

    if (reportIds.length === 0 && atomIds.length === 0) {
      setError(
        sourceMode === 'report'
          ? '请先选择至少一篇研究报告'
          : '创作篮为空，请先去「原子素材墙」勾选素材'
      );
      return;
    }

    const baseName =
      sourceMode === 'report'
        ? reports.find((r) => r.id === reportIds[0])?.title || '深度研究'
        : `跨报告合集 (${atomIds.length}条素材)`;
    setOutputTitle(`${activePlugin.shortName}｜${baseName.slice(0, 32)}`);

    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    let finished = false;
    try {
      await api.streamTransform(
        {
          pluginId: activePlugin.id,
          reportIds,
          atomIds,
          params: paramValues,
          customInstruction,
        },
        {
          onChunk: (chunk) => {
            setOutputText((prev) => prev + chunk);
          },
          onDone: () => {
            if (!finished) {
              finished = true;
              setStreaming(false);
            }
          },
          onError: (msg) => {
            setError(msg);
            setStreaming(false);
          },
        },
        controller.signal
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : '生成中断');
      }
      setStreaming(false);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setStreaming(false);
  };

  const handleSaveOutput = async () => {
    if (!activePlugin || !outputText.trim()) return;
    setSaving(true);
    setError('');
    try {
      const reportIds =
        sourceMode === 'report'
          ? selectedReportIds
          : Array.from(new Set(basket.map((b) => b.reportId)));
      const atomIds = sourceMode === 'basket' ? basket.map((b) => b.id) : [];

      await api.saveOutput({
        reportIds,
        atomIds,
        pluginId: activePlugin.id,
        pluginName: activePlugin.name,
        platform: activePlugin.platform,
        title: outputTitle.trim() || `${activePlugin.shortName} 衍生稿`,
        content: outputText,
        outputType: activePlugin.outputType,
        params: paramValues,
      });

      setSavedToast('已存入 vault/outputs/ 并自动关联原报告血缘与平台发布角标！');
      onSavedOutput();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleDownloadMd = () => {
    if (!outputText.trim()) return;
    const blob = new Blob([outputText], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(outputTitle || 'output').replace(/[\\/:*?"<>|]/g, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSavePlugin = async (plugin: TransformerPlugin, isNew: boolean) => {
    if (isNew) {
      const created = await api.createPlugin(plugin);
      setSelectedPluginId(created.id);
    } else {
      await api.updatePlugin(plugin.id, plugin);
    }
    await loadData();
    onSavedOutput();
  };

  // Parse mermaid block or thread segments
  const mermaidMatch = useMemo(
    () => outputText.match(/```mermaid\s*([\s\S]*?)```/i),
    [outputText]
  );

  const threadTweets = useMemo(() => {
    if (activePlugin?.outputType !== 'thread' || !outputText.trim()) return [];
    return outputText
      .split(/\n\s*---+\s*\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  }, [activePlugin?.outputType, outputText]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl md:text-3xl font-semibold tracking-tight">
            插件化内容锻造台
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            一份深度研究母本，通过独立可插拔的 <span className="font-mono-code">vault/plugins/</span> 模组，一键锻造为多平台高质量成品（强制去 AI 味与原文溯源）。
          </p>
        </div>

        <button
          onClick={() => {
            setEditingPlugin(null);
            setEditorOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium cursor-pointer hover:opacity-85"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <Plus className="w-3.5 h-3.5" />
          新建自定义转换插件
        </button>
      </div>

      {!llmConfigured && (
        <div
          className="rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
          style={{
            background: 'var(--amber-soft)',
            borderColor: 'var(--amber)',
            color: 'var(--amber)',
          }}
        >
          <span>
            提示：当前尚未填写大模型 API Key。填入你现有的任意大模型 Key（如 DeepSeek / OpenAI 兼容 / 硅基流动等）即可启动流式内容锻造。
          </span>
          <button
            onClick={onGoSettings}
            className="px-3 py-1.5 rounded-lg text-white font-medium cursor-pointer"
            style={{ background: 'var(--amber)' }}
          >
            去填写 API Key
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Config Column */}
        <div className="lg:col-span-5 space-y-4">
          {/* Step 1: Source Selector */}
          <div
            className="rounded-2xl border p-4 space-y-3"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                1. 选择原料来源
              </span>
              <div
                className="inline-flex rounded-lg p-0.5 text-xs"
                style={{ background: 'var(--bg-subtle)' }}
              >
                <button
                  onClick={() => setSourceMode('report')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium cursor-pointer"
                  style={{
                    background: sourceMode === 'report' ? 'var(--bg-surface)' : 'transparent',
                    color: sourceMode === 'report' ? 'var(--text-primary)' : 'var(--text-muted)',
                  }}
                >
                  <BookOpen className="w-3 h-3" />
                  整篇报告
                </button>
                <button
                  onClick={() => setSourceMode('basket')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium cursor-pointer"
                  style={{
                    background: sourceMode === 'basket' ? 'var(--bg-surface)' : 'transparent',
                    color: sourceMode === 'basket' ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  <Layers className="w-3 h-3" />
                  创作篮 ({basket.length})
                </button>
              </div>
            </div>

            {sourceMode === 'report' ? (
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                {reports.map((r) => {
                  const checked = selectedReportIds.includes(r.id);
                  return (
                    <label
                      key={r.id}
                      className="flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer text-xs transition"
                      style={{
                        background: checked ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                        borderColor: checked ? 'var(--accent)' : 'var(--border-subtle)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleReportSelect(r.id)}
                        className="mt-0.5 accent-[var(--accent)]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold line-clamp-1">{r.title}</div>
                        <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {r.domain} · {r.atomCount} 张原子卡 · {r.wordCount} 字
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            ) : (
              <div
                className="rounded-xl border p-3.5 text-xs space-y-2"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              >
                {basket.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)' }}>
                    当前创作篮为空。去「原子素材墙」勾选跨报告的数据/案例/金句卡，就能在这里一键拼装合成深度合集。
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        已载入 {basket.length} 张精选原子素材（跨{' '}
                        {new Set(basket.map((b) => b.reportId)).size} 篇报告）
                      </span>
                      <button
                        onClick={onOpenBasket}
                        className="underline cursor-pointer"
                        style={{ color: 'var(--accent)' }}
                      >
                        管理篮内素材
                      </button>
                    </div>
                    <ul className="space-y-1" style={{ color: 'var(--text-secondary)' }}>
                      {basket.slice(0, 5).map((b) => (
                        <li key={b.id} className="truncate">
                          • {b.title}
                        </li>
                      ))}
                      {basket.length > 5 && (
                        <li style={{ color: 'var(--text-muted)' }}>
                          … 还有 {basket.length - 5} 张素材
                        </li>
                      )}
                    </ul>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Step 2: Plugin Selector */}
          <div
            className="rounded-2xl border p-4 space-y-3"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              2. 选择转换插件模组（可热插拔扩展）
            </div>
            <div className="grid grid-cols-2 gap-2">
              {plugins.map((p) => {
                const selected = activePlugin?.id === p.id;
                const pm = PLATFORM_META[p.platform] || PLATFORM_META.custom;
                return (
                  <div
                    key={p.id}
                    onClick={() => setSelectedPluginId(p.id)}
                    className="group relative rounded-xl border p-3 cursor-pointer transition"
                    style={{
                      background: selected ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                      borderColor: selected ? 'var(--accent)' : 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span
                        className="text-[10px] font-semibold px-1.5 py-0.5 rounded"
                        style={{ color: pm.color, background: pm.bg }}
                      >
                        {pm.short}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingPlugin(p);
                          setEditorOpen(true);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-black/5 cursor-pointer"
                        title="微调或查看插件提示词"
                      >
                        <Edit3 className="w-3 h-3" style={{ color: 'var(--text-muted)' }} />
                      </button>
                    </div>
                    <div className="text-xs font-bold leading-snug">{p.shortName}</div>
                    <div
                      className="text-[11px] line-clamp-2 mt-0.5 leading-snug"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {p.description}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step 3: Plugin Parameters */}
          {activePlugin && (
            <div
              className="rounded-2xl border p-4 space-y-3"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                3. 参数微调 — {activePlugin.name}
              </div>

              {activePlugin.params.map((def) => (
                <div key={def.key} className="space-y-1">
                  <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {def.label}
                  </label>
                  {def.type === 'select' ? (
                    <select
                      value={paramValues[def.key] ?? def.defaultValue}
                      onChange={(e) =>
                        setParamValues((prev) => ({ ...prev, [def.key]: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border text-xs outline-none cursor-pointer"
                      style={{
                        background: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {(def.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      value={paramValues[def.key] ?? def.defaultValue}
                      onChange={(e) =>
                        setParamValues((prev) => ({ ...prev, [def.key]: e.target.value }))
                      }
                      placeholder={def.placeholder}
                      className="w-full px-3 py-2 rounded-xl border text-xs outline-none"
                      style={{
                        background: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  )}
                </div>
              ))}

              <div className="space-y-1">
                <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  临时补充指令（可选）
                </label>
                <input
                  value={customInstruction}
                  onChange={(e) => setCustomInstruction(e.target.value)}
                  placeholder="例如：开头用对比案例引入，结尾增加一条关于 AI 效率工具的钩子"
                  className="w-full px-3 py-2 rounded-xl border text-xs outline-none"
                  style={{
                    background: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div className="pt-1 flex gap-2">
                {streaming ? (
                  <button
                    onClick={handleStop}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-medium text-white cursor-pointer"
                    style={{ background: '#4B5563' }}
                  >
                    <Square className="w-4 h-4 fill-current" />
                    停止流式生成
                  </button>
                ) : (
                  <button
                    onClick={handleGenerate}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold text-white cursor-pointer hover:opacity-95"
                    style={{ background: 'var(--accent)' }}
                  >
                    <Wand2 className="w-4 h-4" />
                    开始锻造内容
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Output Canvas */}
        <div
          className="lg:col-span-7 rounded-2xl border overflow-hidden flex flex-col min-h-[620px]"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          {/* Output Toolbar */}
          <div
            className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-subtle)' }}
          >
            <input
              value={outputTitle}
              onChange={(e) => setOutputTitle(e.target.value)}
              placeholder="成品标题（生成后可修改再存入血缘库）"
              className="flex-1 min-w-[200px] bg-transparent text-sm font-semibold outline-none"
            />

            <div className="flex items-center gap-1.5">
              {activePlugin?.outputType === 'thread' && threadTweets.length > 1 && (
                <button
                  onClick={() => setThreadView((v) => !v)}
                  className="px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer"
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                >
                  {threadView ? '切回全文' : '逐条推文卡'}
                </button>
              )}

              <button
                disabled={!outputText.trim()}
                onClick={() => handleCopy('all', outputText)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer disabled:opacity-40"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                {copiedKey === 'all' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                复制全文
              </button>

              <button
                disabled={!outputText.trim()}
                onClick={handleDownloadMd}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer disabled:opacity-40"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <Download className="w-3.5 h-3.5" />
                导出 .md
              </button>

              <button
                disabled={!outputText.trim() || streaming || saving}
                onClick={handleSaveOutput}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium text-white cursor-pointer disabled:opacity-40"
                style={{ background: 'var(--pine)' }}
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? '存档中…' : '存入血缘库'}
              </button>
            </div>
          </div>

          {/* Alerts */}
          {error && (
            <div
              className="mx-5 mt-4 p-3 rounded-xl text-xs border"
              style={{
                background: 'var(--accent-soft)',
                borderColor: 'var(--accent)',
                color: 'var(--accent)',
              }}
            >
              {error}
            </div>
          )}

          {savedToast && (
            <div
              className="mx-5 mt-4 p-3 rounded-xl text-xs border"
              style={{
                background: 'var(--pine-soft)',
                borderColor: 'var(--pine)',
                color: 'var(--pine)',
              }}
            >
              {savedToast}
            </div>
          )}

          {/* Body */}
          <div className="flex-1 p-6 overflow-y-auto">
            {!outputText && !streaming ? (
              <div className="h-full min-h-[460px] flex flex-col items-center justify-center text-center space-y-3">
                <Sparkles className="w-10 h-10 opacity-25" style={{ color: 'var(--accent)' }} />
                <div className="text-sm font-medium">选择左侧原料与转换插件，点击「开始锻造内容」</div>
                <p className="text-xs max-w-md leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  支持整篇研究报告转换，也支持把「创作篮」里跨多篇报告挑选的硬核数据与真实案例拼装成爆款合集。
                </p>
              </div>
            ) : (
              <div>
                {streaming && (
                  <div
                    className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs mb-4"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    正在基于原报告事实流式锻造中…
                  </div>
                )}

                {/* Live Mermaid renderer when mermaid plugin or mermaid fence detected */}
                {mermaidMatch && !streaming && (
                  <MermaidRenderer code={mermaidMatch[1]} dark={dark} />
                )}

                {/* X Thread per-tweet cards */}
                {activePlugin?.outputType === 'thread' && threadView && threadTweets.length > 1 ? (
                  <div className="space-y-3">
                    {threadTweets.map((tweet, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border p-4 space-y-2"
                        style={{
                          background: 'var(--bg-canvas)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono-code font-semibold" style={{ color: 'var(--accent)' }}>
                            Tweet {idx + 1} / {threadTweets.length} · {tweet.length} 字符
                          </span>
                          <button
                            onClick={() => handleCopy(`tw-${idx}`, tweet)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] cursor-pointer"
                            style={{
                              background: 'var(--bg-surface)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            {copiedKey === `tw-${idx}` ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            {copiedKey === `tw-${idx}` ? '已复制' : '复制本条'}
                          </button>
                        </div>
                        <div className="text-sm leading-relaxed whitespace-pre-wrap">{tweet}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <MarkdownView content={outputText} />
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <PluginEditorModal
        open={editorOpen}
        initial={editingPlugin}
        onClose={() => setEditorOpen(false)}
        onSave={handleSavePlugin}
      />
    </div>
  );
};
