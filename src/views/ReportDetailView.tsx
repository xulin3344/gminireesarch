import React, { useEffect, useMemo, useState } from 'react';
import type {
  AssetType,
  AtomCard,
  DomainCategory,
  LifecycleStatus,
  ReportDetail,
} from '@shared/types';
import { api } from '@/lib/api';
import {
  ASSET_TYPES,
  ATOM_META,
  formatShortDate,
  LIFECYCLE_STATUSES,
  PLATFORM_META,
} from '@/lib/constants';
import { extractHeadings, MarkdownView } from '@/components/MarkdownView';
import { MermaidRenderer } from '@/components/MermaidRenderer';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  FileCode2,
  FolderOpen,
  GitBranch,
  Layers,
  List,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';

interface Props {
  reportId: string;
  domains: DomainCategory[];
  basket: AtomCard[];
  dark: boolean;
  onBack: () => void;
  onOpenReport: (id: string) => void;
  onToggleBasket: (atom: AtomCard) => void;
  onTransformReport: (reportId: string) => void;
  onChanged: () => void;
}

export const ReportDetailView: React.FC<Props> = ({
  reportId,
  domains,
  basket,
  dark,
  onBack,
  onOpenReport,
  onToggleBasket,
  onTransformReport,
  onChanged,
}) => {
  const [report, setReport] = useState<ReportDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [rightTab, setRightTab] = useState<'brief' | 'atoms' | 'outputs'>('atoms');
  const [redissecting, setRedissecting] = useState(false);
  const [error, setError] = useState('');
  const [expandedOutputId, setExpandedOutputId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const basketIds = new Set(basket.map((b) => b.id));

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const detail = await api.getReport(reportId);
      setReport(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载报告失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [reportId]);

  const headings = useMemo(() => extractHeadings(report?.content || ''), [report?.content]);

  const handleMetaUpdate = async (patch: Record<string, unknown>) => {
    if (!report) return;
    const updated = await api.updateReport(report.id, patch);
    setReport(updated);
    onChanged();
  };

  const handleRedissect = async () => {
    if (!report) return;
    setRedissecting(true);
    setError('');
    try {
      const res = await api.redissectReport(report.id);
      setReport(res.report);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI 重新解剖失败');
    } finally {
      setRedissecting(false);
    }
  };

  const handleDelete = async () => {
    if (!report) return;
    if (!window.confirm(`确认删除《${report.title}》？将同时删除对应的本地 Markdown 归档文件。`)) {
      return;
    }
    await api.deleteReport(report.id);
    onChanged();
    onBack();
  };

  const handleDeleteOutput = async (outputId: string) => {
    await api.deleteOutput(outputId);
    await load();
    onChanged();
  };

  const handleCopyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  if (loading) {
    return (
      <div className="py-24 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
        正在打开本地研报档案…
      </div>
    );
  }

  if (!report) {
    return (
      <div className="py-16 text-center space-y-3">
        <div className="text-sm" style={{ color: 'var(--accent)' }}>
          {error || '未找到该报告'}
        </div>
        <button
          onClick={onBack}
          className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          返回报告库
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium hover:opacity-75 cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <ArrowLeft className="w-4 h-4" />
          返回资产库
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleRedissect}
            disabled={redissecting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer hover:opacity-85 disabled:opacity-50"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${redissecting ? 'animate-spin' : ''}`} />
            {redissecting ? 'AI 解剖中…' : 'AI 重新解剖拆卡'}
          </button>

          <button
            onClick={() => onTransformReport(report.id)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium text-white cursor-pointer hover:opacity-95"
            style={{ background: 'var(--accent)' }}
          >
            <Wand2 className="w-3.5 h-3.5" />
            用插件转换此报告
          </button>

          <button
            onClick={handleDelete}
            className="p-1.5 rounded-xl border hover:opacity-80 cursor-pointer"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
            title="删除报告"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {error && (
        <div
          className="rounded-xl px-4 py-2.5 text-xs border"
          style={{
            background: 'var(--accent-soft)',
            borderColor: 'var(--accent)',
            color: 'var(--accent)',
          }}
        >
          {error}
        </div>
      )}

      {/* Main 3-column Studio Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Rail: Metadata & TOC */}
        <aside className="lg:col-span-3 space-y-4 lg:sticky lg:top-4">
          <div
            className="rounded-2xl border p-4 space-y-3"
            style={{
              background: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              三维归档属性
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>
                  赛道大类
                </label>
                <select
                  value={report.domain}
                  onChange={(e) => handleMetaUpdate({ domain: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border outline-none cursor-pointer"
                  style={{
                    background: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {domains.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>
                  知识形态
                </label>
                <select
                  value={report.assetType}
                  onChange={(e) =>
                    handleMetaUpdate({ assetType: e.target.value as AssetType })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border outline-none cursor-pointer"
                  style={{
                    background: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {ASSET_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block mb-1" style={{ color: 'var(--text-muted)' }}>
                  创作消耗状态
                </label>
                <select
                  value={report.status}
                  onChange={(e) =>
                    handleMetaUpdate({ status: e.target.value as LifecycleStatus })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border outline-none cursor-pointer"
                  style={{
                    background: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {LIFECYCLE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div
              className="pt-3 border-t text-[11px] font-mono-code space-y-2"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              <div
                className="flex items-center gap-1.5 truncate"
                title={report.absFilePath || report.filePath}
              >
                <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{report.filePath}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => api.openLocalFile({ relPath: report.filePath, target: 'file' })}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-sans cursor-pointer hover:border-[var(--accent)]"
                  style={{
                    background: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <ExternalLink className="w-3 h-3" /> 打开文件
                </button>
                <button
                  onClick={() => api.openLocalFile({ relPath: report.filePath, target: 'folder' })}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-sans cursor-pointer hover:border-[var(--accent)]"
                  style={{
                    background: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <FolderOpen className="w-3 h-3" /> 定位目录
                </button>
                <button
                  onClick={() =>
                    handleCopyText('report-path', report.absFilePath || report.filePath)
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-sans cursor-pointer hover:border-[var(--accent)]"
                  style={{
                    background: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {copiedId === 'report-path' ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  {copiedId === 'report-path' ? '已复制' : '复制路径'}
                </button>
              </div>
              <div>
                入库：{formatShortDate(report.createdAt)} · {report.wordCount.toLocaleString()} 字
              </div>
            </div>
          </div>

          {/* TOC */}
          {headings.length > 0 && (
            <div
              className="rounded-2xl border p-4"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div
                className="flex items-center gap-1.5 text-xs font-semibold mb-2.5"
                style={{ color: 'var(--text-muted)' }}
              >
                <List className="w-3.5 h-3.5" />
                报告目录
              </div>
              <nav className="space-y-1.5 max-h-[300px] overflow-y-auto">
                {headings.map((h) => (
                  <a
                    key={h.id}
                    href={`#${h.id}`}
                    className="block text-xs hover:text-[var(--accent)] truncate"
                    style={{
                      paddingLeft: `${(h.level - 1) * 10}px`,
                      color: h.level === 1 ? 'var(--text-primary)' : 'var(--text-secondary)',
                      fontWeight: h.level <= 2 ? 500 : 400,
                    }}
                  >
                    {h.text}
                  </a>
                ))}
              </nav>
            </div>
          )}

          {/* Related Reports */}
          {report.relatedReports.length > 0 && (
            <div
              className="rounded-2xl border p-4"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div
                className="flex items-center gap-1.5 text-xs font-semibold mb-2.5"
                style={{ color: 'var(--text-muted)' }}
              >
                <GitBranch className="w-3.5 h-3.5" />
                关联历史报告
              </div>
              <div className="space-y-2">
                {report.relatedReports.map((rel) => (
                  <button
                    key={rel.id}
                    onClick={() => onOpenReport(rel.id)}
                    className="w-full text-left p-2 rounded-lg hover:opacity-85 cursor-pointer"
                    style={{ background: 'var(--bg-subtle)' }}
                  >
                    <div className="text-xs font-medium line-clamp-2">{rel.title}</div>
                    <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                      {rel.domain}
                      {rel.sharedTags.length > 0 && ` · 共现: ${rel.sharedTags.join('、')}`}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Center: Clean Editorial Reading Surface */}
        <section
          className="lg:col-span-5 rounded-2xl border p-6 md:p-8"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="flex flex-wrap gap-1.5 mb-4">
            {report.tags.map((t) => (
              <span
                key={t}
                className="px-2 py-0.5 rounded-md text-xs"
                style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
              >
                #{t}
              </span>
            ))}
          </div>
          <MarkdownView content={report.content} />
        </section>

        {/* Right Drawer: Brief / Atomic Cards / Derived Lineage */}
        <aside
          className="lg:col-span-4 rounded-2xl border overflow-hidden lg:sticky lg:top-4"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div
            className="grid grid-cols-3 border-b text-xs font-medium"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-subtle)' }}
          >
            <button
              onClick={() => setRightTab('atoms')}
              className="py-3 text-center cursor-pointer border-b-2 transition"
              style={{
                borderBottomColor: rightTab === 'atoms' ? 'var(--accent)' : 'transparent',
                color: rightTab === 'atoms' ? 'var(--accent)' : 'var(--text-secondary)',
                background: rightTab === 'atoms' ? 'var(--bg-surface)' : 'transparent',
              }}
            >
              原子素材 ({report.atoms.length})
            </button>
            <button
              onClick={() => setRightTab('brief')}
              className="py-3 text-center cursor-pointer border-b-2 transition"
              style={{
                borderBottomColor: rightTab === 'brief' ? 'var(--accent)' : 'transparent',
                color: rightTab === 'brief' ? 'var(--accent)' : 'var(--text-secondary)',
                background: rightTab === 'brief' ? 'var(--bg-surface)' : 'transparent',
              }}
            >
              30 秒速览
            </button>
            <button
              onClick={() => setRightTab('outputs')}
              className="py-3 text-center cursor-pointer border-b-2 transition"
              style={{
                borderBottomColor: rightTab === 'outputs' ? 'var(--accent)' : 'transparent',
                color: rightTab === 'outputs' ? 'var(--accent)' : 'var(--text-secondary)',
                background: rightTab === 'outputs' ? 'var(--bg-surface)' : 'transparent',
              }}
            >
              衍生血缘 ({report.outputs.length})
            </button>
          </div>

          <div className="p-4 max-h-[76vh] overflow-y-auto space-y-3">
            {rightTab === 'brief' && (
              <div className="space-y-4">
                <div
                  className="rounded-xl p-4 border-l-3"
                  style={{
                    background: 'var(--accent-soft)',
                    borderLeft: '3px solid var(--accent)',
                  }}
                >
                  <div className="text-[11px] font-semibold mb-1" style={{ color: 'var(--accent)' }}>
                    一句话核心结论
                  </div>
                  <p className="text-sm leading-relaxed font-medium">{report.oneLiner}</p>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                    高价值速览亮点
                  </div>
                  {report.highlights.map((h, i) => (
                    <div
                      key={i}
                      className="rounded-xl border p-3 text-xs leading-relaxed flex gap-2.5"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-canvas)',
                      }}
                    >
                      <span
                        className="font-mono-code font-bold shrink-0"
                        style={{ color: 'var(--accent)' }}
                      >
                        0{i + 1}
                      </span>
                      <span>{h}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {rightTab === 'atoms' &&
              (report.atoms.length === 0 ? (
                <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  暂无原子素材卡，点击上方“AI 重新解剖拆卡”即可自动提取。
                </div>
              ) : (
                report.atoms.map((atom) => {
                  const meta = ATOM_META[atom.type];
                  const inBasket = basketIds.has(atom.id);
                  return (
                    <div
                      key={atom.id}
                      className="rounded-xl border p-3.5 space-y-2"
                      style={{
                        borderColor: inBasket ? 'var(--accent)' : 'var(--border-subtle)',
                        background: 'var(--bg-canvas)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                          style={{ color: meta.color, background: meta.bg }}
                        >
                          {meta.label}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleCopyText(atom.id, `${atom.title}\n${atom.content}`)}
                            className="p-1 rounded hover:opacity-75 cursor-pointer"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {copiedId === atom.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            onClick={() => onToggleBasket(atom)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer"
                            style={{
                              background: inBasket ? 'var(--accent)' : 'var(--bg-surface)',
                              color: inBasket ? '#ffffff' : 'var(--text-primary)',
                              border: inBasket ? 'none' : '1px solid var(--border-subtle)',
                            }}
                          >
                            {inBasket ? (
                              <>
                                <Layers className="w-3 h-3" /> 已选
                              </>
                            ) : (
                              <>
                                <Plus className="w-3 h-3" /> 创作篮
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                      <div className="text-sm font-semibold leading-snug">{atom.title}</div>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        {atom.content}
                      </p>
                      {atom.sourceQuote && (
                        <div
                          className="text-[11px] italic pl-2.5 border-l-2"
                          style={{
                            borderLeftColor: meta.color,
                            color: 'var(--text-muted)',
                          }}
                        >
                          原文依据：“{atom.sourceQuote}”
                        </div>
                      )}
                    </div>
                  );
                })
              ))}

            {rightTab === 'outputs' &&
              (report.outputs.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <Sparkles className="w-7 h-7 mx-auto opacity-30" />
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    这篇报告还是“未开采富矿”，还没有衍生作品。
                  </div>
                  <button
                    onClick={() => onTransformReport(report.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer"
                    style={{ background: 'var(--accent)' }}
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    立即生成第一篇自媒体内容
                  </button>
                </div>
              ) : (
                report.outputs.map((out) => {
                  const pm = PLATFORM_META[out.platform] || PLATFORM_META.custom;
                  const expanded = expandedOutputId === out.id;
                  const mermaidMatch = out.content.match(/```mermaid\s*([\s\S]*?)```/i);
                  return (
                    <div
                      key={out.id}
                      className="rounded-xl border overflow-hidden"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-canvas)',
                      }}
                    >
                      <div className="p-3.5">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span
                            className="px-2 py-0.5 rounded-md text-[11px] font-medium"
                            style={{ color: pm.color, background: pm.bg }}
                          >
                            {out.pluginName}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleCopyText(out.id, out.content)}
                              className="p-1 rounded hover:opacity-75 cursor-pointer"
                              style={{ color: 'var(--text-muted)' }}
                              title="复制全文"
                            >
                              {copiedId === out.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              onClick={() => handleDeleteOutput(out.id)}
                              className="p-1 rounded hover:opacity-75 cursor-pointer"
                              style={{ color: 'var(--text-muted)' }}
                              title="删除衍生稿"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <button
                          onClick={() => setExpandedOutputId(expanded ? null : out.id)}
                          className="w-full text-left cursor-pointer"
                        >
                          <div className="text-sm font-semibold leading-snug">{out.title}</div>
                          <div
                            className="text-[11px] mt-1 font-mono-code"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {formatShortDate(out.createdAt)} · 点击{expanded ? '收起' : '展开'}正文
                          </div>
                        </button>
                      </div>

                      {expanded && (
                        <div
                          className="p-3.5 border-t text-xs"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            background: 'var(--bg-surface)',
                          }}
                        >
                          {mermaidMatch && (
                            <MermaidRenderer code={mermaidMatch[1]} dark={dark} />
                          )}
                          <MarkdownView content={out.content} />
                        </div>
                      )}
                    </div>
                  );
                })
              ))}
          </div>
        </aside>
      </div>
    </div>
  );
};
