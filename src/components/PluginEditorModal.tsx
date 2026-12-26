import React, { useEffect, useState } from 'react';
import type {
  PlatformKey,
  PluginOutputType,
  PluginParamDef,
  TransformerPlugin,
} from '@shared/types';
import { Plus, Trash2, X } from 'lucide-react';

interface Props {
  open: boolean;
  initial?: TransformerPlugin | null;
  onClose: () => void;
  onSave: (plugin: TransformerPlugin, isNew: boolean) => Promise<void>;
}

const EMPTY_PLUGIN: TransformerPlugin = {
  id: '',
  name: '',
  shortName: '',
  icon: 'Sparkles',
  platform: 'custom',
  description: '',
  outputType: 'markdown',
  builtin: false,
  enabled: true,
  version: '1.0.0',
  params: [
    {
      key: 'tone',
      label: '语气风格',
      type: 'select',
      options: ['深度克制', '犀利爆款', '轻松口语'],
      defaultValue: '深度克制',
    },
  ],
  systemPrompt:
    '你是一位专业内容转换专家。请严格基于提供的原始研究素材进行改写，保留关键数据与案例溯源，杜绝空泛套话。',
  userPromptTemplate:
    '请基于以下研究素材，按【{{tone}}】风格输出目标内容：\n\n1. 核心标题\n2. 主体结构\n3. 论据出处核对',
  antiSlopRules: ['严禁编造原报告中不存在的数据和人物案例'],
};

