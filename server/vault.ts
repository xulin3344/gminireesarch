import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import type {
  AppConfig,
  InboxFileItem,
  ReportSummary,
  TransformerPlugin,
} from '../shared/types';
import { BUILTIN_PLUGINS, DEFAULT_CONFIG } from './seed';

export const ROOT_DIR = process.cwd();
export const VAULT_DIR = path.join(ROOT_DIR, 'vault');
export const INBOX_DIR = path.join(VAULT_DIR, 'inbox');
export const REPORTS_DIR = path.join(VAULT_DIR, 'reports');
export const OUTPUTS_DIR = path.join(VAULT_DIR, 'outputs');
export const PLUGINS_DIR = path.join(VAULT_DIR, 'plugins');
export const CONFIG_DIR = path.join(VAULT_DIR, 'config');
export const DB_PATH = path.join(VAULT_DIR, 'index.db');

const SETTINGS_FILE = path.join(CONFIG_DIR, 'settings.json');
const SECRETS_FILE = path.join(CONFIG_DIR, 'secrets.json');

export const SUPPORTED_IMPORT_EXTS = new Set([
  '.docx',
  '.md',
  '.markdown',
  '.pdf',
  '.html',
  '.htm',
  '.txt',
]);

export function ensureVaultDirs(): void {
  for (const dir of [VAULT_DIR, INBOX_DIR, REPORTS_DIR, OUTPUTS_DIR, PLUGINS_DIR, CONFIG_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // Write a friendly README inside inbox so users know how to drop Google Docs exports
  const inboxReadme = path.join(INBOX_DIR, '_使用说明.txt');
  if (!fs.existsSync(inboxReadme)) {
    fs.writeFileSync(
      inboxReadme,
      [
        'ResearchForge（研铸）收件箱说明',
        '================================',
        '在 Gemini Deep Research 导出到 Google Docs 后，点击“下载 -> Microsoft Word (.docx)”或 Markdown (.md) / PDF (.pdf)，',
        '直接保存到当前文件夹（vault/inbox/）。',
        '打开 ResearchForge 网页工作台时，顶部会自动提醒发现新报告，一键即可完成 AI 自动解剖、三维归档与原子素材拆卡！',
      ].join('\r\n'),
      'utf-8'
    );
  }

  // Ensure built-in plugins exist as standalone JSON files in vault/plugins/
  for (const plugin of BUILTIN_PLUGINS) {
    const pluginPath = path.join(PLUGINS_DIR, `${plugin.id}.json`);
    if (!fs.existsSync(pluginPath)) {
      fs.writeFileSync(pluginPath, JSON.stringify(plugin, null, 2), 'utf-8');
    }
  }
}

export function loadConfig(): AppConfig {
  ensureVaultDirs();
  let settingsPart: Partial<AppConfig> = {};
  let secretsPart: { apiKey?: string; geminiApiKey?: string } = {};

  if (fs.existsSync(SETTINGS_FILE)) {
    try {
      settingsPart = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf-8'));
    } catch {
      settingsPart = {};
    }
  }

  if (fs.existsSync(SECRETS_FILE)) {
    try {
      secretsPart = JSON.parse(fs.readFileSync(SECRETS_FILE, 'utf-8'));
    } catch {
      secretsPart = {};
    }
  }

  return {
    llm: {
      ...DEFAULT_CONFIG.llm,
      ...(settingsPart.llm ?? {}),
      apiKey: secretsPart.apiKey ?? settingsPart.llm?.apiKey ?? '',
      geminiApiKey: secretsPart.geminiApiKey ?? settingsPart.llm?.geminiApiKey ?? '',
    },
    domains:
      settingsPart.domains && settingsPart.domains.length > 0
        ? settingsPart.domains
        : DEFAULT_CONFIG.domains,
    creatorProfile: {
      ...DEFAULT_CONFIG.creatorProfile,
      ...(settingsPart.creatorProfile ?? {}),
    },
  };
}

export function saveConfig(next: AppConfig): AppConfig {
  ensureVaultDirs();
  const { apiKey, geminiApiKey, ...safeLlm } = next.llm;
  const safeSettings = {
    llm: safeLlm,
    domains: next.domains,
    creatorProfile: next.creatorProfile,
  };
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(safeSettings, null, 2), 'utf-8');
  fs.writeFileSync(
    SECRETS_FILE,
    JSON.stringify({ apiKey: apiKey ?? '', geminiApiKey: geminiApiKey ?? '' }, null, 2),
    'utf-8'
  );
  return loadConfig();
}

export function slugify(input: string): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 48);
  return cleaned || `report-${Date.now()}`;
}

