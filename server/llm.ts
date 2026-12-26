import type { LlmConfig, LlmTestResult } from '../shared/types';

export interface ChatRequest {
  system: string;
  user: string;
  temperature?: number;
  jsonMode?: boolean;
  maxTokens?: number;
}

export function isLlmConfigured(llm: LlmConfig): boolean {
  if (llm.provider === 'gemini') {
    return Boolean((llm.geminiApiKey || llm.apiKey).trim());
  }
  if (llm.provider === 'minimax') {
    return Boolean(llm.apiKey.trim() && llm.model.trim());
  }
  return Boolean(llm.apiKey.trim() && llm.baseUrl.trim() && llm.model.trim());
}

function normalizeOpenAiUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (
    trimmed.endsWith('/chat/completions') ||
    trimmed.endsWith('/text/chatcompletion_v2')
  ) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

function normalizeAnthropicUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/messages')) return trimmed;
  if (trimmed.endsWith('/v1')) return `${trimmed}/messages`;
  return `${trimmed}/v1/messages`;
}

export function resolveChatEndpoint(llm: LlmConfig): string {
  if (llm.provider === 'gemini') {
    const model = llm.model.trim() || 'gemini-2.5-flash';
    return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  }
  if (llm.provider === 'minimax') {
    const base = (llm.baseUrl || 'https://api.minimaxi.com/v1').trim();
    return /\/anthropic\b/i.test(base)
      ? normalizeAnthropicUrl(base)
      : normalizeOpenAiUrl(base);
  }
  return normalizeOpenAiUrl(llm.baseUrl);
}

function clampMiniMaxTemp(temp?: number): number {
  const raw = temp ?? 0.5;
  // MiniMax APIs require temperature strictly in (0.0, 1.0]
  return Math.max(0.01, Math.min(1.0, raw));
}

function stripThinkTags(text: string): string {
  // Only strip properly closed <think>...</think> blocks; never wipe unclosed text into empty string
  const stripped = text.replace(/<think>[\s\S]*?<\/think>\s*/gi, '').trim();
  if (stripped) return stripped;
  // If entire string was an unclosed <think> block due to max_tokens truncation, strip opening tag so caller sees content
  return text.replace(/^<think>\s*/i, '').trim();
}

interface OpenAiLikeResponse {
  error?: { message?: string; code?: string | number };
  base_resp?: { status_code?: number; status_msg?: string };
  reply?: string;
  choices?: Array<{
    finish_reason?: string;
    text?: string;
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
      reasoning_content?: string;
      reasoning?: string;
    };
    messages?: Array<{ text?: string }>;
  }>;
}

function extractOpenAiResponseText(
  data: OpenAiLikeResponse,
  providerLabel: string,
  allowReasoningFallback = false
): { text: string; warning?: string } {
  if (data.error?.message) {
    throw new Error(`${providerLabel} 返回错误: ${data.error.message}`);
  }
  if (data.base_resp && data.base_resp.status_code && data.base_resp.status_code !== 0) {
    throw new Error(
      `${providerLabel} 错误 (${data.base_resp.status_code}): ${data.base_resp.status_msg || '请检查 API Key、模型名与国内外站点域名是否匹配'}`
    );
  }

  const choice = data.choices?.[0];
  let rawContent = '';
  const msgContent = choice?.message?.content;

  if (typeof msgContent === 'string') {
    rawContent = msgContent;
  } else if (Array.isArray(msgContent)) {
    rawContent = msgContent
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('');
  }

  if (!rawContent && choice?.text) {
    rawContent = choice.text;
  }
  if (!rawContent && choice?.messages?.[0]?.text) {
    rawContent = choice.messages[0].text;
  }
  if (!rawContent && data.reply) {
    rawContent = data.reply;
  }

  const cleaned = rawContent ? stripThinkTags(rawContent) : '';
  if (cleaned) {
    return { text: cleaned };
  }

  // Reasoning models (MiniMax M2.5/M4, DeepSeek-R1, QwQ) may emit reasoning_content before final content
  const reasoning = (
    choice?.message?.reasoning_content ||
    choice?.message?.reasoning ||
    ''
  ).trim();
  if (reasoning && allowReasoningFallback) {
    return {
      text: reasoning.slice(0, 120),
      warning:
        '该模型为深度思考模型，测试阶段仅返回了思考内容（已确认接口鉴权与调用正常，实际生成会自动分配充足 token）。',
    };
  }

  const finishReason = choice?.finish_reason ? `finish_reason=${choice.finish_reason}` : '无 choices';
  const preview = JSON.stringify(data).slice(0, 260);
  throw new Error(
    `${providerLabel} 返回正文为空（${finishReason}）。原始响应摘要：${preview}`
  );
}

