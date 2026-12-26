import React from 'react';
import type { AtomCard } from '@shared/types';
import { ATOM_META } from '@/lib/constants';
import { Layers, Sparkles, Trash2, X } from 'lucide-react';

interface Props {
  open: boolean;
  items: AtomCard[];
  onClose: () => void;
  onRemove: (atomId: string) => void;
  onClear: () => void;
  onLaunchTransform: () => void;
}

export const RemixBasketDrawer: React.FC<Props> = ({
  open,
  items,
  onClose,
  onRemove,
  onClear,
  onLaunchTransform,
}) => {
  if (!open) return null;

  const uniqueReports = new Set(items.map((i) => i.reportId)).size;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[1px]">
      <div
        className="w-full max-w-md h-full flex flex-col border-l"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <div
          className="flex items-center justify-between px-5 py-4 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <div className="flex items-center gap-2 font-semibold text-base">
              <Layers className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              跨报告创作篮
            </div>
            <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              已精选 {items.length} 张原子素材（跨 {uniqueReports} 篇研究报告）
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {items.length === 0 ? (
            <div className="py-16 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              还没有往创作篮放素材。去「原子素材墙」或报告详情页勾选硬核数据、案例和金句，即可跨报告拼装成爆款合集！
            </div>
          ) : (
            items.map((atom) => {
              const meta = ATOM_META[atom.type];
              return (
                <div
                  key={atom.id}
                  className="rounded-xl border p-3.5"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-canvas)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                      style={{ color: meta.color, background: meta.bg }}
                    >
                      {meta.label}
                    </span>
                    <button
                      onClick={() => onRemove(atom.id)}
                      className="p-1 rounded hover:opacity-70 cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                      title="移出创作篮"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="text-sm font-semibold leading-snug mb-1">{atom.title}</div>
                  <div
                    className="text-xs leading-relaxed line-clamp-3"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {atom.content}
                  </div>
                  {atom.reportTitle && (
                    <div
                      className="mt-2 pt-2 border-t text-[11px] truncate"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      来源：《{atom.reportTitle}》
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div
          className="p-4 border-t flex items-center gap-2.5"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
        >
          {items.length > 0 && (
            <button
              onClick={onClear}
              className="px-3.5 py-2.5 rounded-xl border text-xs font-medium cursor-pointer hover:opacity-80"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--text-secondary)',
              }}
            >
              清空
            </button>
          )}
          <button
            disabled={items.length === 0}
            onClick={() => {
              onClose();
              onLaunchTransform();
            }}
            className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-medium text-white disabled:opacity-40 cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            <Sparkles className="w-4 h-4" />
            打包送入插件转换台
          </button>
        </div>
      </div>
    </div>
  );
};
