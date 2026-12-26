import React, { useEffect, useState } from 'react';
import type { DomainCategory, PlatformKey, ReportSummary } from '@shared/types';
import { api } from '@/lib/api';
import {
  ASSET_TYPES,
  formatShortDate,
  LIFECYCLE_STATUSES,
  PLATFORM_META,
  STATUS_STYLE,
} from '@/lib/constants';
import {
  BookOpen,
  FilePlus2,
  Filter,
  Layers,
  Search,
  Sparkles,
  Wand2,
} from 'lucide-react';

interface Props {
  domains: DomainCategory[];
  refreshKey: number;
  onOpenReport: (id: string) => void;
  onTransformReport: (reportId: string) => void;
  onOpenIngest: () => void;
}

const MAJOR_PLATFORMS: PlatformKey[] = ['wechat', 'douyin', 'youtube', 'x', 'sop', 'mindmap'];

export const VaultGalleryView: React.FC<Props> = ({
  domains,
  refreshKey,
  onOpenReport,
  onTransformReport,
  onOpenIngest,
}) => {
  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [domain, setDomain] = useState('ALL');
  const [assetType, setAssetType] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [unpubPlatform, setUnpubPlatform] = useState('ALL');

  const domainColorMap = new Map(domains.map((d) => [d.name, d.color]));

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.listReports({ q, domain, assetType, status, unpubPlatform });
        if (active) setReports(res.reports);
      } finally {
        if (active) setLoading(false);
      }
    }, 140);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, domain, assetType, status, unpubPlatform, refreshKey]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl md:text-3xl font-semibold tracking-tight">
            研究报告资产库
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            受控三维归档（赛道大类 × 知识形态 × 创作状态），每一份 Deep Research 报告都清晰可寻、永不吃灰。
          </p>
        </div>
        <button
          onClick={onOpenIngest}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-white cursor-pointer hover:opacity-95"
          style={{ background: 'var(--accent)' }}
        >
          <FilePlus2 className="w-4 h-4" />
          导入 Gemini 研报
        </button>
      </div>

      {/* Filter Deck */}
      <div
        className="rounded-2xl border p-4 space-y-3.5"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="全文检索标题、摘要、标签或报告正文（支持中文秒搜）…"
              className="w-full pl-10 pr-4 py-2 rounded-xl border text-sm outline-none focus:ring-2"
              style={{
                background: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Filter className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
            <select
              value={assetType}
              onChange={(e) => setAssetType(e.target.value)}
              className="px-3 py-2 rounded-xl border text-xs font-medium outline-none cursor-pointer"
              style={{
                background: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="ALL">全部形态</option>
              {ASSET_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="px-3 py-2 rounded-xl border text-xs font-medium outline-none cursor-pointer"
              style={{
                background: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="ALL">全部创作状态</option>
              {LIFECYCLE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={unpubPlatform}
              onChange={(e) => setUnpubPlatform(e.target.value)}
              className="px-3 py-2 rounded-xl border text-xs font-medium outline-none cursor-pointer"
              style={{
                background: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="ALL">筛选未转化平台</option>
              <option value="wechat">尚未出：公众号/头条</option>
              <option value="douyin">尚未出：抖音口播</option>
              <option value="youtube">尚未出：YouTube</option>
              <option value="x">尚未出：X Thread</option>
              <option value="sop">尚未出：实操 SOP</option>
            </select>
          </div>
        </div>

        {/* Controlled Domain Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setDomain('ALL')}
            className="px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer"
            style={{
              background: domain === 'ALL' ? 'var(--text-primary)' : 'var(--bg-subtle)',
              color: domain === 'ALL' ? 'var(--bg-surface)' : 'var(--text-secondary)',
            }}
          >
            全部赛道
          </button>
          {domains.map((d) => {
            const active = domain === d.name;
            return (
              <button
                key={d.id}
                onClick={() => setDomain(active ? 'ALL' : d.name)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer"
                style={{
                  background: active ? d.color : 'var(--bg-subtle)',
                  color: active ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ background: active ? '#ffffff' : d.color }}
                />
                {d.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-64 rounded-2xl border animate-pulse"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            />
          ))}
        </div>
      ) : reports.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed p-14 text-center"
          style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }}
        >
          <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-35" />
          <div className="text-base font-medium mb-1">暂无匹配的研究报告</div>
          <p className="text-sm mb-5" style={{ color: 'var(--text-muted)' }}>
            可以把 Google Docs 导出的 `.docx` / `.md` / `.pdf` 直接拖进来，10 秒自动解剖分类。
          </p>
          <button
            onClick={onOpenIngest}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-white cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            <FilePlus2 className="w-4 h-4" />
            立即导入第一篇研报
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {reports.map((r) => {
            const domainColor = domainColorMap.get(r.domain) || '#6B7280';
            const stStyle = STATUS_STYLE[r.status] || STATUS_STYLE['待挖掘'];

            return (
              <article
                key={r.id}
                onClick={() => onOpenReport(r.id)}
                className="group relative flex flex-col rounded-2xl border p-5 transition-all hover:-translate-y-0.5 cursor-pointer"
                style={{
                  background: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                {/* Top Domain Accent Strip */}
                <div
                  className="absolute top-0 left-5 right-5 h-[3px] rounded-b-full opacity-80"
                  style={{ background: domainColor }}
                />

                {/* Top Meta Row */}
                <div className="flex items-center justify-between gap-2 text-xs mb-3 pt-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ background: domainColor }}
                    />
                    <span className="font-medium truncate" style={{ color: 'var(--text-secondary)' }}>
                      {r.domain}
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>·</span>
                    <span style={{ color: 'var(--text-muted)' }}>{r.assetType}</span>
                  </div>
                  <span
                    className="shrink-0 px-2 py-0.5 rounded-full text-[11px] font-medium"
                    style={{ color: stStyle.color, background: stStyle.bg }}
                  >
                    {r.status}
                  </span>
                </div>

                {/* Title */}
                <h2 className="text-[16px] font-bold leading-snug mb-2 group-hover:text-[var(--accent)] transition-colors line-clamp-2">
                  {r.title}
                </h2>

                {/* 30-sec One-liner */}
                <p
                  className="text-[13px] leading-relaxed mb-4 line-clamp-3 flex-1"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {r.oneLiner}
                </p>

                {/* Tags */}
                {r.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {r.tags.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-md text-[11px]"
                        style={{
                          background: 'var(--bg-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Platform coverage indicators */}
                <div
                  className="flex items-center justify-between pt-3 border-t text-xs"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-1">
                    {MAJOR_PLATFORMS.map((pk) => {
                      const done = r.publishedPlatforms.includes(pk);
                      const pm = PLATFORM_META[pk];
                      return (
                        <span
                          key={pk}
                          title={done ? `已生成：${pm.label}` : `未生成：${pm.label}`}
                          className="px-1.5 py-0.5 rounded text-[10px] font-medium transition"
                          style={{
                            background: done ? pm.bg : 'transparent',
                            color: done ? pm.color : 'var(--text-muted)',
                            border: done
                              ? `1px solid ${pm.color}40`
                              : '1px dashed var(--border-subtle)',
                            opacity: done ? 1 : 0.55,
                          }}
                        >
                          {pm.short}
                        </span>
                      );
                    })}
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onTransformReport(r.id);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer hover:opacity-85"
                    style={{
                      background: 'var(--accent-soft)',
                      color: 'var(--accent)',
                    }}
                  >
                    <Wand2 className="w-3 h-3" />
                    转换
                  </button>
                </div>

                {/* Footer counts */}
                <div
                  className="flex items-center justify-between mt-2.5 text-[11px] font-mono-code"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="w-3 h-3" />
                      {r.atomCount} 原子卡
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      {r.outputCount} 衍生
                    </span>
                    <span>{r.wordCount.toLocaleString()} 字</span>
                  </div>
                  <span>{formatShortDate(r.createdAt)}</span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