interface AnthropicLikeResponse {
  error?: { type?: string; message?: string };
  base_resp?: { status_code?: number; status_msg?: string };
  stop_reason?: string;
  content?: Array<{ type?: string; text?: string; thinking?: string }>;
}

function extractAnthropicResponseText(
  data: AnthropicLikeResponse,
  providerLabel: string,
  allowThinkingFallback = false
): { text: string; warning?: string } {
  if (data.error?.message) {
    throw new Error(`${providerLabel} 返回错误: ${data.error.message}`);
  }
  if (data.base_resp && data.base_resp.status_code && data.base_resp.status_code !== 0) {
    throw new Error(
      `${providerLabel} 错误 (${data.base_resp.status_code}): ${data.base_resp.status_msg || '请检查 API Key 与站点是否匹配'}`
    );
  }

  const textBlocks =
    data.content
      ?.filter((b) => b.type === 'text' && typeof b.text === 'string' && b.text.trim())
      .map((b) => b.text!)
      .join('') ?? '';

  if (textBlocks.trim()) {
    return { text: stripThinkTags(textBlocks) };
  }

  const thinkingBlocks =
    data.content
      ?.filter((b) => b.type === 'thinking' && typeof b.thinking === 'string')
      .map((b) => b.thinking!)
      .join('') ?? '';

  if (thinkingBlocks.trim() && allowThinkingFallback) {
    return {
      text: thinkingBlocks.trim().slice(0, 120),
      warning:
        '检测到模型处于深度思考模式，接口连通正常（正式内容转换会自动分配 8192 tokens 输出完整正文）。',
    };
  }

  const preview = JSON.stringify(data).slice(0, 260);
  throw new Error(
    `${providerLabel} 返回正文为空（stop_reason=${data.stop_reason || 'unknown'}）。原始响应摘要：${preview}`
  );
}

