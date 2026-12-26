import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import type {
  AssetType,
  AtomCard,
  AtomType,
  DeepResearchJob,
  DerivedOutput,
  GraphData,
  GraphEdge,
  GraphNode,
  LifecycleStatus,
  PlatformKey,
  PluginOutputType,
  ReportDetail,
  ReportSummary,
} from '../shared/types';
import {
  DB_PATH,
  ensureVaultDirs,
  loadConfig,
  removeVaultFile,
  slugify,
  toAbsVaultPath,
  writeOutputMarkdown,
  writeReportMarkdown,
} from './vault';
import { SEED_REPORTS } from './seed';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  ensureVaultDirs();
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL,
      title TEXT NOT NULL,
      domain TEXT NOT NULL,
      asset_type TEXT NOT NULL,
      status TEXT NOT NULL,
      tags TEXT NOT NULL,
      one_liner TEXT NOT NULL,
      highlights TEXT NOT NULL,
      source_engine TEXT NOT NULL,
      source_file_name TEXT,
      word_count INTEGER NOT NULL,
      published_platforms TEXT NOT NULL,
      content TEXT NOT NULL,
      file_path TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS reports_fts USING fts5(
      report_id UNINDEXED,
      title,
      one_liner,
      tags,
      content,
      tokenize='trigram'
    );

    CREATE TABLE IF NOT EXISTS atoms (
      id TEXT PRIMARY KEY,
      report_id TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      source_quote TEXT NOT NULL,
      tags TEXT NOT NULL,
      starred INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (report_id) REFERENCES reports(id) ON DELETE CASCADE
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS atoms_fts USING fts5(
      atom_id UNINDEXED,
      title,
      content,
      source_quote,
      tags,
      tokenize='trigram'
    );

    CREATE TABLE IF NOT EXISTS outputs (
      id TEXT PRIMARY KEY,
      report_ids TEXT NOT NULL,
      atom_ids TEXT NOT NULL,
      plugin_id TEXT NOT NULL,
      plugin_name TEXT NOT NULL,
      platform TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      output_type TEXT NOT NULL,
      params TEXT NOT NULL,
      file_path TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS research_jobs (
      id TEXT PRIMARY KEY,
      interaction_id TEXT NOT NULL,
      topic TEXT NOT NULL,
      prompt TEXT NOT NULL,
      agent TEXT NOT NULL,
      status TEXT NOT NULL,
      thought_summary TEXT,
      report_id TEXT,
      error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  dbInstance = db;
  seedIfFirstRun(db);
  return db;
}

function seedIfFirstRun(db: DatabaseSync): void {
  const already = db.prepare('SELECT value FROM meta WHERE key = ?').get('seeded_v1') as
    | { value: string }
    | undefined;
  if (already) return;

  const existingCount = (
    db.prepare('SELECT COUNT(*) as c FROM reports').get() as { c: number }
  ).c;

  if (existingCount === 0) {
    for (const bundle of SEED_REPORTS) {
      createReportWithAtoms(
        {
          id: bundle.report.id,
          slug: bundle.report.slug,
          title: bundle.report.title,
          domain: bundle.report.domain,
          assetType: bundle.report.assetType,
          status: bundle.report.status,
          tags: bundle.report.tags,
          oneLiner: bundle.report.oneLiner,
          highlights: bundle.report.highlights,
          sourceEngine: bundle.report.sourceEngine,
          sourceFileName: bundle.report.sourceFileName,
          publishedPlatforms: bundle.report.publishedPlatforms,
          content: bundle.report.content,
          createdAt: bundle.report.createdAt,
          updatedAt: bundle.report.updatedAt,
        },
        bundle.atoms
      );
    }

    // Seed 1 example derived X Thread so lineage drawer shines out of the box
    saveDerivedOutput({
      reportIds: ['rpt-local-first-pkm-2026'],
      atomIds: [],
      pluginId: 'x-thread',
      pluginName: 'X (Twitter) 爆款推文串',
      platform: 'x',
      title: '为什么 90% 的知识库最后都会烂尾？（示例衍生推文串）',
      outputType: 'thread',
      params: { language: '中文', format: '5条高密度精华串' },
      content: [
        '1/5 90% 的个人知识库最终都会沦为「数字坟场」。\n\n对 600+ 重度知识工作者的复盘显示：只要文档跨过 120 篇，纯多级文件夹的检索放弃率高达 74%。\n\n原因不是你不够自律，而是工具架构反人性 🧵👇',
        '2/5 隐形杀手叫「颗粒度失配」。\n\n你存进去的是一篇 8000 字的 Gemini Deep Research 报告，但写稿时你其实只需要里面第 4 节的 1 组数据或 1 个案例。\n\n重新翻找的成本比重新上网搜还高，自然就吃灰了。',
        '3/5 破局方案其实很克制：受控三维分类。\n\n• 赛道大类（固定 ≤10 个，AI 不准乱建文件夹）\n• 知识形态（数据 / 案例 / 方法论 / SOP）\n• 创作状态（待挖掘 → 已转化 → 常青）\n\n把“储藏室”变成“内容生产线”。',
        '4/5 更关键的一步：入库即拆成「原子素材卡」。\n\n原文完整留着做深度阅读，同时自动拆出独立的数据卡、案例卡、金句卡。\n\n写新稿时像逛超市一样跨 3 篇旧研报勾选素材拼装，存量复用率直接拉高 3.2 倍。',
        '5/5 最后，核心资料一定要 Local-First（本地标准 Markdown + 本地索引）。\n\n算法和云服务会变，但躺在本地硬盘里的深度研究与原子素材库，才是属于创作者自己的长期复利资产。',
      ].join('\n\n---\n\n'),
    });
  }

  db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run(
    'seeded_v1',
    new Date().toISOString()
  );
}

function parseJsonArray<T>(raw: string | null | undefined, fallback: T[] = []): T[] {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function countWords(text: string): number {
  const cjk = (text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu) || [])
    .length;
  const latin = (
    text
      .replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu, ' ')
      .match(/[A-Za-z0-9]+/g) || []
  ).length;
  return cjk + latin;
}

interface ReportRow {
  id: string;
  slug: string;
  title: string;
  domain: string;
  asset_type: string;
  status: string;
  tags: string;
  one_liner: string;
  highlights: string;
  source_engine: string;
  source_file_name: string | null;
  word_count: number;
  published_platforms: string;
  content: string;
  file_path: string;
  created_at: string;
  updated_at: string;
  atom_count?: number;
  output_count?: number;
}

interface AtomRow {
  id: string;
  report_id: string;
  report_title?: string;
  report_domain?: string;
  type: string;
  title: string;
  content: string;
  source_quote: string;
  tags: string;
  starred: number;
  created_at: string;
}

interface OutputRow {
  id: string;
  report_ids: string;
  atom_ids: string;
  plugin_id: string;
  plugin_name: string;
  platform: string;
  title: string;
  content: string;
  output_type: string;
  params: string;
  file_path: string;
  created_at: string;
}

function rowToReportSummary(row: ReportRow): ReportSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    domain: row.domain,
    assetType: row.asset_type as AssetType,
    status: row.status as LifecycleStatus,
    tags: parseJsonArray<string>(row.tags),
    oneLiner: row.one_liner,
    highlights: parseJsonArray<string>(row.highlights),
    sourceEngine: row.source_engine as ReportSummary['sourceEngine'],
    sourceFileName: row.source_file_name ?? undefined,
    wordCount: row.word_count,
    atomCount: row.atom_count ?? 0,
    outputCount: row.output_count ?? 0,
    publishedPlatforms: parseJsonArray<PlatformKey>(row.published_platforms),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToAtom(row: AtomRow): AtomCard {
  return {
    id: row.id,
    reportId: row.report_id,
    reportTitle: row.report_title,
    reportDomain: row.report_domain,
    type: row.type as AtomType,
    title: row.title,
    content: row.content,
    sourceQuote: row.source_quote,
    tags: parseJsonArray<string>(row.tags),
    starred: Boolean(row.starred),
    createdAt: row.created_at,
  };
}

function rowToOutput(row: OutputRow): DerivedOutput {
  let params: Record<string, string> = {};
  try {
    params = JSON.parse(row.params || '{}');
  } catch {
    params = {};
  }
  return {
    id: row.id,
    reportIds: parseJsonArray<string>(row.report_ids),
    atomIds: parseJsonArray<string>(row.atom_ids),
    pluginId: row.plugin_id,
    pluginName: row.plugin_name,
    platform: row.platform as PlatformKey,
    title: row.title,
    content: row.content,
    outputType: row.output_type as PluginOutputType,
    params,
    filePath: row.file_path,
    createdAt: row.created_at,
  };
}

export function createReportWithAtoms(
  input: {
    id?: string;
    slug?: string;
    title: string;
    domain: string;
    assetType: AssetType;
    status?: LifecycleStatus;
    tags: string[];
    oneLiner: string;
    highlights: string[];
    sourceEngine: ReportSummary['sourceEngine'];
    sourceFileName?: string;
    publishedPlatforms?: PlatformKey[];
    content: string;
    createdAt?: string;
    updatedAt?: string;
  },
  atoms: Array<Omit<AtomCard, 'id' | 'reportId' | 'createdAt'>>
): ReportDetail {
  const db = getDb();
  const now = new Date().toISOString();
  const id = input.id ?? `rpt-${crypto.randomBytes(5).toString('hex')}`;
  const slug = input.slug ?? slugify(input.title);
  const createdAt = input.createdAt ?? now;
  const updatedAt = input.updatedAt ?? now;
  const status: LifecycleStatus = input.status ?? '待挖掘';
  const publishedPlatforms = input.publishedPlatforms ?? [];
  const wordCount = countWords(input.content);

  const filePath = writeReportMarkdown(
    {
      id,
      slug,
      title: input.title,
      domain: input.domain,
      assetType: input.assetType,
      status,
      tags: input.tags,
      oneLiner: input.oneLiner,
      highlights: input.highlights,
      sourceEngine: input.sourceEngine,
      sourceFileName: input.sourceFileName,
      publishedPlatforms,
      createdAt,
      updatedAt,
    },
    input.content
  );

  db.prepare(
    `INSERT INTO reports (
      id, slug, title, domain, asset_type, status, tags, one_liner, highlights,
      source_engine, source_file_name, word_count, published_platforms, content, file_path,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    slug,
    input.title,
    input.domain,
    input.assetType,
    status,
    JSON.stringify(input.tags),
    input.oneLiner,
    JSON.stringify(input.highlights),
    input.sourceEngine,
    input.sourceFileName ?? null,
    wordCount,
    JSON.stringify(publishedPlatforms),
    input.content,
    filePath,
    createdAt,
    updatedAt
  );

  db.prepare(
    `INSERT INTO reports_fts (report_id, title, one_liner, tags, content) VALUES (?, ?, ?, ?, ?)`
  ).run(id, input.title, input.oneLiner, input.tags.join(' '), input.content);

  const insertAtom = db.prepare(
    `INSERT INTO atoms (id, report_id, type, title, content, source_quote, tags, starred, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertAtomFts = db.prepare(
    `INSERT INTO atoms_fts (atom_id, title, content, source_quote, tags) VALUES (?, ?, ?, ?, ?)`
  );

  for (const atom of atoms) {
    const atomId = `atm-${crypto.randomBytes(5).toString('hex')}`;
    insertAtom.run(
      atomId,
      id,
      atom.type,
      atom.title,
      atom.content,
      atom.sourceQuote || '',
      JSON.stringify(atom.tags ?? []),
      atom.starred ? 1 : 0,
      createdAt
    );
    insertAtomFts.run(
      atomId,
      atom.title,
      atom.content,
      atom.sourceQuote || '',
      (atom.tags ?? []).join(' ')
    );
  }

  return getReportById(id)!;
}

export function listReports(filters?: {
  q?: string;
  domain?: string;
  assetType?: string;
  status?: string;
  unpubPlatform?: string;
}): ReportSummary[] {
  const db = getDb();
  const where: string[] = [];
  const params: (string | number)[] = [];

  if (filters?.domain && filters.domain !== 'ALL') {
    where.push('r.domain = ?');
    params.push(filters.domain);
  }
  if (filters?.assetType && filters.assetType !== 'ALL') {
    where.push('r.asset_type = ?');
    params.push(filters.assetType);
  }
  if (filters?.status && filters.status !== 'ALL') {
    where.push('r.status = ?');
    params.push(filters.status);
  }
  if (filters?.unpubPlatform && filters.unpubPlatform !== 'ALL') {
    where.push('r.published_platforms NOT LIKE ?');
    params.push(`%"${filters.unpubPlatform}"%`);
  }

  const query = (filters?.q ?? '').trim();
  if (query) {
    if (query.length >= 3) {
      const safeMatch = `"${query.replace(/"/g, '""')}"`;
      where.push(
        '(r.id IN (SELECT report_id FROM reports_fts WHERE reports_fts MATCH ?) OR r.title LIKE ? OR r.tags LIKE ?)'
      );
      params.push(safeMatch, `%${query}%`, `%${query}%`);
    } else {
      where.push('(r.title LIKE ? OR r.one_liner LIKE ? OR r.tags LIKE ? OR r.content LIKE ?)');
      params.push(`%${query}%`, `%${query}%`, `%${query}%`, `%${query}%`);
    }
  }

  const sql = `
    SELECT r.*,
      (SELECT COUNT(*) FROM atoms a WHERE a.report_id = r.id) as atom_count,
      (SELECT COUNT(*) FROM outputs o WHERE o.report_ids LIKE '%' || r.id || '%') as output_count
    FROM reports r
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY r.created_at DESC
  `;

  const rows = db.prepare(sql).all(...params) as unknown as ReportRow[];
  return rows.map(rowToReportSummary);
}

export function getReportById(id: string): ReportDetail | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT r.*,
        (SELECT COUNT(*) FROM atoms a WHERE a.report_id = r.id) as atom_count,
        (SELECT COUNT(*) FROM outputs o WHERE o.report_ids LIKE '%' || r.id || '%') as output_count
       FROM reports r WHERE r.id = ?`
    )
    .get(id) as unknown as ReportRow | undefined;

  if (!row) return null;

  const summary = rowToReportSummary(row);
  const atomRows = db
    .prepare(
      `SELECT a.*, r.title as report_title, r.domain as report_domain
       FROM atoms a JOIN reports r ON a.report_id = r.id
       WHERE a.report_id = ?
       ORDER BY a.starred DESC, a.created_at ASC`
    )
    .all(id) as unknown as AtomRow[];

  const outputRows = db
    .prepare(
      `SELECT * FROM outputs WHERE report_ids LIKE ? ORDER BY created_at DESC`
    )
    .all(`%${id}%`) as unknown as OutputRow[];

  const related = computeRelatedForReport(id);

  return {
    ...summary,
    content: row.content,
    filePath: row.file_path,
    absFilePath: toAbsVaultPath(row.file_path),
    atoms: atomRows.map(rowToAtom),
    outputs: outputRows.map(rowToOutput),
    relatedReports: related,
  };
}

export function updateReportMeta(
  id: string,
  patch: Partial<{
    title: string;
    domain: string;
    assetType: AssetType;
    status: LifecycleStatus;
    tags: string[];
    oneLiner: string;
    highlights: string[];
    publishedPlatforms: PlatformKey[];
    content: string;
  }>
): ReportDetail | null {
  const db = getDb();
  const current = db.prepare('SELECT * FROM reports WHERE id = ?').get(id) as unknown as
    | ReportRow
    | undefined;
  if (!current) return null;

  const now = new Date().toISOString();
  const nextTitle = patch.title ?? current.title;
  const nextDomain = patch.domain ?? current.domain;
  const nextAssetType = (patch.assetType ?? current.asset_type) as AssetType;
  const nextStatus = (patch.status ?? current.status) as LifecycleStatus;
  const nextTags = patch.tags ?? parseJsonArray<string>(current.tags);
  const nextOneLiner = patch.oneLiner ?? current.one_liner;
  const nextHighlights = patch.highlights ?? parseJsonArray<string>(current.highlights);
  const nextPlatforms =
    patch.publishedPlatforms ?? parseJsonArray<PlatformKey>(current.published_platforms);
  const nextContent = patch.content ?? current.content;
  const nextWordCount = countWords(nextContent);

  const filePath = writeReportMarkdown(
    {
      id: current.id,
      slug: current.slug,
      title: nextTitle,
      domain: nextDomain,
      assetType: nextAssetType,
      status: nextStatus,
      tags: nextTags,
      oneLiner: nextOneLiner,
      highlights: nextHighlights,
      sourceEngine: current.source_engine as ReportSummary['sourceEngine'],
      sourceFileName: current.source_file_name ?? undefined,
      publishedPlatforms: nextPlatforms,
      createdAt: current.created_at,
      updatedAt: now,
    },
    nextContent,
    current.file_path
  );

  db.prepare(
    `UPDATE reports SET
      title = ?, domain = ?, asset_type = ?, status = ?, tags = ?, one_liner = ?,
      highlights = ?, published_platforms = ?, content = ?, word_count = ?, file_path = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    nextTitle,
    nextDomain,
    nextAssetType,
    nextStatus,
    JSON.stringify(nextTags),
    nextOneLiner,
    JSON.stringify(nextHighlights),
    JSON.stringify(nextPlatforms),
    nextContent,
    nextWordCount,
    filePath,
    now,
    id
  );

  db.prepare('DELETE FROM reports_fts WHERE report_id = ?').run(id);
  db.prepare(
    'INSERT INTO reports_fts (report_id, title, one_liner, tags, content) VALUES (?, ?, ?, ?, ?)'
  ).run(id, nextTitle, nextOneLiner, nextTags.join(' '), nextContent);

  return getReportById(id);
}

export function replaceReportAtoms(
  reportId: string,
  atoms: Array<Omit<AtomCard, 'id' | 'reportId' | 'createdAt'>>
): AtomCard[] {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM atoms WHERE report_id = ?').all(reportId) as Array<{
    id: string;
  }>;
  for (const row of existing) {
    db.prepare('DELETE FROM atoms_fts WHERE atom_id = ?').run(row.id);
  }
  db.prepare('DELETE FROM atoms WHERE report_id = ?').run(reportId);

  const now = new Date().toISOString();
  const insertAtom = db.prepare(
    `INSERT INTO atoms (id, report_id, type, title, content, source_quote, tags, starred, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertAtomFts = db.prepare(
    `INSERT INTO atoms_fts (atom_id, title, content, source_quote, tags) VALUES (?, ?, ?, ?, ?)`
  );

  for (const atom of atoms) {
    const atomId = `atm-${crypto.randomBytes(5).toString('hex')}`;
    insertAtom.run(
      atomId,
      reportId,
      atom.type,
      atom.title,
      atom.content,
      atom.sourceQuote || '',
      JSON.stringify(atom.tags ?? []),
      atom.starred ? 1 : 0,
      now
    );
    insertAtomFts.run(
      atomId,
      atom.title,
      atom.content,
      atom.sourceQuote || '',
      (atom.tags ?? []).join(' ')
    );
  }

  return listAtoms({ reportId });
}

export function deleteReport(id: string): boolean {
  const db = getDb();
  const row = db.prepare('SELECT file_path FROM reports WHERE id = ?').get(id) as
    | { file_path: string }
    | undefined;
  if (!row) return false;

  const atomIds = db.prepare('SELECT id FROM atoms WHERE report_id = ?').all(id) as Array<{
    id: string;
  }>;
  for (const a of atomIds) {
    db.prepare('DELETE FROM atoms_fts WHERE atom_id = ?').run(a.id);
  }
  db.prepare('DELETE FROM reports_fts WHERE report_id = ?').run(id);
  db.prepare('DELETE FROM reports WHERE id = ?').run(id);
  removeVaultFile(row.file_path);
  return true;
}

export function listAtoms(filters?: {
  q?: string;
  type?: string;
  domain?: string;
  reportId?: string;
  starredOnly?: boolean;
}): AtomCard[] {
  const db = getDb();
  const where: string[] = [];
  const params: (string | number)[] = [];

  if (filters?.type && filters.type !== 'ALL') {
    where.push('a.type = ?');
    params.push(filters.type);
  }
  if (filters?.domain && filters.domain !== 'ALL') {
    where.push('r.domain = ?');
    params.push(filters.domain);
  }
  if (filters?.reportId) {
    where.push('a.report_id = ?');
    params.push(filters.reportId);
  }
  if (filters?.starredOnly) {
    where.push('a.starred = 1');
  }

  const query = (filters?.q ?? '').trim();
  if (query) {
    if (query.length >= 3) {
      const safeMatch = `"${query.replace(/"/g, '""')}"`;
      where.push(
        '(a.id IN (SELECT atom_id FROM atoms_fts WHERE atoms_fts MATCH ?) OR a.title LIKE ? OR a.tags LIKE ?)'
      );
      params.push(safeMatch, `%${query}%`, `%${query}%`);
    } else {
      where.push(
        '(a.title LIKE ? OR a.content LIKE ? OR a.source_quote LIKE ? OR a.tags LIKE ?)'
      );
      params.push(`%${query}%`, `%${query}%`, `%${query}%`, `%${query}%`);
    }
  }

  const sql = `
    SELECT a.*, r.title as report_title, r.domain as report_domain
    FROM atoms a
    JOIN reports r ON a.report_id = r.id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY a.starred DESC, a.created_at DESC
  `;

  const rows = db.prepare(sql).all(...params) as unknown as AtomRow[];
  return rows.map(rowToAtom);
}

