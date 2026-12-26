import type {
  AppConfig,
  AtomCard,
  DeepResearchJob,
  DerivedOutput,
  GraphData,
  InboxFileItem,
  LlmTestResult,
  PlatformKey,
  ReportDetail,
  ReportSummary,
  TopicSharpenResult,
  TransformerPlugin,
  VaultStats,
} from '@shared/types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let msg = `请求失败 (${res.status})`;
    try {
      const err = (await res.json()) as { error?: string };
      if (err.error) msg = err.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getStats: () => request<VaultStats>('/api/stats'),

  getConfig: () => request<AppConfig>('/api/config'),
  saveConfig: (config: AppConfig) =>
    request<AppConfig>('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    }),
  testConfig: async (llm: Partial<AppConfig['llm']>): Promise<LlmTestResult> => {
    const res = await fetch('/api/config/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(llm),
    });
    try {
      return (await res.json()) as LlmTestResult;
    } catch {
      return { ok: false, error: `测试请求异常 (${res.status})` };
    }
  },
  fetchModels: (llm: Partial<AppConfig['llm']>) =>
    request<{ models: string[]; source: string }>('/api/config/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(llm),
    }),
  openLocalFile: (payload: {
    relPath?: string;
    target?: 'file' | 'folder' | 'reports-dir' | 'inbox-dir' | 'outputs-dir' | 'plugins-dir';
  }) =>
    request<{ ok: boolean; absPath: string }>('/api/files/open', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  listInbox: () => request<{ files: InboxFileItem[] }>('/api/inbox'),
  ingestInboxFile: (fileName: string, removeAfter = true) =>
    request<{ report: ReportDetail; usedHeuristic: boolean }>('/api/inbox/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName, removeAfter }),
    }),
  deleteInboxFile: (fileName: string) =>
    request<{ ok: boolean }>(`/api/inbox/${encodeURIComponent(fileName)}`, {
      method: 'DELETE',
    }),

  listReports: (params?: {
    q?: string;
    domain?: string;
    assetType?: string;
    status?: string;
    unpubPlatform?: string;
  }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.domain && params.domain !== 'ALL') sp.set('domain', params.domain);
    if (params?.assetType && params.assetType !== 'ALL')
      sp.set('assetType', params.assetType);
    if (params?.status && params.status !== 'ALL') sp.set('status', params.status);
    if (params?.unpubPlatform && params.unpubPlatform !== 'ALL')
      sp.set('unpubPlatform', params.unpubPlatform);
    const qs = sp.toString();
    return request<{ reports: ReportSummary[] }>(`/api/reports${qs ? `?${qs}` : ''}`);
  },

  getReport: (id: string) => request<ReportDetail>(`/api/reports/${encodeURIComponent(id)}`),

  updateReport: (id: string, patch: Record<string, unknown>) =>
    request<ReportDetail>(`/api/reports/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }),

  deleteReport: (id: string) =>
    request<{ ok: boolean }>(`/api/reports/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  redissectReport: (id: string) =>
    request<{ report: ReportDetail; usedHeuristic: boolean }>(
      `/api/reports/${encodeURIComponent(id)}/redissect`,
      { method: 'POST' }
    ),

  ingestFiles: async (files: File[]) => {
    const fd = new FormData();
    for (const f of files) fd.append('files', f);
    return request<{
      results: Array<{ report: ReportDetail; usedHeuristic: boolean }>;
      errors: Array<{ fileName: string; error: string }>;
    }>('/api/reports/ingest-file', { method: 'POST', body: fd });
  },

  ingestText: (payload: { title?: string; text: string; html?: string }) =>
    request<{ report: ReportDetail; usedHeuristic: boolean }>('/api/reports/ingest-text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  listAtoms: (params?: {
    q?: string;
    type?: string;
    domain?: string;
    reportId?: string;
    starredOnly?: boolean;
  }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.type && params.type !== 'ALL') sp.set('type', params.type);
    if (params?.domain && params.domain !== 'ALL') sp.set('domain', params.domain);
    if (params?.reportId) sp.set('reportId', params.reportId);
    if (params?.starredOnly) sp.set('starredOnly', 'true');
    const qs = sp.toString();
    return request<{ atoms: AtomCard[] }>(`/api/atoms${qs ? `?${qs}` : ''}`);
  },

  toggleAtomStar: (id: string) =>
    request<AtomCard>(`/api/atoms/${encodeURIComponent(id)}/star`, { method: 'POST' }),

  getGraph: () => request<GraphData>('/api/graph'),

  listPlugins: () => request<{ plugins: TransformerPlugin[] }>('/api/plugins'),
  createPlugin: (plugin: TransformerPlugin) =>
    request<TransformerPlugin>('/api/plugins', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plugin),
    }),
  updatePlugin: (id: string, plugin: TransformerPlugin) =>
    request<TransformerPlugin>(`/api/plugins/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plugin),
    }),
  deletePlugin: (id: string) =>
    request<{ ok: boolean }>(`/api/plugins/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  resetPlugin: (id: string) =>
    request<TransformerPlugin>(`/api/plugins/${encodeURIComponent(id)}/reset`, {
      method: 'POST',
    }),

  listOutputs: (reportId?: string) =>
    request<{ outputs: DerivedOutput[] }>(
      `/api/outputs${reportId ? `?reportId=${encodeURIComponent(reportId)}` : ''}`
    ),
  saveOutput: (payload: {
    reportIds: string[];
    atomIds: string[];
    pluginId: string;
    pluginName: string;
    platform: PlatformKey;
    title: string;
    content: string;
    outputType: TransformerPlugin['outputType'];
    params: Record<string, string>;
  }) =>
    request<DerivedOutput>('/api/outputs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteOutput: (id: string) =>
    request<{ ok: boolean }>(`/api/outputs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  sharpenTopic: (payload: {
    topic: string;
    goal: string;
    sourcePrefs: string[];
    platforms: string[];
  }) =>
    request<TopicSharpenResult>('/api/topic/sharpen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  runFastResearch: (payload: { topic: string; prompt: string }) =>
    request<{ report: ReportDetail }>('/api/research/fast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  startDeepResearch: (payload: { topic: string; prompt: string }) =>
    request<{ job: DeepResearchJob }>('/api/research/deep', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  listResearchJobs: () => request<{ jobs: DeepResearchJob[] }>('/api/research/jobs'),
  pollResearchJob: (id: string) =>
    request<{ job: DeepResearchJob; report?: ReportDetail }>(
      `/api/research/jobs/${encodeURIComponent(id)}/poll`,
      { method: 'POST' }
    ),

  async streamTransform(
    payload: {
      pluginId: string;
      reportIds: string[];
      atomIds: string[];
      params: Record<string, string>;
      customInstruction?: string;
    },
    handlers: {
      onChunk: (text: string) => void;
      onDone: () => void;
      onError: (msg: string) => void;
    },
    signal?: AbortSignal
  ): Promise<void> {
    const res = await fetch('/api/transform/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });

    if (!res.ok || !res.body) {
      let msg = `生成失败 (${res.status})`;
      try {
        const err = (await res.json()) as { error?: string };
        if (err.error) msg = err.error;
      } catch {
        // ignore
      }
      handlers.onError(msg);
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let currentEvent = 'chunk';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
          continue;
        }
        if (line.startsWith('data:')) {
          const dataStr = line.slice(5).trim();
          if (!dataStr) continue;
          try {
            const parsed = JSON.parse(dataStr) as { text?: string; message?: string };
            if (currentEvent === 'chunk' && parsed.text) {
              handlers.onChunk(parsed.text);
            } else if (currentEvent === 'error') {
              handlers.onError(parsed.message || '流式生成发生错误');
            } else if (currentEvent === 'done') {
              handlers.onDone();
            }
          } catch {
            // ignore
          }
        }
      }
    }
    handlers.onDone();
  },
};