async function chatCompletionDetailed(
  llm: LlmConfig,
  req: ChatRequest,
  allowReasoningFallback = false
): Promise<{ text: string; warning?: string; endpoint: string }> {
  if (!isLlmConfigured(llm)) {
    throw new Error('尚未配置大模型 API Key，请先填写 API Key 与模型名称。');
  }

  const endpoint = resolveChatEndpoint(llm);

  if (llm.provider === 'gemini') {
    const apiKey = (llm.geminiApiKey || llm.apiKey).trim();
    const model = llm.model.trim() || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const body: Record<string, unknown> = {
      systemInstruction: { parts: [{ text: req.system }] },
      contents: [{ role: 'user', parts: [{ text: req.user }] }],
      generationConfig: {
        temperature: req.temperature ?? 0.5,
        ...(req.maxTokens ? { maxOutputTokens: req.maxTokens } : {}),
        ...(req.jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API 请求失败 (${res.status}): ${errText.slice(0, 320)}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        finishReason?: string;
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
    };
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const text = parts
      .filter((p) => !p.thought && p.text)
      .map((p) => p.text ?? '')
      .join('')
      .trim();
    if (!text) {
      const thoughtText = parts.map((p) => p.text ?? '').join('').trim();
      if (thoughtText && allowReasoningFallback) {
        return {
          text: thoughtText.slice(0, 120),
          warning: 'Gemini 思考模型连接正常。',
          endpoint,
        };
      }
      throw new Error(
        `Gemini API 返回正文为空（finishReason=${data.candidates?.[0]?.finishReason || 'unknown'}）`
      );
    }
    return { text, endpoint };
  }

  if (llm.provider === 'minimax') {
    const base = (llm.baseUrl || 'https://api.minimaxi.com/v1').trim();
    const apiKey = llm.apiKey.trim();
    const model = llm.model.trim() || 'MiniMax-M4';
    const temp = clampMiniMaxTemp(req.temperature);

    if (/\/anthropic\b/i.test(base)) {
      const url = normalizeAnthropicUrl(base);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          Authorization: `Bearer ${apiKey}`,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: req.maxTokens ?? 4096,
          temperature: temp,
          system: req.system,
          messages: [{ role: 'user', content: req.user }],
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`MiniMax (Anthropic) 请求失败 (${res.status}): ${errText.slice(0, 320)}`);
      }

      const data = (await res.json()) as AnthropicLikeResponse;
      const extracted = extractAnthropicResponseText(
        data,
        'MiniMax (Anthropic)',
        allowReasoningFallback
      );
      return { ...extracted, endpoint: url };
    }

    const url = normalizeOpenAiUrl(base);
    const payload: Record<string, unknown> = {
      model,
      messages: [
        { role: 'system', content: req.system },
        { role: 'user', content: req.user },
      ],
      temperature: temp,
      ...(req.maxTokens ? { max_tokens: req.maxTokens } : {}),
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`MiniMax API 请求失败 (${res.status}): ${errText.slice(0, 320)}`);
    }

    const data = (await res.json()) as OpenAiLikeResponse;
    const extracted = extractOpenAiResponseText(data, 'MiniMax', allowReasoningFallback);
    return { ...extracted, endpoint: url };
  }

  // OpenAI-compatible protocol (DeepSeek / OpenAI / OpenRouter / SiliconFlow / Qwen / Ollama ...)
  const url = normalizeOpenAiUrl(llm.baseUrl);
  const payload: Record<string, unknown> = {
    model: llm.model.trim(),
    messages: [
      { role: 'system', content: req.system },
      { role: 'user', content: req.user },
    ],
    temperature: req.temperature ?? 0.5,
    ...(req.maxTokens ? { max_tokens: req.maxTokens } : {}),
  };

  if (req.jsonMode) {
    payload.response_format = { type: 'json_object' };
  }

  let res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${llm.apiKey.trim()}`,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok && req.jsonMode && res.status === 400) {
    delete payload.response_format;
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${llm.apiKey.trim()}`,
      },
      body: JSON.stringify(payload),
    });
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`大模型 API 请求失败 (${res.status}): ${errText.slice(0, 320)}`);
  }

  const data = (await res.json()) as OpenAiLikeResponse;
  const extracted = extractOpenAiResponseText(data, '大模型 API', allowReasoningFallback);
  return { ...extracted, endpoint: url };
}

export async function chatCompletion(llm: LlmConfig, req: ChatRequest): Promise<string> {
  const { text } = await chatCompletionDetailed(llm, req, false);
  return text;
}

