import React, { useEffect, useState } from 'react';
import type { AtomCard, AtomType, DomainCategory } from '@shared/types';
import { api } from '@/lib/api';
import { ATOM_META } from '@/lib/constants';
import {
  BookOpen,
  Check,
  Copy,
  Layers,
  Plus,
  Search,
  Star,
} from 'lucide-react';

interface Props {
  domains: DomainCategory[];
  basket: AtomCard[];
  refreshKey: number;
  onToggleBasket: (atom: AtomCard) => void;
  onOpenReport: (reportId: string) => void;
}

const ATOM_TYPES: Array<{ key: 'ALL' | AtomType; label: string }> = [
  { key: 'ALL', label: '全部素材' },
  { key: 'data', label: '硬核数据' },
  { key: 'case', label: '真实案例' },
  { key: 'hook', label: '反常识/金句' },
  { key: 'framework', label: '方法论/模型' },
];

export const AtomWallView: React.FC<Props> = ({
  domains,
  basket,
  refreshKey,
  onToggleBasket,
  onOpenReport,
}) => {
  const [atoms, setAtoms] = useState<AtomCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [type, setType] = useState<'ALL' | AtomType>('ALL');
  const [domain, setDomain] = useState('ALL');
  const [starredOnly, setStarredOnly] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const basketIds = new Set(basket.map((b) => b.id));

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.listAtoms({ q, type, domain, starredOnly });
        if (active) setAtoms(res.atoms);
      } finally {
        if (active) setLoading(false);
      }
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, type, domain, starredOnly, refreshKey]);

  const handleStar = async (atom: AtomCard) => {
    const updated = await api.toggleAtomStar(atom.id);
    setAtoms((prev) => prev.map((a) => (a.id === atom.id ? updated : a)));
  };

  const handleCopy = async (atom: AtomCard) => {
    await navigator.clipboard.writeText(
      `【${atom.title}】\n${atom.content}\n—— 来源：《${atom.reportTitle || atom.reportId}》`
    );
    setCopiedId(atom.id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-2xl md:text-3xl font-semibold tracking-tight">
          跨报告「原子素材墙」
        </h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
          跳出单篇万字报告！直接按数据、案例、金句、方法论跨全库搜素材，像逛超市一样勾选进「创作篮」，拼装出爆款合集。
        </p>
      </div>

      {/* Controls */}
      <div
        className="rounded-2xl border p-4 space-y-3"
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
              placeholder="搜具体数据、公司名、案例、观点关键词…"
              className="w-full pl-10 pr-4 py-2 rounded-xl border text-sm outline-none"
              style={{
                background: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <select
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            className="px-3 py-2 rounded-xl border text-xs font-medium outline-none cursor-pointer"
            style={{
              background: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <option value="ALL">全部赛道</option>
            {domains.map((d) => (
              <option key={d.id} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>

          <button
            onClick={() => setStarredOnly((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer"
            style={{
              background: starredOnly ? 'var(--amber-soft)' : 'var(--bg-canvas)',
              borderColor: starredOnly ? 'var(--amber)' : 'var(--border-subtle)',
              color: starredOnly ? 'var(--amber)' : 'var(--text-secondary)',
            }}
          >
            <Star className="w-3.5 h-3.5" fill={starredOnly ? 'currentColor' : 'none'} />
            仅看精选
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ATOM_TYPES.map((item) => {
            const active = type === item.key;
            const meta = item.key === 'ALL' ? null : ATOM_META[item.key];
            return (
              <button
                key={item.key}
                onClick={() => setType(item.key)}
                className="px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer"
                style={{
                  background: active
                    ? meta
                      ? meta.color
                      : 'var(--text-primary)'
                    : 'var(--bg-subtle)',
                  color: active ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Masonry / Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-52 rounded-2xl border animate-pulse"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            />
          ))}
        </div>
      ) : atoms.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed p-12 text-center text-sm"
          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
        >
          没有匹配的原子素材卡，换个关键词或筛选条件试试。
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {atoms.map((atom) => {
            const meta = ATOM_META[atom.type];
            const inBasket = basketIds.has(atom.id);

            return (
              <div
                key={atom.id}
                className="flex flex-col rounded-2xl border p-4.5 transition"
                style={{
                  background: 'var(--bg-surface)',
                  borderColor: inBasket ? 'var(--accent)' : 'var(--border-subtle)',
                  boxShadow: inBasket
                    ? '0 0 0 1px var(--accent), var(--shadow-card)'
                    : 'var(--shadow-card)',
                }}
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span
                    className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                    style={{ color: meta.color, background: meta.bg }}
                  >
                    {meta.label}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleStar(atom)}
                      className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                      style={{ color: atom.starred ? '#D97706' : 'var(--text-muted)' }}
                      title="收藏精选"
                    >
                      <Star
                        className="w-3.5 h-3.5"
                        fill={atom.starred ? 'currentColor' : 'none'}
                      />
                    </button>
                    <button
                      onClick={() => handleCopy(atom)}
                      className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                      title="复制素材与出处"
                    >
                      {copiedId === atom.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <h3 className="text-[15px] font-bold leading-snug mb-2">{atom.title}</h3>
                <p
                  className="text-[13px] leading-relaxed mb-3 flex-1"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {atom.content}
                </p>

                {atom.sourceQuote && (
                  <div
                    className="text-[11.5px] px-3 py-2 rounded-lg border-l-2 mb-3 italic"
                    style={{
                      background: 'var(--bg-subtle)',
                      borderLeftColor: meta.color,
                      color: 'var(--text-muted)',
                    }}
                  >
                    “{atom.sourceQuote}”
                  </div>
                )}

                <div
                  className="flex items-center justify-between gap-2 pt-3 border-t text-xs"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <button
                    onClick={() => onOpenReport(atom.reportId)}
                    className="inline-flex items-center gap-1 min-w-0 truncate hover:underline cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    title={atom.reportTitle}
                  >
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{atom.reportTitle || '查看原报告'}</span>
                  </button>

                  <button
                    onClick={() => onToggleBasket(atom)}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition"
                    style={{
                      background: inBasket ? 'var(--accent)' : 'var(--bg-subtle)',
                      color: inBasket ? '#ffffff' : 'var(--text-primary)',
                    }}
                  >
                    {inBasket ? (
                      <>
                        <Layers className="w-3 h-3" /> 已在创作篮
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" /> 加入创作篮
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
