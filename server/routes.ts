import fs from 'node:fs';
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import type {
  AppConfig,
  AssetType,
  LifecycleStatus,
  PlatformKey,
  TransformerPlugin,
  VaultStats,
} from '../shared/types';
import {
  buildKnowledgeGraph,
  createReportWithAtoms,
  createResearchJob,
  deleteOutput,
  deleteReport,
  getAtomsByIds,
  getDb,
  getReportById,
  getResearchJob,
  listAtoms,
  listOutputs,
  listReports,
  listResearchJobs,
  replaceReportAtoms,
  saveDerivedOutput,
  toggleAtomStar,
  updateReportMeta,
  updateResearchJob,
} from './db';
import {
  deleteInboxFile,
  deletePlugin,
  listInboxFiles,
  loadAllPlugins,
  loadConfig,
  openVaultPath,
  resetBuiltinPlugin,
  resolveInboxFile,
  saveConfig,
  savePlugin,
} from './vault';
import { parseDocumentBuffer, parsePastedContent } from './parser';
import {
  buildPluginMessages,
  dissectReport,
  runFastResearch,
  sharpenTopic,
} from './ai-workflows';
import {
  fetchAvailableModels,
  isLlmConfigured,
  pollGeminiDeepResearch,
  startGeminiDeepResearch,
  streamChatCompletion,
  testLlmConnection,
} from './llm';