export async function* streamChatCompletion(
  llm: LlmConfig,
  req: ChatRequest
): AsyncGenerator<string, void, unknown> {
  if (!isLlmConfigured(llm)) {
    throw new Error('尚未配置大模型 API Key，请先前往「设置」页面填写。');
  }

  if (llm.provider === 'gemini') {
    const apiKey = (llm.geminiApiKey || llm.apiKey).trim();
    const model = llm.model.trim() || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.system }] },
        contents: [{ role: 'user', parts: [{ text: req.user }] }],
        generationConfig: {
          temperature: req.temperature ?? 0.65,
          ...(req.maxTokens ? { maxOutputTokens: req.maxTokens } : {}),
        },
      }),
    });

    if (!res.ok || !res.body) {
      const errText = await res.text();
      throw new Error(`Gemini 流式请求失败 (${res.status}): ${errText.slice(0, 320)}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(jsonStr) as {
            candidates?: Array<{
              content?: { parts?: Array<{ text?: string; thought?: boolean }> };
            }>;
          };
          const chunk =
            parsed.candidates?.[0]?.content?.parts
              ?.filter((p) => !p.thought && p.text)
              .map((p) => p.text ?? '')
              .join('') ?? '';
          if (chunk) yield chunk;
        } catch {
          // ignore partial SSE JSON
        }
      }
    }
    return;
  }

  if (llm.provider === 'minimax') {
    const base = (llm.baseUrl || 'https://api.minimaxi.com/v1').trim();
    const apiKey = llm.apiKey.trim();
    const model = llm.model.trim() || 'MiniMax-M4';
    const temp = clampMiniMaxTemp(req.temperature ?? 0.65);

    if (/\/anthropic\b/i.test(base)) {
      const url = normalizeAnthropicUrl(base);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          Authorization: `Bearer ${apiKey}`,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: req.maxTokens ?? 8192,
          temperature: temp,
          system: req.system,
          messages: [{ role: 'user', content: req.user }],
          stream: true,
        }),
      });

      if (!res.ok || !res.body) {
        const errText = await res.text();
        throw new Error(`MiniMax 流式请求失败 (${res.status}): ${errText.slice(0, 320)}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;
          try {
            const parsed = JSON.parse(jsonStr) as {
              type?: string;
              delta?: { type?: string; text?: string };
              error?: { message?: string };
            };
            if (parsed.type === 'error' && parsed.error?.message) {
              throw new Error(parsed.error.message);
            }
            if (
              parsed.type === 'content_block_delta' &&
              parsed.delta?.type === 'text_delta' &&
              parsed.delta.text
            ) {
              yield parsed.delta.text;
            }
          } catch (e) {
            if (e instanceof Error && !e.message.includes('JSON')) throw e;
          }
        }
      }
      return;
    }

    const url = normalizeOpenAiUrl(base);
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: req.system },
          { role: 'user', content: req.user },
        ],
        temperature: temp,
        stream: true,
        ...(req.maxTokens ? { max_tokens: req.maxTokens } : {}),
      }),
    });

    if (!res.ok || !res.body) {
      const errText = await res.text();
      throw new Error(`MiniMax 流式请求失败 (${res.status}): ${errText.slice(0, 320)}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let inThink = false;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(jsonStr) as {
            base_resp?: { status_code?: number; status_msg?: string };
            choices?: Array<{ delta?: { content?: string } }>;
          };
          if (parsed.base_resp?.status_code && parsed.base_resp.status_code !== 0) {
            throw new Error(
              `MiniMax 错误 (${parsed.base_resp.status_code}): ${parsed.base_resp.status_msg || ''}`
            );
          }
          let delta = parsed.choices?.[0]?.delta?.content ?? '';
          if (!delta) continue;
          if (delta.includes('<think>')) {
            inThink = true;
            delta = delta.split('<think>')[0];
          }
          if (inThink) {
            if (delta.includes('</think>')) {
              inThink = false;
              delta = delta.split('</think>').slice(1).join('');
            } else {
              continue;
            }
          }
          if (delta) yield delta;
        } catch (e) {
          if (e instanceof Error && e.message.startsWith('MiniMax 错误')) throw e;
        }
      }
    }
    return;
  }

  // OpenAI-compatible SSE stream
  const url = normalizeOpenAiUrl(llm.baseUrl);
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${llm.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: llm.model.trim(),
      messages: [
        { role: 'system', content: req.system },
        { role: 'user', content: req.user },
      ],
      temperature: req.temperature ?? 0.65,
      stream: true,
      ...(req.maxTokens ? { max_tokens: req.maxTokens } : {}),
    }),
  });

  if (!res.ok || !res.body) {
    const errText = await res.text();
    throw new Error(`大模型流式请求失败 (${res.status}): ${errText.slice(0, 320)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr || jsonStr === '[DONE]') continue;
      try {
        const parsed = JSON.parse(jsonStr) as {
          base_resp?: { status_code?: number; status_msg?: string };
          choices?: Array<{ delta?: { content?: string } }>;
        };
        if (parsed.base_resp?.status_code && parsed.base_resp.status_code !== 0) {
          throw new Error(
            `API 错误 (${parsed.base_resp.status_code}): ${parsed.base_resp.status_msg || ''}`
          );
        }
        const delta = parsed.choices?.[0]?.delta?.content ?? '';
        if (delta) yield delta;
      } catch (e) {
        if (e instanceof Error && e.message.startsWith('API 错误')) throw e;
      }
    }
  }
}

