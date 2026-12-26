import React, { useEffect, useState } from 'react';
import type { GraphData } from '@shared/types';
import { api } from '@/lib/api';
import { KnowledgeGraph } from '@/components/KnowledgeGraph';
import {
  BookOpen,
  Check,
  Compass,
  Copy,
  ExternalLink,
  FileCode2,
  FolderOpen,
  Sparkles,
} from 'lucide-react';

interface Props {
  refreshKey: number;
  onOpenReport: (id: string) => void;
}

export const GraphView: React.FC<Props> = ({ refreshKey, onOpenReport }) => {
  const [data, setData] = useState<GraphData>({ nodes: [], edges: [], domainStats: [] });
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fileError, setFileError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getGraph()
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const handleOpenLocalFile = async (
    relPath: string | undefined,
    target: 'file' | 'folder' | 'reports-dir'
  ) => {
    setFileError('');
    try {
      await api.openLocalFile({ relPath, target });
    } catch (err) {
      setFileError(err instanceof Error ? err.message : '打开本地路径失败');
    }
  };

  const handleCopyPath = async (id: string, absPath: string) => {
    await navigator.clipboard.writeText(absPath);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl md:text-3xl font-semibold tracking-tight">
            知识关联图谱与赛道版图
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            单击图谱节点可锁定查看其本地文件路径与快捷入口，双击直接进入研报阅读；所有报告均以标准 Markdown 永久存于本地。
          </p>
        </div>

        <button
          onClick={() => handleOpenLocalFile(undefined, 'reports-dir')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer hover:border-[var(--accent)]"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <FolderOpen className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          打开本地 vault/reports 目录
        </button>
      </div>

      {fileError && (
        <div
          className="rounded-xl px-4 py-2.5 text-xs border"
          style={{
            background: 'var(--accent-soft)',
            borderColor: 'var(--accent)',
            color: 'var(--accent)',
          }}
        >
          {fileError}
        </div>
      )}

      {/* Domain coverage cards */}
      {data.domainStats.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {data.domainStats.map((st) => (
            <div
              key={st.domain}
              className="rounded-xl border p-3.5"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-2 text-xs font-medium mb-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: st.color }} />
                <span className="truncate">{st.domain}</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-bold font-mono-code">{st.count}</span>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  待挖掘 {st.unminedCount}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <div
          className="h-[540px] rounded-2xl border animate-pulse"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        />
      ) : (
        <KnowledgeGraph
          data={data}
          onSelectReport={onOpenReport}
          onOpenLocalFile={(relPath, target) => handleOpenLocalFile(relPath, target)}
        />
      )}

      {/* Local File Index Table for every Graph Node */}
      {data.nodes.length > 0 && (
        <div
          className="rounded-2xl border overflow-hidden"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div
            className="px-5 py-3.5 border-b flex items-center justify-between"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-subtle)' }}
          >
            <div className="flex items-center gap-2 text-xs font-bold">
              <FileCode2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              图谱研报本地文件入口（共 {data.nodes.length} 份标准 Markdown 档案）
            </div>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              可直接用本地编辑器 / Obsidian 打开或定位文件夹
            </span>
          </div>

          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {data.nodes.map((node) => (
              <div
                key={node.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[var(--bg-canvas)] transition"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ background: node.domainColor }}
                    />
                    <button
                      onClick={() => onOpenReport(node.id)}
                      className="text-sm font-semibold hover:text-[var(--accent)] truncate text-left cursor-pointer"
                    >
                      {node.title}
                    </button>
                    <span
                      className="text-[11px] px-2 py-0.5 rounded-full shrink-0"
                      style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                    >
                      {node.domain}
                    </span>
                  </div>
                  <div
                    className="text-[11.5px] font-mono-code truncate pl-4.5"
                    style={{ color: 'var(--text-muted)' }}
                    title={node.absFilePath || node.filePath}
                  >
                    {node.absFilePath || node.filePath}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => handleCopyPath(node.id, node.absFilePath || node.filePath)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer hover:opacity-80"
                    style={{
                      background: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                    title="复制完整本地文件路径"
                  >
                    {copiedId === node.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedId === node.id ? '已复制' : '路径'}
                  </button>

                  {node.filePath && (
                    <>
                      <button
                        onClick={() => handleOpenLocalFile(node.filePath, 'file')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer hover:border-[var(--accent)]"
                        style={{
                          background: 'var(--bg-canvas)',
                          borderColor: 'var(--border-strong)',
                        }}
                        title="用系统默认 Markdown 编辑器打开"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        打开文件
                      </button>

                      <button
                        onClick={() => handleOpenLocalFile(node.filePath, 'folder')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer hover:border-[var(--accent)]"
                        style={{
                          background: 'var(--bg-canvas)',
                          borderColor: 'var(--border-strong)',
                        }}
                        title="在资源管理器中选中该文件"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        定位目录
                      </button>
                    </>
                  )}

                  <button
                    onClick={() => onOpenReport(node.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-white cursor-pointer"
                    style={{ background: 'var(--accent)' }}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    阅读
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Fusion tip */}
      <div
        className="rounded-xl border p-4 flex items-start gap-3 text-xs leading-relaxed"
        style={{
          background: 'var(--bg-subtle)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-secondary)',
        }}
      >
        <Compass className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
        <div>
          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
            跨报告大爆款打法：
          </span>
          当图谱中 2–3 篇不同时间的研报出现强连线时，去「原子素材墙」分别挑出它们最硬核的数据卡与案例卡放入创作篮，一键用公众号/YouTube 插件融合成一篇超越单篇视野的“年度深度合集”。
          <span className="inline-flex items-center gap-1 ml-2 font-medium" style={{ color: 'var(--accent)' }}>
            <Sparkles className="w-3 h-3" /> 节点内数字 = 原子素材卡数量
          </span>
        </div>
      </div>
    </div>
  );
};