export function writeReportMarkdown(
  report: Pick<
    ReportSummary,
    | 'id'
    | 'slug'
    | 'title'
    | 'domain'
    | 'assetType'
    | 'status'
    | 'tags'
    | 'oneLiner'
    | 'highlights'
    | 'sourceEngine'
    | 'sourceFileName'
    | 'publishedPlatforms'
    | 'createdAt'
    | 'updatedAt'
  >,
  content: string,
  existingPath?: string
): string {
  ensureVaultDirs();
  const datePrefix = report.createdAt.slice(0, 10);
  const fileName = existingPath
    ? path.basename(existingPath)
    : `${datePrefix}-${slugify(report.slug || report.title)}-${report.id.slice(-6)}.md`;
  const absPath = path.join(REPORTS_DIR, fileName);

  const frontmatter = YAML.stringify({
    id: report.id,
    title: report.title,
    domain: report.domain,
    assetType: report.assetType,
    status: report.status,
    tags: report.tags,
    oneLiner: report.oneLiner,
    highlights: report.highlights,
    sourceEngine: report.sourceEngine,
    sourceFileName: report.sourceFileName ?? '',
    publishedPlatforms: report.publishedPlatforms,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
  });

  const md = `---\n${frontmatter}---\n\n${content.trim()}\n`;
  fs.writeFileSync(absPath, md, 'utf-8');
  return path.relative(ROOT_DIR, absPath).replace(/\\/g, '/');
}

export function removeVaultFile(relPath: string | undefined): void {
  if (!relPath) return;
  const abs = path.resolve(ROOT_DIR, relPath);
  if (abs.startsWith(VAULT_DIR) && fs.existsSync(abs)) {
    try {
      fs.unlinkSync(abs);
    } catch {
      // ignore unlink error
    }
  }
}

export function writeOutputMarkdown(params: {
  id: string;
  title: string;
  pluginId: string;
  pluginName: string;
  platform: string;
  reportIds: string[];
  atomIds: string[];
  content: string;
  createdAt: string;
}): string {
  ensureVaultDirs();
  const datePrefix = params.createdAt.slice(0, 10);
  const fileName = `${datePrefix}-${params.pluginId}-${slugify(params.title)}-${params.id.slice(-5)}.md`;
  const absPath = path.join(OUTPUTS_DIR, fileName);

  const frontmatter = YAML.stringify({
    id: params.id,
    title: params.title,
    pluginId: params.pluginId,
    pluginName: params.pluginName,
    platform: params.platform,
    reportIds: params.reportIds,
    atomIds: params.atomIds,
    createdAt: params.createdAt,
  });

  const md = `---\n${frontmatter}---\n\n${params.content.trim()}\n`;
  fs.writeFileSync(absPath, md, 'utf-8');
  return path.relative(ROOT_DIR, absPath).replace(/\\/g, '/');
}