export const PluginEditorModal: React.FC<Props> = ({ open, initial, onClose, onSave }) => {
  const [form, setForm] = useState<TransformerPlugin>(EMPTY_PLUGIN);
  const [rulesText, setRulesText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isNew = !initial;

  useEffect(() => {
    if (open) {
      const base = initial ? structuredClone(initial) : structuredClone(EMPTY_PLUGIN);
      setForm(base);
      setRulesText((base.antiSlopRules || []).join('\n'));
      setError('');
    }
  }, [open, initial]);

  if (!open) return null;

  const updateParam = (idx: number, patch: Partial<PluginParamDef>) => {
    setForm((prev) => {
      const next = [...prev.params];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, params: next };
    });
  };

  const addParam = () => {
    setForm((prev) => ({
      ...prev,
      params: [
        ...prev.params,
        {
          key: `param${prev.params.length + 1}`,
          label: '自定义参数',
          type: 'text',
          defaultValue: '',
          placeholder: '输入说明…',
        },
      ],
    }));
  };

  const removeParam = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      params: prev.params.filter((_, i) => i !== idx),
    }));
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      setError('请填写插件名称');
      return;
    }
    if (!form.systemPrompt.trim()) {
      setError('请填写系统提示词（System Prompt）');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const pluginId =
        form.id.trim() ||
        `plugin-${form.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || Date.now()}`;
      await onSave(
        {
          ...form,
          id: pluginId,
          shortName: form.shortName.trim() || form.name.trim().slice(0, 6),
          antiSlopRules: rulesText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        },
        isNew
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存插件失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]">
      <div
        className="w-full max-w-3xl rounded-2xl border overflow-hidden flex flex-col max-h-[88vh]"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <div
          className="flex items-center justify-between px-6 py-4 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <h2 className="text-lg font-bold">
              {isNew ? '新建独立转换插件模组' : `编辑插件：${initial?.name}`}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              保存后直接写入本地 <span className="font-mono-code">vault/plugins/*.json</span>，随时可导出分享或热插拔
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm">
          {error && (
            <div
              className="p-3 rounded-xl text-xs border"
              style={{
                background: 'var(--accent-soft)',
                borderColor: 'var(--accent)',
                color: 'var(--accent)',
              }}
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                插件名称 *
              </label>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="例如：小红书爆款图文 / 播客双人对谈稿"
                className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                插件 ID（文件名）
              </label>
              <input
                value={form.id}
                disabled={!isNew}
                onChange={(e) => setForm({ ...form, id: e.target.value })}
                placeholder="例如：xiaohongshu-card（留空自动生成）"
                className="w-full px-3 py-2 rounded-xl border text-sm font-mono-code outline-none disabled:opacity-60"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                归属平台角标
              </label>
              <select
                value={form.platform}
                onChange={(e) =>
                  setForm({ ...form, platform: e.target.value as PlatformKey })
                }
                className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              >
                <option value="wechat">公众号 / 头条</option>
                <option value="douyin">抖音</option>
                <option value="youtube">YouTube</option>
                <option value="x">X (Twitter)</option>
                <option value="sop">实操 SOP</option>
                <option value="mindmap">方法论导图</option>
                <option value="custom">自定义平台/格式</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                输出渲染模式
              </label>
              <select
                value={form.outputType}
                onChange={(e) =>
                  setForm({ ...form, outputType: e.target.value as PluginOutputType })
                }
                className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              >
                <option value="markdown">标准 Markdown 排版</option>
                <option value="thread">推文串逐条卡片（用 --- 分隔每条）</option>
                <option value="checklist">可执行清单 Checklist</option>
                <option value="mermaid">Mermaid 可视化导图 + 导出 SVG</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
              插件简介
            </label>
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="简述该插件适合转换什么格式与受众"
              className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            />
          </div>

          {/* Dynamic params */}
          <div
            className="rounded-xl border p-4 space-y-3"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-canvas)' }}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold">可调参数表单（在模板中用 {'{{key}}'} 引用）</div>
              </div>
              <button
                type="button"
                onClick={addParam}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer"
                style={{ background: 'var(--bg-subtle)' }}
              >
                <Plus className="w-3.5 h-3.5" /> 添加参数
              </button>
            </div>

            {form.params.map((p, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 items-center rounded-lg border p-2.5 text-xs"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <input
                  value={p.key}
                  onChange={(e) => updateParam(idx, { key: e.target.value })}
                  placeholder="变量key"
                  className="col-span-2 px-2 py-1 rounded border font-mono-code"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
                <input
                  value={p.label}
                  onChange={(e) => updateParam(idx, { label: e.target.value })}
                  placeholder="显示名称"
                  className="col-span-3 px-2 py-1 rounded border"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
                <select
                  value={p.type}
                  onChange={(e) =>
                    updateParam(idx, {
                      type: e.target.value as 'select' | 'text',
                      options: e.target.value === 'select' ? p.options || ['选项A', '选项B'] : undefined,
                    })
                  }
                  className="col-span-2 px-2 py-1 rounded border"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <option value="select">下拉选择</option>
                  <option value="text">文本输入</option>
                </select>
                {p.type === 'select' ? (
                  <input
                    value={(p.options || []).join(',')}
                    onChange={(e) => {
                      const opts = e.target.value
                        .split(/[,，]/)
                        .map((s) => s.trim())
                        .filter(Boolean);
                      updateParam(idx, { options: opts, defaultValue: opts[0] || '' });
                    }}
                    placeholder="逗号分隔选项：A,B,C"
                    className="col-span-4 px-2 py-1 rounded border"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                ) : (
                  <input
                    value={p.defaultValue}
                    onChange={(e) => updateParam(idx, { defaultValue: e.target.value })}
                    placeholder="默认值"
                    className="col-span-4 px-2 py-1 rounded border"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                )}
                <button
                  type="button"
                  onClick={() => removeParam(idx)}
                  className="col-span-1 flex justify-center p-1 hover:opacity-75 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
              系统角色与铁律（System Prompt） *
            </label>
            <textarea
              rows={5}
              value={form.systemPrompt}
              onChange={(e) => setForm({ ...form, systemPrompt: e.target.value })}
              className="w-full p-3 rounded-xl border text-xs font-mono-code outline-none resize-y"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
              输出结构模板（User Prompt Template，支持 {'{{key}}'} 与 {'{{#key}}...{{/key}}'}）
            </label>
            <textarea
              rows={6}
              value={form.userPromptTemplate}
              onChange={(e) => setForm({ ...form, userPromptTemplate: e.target.value })}
              className="w-full p-3 rounded-xl border text-xs font-mono-code outline-none resize-y"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
              专属去 AI 味 / 防幻觉规则（每行一条）
            </label>
            <textarea
              rows={3}
              value={rulesText}
              onChange={(e) => setRulesText(e.target.value)}
              className="w-full p-3 rounded-xl border text-xs outline-none resize-y"
              style={{ background: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            />
          </div>
        </div>

        <div
          className="px-6 py-4 border-t flex items-center justify-end gap-2.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl border text-xs font-medium cursor-pointer"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
          >
            取消
          </button>
          <button
            disabled={saving}
            onClick={handleSubmit}
            className="px-5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer disabled:opacity-50"
            style={{ background: 'var(--accent)' }}
          >
            {saving ? '保存中…' : '保存插件模组'}
          </button>
        </div>
      </div>
    </div>
  );
};