function buildTroubleshootingHints(llm: LlmConfig, errMessage: string): string[] {
  const hints: string[] = [];
  if (llm.provider === 'minimax' || /minimax/i.test(llm.baseUrl)) {
    hints.push(
      'MiniMax 国内开放平台 (platform.minimaxi.com) 的 Key 必须配 https://api.minimaxi.com/v1（或 /anthropic）；国际站 (minimax.io) 必须配 https://api.minimax.io/v1。'
    );
    hints.push(
      '如果你购买的是 MiniMax Coding Plan / 订阅套餐 Key，请优先切换为「国内 Anthropic 路由」或检查账号权限对应的模型代号（如 MiniMax-M2.5 / MiniMax-M4）。'
    );
  }
  if (/401|403|invalid|auth|key/i.test(errMessage)) {
    hints.push('鉴权未通过：请检查 API Key 是否完整复制、前后无多余空格或是否已过期/欠费。');
  }
  if (/404|model|not found/i.test(errMessage)) {
    hints.push('模型或路径不存在：点击「拉取可用模型」核对当前 Key 有权限调用的精确模型 ID。');
  }
  if (/为空|length/i.test(errMessage)) {
    hints.push(
      '如果该模型为深度思考模型，请确认路由地址正确，或尝试更换普通对话模型 / Anthropic 路由再试。'
    );
  }
  if (hints.length === 0) {
    hints.push('请确认本机网络可访问目标 Base URL（海外节点需开启代理），并核对协议类型与模型 ID。');
  }
  return hints;
}

export async function testLlmConnection(llm: LlmConfig): Promise<LlmTestResult> {
  const start = Date.now();
  const endpoint = resolveChatEndpoint(llm);
  try {
    // Generous maxTokens (512) so reasoning models (MiniMax-M4/M2.5, DeepSeek-R1, Gemini Thinking)
    // can complete internal thinking and still return the final greeting cleanly.
    const { text, warning } = await chatCompletionDetailed(
      llm,
      {
        system: 'You are a concise assistant. Reply directly in one short Chinese sentence without extra explanation.',
        user: '你好，请直接回复：研铸 API 连接正常',
        temperature: llm.provider === 'minimax' ? 0.1 : 0.2,
        maxTokens: 512,
      },
      true
    );
    return {
      ok: true,
      latencyMs: Date.now() - start,
      endpoint,
      model: llm.model,
      reply: text.trim().slice(0, 140),
      warning,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      latencyMs: Date.now() - start,
      endpoint,
      model: llm.model,
      error: message,
      hints: buildTroubleshootingHints(llm, message),
    };
  }
}