export function createApiRouter(): Hono {
  const api = new Hono();

  // --- Stats ---
  api.get('/stats', (c) => {
    const reports = listReports();
    const atoms = listAtoms();
    const outputs = listOutputs();
    const inbox = listInboxFiles();
    const plugins = loadAllPlugins();
    const config = loadConfig();

    const stats: VaultStats = {
      totalReports: reports.length,
      unminedReports: reports.filter((r) => r.status === '待挖掘').length,
      totalAtoms: atoms.length,
      totalOutputs: outputs.length,
      inboxCount: inbox.length,
      pluginCount: plugins.filter((p) => p.enabled).length,
      llmConfigured: isLlmConfigured(config.llm),
      geminiConfigured: Boolean(config.llm.geminiApiKey?.trim()),
    };
    return c.json(stats);
  });

  // --- Config ---
  api.get('/config', (c) => {
    return c.json(loadConfig());
  });

  api.put('/config', async (c) => {
    const body = (await c.req.json()) as AppConfig;
    const saved = saveConfig(body);
    return c.json(saved);
  });

  api.post('/config/test', async (c) => {
    const body = (await c.req.json()) as Partial<AppConfig['llm']>;
    const current = loadConfig();
    const testCfg = { ...current.llm, ...body };
    const result = await testLlmConnection(testCfg);
    return c.json(result, result.ok ? 200 : 400);
  });

  api.post('/config/models', async (c) => {
    const body = (await c.req.json()) as Partial<AppConfig['llm']>;
    const current = loadConfig();
    const testCfg = { ...current.llm, ...body };
    try {
      const result = await fetchAvailableModels(testCfg);
      return c.json(result);
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : String(err) },
        400
      );
    }
  });

  // --- Local Vault File Opener ---
  api.post('/files/open', async (c) => {
    const body = (await c.req.json()) as {
      relPath?: string;
      target?: 'file' | 'folder' | 'reports-dir' | 'inbox-dir' | 'outputs-dir' | 'plugins-dir';
    };
    try {
      const res = openVaultPath(body);
      return c.json({ ok: true, ...res });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : String(err) },
        400
      );
    }
  });

  // --- Inbox (vault/inbox/) ---
  api.get('/inbox', (c) => {
    return c.json({ files: listInboxFiles() });
  });

  api.post('/inbox/ingest', async (c) => {
    const { fileName, removeAfter = true } = (await c.req.json()) as {
      fileName: string;
      removeAfter?: boolean;
    };
    const absPath = resolveInboxFile(fileName);
    if (!absPath) {
      return c.json({ error: `收件箱中未找到文件: ${fileName}` }, 404);
    }

    try {
      const buffer = fs.readFileSync(absPath);
      const parsed = await parseDocumentBuffer(buffer, fileName);
      const config = loadConfig();
      const dissected = await dissectReport(parsed.markdown, parsed.title, config);

      const report = createReportWithAtoms(
        {
          title: dissected.title,
          domain: dissected.domain,
          assetType: dissected.assetType,
          tags: dissected.tags,
          oneLiner: dissected.oneLiner,
          highlights: dissected.highlights,
          sourceEngine: 'gemini-web',
          sourceFileName: fileName,
          content: parsed.markdown,
        },
        dissected.atoms
      );

      if (removeAfter) {
        deleteInboxFile(fileName);
      }

      return c.json({ report, usedHeuristic: dissected.usedHeuristic });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : '解析文件失败' },
        500
      );
    }
  });

  api.delete('/inbox/:fileName', (c) => {
    const fileName = c.req.param('fileName');
    deleteInboxFile(fileName);
    return c.json({ ok: true });
  });

  // --- Reports ---
  api.get('/reports', (c) => {
    const reports = listReports({
      q: c.req.query('q'),
      domain: c.req.query('domain'),
      assetType: c.req.query('assetType'),
      status: c.req.query('status'),
      unpubPlatform: c.req.query('unpubPlatform'),
    });
    return c.json({ reports });
  });

  api.get('/reports/:id', (c) => {
    const detail = getReportById(c.req.param('id'));
    if (!detail) return c.json({ error: '报告不存在' }, 404);
    return c.json(detail);
  });

  api.patch('/reports/:id', async (c) => {
    const patch = (await c.req.json()) as Partial<{
      title: string;
      domain: string;
      assetType: AssetType;
      status: LifecycleStatus;
      tags: string[];
      oneLiner: string;
      highlights: string[];
      publishedPlatforms: PlatformKey[];
      content: string;
    }>;
    const updated = updateReportMeta(c.req.param('id'), patch);
    if (!updated) return c.json({ error: '报告不存在' }, 404);
    return c.json(updated);
  });

  api.delete('/reports/:id', (c) => {
    const ok = deleteReport(c.req.param('id'));
    if (!ok) return c.json({ error: '报告不存在' }, 404);
    return c.json({ ok: true });
  });

  api.post('/reports/ingest-file', async (c) => {
    const form = await c.req.formData();
    const files = form.getAll('files');
    const single = form.get('file');
    const allFiles = [...files, ...(single ? [single] : [])].filter(
      (item): item is File => item instanceof File
    );

    if (allFiles.length === 0) {
      return c.json({ error: '未收到任何文件' }, 400);
    }

    const config = loadConfig();
    const results: Array<{ report: ReturnType<typeof createReportWithAtoms>; usedHeuristic: boolean }> = [];
    const errors: Array<{ fileName: string; error: string }> = [];

    for (const file of allFiles) {
      try {
        const buffer = Buffer.from(await file.arrayBuffer());
        const parsed = await parseDocumentBuffer(buffer, file.name);
        if (!parsed.markdown || parsed.markdown.length < 10) {
          throw new Error('文档解析后正文为空，请确认文件未加密且包含文字');
        }
        const dissected = await dissectReport(parsed.markdown, parsed.title, config);
        const report = createReportWithAtoms(
          {
            title: dissected.title,
            domain: dissected.domain,
            assetType: dissected.assetType,
            tags: dissected.tags,
            oneLiner: dissected.oneLiner,
            highlights: dissected.highlights,
            sourceEngine: 'gemini-web',
            sourceFileName: file.name,
            content: parsed.markdown,
          },
          dissected.atoms
        );
        results.push({ report, usedHeuristic: dissected.usedHeuristic });
      } catch (err) {
        errors.push({
          fileName: file.name,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return c.json({ results, errors });
  });

  api.post('/reports/ingest-text', async (c) => {
    const body = (await c.req.json()) as {
      title?: string;
      text: string;
      html?: string;
      sourceEngine?: 'gemini-web' | 'manual';
    };

    if (!body.text?.trim() && !body.html?.trim()) {
      return c.json({ error: '请粘贴报告内容' }, 400);
    }

    const parsed = parsePastedContent({
      text: body.text || '',
      html: body.html,
      title: body.title,
    });
    const config = loadConfig();
    const dissected = await dissectReport(parsed.markdown, parsed.title, config);

    const report = createReportWithAtoms(
      {
        title: dissected.title,
        domain: dissected.domain,
        assetType: dissected.assetType,
        tags: dissected.tags,
        oneLiner: dissected.oneLiner,
        highlights: dissected.highlights,
        sourceEngine: body.sourceEngine || 'gemini-web',
        content: parsed.markdown,
      },
      dissected.atoms
    );

    return c.json({ report, usedHeuristic: dissected.usedHeuristic });
  });

  api.post('/reports/:id/redissect', async (c) => {
    const id = c.req.param('id');
    const existing = getReportById(id);
    if (!existing) return c.json({ error: '报告不存在' }, 404);

    const config = loadConfig();
    if (!isLlmConfigured(config.llm)) {
      return c.json({ error: '请先在「设置」中填写大模型 API Key 再执行 AI 深度解剖。' }, 400);
    }

    const dissected = await dissectReport(existing.content, existing.title, config);
    updateReportMeta(id, {
      title: dissected.title,
      domain: dissected.domain,
      assetType: dissected.assetType,
      tags: dissected.tags,
      oneLiner: dissected.oneLiner,
      highlights: dissected.highlights,
    });
    replaceReportAtoms(id, dissected.atoms);
    return c.json({ report: getReportById(id), usedHeuristic: dissected.usedHeuristic });
  });

  // --- Atoms ---
  api.get('/atoms', (c) => {
    const atoms = listAtoms({
      q: c.req.query('q'),
      type: c.req.query('type'),
      domain: c.req.query('domain'),
      reportId: c.req.query('reportId'),
      starredOnly: c.req.query('starredOnly') === 'true',
    });
    return c.json({ atoms });
  });

  api.post('/atoms/:id/star', (c) => {
    const updated = toggleAtomStar(c.req.param('id'));
    if (!updated) return c.json({ error: '素材卡不存在' }, 404);
    return c.json(updated);
  });

  // --- Knowledge Graph ---
  api.get('/graph', (c) => {
    return c.json(buildKnowledgeGraph());
  });

  // --- Plugins ---
  api.get('/plugins', (c) => {
    return c.json({ plugins: loadAllPlugins() });
  });

  api.post('/plugins', async (c) => {
    const body = (await c.req.json()) as TransformerPlugin;
    if (!body.name || !body.systemPrompt) {
      return c.json({ error: '插件必须包含名称与系统提示词' }, 400);
    }
    const saved = savePlugin({
      ...body,
      builtin: false,
      enabled: body.enabled ?? true,
      version: body.version || '1.0.0',
      params: Array.isArray(body.params) ? body.params : [],
      antiSlopRules: Array.isArray(body.antiSlopRules) ? body.antiSlopRules : [],
    });
    return c.json(saved);
  });

  api.put('/plugins/:id', async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as TransformerPlugin;
    const saved = savePlugin({ ...body, id });
    return c.json(saved);
  });

  api.delete('/plugins/:id', (c) => {
    const ok = deletePlugin(c.req.param('id'));
    if (!ok) return c.json({ error: '插件不存在' }, 404);
    return c.json({ ok: true });
  });

  api.post('/plugins/:id/reset', (c) => {
    const restored = resetBuiltinPlugin(c.req.param('id'));
    if (!restored) return c.json({ error: '非内置插件，无法重置' }, 404);
    return c.json(restored);
  });

  // --- Transform Studio (SSE streaming) ---
  api.post('/transform/stream', async (c) => {
    const body = (await c.req.json()) as {
      pluginId: string;
      reportIds?: string[];
      atomIds?: string[];
      params?: Record<string, string>;
      customInstruction?: string;
    };

    const plugins = loadAllPlugins();
    const plugin = plugins.find((p) => p.id === body.pluginId);
    if (!plugin) return c.json({ error: '找不到指定的转换插件' }, 404);

    const config = loadConfig();
    if (!isLlmConfigured(config.llm)) {
      return c.json(
        { error: '尚未配置大模型 API Key，请先前往「设置」填入你现有的 API Key（如 DeepSeek / OpenAI 兼容接口）。' },
        400
      );
    }

    const reportIds = body.reportIds ?? [];
    const atomIds = body.atomIds ?? [];
    const reports = reportIds
      .map((id) => getReportById(id))
      .filter((r): r is NonNullable<typeof r> => Boolean(r));
    const atoms = getAtomsByIds(atomIds);

    if (reports.length === 0 && atoms.length === 0) {
      return c.json({ error: '请至少选择一篇研究报告或若干原子素材卡' }, 400);
    }

    const { system, user } = buildPluginMessages({
      plugin,
      params: body.params ?? {},
      reports,
      atoms,
      customInstruction: body.customInstruction,
      config,
    });

    return streamSSE(c, async (stream) => {
      try {
        for await (const chunk of streamChatCompletion(config.llm, {
          system,
          user,
          temperature: 0.65,
        })) {
          await stream.writeSSE({
            event: 'chunk',
            data: JSON.stringify({ text: chunk }),
          });
        }
        await stream.writeSSE({ event: 'done', data: '{}' });
      } catch (err) {
        await stream.writeSSE({
          event: 'error',
          data: JSON.stringify({
            message: err instanceof Error ? err.message : String(err),
          }),
        });
      }
    });
  });

  // --- Derived Outputs ---
  api.get('/outputs', (c) => {
    const reportId = c.req.query('reportId');
    return c.json({ outputs: listOutputs(reportId) });
  });

  api.post('/outputs', async (c) => {
    const body = (await c.req.json()) as {
      reportIds: string[];
      atomIds: string[];
      pluginId: string;
      pluginName: string;
      platform: PlatformKey;
      title: string;
      content: string;
      outputType: TransformerPlugin['outputType'];
      params: Record<string, string>;
    };
    const saved = saveDerivedOutput(body);
    return c.json(saved);
  });

  api.delete('/outputs/:id', (c) => {
    const ok = deleteOutput(c.req.param('id'));
    if (!ok) return c.json({ error: '记录不存在' }, 404);
    return c.json({ ok: true });
  });

  // --- Topic Lab & Research Engines ---
  api.post('/topic/sharpen', async (c) => {
    const body = (await c.req.json()) as {
      topic: string;
      goal?: string;
      sourcePrefs?: string[];
      platforms?: string[];
    };
    if (!body.topic?.trim()) {
      return c.json({ error: '请输入你的原始想法或话题' }, 400);
    }
    try {
      const config = loadConfig();
      const result = await sharpenTopic(
        {
          topic: body.topic.trim(),
          goal: body.goal || '高价值自媒体素材',
          sourcePrefs: body.sourcePrefs ?? [],
          platforms: body.platforms ?? ['公众号', '头条', '抖音', 'YouTube', 'X'],
        },
        config
      );
      return c.json(result);
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : String(err) },
        500
      );
    }
  });

  api.post('/research/fast', async (c) => {
    const body = (await c.req.json()) as { topic: string; prompt: string };
    const config = loadConfig();
    if (!isLlmConfigured(config.llm)) {
      return c.json({ error: '请先在「设置」中配置大模型 API Key 以使用 API 快研模式。' }, 400);
    }
    try {
      const markdown = await runFastResearch(body.topic, body.prompt, config);
      const dissected = await dissectReport(markdown, body.topic, config);
      const report = createReportWithAtoms(
        {
          title: dissected.title,
          domain: dissected.domain,
          assetType: dissected.assetType,
          tags: dissected.tags,
          oneLiner: dissected.oneLiner,
          highlights: dissected.highlights,
          sourceEngine: 'fast-api',
          content: markdown,
        },
        dissected.atoms
      );
      return c.json({ report });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : String(err) },
        500
      );
    }
  });

  api.post('/research/deep', async (c) => {
    const body = (await c.req.json()) as { topic: string; prompt: string };
    const config = loadConfig();
    if (!config.llm.geminiApiKey?.trim()) {
      return c.json(
        { error: '请在「设置」中填写 Gemini API Key 以启用官方 Gemini Deep Research API。' },
        400
      );
    }
    try {
      const agent = config.llm.geminiResearchAgent || 'deep-research-preview-04-2026';
      const started = await startGeminiDeepResearch(
        config.llm.geminiApiKey,
        body.prompt,
        agent
      );
      const job = createResearchJob({
        interactionId: started.interactionId,
        topic: body.topic,
        prompt: body.prompt,
        agent,
        status: 'in_progress',
      });
      return c.json({ job });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : String(err) },
        500
      );
    }
  });

  api.get('/research/jobs', (c) => {
    return c.json({ jobs: listResearchJobs() });
  });

  api.post('/research/jobs/:id/poll', async (c) => {
    const id = c.req.param('id');
    const job = getResearchJob(id);
    if (!job) return c.json({ error: '研究任务不存在' }, 404);
    if (job.status === 'completed' || job.status === 'failed') {
      return c.json({ job });
    }

    const config = loadConfig();
    try {
      const statusRes = await pollGeminiDeepResearch(
        config.llm.geminiApiKey,
        job.interactionId
      );

      if (statusRes.status === 'failed') {
        const updated = updateResearchJob(id, {
          status: 'failed',
          error: statusRes.error,
        });
        return c.json({ job: updated });
      }

      if (statusRes.status === 'completed' && statusRes.reportText) {
        const dissected = await dissectReport(statusRes.reportText, job.topic, config);
        const report = createReportWithAtoms(
          {
            title: dissected.title,
            domain: dissected.domain,
            assetType: dissected.assetType,
            tags: dissected.tags,
            oneLiner: dissected.oneLiner,
            highlights: dissected.highlights,
            sourceEngine: 'gemini-deep-research',
            content: statusRes.reportText,
          },
          dissected.atoms
        );
        const updated = updateResearchJob(id, {
          status: 'completed',
          reportId: report.id,
        });
        return c.json({ job: updated, report });
      }

      const updated = updateResearchJob(id, {
        status: 'in_progress',
        thoughtSummary: statusRes.thoughtSummary,
      });
      return c.json({ job: updated });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : String(err) },
        500
      );
    }
  });

  // Ensure DB initializes cleanly
  getDb();

  return api;
}
