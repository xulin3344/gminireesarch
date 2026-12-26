import type { AssetType, AtomType, LifecycleStatus, PlatformKey } from '@shared/types';

export const ASSET_TYPES: AssetType[] = [
  '行业趋势',
  '案例拆解',
  '方法论',
  '实操SOP',
  '数据报告',
];

export const LIFECYCLE_STATUSES: LifecycleStatus[] = [
  '待挖掘',
  '已部分转化',
  '已多平台发布',
  '常青底座',
];

export const PLATFORM_META: Record<
  PlatformKey,
  { label: string; short: string; color: string; bg: string }
> = {
  wechat: { label: '公众号/头条', short: '公/头', color: '#1F7A4C', bg: 'rgba(31,122,76,0.12)' },
  toutiao: { label: '今日头条', short: '头条', color: '#D63E2E', bg: 'rgba(214,62,46,0.12)' },
  douyin: { label: '抖音', short: '抖音', color: '#111827', bg: 'rgba(107,114,128,0.15)' },
  youtube: { label: 'YouTube', short: 'YT', color: '#CC292B', bg: 'rgba(204,41,43,0.12)' },
  x: { label: 'X (Twitter)', short: 'X', color: '#0F62FE', bg: 'rgba(15,98,254,0.12)' },
  sop: { label: '实操 SOP', short: 'SOP', color: '#8A5A00', bg: 'rgba(168,117,20,0.14)' },
  mindmap: { label: '方法论导图', short: '导图', color: '#6D3B96', bg: 'rgba(109,59,150,0.13)' },
  custom: { label: '自定义插件', short: '自定', color: '#5A564C', bg: 'rgba(90,86,76,0.13)' },
};

export const ATOM_META: Record<
  AtomType,
  { label: string; color: string; bg: string; desc: string }
> = {
  data: {
    label: '硬核数据',
    color: '#B84A27',
    bg: 'rgba(184, 74, 39, 0.12)',
    desc: '具体统计数字、趋势占比与对比证据',
  },
  case: {
    label: '真实案例',
    color: '#246353',
    bg: 'rgba(36, 99, 83, 0.12)',
    desc: '具名人物、公司或产品的完整实证复盘',
  },
  hook: {
    label: '反常识/金句',
    color: '#A87514',
    bg: 'rgba(168, 117, 20, 0.14)',
    desc: '可直接用作爆款标题或黄金开头的犀利观点',
  },
  framework: {
    label: '方法论/模型',
    color: '#3B5998',
    bg: 'rgba(59, 89, 152, 0.13)',
    desc: '可复用的底层框架、步骤清单与因果规律',
  },
};

export const STATUS_STYLE: Record<LifecycleStatus, { color: string; bg: string }> = {
  待挖掘: { color: '#A87514', bg: 'var(--amber-soft)' },
  已部分转化: { color: '#246353', bg: 'var(--pine-soft)' },
  已多平台发布: { color: '#3B5998', bg: 'rgba(59,89,152,0.13)' },
  常青底座: { color: '#7A4988', bg: 'rgba(122,73,136,0.14)' },
};

export const LLM_PRESETS = [
  {
    name: 'MiniMax 国内站 (minimaxi)',
    provider: 'minimax' as const,
    baseUrl: 'https://api.minimaxi.com/v1',
    model: 'MiniMax-M4',
  },
  {
    name: 'MiniMax 国际站 (minimax.io)',
    provider: 'minimax' as const,
    baseUrl: 'https://api.minimax.io/v1',
    model: 'MiniMax-M4',
  },
  {
    name: 'DeepSeek (推荐性价比)',
    provider: 'openai-compatible' as const,
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  {
    name: '硅基流动 SiliconFlow',
    provider: 'openai-compatible' as const,
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'deepseek-ai/DeepSeek-V3',
  },
  {
    name: 'OpenRouter (多模型聚合)',
    provider: 'openai-compatible' as const,
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'google/gemini-2.5-flash',
  },
  {
    name: 'OpenAI 官方 / 中转',
    provider: 'openai-compatible' as const,
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  {
    name: '阿里云百炼 Qwen',
    provider: 'openai-compatible' as const,
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
  },
  {
    name: 'Google Gemini 原生 API',
    provider: 'gemini' as const,
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-2.5-flash',
  },
  {
    name: '本地 Ollama (零费用离线)',
    provider: 'openai-compatible' as const,
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'qwen2.5:14b',
  },
];

export function formatShortDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