export async function fetchAvailableModels(llm: LlmConfig): Promise<{
  models: string[];
  source: string;
}> {
  if (llm.provider === 'gemini') {
    const apiKey = (llm.geminiApiKey || llm.apiKey).trim();
    if (!apiKey) throw new Error('请先填写 API Key');
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    if (!res.ok) {
      throw new Error(`拉取 Gemini 模型列表失败 (${res.status})`);
    }
    const data = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const models = (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => (m.name || '').replace(/^models\//, ''))
      .filter(Boolean);
    return { models, source: 'Google Gemini API' };
  }

  const apiKey = llm.apiKey.trim();
  if (!apiKey) throw new Error('请先填写 API Key');

  // Construct /models endpoint from baseUrl
  let base = (
    llm.baseUrl || (llm.provider === 'minimax' ? 'https://api.minimaxi.com/v1' : '')
  )
    .trim()
    .replace(/\/+$/, '');
  if (!base) throw new Error('请先填写 Base URL');
  base = base
    .replace(/\/chat\/completions$/i, '')
    .replace(/\/text\/chatcompletion_v2$/i, '')
    .replace(/\/anthropic(?:\/v1)?(?:\/messages)?$/i, '/v1');

  const modelsUrl = base.endsWith('/models') ? base : `${base}/models`;
  const res = await fetch(modelsUrl, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  });

  if (!res.ok) {
    // MiniMax /models endpoint is not always enabled on all regions; provide curated list gracefully
    if (llm.provider === 'minimax' || /minimax/i.test(base)) {
      return {
        models: [
          'MiniMax-M4',
          'MiniMax-M4-Highspeed',
          'MiniMax-M3.1-Flash',
          'MiniMax-M3',
          'MiniMax-M2.5',
          'MiniMax-M2.5-highspeed',
          'MiniMax-M2.1',
          'MiniMax-Text-01',
        ],
        source: 'MiniMax 官方常用模型清单（该节点未开放 /models 枚举接口）',
      };
    }
    const errText = await res.text();
    throw new Error(`拉取模型列表失败 (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    data?: Array<{ id?: string }>;
    models?: Array<{ id?: string }>;
  };
  const list = (data.data ?? data.models ?? [])
    .map((m) => m.id || '')
    .filter(Boolean)
    .sort();

  if (list.length === 0 && llm.provider === 'minimax') {
    return {
      models: [
        'MiniMax-M4',
        'MiniMax-M4-Highspeed',
        'MiniMax-M3.1-Flash',
        'MiniMax-M3',
        'MiniMax-M2.5',
        'MiniMax-Text-01',
      ],
      source: 'MiniMax 官方常用模型清单',
    };
  }

  return { models: list, source: modelsUrl };
}

export function extractJsonFromText<T>(raw: string): T {
  const noThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenced = noThink.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : noThink;

  try {
    return JSON.parse(candidate) as T;
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error('模型返回的 JSON 格式解析失败');
  }
}

// --- Gemini Interactions API (Official Deep Research Agent) ---

export async function startGeminiDeepResearch(
  geminiApiKey: string,
  prompt: string,
  agent: string
): Promise<{ interactionId: string; status: string }> {
  const key = geminiApiKey.trim();
  if (!key) {
    throw new Error('未填写 Gemini API Key，无法调用官方 Deep Research API。');
  }

  const res = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/interactions',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify({
        input: prompt,
        agent: agent || 'deep-research-preview-04-2026',
        background: true,
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini Deep Research API 启动失败 (${res.status}): ${errText.slice(0, 400)}`);
  }

  const data = (await res.json()) as { id?: string; name?: string; status?: string };
  const interactionId = data.id || data.name?.split('/').pop() || '';
  if (!interactionId) {
    throw new Error('Gemini Deep Research API 未返回任务 ID');
  }

  return {
    interactionId,
    status: data.status || 'in_progress',
  };
}

export async function pollGeminiDeepResearch(
  geminiApiKey: string,
  interactionId: string
): Promise<{
  status: 'in_progress' | 'completed' | 'failed';
  thoughtSummary?: string;
  reportText?: string;
  error?: string;
}> {
  const key = geminiApiKey.trim();
  if (!key) {
    throw new Error('未填写 Gemini API Key');
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/interactions/${encodeURIComponent(interactionId)}`,
    {
      headers: {
        'x-goog-api-key': key,
      },
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`轮询 Deep Research 任务失败 (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    status?: string;
    error?: { message?: string } | string;
    outputs?: Array<{ text?: string; type?: string; content?: Array<{ text?: string }> }>;
    steps?: Array<{ type?: string; summary?: string; content?: Array<{ text?: string }> }>;
  };

  const rawStatus = (data.status || '').toLowerCase();
  if (rawStatus === 'failed' || rawStatus === 'error' || rawStatus === 'cancelled') {
    const errMsg =
      typeof data.error === 'string'
        ? data.error
        : data.error?.message || `任务状态异常: ${data.status}`;
    return { status: 'failed', error: errMsg };
  }

  if (rawStatus === 'completed' || rawStatus === 'succeeded') {
    let reportText = '';
    if (Array.isArray(data.outputs) && data.outputs.length > 0) {
      const lastOut = data.outputs[data.outputs.length - 1];
      reportText =
        lastOut.text ||
        lastOut.content?.map((c) => c.text ?? '').join('\n') ||
        '';
    }
    if (!reportText && Array.isArray(data.steps) && data.steps.length > 0) {
      const lastStep = data.steps[data.steps.length - 1];
      reportText = lastStep.content?.map((c) => c.text ?? '').join('\n') || '';
    }
    return { status: 'completed', reportText };
  }

  let thoughtSummary: string | undefined;
  if (Array.isArray(data.steps) && data.steps.length > 0) {
    const last = data.steps[data.steps.length - 1];
    thoughtSummary =
      last.summary || last.content?.map((c) => c.text ?? '').join(' ').slice(0, 180);
  }

  return {
    status: 'in_progress',
    thoughtSummary,
  };
}
