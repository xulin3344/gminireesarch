import React, { useEffect, useState } from 'react';
import type { DeepResearchJob, TopicSharpenResult } from '@shared/types';
import { api } from '@/lib/api';
import { formatShortDate } from '@/lib/constants';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Flame,
  Loader2,
  RefreshCw,
  Rocket,
  Sparkles,
  Zap,
} from 'lucide-react';

interface Props {
  llmConfigured: boolean;
  geminiConfigured: boolean;
  onOpenReport: (id: string) => void;
  onOpenIngest: () => void;
  onChanged: () => void;
}

const GOAL_OPTIONS = [
  '高价值自媒体爆款素材',
  '底层方法论与模型沉淀',
  '可执行实操手册 / SOP',
  '商业模式与竞品深拆',
];

const PLATFORM_OPTIONS = ['公众号', '今日头条', '抖音', 'YouTube', 'X'];

const SOURCE_PREF_OPTIONS = [
  '带具体年份与出处的硬核统计数据',
  '具名人物/企业真实成功与失败案例',
  '反常识结论与行业正反争议交锋',
  '海外英文一手信源 / Reddit / 播客洞察',
  '严禁基础概念科普，直接讲深水区',
  '附带横向对比表格与时间线',
];

export const TopicLabView: React.FC<Props> = ({
  llmConfigured,
  geminiConfigured,
  onOpenReport,
  onOpenIngest,
  onChanged,
}) => {
  const [topic, setTopic] = useState('');
  const [goal, setGoal] = useState(GOAL_OPTIONS[0]);
  const [platforms, setPlatforms] = useState<string[]>(['公众号', '今日头条', '抖音', 'YouTube', 'X']);
  const [sourcePrefs, setSourcePrefs] = useState<string[]>([
    SOURCE_PREF_OPTIONS[0],
    SOURCE_PREF_OPTIONS[1],
    SOURCE_PREF_OPTIONS[2],
    SOURCE_PREF_OPTIONS[4],
  ]);

  const [sharpening, setSharpening] = useState(false);
  const [result, setResult] = useState<TopicSharpenResult | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [promptDraft, setPromptDraft] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const [runningFast, setRunningFast] = useState(false);
  const [runningDeep, setRunningDeep] = useState(false);
  const [jobs, setJobs] = useState<DeepResearchJob[]>([]);
  const [pollingId, setPollingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    api
      .listResearchJobs()
      .then((res) => setJobs(res.jobs))
      .catch(() => {});
  }, []);

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);
  };

  const handleSharpen = async () => {
    if (!topic.trim()) return;
    setSharpening(true);
    setError('');
    setNotice('');
    try {
      const res = await api.sharpenTopic({
        topic: topic.trim(),
        goal,
        sourcePrefs,
        platforms,
      });
      setResult(res);
      setSelectedIdx(0);
      setPromptDraft(res.angles[0]?.researchPrompt || res.recommendedBrief);
    } catch (err) {
      setError(err instanceof Error ? err.message : '话题锐化失败');
    } finally {
      setSharpening(false);
    }
  };

  const handleCopyAndOpenGemini = async (openWeb: boolean) => {
    if (!promptDraft.trim()) return;
    await navigator.clipboard.writeText(promptDraft);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2500);
    if (openWeb) {
      window.open('https://gemini.google.com/app', '_blank', 'noopener,noreferrer');
      setNotice(
        '已复制超级研究指令并打开 Gemini！在 Gemini 中选择 Deep Research 粘贴运行，完成后导出 .docx 丢进 vault/inbox/ 或点击“导入研报”即可一键解剖归档。'
      );
    }
  };

  const handleRunFast = async () => {
    if (!promptDraft.trim()) return;
    setRunningFast(true);
    setError('');
    setNotice('');
    try {
      const res = await api.runFastResearch({
        topic: result?.angles[selectedIdx]?.title || topic.trim(),
        prompt: promptDraft,
      });
      onChanged();
      onOpenReport(res.report.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'API 快研执行失败');
    } finally {
      setRunningFast(false);
    }
  };

  const handleStartDeep = async () => {
    if (!promptDraft.trim()) return;
    setRunningDeep(true);
    setError('');
    setNotice('');
    try {
      const res = await api.startDeepResearch({
        topic: result?.angles[selectedIdx]?.title || topic.trim(),
        prompt: promptDraft,
      });
      setJobs((prev) => [res.job, ...prev]);
      setNotice(
        '已向 Google 官方 Gemini Deep Research Interactions API 提交后台深研任务！任务通常需要 3–8 分钟，点击下方“刷新状态”即可在完成后自动解剖入库。'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '启动官方 Deep Research API 失败');
    } finally {
      setRunningDeep(false);
    }
  };

  const handlePollJob = async (jobId: string) => {
    setPollingId(jobId);
    setError('');
    try {
      const res = await api.pollResearchJob(jobId);
      setJobs((prev) => prev.map((j) => (j.id === jobId ? res.job : j)));
      if (res.report) {
        onChanged();
        setNotice(`官方深研已完成并自动解剖入库：《${res.report.title}》！`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '轮询任务失败');
    } finally {
      setPollingId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="font-editorial text-2xl md:text-3xl font-semibold tracking-tight">
          话题锐化 & 三档研究启动台
        </h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
          带着你已有的灵感来，先把它打磨成「高信息差、带数据与案例硬要求」的超级研究指令，再自由选择 <strong>Gemini 会员零成本接力</strong>、API 快研或官方 Deep Research API。
        </p>
      </div>

      {/* Input Workbench */}
      <div
        className="rounded-2xl border p-5 md:p-6 space-y-5"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            第一步：输入你的原始想法或准备研究的话题
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSharpen();
              }}
              placeholder="例如：为什么2026年独立开发者做微SaaS比大厂更容易赚钱？/ 咖啡价格战背后的供应链真相"
              className="flex-1 px-4 py-3 rounded-xl border text-sm outline-none"
              style={{
                background: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              disabled={sharpening || !topic.trim()}
              onClick={handleSharpen}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-medium text-white cursor-pointer disabled:opacity-45 shrink-0"
              style={{ background: 'var(--accent)' }}
            >
              {sharpening ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {sharpening ? '正在裂变切角…' : '锐化话题 & 组装指令'}
            </button>
          </div>
        </div>

        {/* Options Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
          <div className="space-y-2">
            <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              核心用途与目标分发平台
            </div>
            <div className="flex flex-wrap gap-1.5">
              {GOAL_OPTIONS.map((g) => (
                <button
                  key={g}
                  onClick={() => setGoal(g)}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition"
                  style={{
                    background: goal === g ? 'var(--text-primary)' : 'var(--bg-subtle)',
                    color: goal === g ? 'var(--bg-surface)' : 'var(--text-secondary)',
                  }}
                >
                  {g}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {PLATFORM_OPTIONS.map((p) => {
                const active = platforms.includes(p);
                return (
                  <button
                    key={p}
                    onClick={() => toggleItem(platforms, setPlatforms, p)}
                    className="px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer border"
                    style={{
                      background: active ? 'var(--accent-soft)' : 'transparent',
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                      color: active ? 'var(--accent)' : 'var(--text-muted)',
                    }}
                  >
                    {active ? '✓ ' : '+ '}
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              给 Gemini Deep Research 的硬性素材约束
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SOURCE_PREF_OPTIONS.map((pref) => {
                const active = sourcePrefs.includes(pref);
                return (
                  <button
                    key={pref}
                    onClick={() => toggleItem(sourcePrefs, setSourcePrefs, pref)}
                    className="px-2.5 py-1 rounded-lg text-[11px] cursor-pointer border text-left"
                    style={{
                      background: active ? 'var(--pine-soft)' : 'var(--bg-canvas)',
                      borderColor: active ? 'var(--pine)' : 'var(--border-subtle)',
                      color: active ? 'var(--pine)' : 'var(--text-secondary)',
                    }}
                  >
                    {active ? '✓ ' : ''}
                    {pref}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div
          className="rounded-xl p-3.5 text-xs border"
          style={{
            background: 'var(--accent-soft)',
            borderColor: 'var(--accent)',
            color: 'var(--accent)',
          }}
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          className="rounded-xl p-4 text-xs border flex items-center justify-between gap-3"
          style={{
            background: 'var(--pine-soft)',
            borderColor: 'var(--pine)',
            color: 'var(--pine)',
          }}
        >
          <span>{notice}</span>
          <button
            onClick={onOpenIngest}
            className="shrink-0 px-3 py-1.5 rounded-lg text-white font-medium cursor-pointer"
            style={{ background: 'var(--pine)' }}
          >
            跑完后点此入库
          </button>
        </div>
      )}

      {/* Deduplication Alert */}
      {result && result.relatedExisting.length > 0 && (
        <div
          className="rounded-2xl border p-4 space-y-2.5"
          style={{
            background: 'var(--amber-soft)',
            borderColor: 'var(--amber)',
          }}
        >
          <div className="flex items-center gap-2 text-xs font-bold" style={{ color: 'var(--amber)' }}>
            <AlertTriangle className="w-4 h-4" />
            本地知识库查重提醒：你已经存档过 {result.relatedExisting.length} 篇相关研究（可点击先看看再决定差异化角度）
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {result.relatedExisting.map((r) => (
              <button
                key={r.id}
                onClick={() => onOpenReport(r.id)}
                className="text-left p-3 rounded-xl border hover:opacity-90 cursor-pointer"
                style={{
                  background: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="text-xs font-semibold line-clamp-1">{r.title}</div>
                <div className="text-[11px] mt-1 line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                  {r.oneLiner}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Sharpened Angles */}
      {result && result.angles.length > 0 && (
        <div className="space-y-4">
          <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            第二步：挑选最锐利的研究切角（点击切换下方超级指令）
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {result.angles.map((a, idx) => {
              const selected = idx === selectedIdx;
              return (
                <button
                  key={idx}
                  onClick={() => {
                    setSelectedIdx(idx);
                    setPromptDraft(a.researchPrompt);
                  }}
                  className="text-left rounded-2xl border p-4.5 transition cursor-pointer"
                  style={{
                    background: 'var(--bg-surface)',
                    borderColor: selected ? 'var(--accent)' : 'var(--border-subtle)',
                    boxShadow: selected
                      ? '0 0 0 1px var(--accent), var(--shadow-card)'
                      : 'var(--shadow-card)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                      style={{
                        background: selected ? 'var(--accent)' : 'var(--bg-subtle)',
                        color: selected ? '#ffffff' : 'var(--text-secondary)',
                      }}
                    >
                      {a.angleType}
                    </span>
                    <span
                      className="inline-flex items-center gap-1 text-xs font-mono-code font-semibold"
                      style={{ color: 'var(--accent)' }}
                    >
                      <Flame className="w-3.5 h-3.5" />
                      信息差 {a.infoGapScore}
                    </span>
                  </div>
                  <div className="text-[15px] font-bold leading-snug mb-1.5">{a.title}</div>
                  <p className="text-xs leading-relaxed mb-2.5" style={{ color: 'var(--text-secondary)' }}>
                    {a.hook}
                  </p>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    爆款潜力：{a.viralPotential}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Super Prompt & 3-Tier Engine Launcher */}
      {promptDraft && (
        <div
          className="rounded-2xl border p-5 md:p-6 space-y-4"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold">第三步：确认超级研究指令并选择执行引擎</div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                你可以直接编辑微调下方指令，再一键发给 Gemini 会员或本地 API 引擎
              </div>
            </div>
            <button
              onClick={() => handleCopyAndOpenGemini(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
            >
              {copiedPrompt ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedPrompt ? '已复制指令' : '仅复制指令'}
            </button>
          </div>

          <textarea
            rows={9}
            value={promptDraft}
            onChange={(e) => setPromptDraft(e.target.value)}
            className="w-full p-4 rounded-xl border text-sm leading-relaxed outline-none resize-y"
            style={{
              background: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          />

          {/* Three Engine Tiers */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            {/* Tier 1: Gemini Membership Zero Cost */}
            <button
              onClick={() => handleCopyAndOpenGemini(true)}
              className="flex flex-col items-start text-left rounded-xl p-4 text-white cursor-pointer hover:opacity-95 transition"
              style={{ background: 'var(--accent)' }}
            >
              <div className="flex items-center justify-between w-full mb-1.5">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                  <ExternalLink className="w-4 h-4" />
                  档位 1：Gemini 会员零成本跑
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/20 whitespace-nowrap shrink-0">推荐主力</span>
              </div>
              <span className="text-xs opacity-90 leading-relaxed">
                一键复制指令并直达 Gemini Deep Research，跑完导出 .docx 丢进收件箱即自动入库解剖。
              </span>
            </button>

            {/* Tier 2: Fast API Research */}
            <button
              disabled={runningFast || !llmConfigured}
              onClick={handleRunFast}
              className="flex flex-col items-start text-left rounded-xl border p-4 cursor-pointer transition disabled:opacity-45 hover:border-[var(--pine)]"
              style={{
                background: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <div className="flex items-center justify-between w-full mb-1.5">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                  {runningFast ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Zap className="w-4 h-4" style={{ color: 'var(--pine)' }} />
                  )}
                  档位 2：API 极速快研入库
                </span>
                <span
                  className="text-[10px] px-2 py-0.5 rounded-full whitespace-nowrap shrink-0"
                  style={{ background: 'var(--pine-soft)', color: 'var(--pine)' }}
                >
                  极低成本
                </span>
              </div>
              <span className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {llmConfigured
                  ? '直接调用你已配置的大模型 API 快速生成结构化初研报告，并自动拆卡存入本地库。'
                  : '在「设置」中填入你现有的大模型 API Key 即可立即解锁。'}
              </span>
            </button>

            {/* Tier 3: Official Gemini Deep Research API */}
            <button
              disabled={runningDeep || !geminiConfigured}
              onClick={handleStartDeep}
              className="flex flex-col items-start text-left rounded-xl border p-4 cursor-pointer transition disabled:opacity-45 hover:border-[var(--amber)]"
              style={{
                background: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <div className="flex items-center justify-between w-full mb-1.5">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                  {runningDeep ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Rocket className="w-4 h-4" style={{ color: 'var(--amber)' }} />
                  )}
                  档位 3：官方 Deep Research API
                </span>
                <span
                  className="text-[10px] px-2 py-0.5 rounded-full whitespace-nowrap shrink-0"
                  style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}
                >
                  全自动后台
                </span>
              </div>
              <span className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {geminiConfigured
                  ? '直连 Google Interactions API 后台全自动多轮深度检索，完成后自动解剖入库。'
                  : '可选：在「设置」中填入 Gemini API Key 即可解锁原生全自动深研。'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Background Deep Research Jobs */}
      {jobs.length > 0 && (
        <div
          className="rounded-2xl border p-5 space-y-3"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            官方 Gemini Deep Research 后台任务队列
          </div>
          <div className="space-y-2">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs"
                style={{
                  background: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="font-semibold text-sm truncate">{job.topic}</div>
                  <div className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Agent: {job.agent} · 状态: {job.status} · {formatShortDate(job.createdAt)}
                  </div>
                  {job.thoughtSummary && (
                    <div className="italic" style={{ color: 'var(--text-secondary)' }}>
                      进展：{job.thoughtSummary}
                    </div>
                  )}
                  {job.error && (
                    <div style={{ color: 'var(--accent)' }}>错误：{job.error}</div>
                  )}
                </div>

                {job.status === 'completed' && job.reportId ? (
                  <button
                    onClick={() => onOpenReport(job.reportId!)}
                    className="px-3 py-1.5 rounded-lg text-white font-medium cursor-pointer"
                    style={{ background: 'var(--pine)' }}
                  >
                    打开入库报告
                  </button>
                ) : job.status === 'in_progress' || job.status === 'pending' ? (
                  <button
                    disabled={pollingId === job.id}
                    onClick={() => handlePollJob(job.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-surface)' }}
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${pollingId === job.id ? 'animate-spin' : ''}`}
                    />
                    刷新进度
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
