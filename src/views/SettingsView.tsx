import React, { useEffect, useRef, useState } from 'react';
import type {
  AppConfig,
  DomainCategory,
  LlmTestResult,
  TransformerPlugin,
} from '@shared/types';
import { api } from '@/lib/api';
import { LLM_PRESETS } from '@/lib/constants';
import { PluginEditorModal } from '@/components/PluginEditorModal';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  EyeOff,
  ListFilter,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';

interface Props {
  config: AppConfig;
  onConfigSaved: (next: AppConfig) => void;
  onPluginsChanged: () => void;
}

const DOMAIN_COLORS = [
  '#C85A32',
  '#2E6F5E',
  '#B8860B',
  '#3B5998',
  '#7A4988',
  '#3D6B7D',
  '#9E3A4B',
  '#4A7C3A',
];

export const SettingsView: React.FC<Props> = ({
  config,
  onConfigSaved,
  onPluginsChanged,
}) => {
  const [tab, setTab] = useState<'llm' | 'domains' | 'persona' | 'plugins'>('llm');
  const [draft, setDraft] = useState<AppConfig>(structuredClone(config));
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<LlmTestResult | null>(null);
  const [showApiKey, setShowApiKey] = useState(false);
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [modelsSource, setModelsSource] = useState('');
  const [modelsErr, setModelsErr] = useState('');

  const [newBannedWord, setNewBannedWord] = useState('');
  const [plugins, setPlugins] = useState<TransformerPlugin[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPlugin, setEditingPlugin] = useState<TransformerPlugin | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(structuredClone(config));
  }, [config]);

  const loadPlugins = async () => {
    const res = await api.listPlugins();
    setPlugins(res.plugins);
  };

  useEffect(() => {
    loadPlugins();
  }, []);

  const handleSaveConfig = async () => {
    setSaving(true);
    setSavedMsg('');
    try {
      const saved = await api.saveConfig(draft);
      onConfigSaved(saved);
      setSavedMsg('配置已安全保存到本地 vault/config/（API Key 已独立保存在不入 Git 的 secrets.json 中）');
      setTimeout(() => setSavedMsg(''), 3500);
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (autoSaveOnSuccess = false) => {
    setTesting(true);
    setTestResult(null);
    const cleanedLlm = {
      ...draft.llm,
      apiKey: draft.llm.apiKey.trim(),
      baseUrl: draft.llm.baseUrl.trim(),
      model: draft.llm.model.trim(),
      geminiApiKey: draft.llm.geminiApiKey.trim(),
    };
    const nextDraft = { ...draft, llm: cleanedLlm };
    setDraft(nextDraft);

    try {
      const res = await api.testConfig(cleanedLlm);
      setTestResult(res);
      if (res.ok && autoSaveOnSuccess) {
        const saved = await api.saveConfig(nextDraft);
        onConfigSaved(saved);
        setSavedMsg('连通性验证通过，已自动保存全部 API 配置！');
        setTimeout(() => setSavedMsg(''), 4000);
      }
    } catch (err) {
      setTestResult({
        ok: false,
        error: err instanceof Error ? err.message : '连接失败',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleFetchModels = async () => {
    setFetchingModels(true);
    setModelsErr('');
    try {
      const res = await api.fetchModels({
        ...draft.llm,
        apiKey: draft.llm.apiKey.trim(),
        baseUrl: draft.llm.baseUrl.trim(),
      });
      setAvailableModels(res.models);
      setModelsSource(res.source);
    } catch (err) {
      setModelsErr(err instanceof Error ? err.message : '拉取模型失败');
    } finally {
      setFetchingModels(false);
    }
  };

  const addDomain = () => {
    const next: DomainCategory = {
      id: `dom-${Date.now()}`,
      name: '新赛道大类',
      color: DOMAIN_COLORS[draft.domains.length % DOMAIN_COLORS.length],
      description: '填写该赛道包含的典型关键词，帮助 AI 精准自动归类',
    };
    setDraft((prev) => ({ ...prev, domains: [...prev.domains, next] }));
  };

  const updateDomain = (idx: number, patch: Partial<DomainCategory>) => {
    setDraft((prev) => {
      const next = [...prev.domains];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, domains: next };
    });
  };

  const removeDomain = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      domains: prev.domains.filter((_, i) => i !== idx),
    }));
  };

  const handleExportPlugin = (plugin: TransformerPlugin) => {
    const blob = new Blob([JSON.stringify(plugin, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${plugin.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportPluginFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as TransformerPlugin;
      await api.createPlugin({ ...parsed, builtin: false });
      await loadPlugins();
      onPluginsChanged();
      setSavedMsg(`已导入插件模组：${parsed.name}`);
    } catch (err) {
      alert(`导入插件 JSON 失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl md:text-3xl font-semibold tracking-tight">
            工作台配置与插件管理
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            所有配置与 API Key 仅存储在你的本地电脑 <span className="font-mono-code">vault/config/</span>，不会上传至任何第三方服务器。
          </p>
        </div>
        {tab !== 'plugins' && (
          <button
            disabled={saving}
            onClick={handleSaveConfig}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium text-white cursor-pointer disabled:opacity-50"
            style={{ background: 'var(--accent)' }}
          >
            <Save className="w-4 h-4" />
            {saving ? '保存中…' : '保存全部设置'}
          </button>
        )}
      </div>

      {savedMsg && (
        <div
          className="rounded-xl px-4 py-3 text-xs border flex items-center gap-2"
          style={{
            background: 'var(--pine-soft)',
            borderColor: 'var(--pine)',
            color: 'var(--pine)',
          }}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {savedMsg}
        </div>
      )}

      {/* Tabs */}
      <div
        className="inline-flex flex-wrap rounded-xl p-1 gap-1 border"
        style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
      >
        {(
          [
            ['llm', '大模型 API 配置'],
            ['domains', '受控赛道大类'],
            ['persona', '创作人设 & 去AI味'],
            ['plugins', `插件模组库 (${plugins.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className="px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition"
            style={{
              background: tab === key ? 'var(--bg-surface)' : 'transparent',
              color: tab === key ? 'var(--accent)' : 'var(--text-secondary)',
              boxShadow: tab === key ? 'var(--shadow-card)' : 'none',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: LLM */}
      {tab === 'llm' && (
        <div className="space-y-5">
          <div
            className="rounded-2xl border p-5 space-y-4"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h2 className="text-base font-bold">主力大模型 API（驱动话题锐化、报告解剖与插件转换）</h2>
              <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                支持你手头任意 OpenAI 兼容接口（DeepSeek / 硅基流动 / OpenRouter / 阿里云百炼 / OpenAI / 本地 Ollama）、MiniMax（国内站/国际站/Anthropic兼容）或 Google Gemini 原生 API。
              </p>
            </div>

            {/* Presets */}
            <div className="flex flex-wrap gap-1.5">
              {LLM_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      llm: {
                        ...prev.llm,
                        provider: preset.provider,
                        baseUrl: preset.baseUrl,
                        model: preset.model,
                      },
                    }))
                  }
                  className="px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer hover:border-[var(--accent)]"
                  style={{
                    background: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {preset.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                  协议类型
                </label>
                <select
                  value={draft.llm.provider}
                  onChange={(e) => {
                    const nextProvider = e.target.value as AppConfig['llm']['provider'];
                    setDraft((prev) => {
                      let nextBaseUrl = prev.llm.baseUrl;
                      let nextModel = prev.llm.model;
                      if (nextProvider === 'minimax' && !/minimax/i.test(prev.llm.baseUrl)) {
                        nextBaseUrl = 'https://api.minimaxi.com/v1';
                        nextModel = 'MiniMax-M4';
                      } else if (nextProvider === 'gemini' && !/gemini/i.test(prev.llm.model)) {
                        nextBaseUrl = 'https://generativelanguage.googleapis.com/v1beta';
                        nextModel = 'gemini-2.5-flash';
                      }
                      return {
                        ...prev,
                        llm: {
                          ...prev.llm,
                          provider: nextProvider,
                          baseUrl: nextBaseUrl,
                          model: nextModel,
                        },
                      };
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <option value="openai-compatible">OpenAI 兼容协议（DeepSeek / 硅基流动 / 中转等）</option>
                  <option value="minimax">MiniMax 协议（国内站 / 国际站 / Anthropic 兼容）</option>
                  <option value="gemini">Google Gemini 原生协议</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    模型名称（Model ID）
                  </label>
                  <button
                    type="button"
                    disabled={fetchingModels}
                    onClick={handleFetchModels}
                    className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer disabled:opacity-50"
                    style={{ color: 'var(--accent)' }}
                  >
                    {fetchingModels ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <ListFilter className="w-3 h-3" />
                    )}
                    拉取可用模型
                  </button>
                </div>
                <input
                  value={draft.llm.model}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      llm: { ...prev.llm, model: e.target.value },
                    }))
                  }
                  placeholder={
                    draft.llm.provider === 'minimax'
                      ? '例如：MiniMax-M4 / MiniMax-M4-Highspeed / MiniMax-M2.5'
                      : '例如：deepseek-chat / gpt-4o-mini / gemini-2.5-flash'
                  }
                  className="w-full px-3 py-2 rounded-xl border text-sm font-mono-code outline-none"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                />

                {draft.llm.provider === 'minimax' && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {[
                      'MiniMax-M4',
                      'MiniMax-M4-Highspeed',
                      'MiniMax-M3.1-Flash',
                      'MiniMax-M2.5',
                      'MiniMax-M2.5-highspeed',
                      'MiniMax-Text-01',
                    ].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            llm: { ...prev.llm, model: m },
                          }))
                        }
                        className="px-2 py-0.5 rounded text-[10.5px] font-mono-code border cursor-pointer"
                        style={{
                          background:
                            draft.llm.model === m ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                          borderColor:
                            draft.llm.model === m ? 'var(--accent)' : 'var(--border-subtle)',
                          color:
                            draft.llm.model === m ? 'var(--accent)' : 'var(--text-secondary)',
                        }}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}

                {modelsErr && (
                  <div className="text-[11px] mt-1" style={{ color: 'var(--accent)' }}>
                    {modelsErr}
                  </div>
                )}

                {availableModels.length > 0 && (
                  <div
                    className="mt-2 p-2.5 rounded-xl border space-y-1.5"
                    style={{
                      background: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      点击选用模型（共 {availableModels.length} 个 · 来源：{modelsSource}）：
                    </div>
                    <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto">
                      {availableModels.slice(0, 40).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              llm: { ...prev.llm, model: m },
                            }))
                          }
                          className="px-2 py-0.5 rounded text-[11px] font-mono-code border cursor-pointer hover:border-[var(--accent)]"
                          style={{
                            background:
                              draft.llm.model === m ? 'var(--accent-soft)' : 'var(--bg-surface)',
                            borderColor:
                              draft.llm.model === m ? 'var(--accent)' : 'var(--border-subtle)',
                            color:
                              draft.llm.model === m ? 'var(--accent)' : 'var(--text-primary)',
                          }}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {(draft.llm.provider === 'openai-compatible' || draft.llm.provider === 'minimax') && (
                <div className="md:col-span-2 space-y-2">
                  <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    API Base URL
                  </label>
                  <input
                    value={draft.llm.baseUrl}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        llm: { ...prev.llm, baseUrl: e.target.value },
                      }))
                    }
                    placeholder={
                      draft.llm.provider === 'minimax'
                        ? 'https://api.minimaxi.com/v1'
                        : 'https://api.deepseek.com/v1'
                    }
                    className="w-full px-3 py-2 rounded-xl border text-sm font-mono-code outline-none"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  />
                  {draft.llm.provider === 'minimax' && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span style={{ color: 'var(--text-muted)' }}>快捷切换节点：</span>
                      {[
                        ['国内 OpenAI 路由', 'https://api.minimaxi.com/v1'],
                        ['国内 Anthropic 路由', 'https://api.minimaxi.com/anthropic'],
                        ['国际 OpenAI 路由', 'https://api.minimax.io/v1'],
                        ['国际 Anthropic 路由', 'https://api.minimax.io/anthropic'],
                      ].map(([label, url]) => (
                        <button
                          key={url}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              llm: { ...prev.llm, baseUrl: url },
                            }))
                          }
                          className="px-2 py-0.5 rounded-md border cursor-pointer hover:border-[var(--accent)]"
                          style={{
                            background:
                              draft.llm.baseUrl === url ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                            borderColor:
                              draft.llm.baseUrl === url ? 'var(--accent)' : 'var(--border-subtle)',
                            color:
                              draft.llm.baseUrl === url ? 'var(--accent)' : 'var(--text-secondary)',
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="md:col-span-2">
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                  API Key（粘贴时自动清除首尾空格与换行）
                </label>
                <div className="relative">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={draft.llm.apiKey}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        llm: { ...prev.llm, apiKey: e.target.value.replace(/\s+/g, '') },
                      }))
                    }
                    placeholder="sk-..."
                    className="w-full pl-3 pr-10 py-2 rounded-xl border text-sm font-mono-code outline-none"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded hover:opacity-75 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    title={showApiKey ? '隐藏 Key' : '显示明文核对'}
                  >
                    {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={testing}
                onClick={() => handleTest(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--pine)' }}
              >
                {testing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Zap className="w-3.5 h-3.5" />
                )}
                测试连通性并保存
              </button>

              <button
                type="button"
                disabled={testing}
                onClick={() => handleTest(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium cursor-pointer disabled:opacity-50"
                style={{
                  background: 'var(--bg-canvas)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                仅测试不保存
              </button>
            </div>

            {testResult && (
              <div
                className="rounded-xl border p-4 text-xs space-y-2"
                style={{
                  background: testResult.ok ? 'var(--pine-soft)' : 'var(--accent-soft)',
                  borderColor: testResult.ok ? 'var(--pine)' : 'var(--accent)',
                  color: testResult.ok ? 'var(--pine)' : 'var(--accent)',
                }}
              >
                <div className="flex items-center justify-between gap-2 font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    {testResult.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    {testResult.ok
                      ? `连接成功 (${testResult.latencyMs}ms) · 模型：${testResult.model}`
                      : `连接失败 (${testResult.latencyMs ?? 0}ms)`}
                  </span>
                </div>

                {testResult.endpoint && (
                  <div className="font-mono-code text-[11px] opacity-80 break-all">
                    请求端点：{testResult.endpoint}
                  </div>
                )}

                {testResult.ok ? (
                  <>
                    <div
                      className="rounded-lg px-3 py-2 text-xs"
                      style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                    >
                      模型返回：{testResult.reply}
                    </div>
                    {testResult.warning && (
                      <div className="text-[11px] opacity-90">{testResult.warning}</div>
                    )}
                  </>
                ) : (
                  <>
                    <div
                      className="rounded-lg px-3 py-2 font-mono-code text-[11px] break-all"
                      style={{ background: 'var(--bg-surface)', color: 'var(--accent)' }}
                    >
                      {testResult.error}
                    </div>
                    {testResult.hints && testResult.hints.length > 0 && (
                      <ul
                        className="list-disc pl-4 space-y-1 text-[11.5px]"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {testResult.hints.map((h, i) => (
                          <li key={i}>{h}</li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Optional Gemini Deep Research Interactions API */}
          <div
            className="rounded-2xl border p-5 space-y-4"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h2 className="text-base font-bold">
                可选：Google Gemini Deep Research 官方 Interactions API
              </h2>
              <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                如果你有 Gemini 会员，日常用“会员接力导入”即可零额外成本；如希望未来在工作台内一键后台直连官方 Deep Research Agent，可在此填入 Google AI Studio 的 Gemini API Key。
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Gemini API Key（可选）
                </label>
                <div className="relative">
                  <input
                    type={showGeminiKey ? 'text' : 'password'}
                    value={draft.llm.geminiApiKey}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        llm: { ...prev.llm, geminiApiKey: e.target.value.replace(/\s+/g, '') },
                      }))
                    }
                    placeholder="AIza..."
                    className="w-full pl-3 pr-10 py-2 rounded-xl border text-sm font-mono-code outline-none"
                    style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowGeminiKey((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded hover:opacity-75 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {showGeminiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Deep Research Agent 档位
                </label>
                <select
                  value={draft.llm.geminiResearchAgent}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      llm: {
                        ...prev.llm,
                        geminiResearchAgent: e.target
                          .value as AppConfig['llm']['geminiResearchAgent'],
                      },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border text-sm font-mono-code outline-none"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <option value="deep-research-preview-04-2026">
                    Standard (deep-research-preview-04-2026)
                  </option>
                  <option value="deep-research-max-preview-04-2026">
                    Max 极致深度 (deep-research-max-preview-04-2026)
                  </option>
                </select>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Controlled Domains */}
      {tab === 'domains' && (
        <div
          className="rounded-2xl border p-5 space-y-4"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">受控赛道大类体系（防知识库混乱的核心护栏）</h2>
              <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                建议保持在 5–10 个核心大类。AI 解剖报告时将严格从中匹配最精准的一个，绝不会乱造一堆碎片文件夹。
              </p>
            </div>
            <button
              onClick={addDomain}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer"
              style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-canvas)' }}
            >
              <Plus className="w-3.5 h-3.5" /> 添加赛道大类
            </button>
          </div>

          <div className="space-y-2.5">
            {draft.domains.map((d, idx) => (
              <div
                key={d.id}
                className="grid grid-cols-12 gap-2.5 items-center rounded-xl border p-3"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="col-span-1 flex justify-center">
                  <input
                    type="color"
                    value={d.color}
                    onChange={(e) => updateDomain(idx, { color: e.target.value })}
                    className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                  />
                </div>
                <input
                  value={d.name}
                  onChange={(e) => updateDomain(idx, { name: e.target.value })}
                  className="col-span-3 px-2.5 py-1.5 rounded-lg border text-xs font-semibold outline-none"
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                />
                <input
                  value={d.description}
                  onChange={(e) => updateDomain(idx, { description: e.target.value })}
                  className="col-span-7 px-2.5 py-1.5 rounded-lg border text-xs outline-none"
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                />
                <button
                  disabled={draft.domains.length <= 2}
                  onClick={() => removeDomain(idx)}
                  className="col-span-1 flex justify-center p-1.5 rounded hover:opacity-75 cursor-pointer disabled:opacity-30"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Persona & Anti-slop */}
      {tab === 'persona' && (
        <div
          className="rounded-2xl border p-5 space-y-4"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <h2 className="text-base font-bold">创作者人设 & 全局去 AI 味黑名单</h2>
          <div className="space-y-3 text-sm">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                你的账号定位 / 创作者人设
              </label>
              <textarea
                rows={2}
                value={draft.creatorProfile.persona}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    creatorProfile: { ...prev.creatorProfile, persona: e.target.value },
                  }))
                }
                className="w-full p-3 rounded-xl border text-xs outline-none"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                核心目标受众
              </label>
              <input
                value={draft.creatorProfile.targetAudience}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    creatorProfile: { ...prev.creatorProfile, targetAudience: e.target.value },
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border text-xs outline-none"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                偏好表达文风
              </label>
              <input
                value={draft.creatorProfile.toneStyle}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    creatorProfile: { ...prev.creatorProfile, toneStyle: e.target.value },
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border text-xs outline-none"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>
                全局禁用 AI 套话词（所有转换插件自动避开这些词）
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                {draft.creatorProfile.bannedWords.map((word) => (
                  <span
                    key={word}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {word}
                    <button
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          creatorProfile: {
                            ...prev.creatorProfile,
                            bannedWords: prev.creatorProfile.bannedWords.filter((w) => w !== word),
                          },
                        }))
                      }
                      className="hover:opacity-60 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={newBannedWord}
                  onChange={(e) => setNewBannedWord(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newBannedWord.trim()) {
                      setDraft((prev) => ({
                        ...prev,
                        creatorProfile: {
                          ...prev.creatorProfile,
                          bannedWords: Array.from(
                            new Set([...prev.creatorProfile.bannedWords, newBannedWord.trim()])
                          ),
                        },
                      }));
                      setNewBannedWord('');
                    }
                  }}
                  placeholder="输入禁用词回车添加…"
                  className="flex-1 px-3 py-2 rounded-xl border text-xs outline-none"
                  style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Plugin Manager */}
      {tab === 'plugins' && (
        <div
          className="rounded-2xl border p-5 space-y-4"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">独立转换插件模组管理（vault/plugins/*.json）</h2>
              <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                内置保留最常用的 6 个主力平台与方法论插件，未来任意平台（小红书/知乎/播客/PPT）均可零代码新建或导入 JSON 模组。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={importRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={handleImportPluginFile}
              />
              <button
                onClick={() => importRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer"
                style={{ borderColor: 'var(--border-strong)', background: 'var(--bg-canvas)' }}
              >
                <Upload className="w-3.5 h-3.5" /> 导入 JSON 插件
              </button>
              <button
                onClick={() => {
                  setEditingPlugin(null);
                  setEditorOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium text-white cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                <Plus className="w-3.5 h-3.5" /> 新建插件
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {plugins.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold">{p.name}</span>
                    <span
                      className="text-[10px] font-mono-code px-1.5 py-0.5 rounded"
                      style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                    >
                      {p.id}.json
                    </span>
                    {p.builtin && (
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded"
                        style={{ background: 'var(--pine-soft)', color: 'var(--pine)' }}
                      >
                        内置默认
                      </span>
                    )}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {p.description}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={async () => {
                      await api.updatePlugin(p.id, { ...p, enabled: !p.enabled });
                      await loadPlugins();
                      onPluginsChanged();
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer border"
                    style={{
                      background: p.enabled ? 'var(--pine-soft)' : 'var(--bg-subtle)',
                      borderColor: p.enabled ? 'var(--pine)' : 'var(--border-subtle)',
                      color: p.enabled ? 'var(--pine)' : 'var(--text-muted)',
                    }}
                  >
                    {p.enabled ? '已启用' : '已停用'}
                  </button>

                  <button
                    onClick={() => {
                      setEditingPlugin(p);
                      setEditorOpen(true);
                    }}
                    className="p-1.5 rounded-lg border cursor-pointer hover:opacity-80"
                    style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                    title="编辑插件"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => handleExportPlugin(p)}
                    className="p-1.5 rounded-lg border cursor-pointer hover:opacity-80"
                    style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                    title="导出 JSON 分享"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>

                  {p.builtin ? (
                    <button
                      onClick={async () => {
                        await api.resetPlugin(p.id);
                        await loadPlugins();
                        onPluginsChanged();
                        setSavedMsg(`已将「${p.name}」恢复为默认模板`);
                      }}
                      className="p-1.5 rounded-lg border cursor-pointer hover:opacity-80"
                      style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                      title="恢复默认模板"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      onClick={async () => {
                        if (!window.confirm(`确认删除自定义插件「${p.name}」？`)) return;
                        await api.deletePlugin(p.id);
                        await loadPlugins();
                        onPluginsChanged();
                      }}
                      className="p-1.5 rounded-lg border cursor-pointer hover:opacity-80"
                      style={{
                        background: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--accent)',
                      }}
                      title="删除插件"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <PluginEditorModal
        open={editorOpen}
        initial={editingPlugin}
        onClose={() => setEditorOpen(false)}
        onSave={async (plugin, isNew) => {
          if (isNew) await api.createPlugin(plugin);
          else await api.updatePlugin(plugin.id, plugin);
          await loadPlugins();
          onPluginsChanged();
        }}
      />
    </div>
  );
};