export function loadAllPlugins(): TransformerPlugin[] {
  ensureVaultDirs();
  const files = fs.readdirSync(PLUGINS_DIR).filter((f) => f.endsWith('.json'));
  const plugins: TransformerPlugin[] = [];

  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(PLUGINS_DIR, file), 'utf-8');
      const parsed = JSON.parse(raw) as TransformerPlugin;
      if (parsed && parsed.id && parsed.name && parsed.systemPrompt) {
        plugins.push(parsed);
      }
    } catch {
      // skip malformed plugin file
    }
  }

  // Sort built-in plugins in canonical order first, then custom plugins alphabetically
  const builtinOrder = new Map(BUILTIN_PLUGINS.map((p, idx) => [p.id, idx]));
  plugins.sort((a, b) => {
    const ai = builtinOrder.has(a.id) ? builtinOrder.get(a.id)! : 999;
    const bi = builtinOrder.has(b.id) ? builtinOrder.get(b.id)! : 999;
    if (ai !== bi) return ai - bi;
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  return plugins;
}

export function savePlugin(plugin: TransformerPlugin): TransformerPlugin {
  ensureVaultDirs();
  const safeId = plugin.id
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-');
  const normalized: TransformerPlugin = {
    ...plugin,
    id: safeId || `custom-${Date.now()}`,
  };
  const filePath = path.join(PLUGINS_DIR, `${normalized.id}.json`);
  fs.writeFileSync(filePath, JSON.stringify(normalized, null, 2), 'utf-8');
  return normalized;
}

export function deletePlugin(id: string): boolean {
  ensureVaultDirs();
  const safeId = path.basename(id);
  const filePath = path.join(PLUGINS_DIR, `${safeId}.json`);
  if (!fs.existsSync(filePath)) return false;
  fs.unlinkSync(filePath);
  return true;
}

export function resetBuiltinPlugin(id: string): TransformerPlugin | null {
  const found = BUILTIN_PLUGINS.find((p) => p.id === id);
  if (!found) return null;
  return savePlugin(found);
}

export function listInboxFiles(): InboxFileItem[] {
  ensureVaultDirs();
  const entries = fs.readdirSync(INBOX_DIR, { withFileTypes: true });
  const results: InboxFileItem[] = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (entry.name.startsWith('_') || entry.name.startsWith('.')) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!SUPPORTED_IMPORT_EXTS.has(ext)) continue;
    const full = path.join(INBOX_DIR, entry.name);
    const stat = fs.statSync(full);
    results.push({
      fileName: entry.name,
      ext,
      size: stat.size,
      modifiedAt: stat.mtime.toISOString(),
    });
  }

  return results.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
}

export function resolveInboxFile(fileName: string): string | null {
  const safeName = path.basename(fileName);
  const abs = path.join(INBOX_DIR, safeName);
  if (!abs.startsWith(INBOX_DIR) || !fs.existsSync(abs)) return null;
  return abs;
}

export function deleteInboxFile(fileName: string): void {
  const abs = resolveInboxFile(fileName);
  if (abs) {
    try {
      fs.unlinkSync(abs);
    } catch {
      // ignore
    }
  }
}

export function toAbsVaultPath(relPath: string): string {
  return path.resolve(ROOT_DIR, relPath);
}

export function openVaultPath(options: {
  relPath?: string;
  target?: 'file' | 'folder' | 'reports-dir' | 'inbox-dir' | 'outputs-dir' | 'plugins-dir';
}): { absPath: string } {
  ensureVaultDirs();
  let absTarget = REPORTS_DIR;
  const target = options.target ?? 'file';

  if (target === 'reports-dir') {
    absTarget = REPORTS_DIR;
  } else if (target === 'inbox-dir') {
    absTarget = INBOX_DIR;
  } else if (target === 'outputs-dir') {
    absTarget = OUTPUTS_DIR;
  } else if (target === 'plugins-dir') {
    absTarget = PLUGINS_DIR;
  } else {
    if (!options.relPath) {
      throw new Error('缺少文件路径参数');
    }
    absTarget = path.resolve(ROOT_DIR, options.relPath);
    if (!absTarget.startsWith(VAULT_DIR)) {
      throw new Error('安全限制：仅允许打开本地 vault 目录内的文件');
    }
    if (!fs.existsSync(absTarget)) {
      throw new Error(`本地文件不存在：${options.relPath}`);
    }
  }

  const platform = process.platform;
  if (platform === 'win32') {
    if (target === 'folder' && fs.statSync(absTarget).isFile()) {
      spawn('explorer.exe', [`/select,${absTarget}`], {
        detached: true,
        stdio: 'ignore',
      }).unref();
    } else if (fs.statSync(absTarget).isDirectory()) {
      spawn('explorer.exe', [absTarget], {
        detached: true,
        stdio: 'ignore',
      }).unref();
    } else {
      spawn('cmd.exe', ['/c', 'start', '', absTarget], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      }).unref();
    }
  } else if (platform === 'darwin') {
    const args = target === 'folder' ? ['-R', absTarget] : [absTarget];
    spawn('open', args, { detached: true, stdio: 'ignore' }).unref();
  } else {
    const openPath =
      target === 'folder' && fs.statSync(absTarget).isFile()
        ? path.dirname(absTarget)
        : absTarget;
    spawn('xdg-open', [openPath], { detached: true, stdio: 'ignore' }).unref();
  }

  return { absPath: absTarget };
}