export function getAtomsByIds(ids: string[]): AtomCard[] {
  if (ids.length === 0) return [];
  const db = getDb();
  const placeholders = ids.map(() => '?').join(',');
  const rows = db
    .prepare(
      `SELECT a.*, r.title as report_title, r.domain as report_domain
       FROM atoms a JOIN reports r ON a.report_id = r.id
       WHERE a.id IN (${placeholders})`
    )
    .all(...ids) as unknown as AtomRow[];
  return rows.map(rowToAtom);
}

export function toggleAtomStar(id: string): AtomCard | null {
  const db = getDb();
  const row = db.prepare('SELECT starred FROM atoms WHERE id = ?').get(id) as
    | { starred: number }
    | undefined;
  if (!row) return null;
  const next = row.starred ? 0 : 1;
  db.prepare('UPDATE atoms SET starred = ? WHERE id = ?').run(next, id);
  const updated = db
    .prepare(
      `SELECT a.*, r.title as report_title, r.domain as report_domain
       FROM atoms a JOIN reports r ON a.report_id = r.id WHERE a.id = ?`
    )
    .get(id) as unknown as AtomRow;
  return rowToAtom(updated);
}

export function saveDerivedOutput(input: {
  reportIds: string[];
  atomIds: string[];
  pluginId: string;
  pluginName: string;
  platform: PlatformKey;
  title: string;
  content: string;
  outputType: PluginOutputType;
  params: Record<string, string>;
}): DerivedOutput {
  const db = getDb();
  const id = `out-${crypto.randomBytes(5).toString('hex')}`;
  const createdAt = new Date().toISOString();

  const filePath = writeOutputMarkdown({
    id,
    title: input.title,
    pluginId: input.pluginId,
    pluginName: input.pluginName,
    platform: input.platform,
    reportIds: input.reportIds,
    atomIds: input.atomIds,
    content: input.content,
    createdAt,
  });

  db.prepare(
    `INSERT INTO outputs (
      id, report_ids, atom_ids, plugin_id, plugin_name, platform, title, content,
      output_type, params, file_path, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    JSON.stringify(input.reportIds),
    JSON.stringify(input.atomIds),
    input.pluginId,
    input.pluginName,
    input.platform,
    input.title,
    input.content,
    input.outputType,
    JSON.stringify(input.params),
    filePath,
    createdAt
  );

  // Sync platform badge & lifecycle status on source reports
  for (const rId of input.reportIds) {
    const r = db.prepare('SELECT * FROM reports WHERE id = ?').get(rId) as unknown as
      | ReportRow
      | undefined;
    if (!r) continue;
    const platforms = new Set<PlatformKey>(
      parseJsonArray<PlatformKey>(r.published_platforms)
    );
    platforms.add(input.platform);
    const nextPlatforms = Array.from(platforms);
    let nextStatus = r.status as LifecycleStatus;
    if (nextStatus === '待挖掘') {
      nextStatus = '已部分转化';
    }
    if (nextPlatforms.length >= 3 && nextStatus !== '常青底座') {
      nextStatus = '已多平台发布';
    }
    updateReportMeta(rId, {
      publishedPlatforms: nextPlatforms,
      status: nextStatus,
    });
  }

  return {
    id,
    reportIds: input.reportIds,
    atomIds: input.atomIds,
    pluginId: input.pluginId,
    pluginName: input.pluginName,
    platform: input.platform,
    title: input.title,
    content: input.content,
    outputType: input.outputType,
    params: input.params,
    filePath,
    createdAt,
  };
}

export function listOutputs(reportId?: string): DerivedOutput[] {
  const db = getDb();
  const rows = reportId
    ? (db
        .prepare('SELECT * FROM outputs WHERE report_ids LIKE ? ORDER BY created_at DESC')
        .all(`%${reportId}%`) as unknown as OutputRow[])
    : (db
        .prepare('SELECT * FROM outputs ORDER BY created_at DESC LIMIT 100')
        .all() as unknown as OutputRow[]);
  return rows.map(rowToOutput);
}

export function deleteOutput(id: string): boolean {
  const db = getDb();
  const row = db.prepare('SELECT file_path FROM outputs WHERE id = ?').get(id) as
    | { file_path: string }
    | undefined;
  if (!row) return false;
  db.prepare('DELETE FROM outputs WHERE id = ?').run(id);
  removeVaultFile(row.file_path);
  return true;
}

function tokenizeKeywords(text: string): Set<string> {
  const tokens = new Set<string>();
  const lower = text.toLowerCase();
  // English words
  for (const m of lower.matchAll(/[a-z0-9]{2,}/g)) {
    tokens.add(m[0]);
  }
  // Chinese 2-grams
  const hanRuns = lower.match(/[\p{Script=Han}]{2,}/gu) ?? [];
  for (const run of hanRuns) {
    for (let i = 0; i < run.length - 1; i++) {
      tokens.add(run.slice(i, i + 2));
    }
  }
  return tokens;
}

function computeEdgeStrength(a: ReportSummary, b: ReportSummary): {
  score: number;
  sharedTags: string[];
} {
  const tagsA = new Set(a.tags.map((t) => t.toLowerCase()));
  const sharedTags = b.tags.filter((t) => tagsA.has(t.toLowerCase()));

  let score = sharedTags.length * 3;
  if (a.domain === b.domain && a.domain !== '未分类') {
    score += 1.5;
  }

  const kwA = tokenizeKeywords(`${a.title} ${a.oneLiner}`);
  const kwB = tokenizeKeywords(`${b.title} ${b.oneLiner}`);
  let overlap = 0;
  for (const k of kwA) {
    if (kwB.has(k)) overlap++;
  }
  if (kwA.size > 0 && kwB.size > 0) {
    const jaccard = overlap / Math.min(kwA.size, kwB.size);
    score += jaccard * 4;
  }

  return { score: Number(score.toFixed(2)), sharedTags };
}

function computeRelatedForReport(targetId: string) {
  const all = listReports();
  const target = all.find((r) => r.id === targetId);
  if (!target) return [];

  return all
    .filter((r) => r.id !== targetId)
    .map((other) => {
      const { score, sharedTags } = computeEdgeStrength(target, other);
      return {
        id: other.id,
        title: other.title,
        domain: other.domain,
        score,
        sharedTags,
      };
    })
    .filter((item) => item.score >= 1.2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

export function buildKnowledgeGraph(): GraphData {
  const db = getDb();
  const reports = listReports();
  const fileRows = db
    .prepare('SELECT id, file_path FROM reports')
    .all() as Array<{ id: string; file_path: string }>;
  const filePathMap = new Map(fileRows.map((r) => [r.id, r.file_path]));

  const config = loadConfig();
  const colorMap = new Map(config.domains.map((d) => [d.name, d.color]));

  const nodes: GraphNode[] = reports.map((r) => {
    const filePath = filePathMap.get(r.id) ?? '';
    return {
      id: r.id,
      title: r.title,
      domain: r.domain,
      domainColor: colorMap.get(r.domain) ?? '#6B7280',
      assetType: r.assetType,
      status: r.status,
      atomCount: r.atomCount,
      outputCount: r.outputCount,
      tags: r.tags,
      filePath,
      absFilePath: filePath ? toAbsVaultPath(filePath) : '',
    };
  });

  const edges: GraphEdge[] = [];
  for (let i = 0; i < reports.length; i++) {
    for (let j = i + 1; j < reports.length; j++) {
      const { score, sharedTags } = computeEdgeStrength(reports[i], reports[j]);
      if (score >= 1.2) {
        edges.push({
          source: reports[i].id,
          target: reports[j].id,
          weight: score,
          sharedTags,
        });
      }
    }
  }

  const statsMap = new Map<string, { count: number; unminedCount: number }>();
  for (const r of reports) {
    const prev = statsMap.get(r.domain) ?? { count: 0, unminedCount: 0 };
    prev.count += 1;
    if (r.status === '待挖掘') prev.unminedCount += 1;
    statsMap.set(r.domain, prev);
  }

  const domainStats = Array.from(statsMap.entries())
    .map(([domain, st]) => ({
      domain,
      color: colorMap.get(domain) ?? '#6B7280',
      count: st.count,
      unminedCount: st.unminedCount,
    }))
    .sort((a, b) => b.count - a.count);

  return { nodes, edges, domainStats };
}

export function findSimilarReportsByTopic(topic: string) {
  const all = listReports();
  const topicKw = tokenizeKeywords(topic);
  return all
    .map((r) => {
      const rKw = tokenizeKeywords(`${r.title} ${r.oneLiner} ${r.tags.join(' ')}`);
      let overlap = 0;
      for (const k of topicKw) {
        if (rKw.has(k)) overlap++;
      }
      return { report: r, overlap };
    })
    .filter((item) => item.overlap >= 1)
    .sort((a, b) => b.overlap - a.overlap)
    .slice(0, 4)
    .map(({ report }) => ({
      id: report.id,
      title: report.title,
      domain: report.domain,
      oneLiner: report.oneLiner,
    }));
}

// --- Deep Research async job persistence ---

interface JobRow {
  id: string;
  interaction_id: string;
  topic: string;
  prompt: string;
  agent: string;
  status: string;
  thought_summary: string | null;
  report_id: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
}

function rowToJob(row: JobRow): DeepResearchJob {
  return {
    id: row.id,
    interactionId: row.interaction_id,
    topic: row.topic,
    prompt: row.prompt,
    agent: row.agent,
    status: row.status as DeepResearchJob['status'],
    thoughtSummary: row.thought_summary ?? undefined,
    reportId: row.report_id ?? undefined,
    error: row.error ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createResearchJob(job: Omit<DeepResearchJob, 'id' | 'createdAt' | 'updatedAt'>): DeepResearchJob {
  const db = getDb();
  const id = `job-${crypto.randomBytes(4).toString('hex')}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO research_jobs (
      id, interaction_id, topic, prompt, agent, status, thought_summary, report_id, error, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    job.interactionId,
    job.topic,
    job.prompt,
    job.agent,
    job.status,
    job.thoughtSummary ?? null,
    job.reportId ?? null,
    job.error ?? null,
    now,
    now
  );
  return getResearchJob(id)!;
}

export function getResearchJob(id: string): DeepResearchJob | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM research_jobs WHERE id = ?').get(id) as unknown as
    | JobRow
    | undefined;
  return row ? rowToJob(row) : null;
}

export function updateResearchJob(
  id: string,
  patch: Partial<Pick<DeepResearchJob, 'status' | 'thoughtSummary' | 'reportId' | 'error'>>
): DeepResearchJob | null {
  const db = getDb();
  const curr = getResearchJob(id);
  if (!curr) return null;
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE research_jobs SET status = ?, thought_summary = ?, report_id = ?, error = ?, updated_at = ? WHERE id = ?`
  ).run(
    patch.status ?? curr.status,
    patch.thoughtSummary ?? curr.thoughtSummary ?? null,
    patch.reportId ?? curr.reportId ?? null,
    patch.error ?? curr.error ?? null,
    now,
    id
  );
  return getResearchJob(id);
}

export function listResearchJobs(): DeepResearchJob[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM research_jobs ORDER BY created_at DESC LIMIT 20')
    .all() as unknown as JobRow[];
  return rows.map(rowToJob);
}
