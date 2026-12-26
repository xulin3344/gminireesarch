import type {
  AppConfig,
  AssetType,
  AtomCard,
  AtomType,
  ReportDetail,
  TopicAngle,
  TopicSharpenResult,
  TransformerPlugin,
} from '../shared/types';
import { findSimilarReportsByTopic } from './db';
import { chatCompletion, extractJsonFromText, isLlmConfigured } from './llm';

const VALID_ASSET_TYPES: AssetType[] = [
  '行业趋势',
  '案例拆解',
  '方法论',
  '实操SOP',
  '数据报告',
];

const VALID_ATOM_TYPES: AtomType[] = ['data', 'case', 'hook', 'framework'];

export interface DissectionOutput {
  title: string;
  domain: string;
  assetType: AssetType;
  tags: string[];
  oneLiner: string;
  highlights: string[];
  atoms: Array<Omit<AtomCard, 'id' | 'reportId' | 'createdAt'>>;
  usedHeuristic: boolean;
}

function smartTruncateForDissection(markdown: string, maxChars = 22000): string {
  if (markdown.length <= maxChars) return markdown;
  const head = markdown.slice(0, Math.floor(maxChars * 0.65));
  const tail = markdown.slice(-Math.floor(maxChars * 0.3));
  return `${head}\n\n[...中段略去 ${markdown.length - head.length - tail.length} 字符...]\n\n${tail}`;
}

export function heuristicDissect(
  markdown: string,
  fallbackTitle: string,
  config: AppConfig
): DissectionOutput {
  const domainNames = config.domains.map((d) => d.name);
  const lower = markdown.toLowerCase();

  // Match best domain by keyword hits against domain name + description
  let bestDomain = domainNames[domainNames.length - 1] || '未分类';
  let bestScore = 0;
  for (const d of config.domains) {
    if (d.name === '未分类') continue;
    const keywords = `${d.name} ${d.description}`
      .split(/[、，,\s/与和]+/)
      .filter((w) => w.length >= 2);
    let score = 0;
    for (const kw of keywords) {
      if (lower.includes(kw.toLowerCase())) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      bestDomain = d.name;
    }
  }

  let assetType: AssetType = '行业趋势';
  if (/步骤|清单|sop|实操|指南|操作/i.test(markdown)) assetType = '实操SOP';
  else if (/案例|复盘|拆解/i.test(markdown)) assetType = '案例拆解';
  else if (/模型|框架|方法论|原则/i.test(markdown)) assetType = '方法论';
  else if (/%|同比|增长|统计|调研数据/.test(markdown)) assetType = '数据报告';

  const paragraphs = markdown
    .split(/\n{2,}/)
    .map((p) => p.replace(/[#>*`]/g, '').trim())
    .filter((p) => p.length >= 24 && !p.startsWith('|'));

  const headings = Array.from(markdown.matchAll(/^#{2,3}\s+(.+)$/gm))
    .map((m) => m[1].trim())
    .slice(0, 6);

  const oneLiner =
    paragraphs[0]?.slice(0, 140) ||
    `关于「${fallbackTitle}」的深度研究归档（配置大模型 API Key 后可点击“AI 重新解剖”提炼高精度原子素材）。`;

  const highlights =
    headings.length >= 2
      ? headings.slice(0, 3)
      : paragraphs.slice(1, 4).map((p) => p.slice(0, 100));

  const atoms: Array<Omit<AtomCard, 'id' | 'reportId' | 'createdAt'>> = [];

  // Extract numeric sentences as data cards
  for (const p of paragraphs) {
    if (atoms.filter((a) => a.type === 'data').length >= 2) break;
    if (/\d+(?:\.\d+)?%|\d+\s*(?:倍|万|亿|美元|元)/.test(p)) {
      atoms.push({
        type: 'data',
        title: p.slice(0, 36) + (p.length > 36 ? '…' : ''),
        content: p.slice(0, 220),
        sourceQuote: p.slice(0, 120),
        tags: ['数据洞察'],
        starred: false,
      });
    }
  }

  // Extract case paragraphs
  for (const p of paragraphs) {
    if (atoms.filter((a) => a.type === 'case').length >= 2) break;
    if (/案例|公司|团队|创始人|作者|博主|品牌/.test(p)) {
      atoms.push({
        type: 'case',
        title: p.slice(0, 36) + (p.length > 36 ? '…' : ''),
        content: p.slice(0, 220),
        sourceQuote: p.slice(0, 120),
        tags: ['案例素材'],
        starred: false,
      });
    }
  }

  // Extract headings as framework/hook fallback
  for (const h of headings.slice(0, 2)) {
    atoms.push({
      type: 'framework',
      title: h.slice(0, 44),
      content: `来自原文核心章节「${h}」。配置 API Key 后点击“AI 重新解剖”可自动提取完整框架细节。`,
      sourceQuote: h,
      tags: ['核心结构'],
      starred: false,
    });
  }

  const tags = Array.from(
    new Set([
      bestDomain.slice(0, 6),
      assetType,
      ...headings.slice(0, 2).map((h) => h.replace(/^[一二三四五六七八九十\d.、\s]+/, '').slice(0, 8)),
    ])
  )
    .filter(Boolean)
    .slice(0, 5);

  return {
    title: fallbackTitle,
    domain: bestDomain,
    assetType,
    tags,
    oneLiner,
    highlights: highlights.length ? highlights : ['已完整保存原文至本地 Markdown 知识库'],
    atoms,
    usedHeuristic: true,
  };
}

export async function dissectReport(
  markdown: string,
  fallbackTitle: string,
  config: AppConfig
): Promise<DissectionOutput> {
  if (!isLlmConfigured(config.llm)) {
    return heuristicDissect(markdown, fallbackTitle, config);
  }

  const domainSpec = config.domains
    .map((d) => `- "${d.name}": ${d.description}`)
    .join('\n');

  const system = `你是一位顶级的深度研究编辑与自媒体素材架构师。你的任务是对一篇深度研究报告做“入库解剖”，将其转化为极易检索的结构化元数据和可直接用于爆款自媒体写作的「原子素材卡」。

严格规则：
1. 必须仅返回合法 JSON，不要输出任何额外说明文字。
2. "domain" 字段必须严格从以下受控大类列表中精准选择一个名称，绝不允许自造新大类：
${domainSpec}
3. "assetType" 必须严格是以下之一：${VALID_ASSET_TYPES.join(' | ')}
4. "atoms" 必须提取 5 到 9 张高含金量原子素材卡，覆盖 4 种类型：
   - "data": 硬核数据/统计对比/关键比例（必须带具体数字）
   - "case": 真实人物/企业/产品/事件案例（含做法与结果）
   - "hook": 反常识观点/冲突金句/极佳的自媒体开头钩子
   - "framework": 可复用的方法论/模型/操作步骤框架
5. 每张原子素材卡的 "sourceQuote" 必须是原报告里真实出现的短句摘录（用于事实溯源），严禁编造原报告中不存在的数据与案例。`;

  const user = `原始文件名/暂定标题：${fallbackTitle}

请解剖以下研究报告，输出严格匹配此结构的 JSON：
{
  "title": "精炼清晰、适合长期归档检索的报告标题",
  "domain": "受控大类列表中的精确名称",
  "assetType": "行业趋势|案例拆解|方法论|实操SOP|数据报告",
  "tags": ["3到6个精准细标签"],
  "oneLiner": "一句话核心结论（50-110字，信息密度极高）",
  "highlights": ["3条最抓人、反常识或高价值的速览要点"],
  "atoms": [
    {
      "type": "data|case|hook|framework",
      "title": "一眼看懂的素材卡标题（15-36字）",
      "content": "完整可用的素材内容（60-180字，保留具体数字、人名、因果）",
      "sourceQuote": "原报告中的对应原句摘录（20-80字）",
      "tags": ["1到3个素材标签"],
      "starred": false
    }
  ]
}

=== 报告正文 ===
${smartTruncateForDissection(markdown)}`;

  try {
    const raw = await chatCompletion(config.llm, {
      system,
      user,
      temperature: 0.25,
      jsonMode: true,
    });

    const parsed = extractJsonFromText<Partial<DissectionOutput>>(raw);
    const validDomainNames = new Set(config.domains.map((d) => d.name));
    const domain =
      parsed.domain && validDomainNames.has(parsed.domain)
        ? parsed.domain
        : config.domains[config.domains.length - 1]?.name || '未分类';

    const assetType: AssetType =
      parsed.assetType && VALID_ASSET_TYPES.includes(parsed.assetType)
        ? parsed.assetType
        : '行业趋势';

    const atoms = Array.isArray(parsed.atoms)
      ? parsed.atoms
          .filter((a) => a && a.title && a.content)
          .map((a) => ({
            type: VALID_ATOM_TYPES.includes(a.type as AtomType)
              ? (a.type as AtomType)
              : 'hook',
            title: String(a.title).trim().slice(0, 80),
            content: String(a.content).trim(),
            sourceQuote: String(a.sourceQuote || '').trim(),
            tags: Array.isArray(a.tags) ? a.tags.map(String).slice(0, 4) : [],
            starred: Boolean(a.starred),
          }))
      : [];

    return {
      title: parsed.title?.trim() || fallbackTitle,
      domain,
      assetType,
      tags: Array.isArray(parsed.tags) ? parsed.tags.map(String).slice(0, 6) : [],
      oneLiner: parsed.oneLiner?.trim() || fallbackTitle,
      highlights: Array.isArray(parsed.highlights)
        ? parsed.highlights.map(String).slice(0, 4)
        : [],
      atoms,
      usedHeuristic: false,
    };
  } catch (err) {
    console.warn('[dissectReport] LLM dissection failed, falling back to heuristic:', err);
    return heuristicDissect(markdown, fallbackTitle, config);
  }
}

export async function sharpenTopic(
  input: {
    topic: string;
    goal: string;
    sourcePrefs: string[];
    platforms: string[];
  },
  config: AppConfig
): Promise<TopicSharpenResult> {
  const relatedExisting = findSimilarReportsByTopic(input.topic);
  const prefsText =
    input.sourcePrefs.length > 0
      ? input.sourcePrefs.join('、')
      : '一手行业数据、真实具体企业/人物案例、正反争议观点、英文前沿信源';
  const platformsText =
    input.platforms.length > 0
      ? input.platforms.join('、')
      : '公众号、今日头条、抖音、YouTube、X';

  // Fallback high-craft template builder if no API key configured yet
  if (!isLlmConfigured(config.llm)) {
    const buildPrompt = (angleName: string, extraInstruction: string) =>
      `请针对「${input.topic}」开展一次高信息密度的深度研究，核心切入视角为：【${angleName}】。

研究目标：产出可直接用于 ${platformsText} 的高质量原始素材报告（偏重：${input.goal}）。
${extraInstruction}

信源与结构硬性要求：
1. 信源优先级：重点检索并交叉验证 ${prefsText}，严禁泛泛的基础概念科普。
2. 必须包含：
   - 至少 5 组带具体年份、数字对比和原始出处的硬核统计数据（整理成 Markdown 对比表）；
   - 至少 3 个具体具名的人物/公司/产品真实案例（写清背景、关键动作、结果数字与踩坑点）；
   - 行业内真实的反常识结论或主流争议交锋（给出正反两方论据）；
   - 一套可复用的底层逻辑框架与可执行行动建议。
3. 所有关键数据与事实请保留来源链接或明确出处，便于二次创作溯源。`;

    const angles: TopicAngle[] = [
      {
        title: `反常识揭秘：关于「${input.topic}」，90% 的人都在踩的认知误区`,
        hook: '用主流共识与一线真实数据之间的巨大落差制造强信息差',
        angleType: '反常识揭秘',
        infoGapScore: 92,
        viralPotential: '高（极适合抖音前3秒反转 & 公众号/X 引爆讨论）',
        targetPlatforms: ['公众号', '抖音', 'X'],
        researchPrompt: buildPrompt(
          '反常识误区与真实数据真相',
          '重点挖掘“大众以为如此，但最新一手数据/从业者复盘证明恰恰相反”的 3-4 个核心真相。'
        ),
      },
      {
        title: `标杆案例拆解：靠「${input.topic}」跑出超额结果的顶尖玩家到底做对了什么？`,
        hook: '跳过空洞理论，直接解剖 3-5 个具名成功/失败案例的真实细节与数字',
        angleType: '标杆案例深拆',
        infoGapScore: 89,
        viralPotential: '高（适合 YouTube 深度纪录片式拆解 & 公众号收藏长文）',
        targetPlatforms: ['YouTube', '公众号', '头条'],
        researchPrompt: buildPrompt(
          '标杆成功与失败案例横向拆解',
          '重点寻找国内外 3-5 个具名代表案例，对比他们的时间线、关键决策、真实营收/效果数据与可复制规律。'
        ),
      },
      {
        title: `从趋势到实操：普通人/小团队围绕「${input.topic}」的最小闭环落地图谱`,
        hook: '兼顾底层趋势判断与 Step-by-Step 实操门槛、成本账与避坑红线',
        angleType: '实操方法论',
        infoGapScore: 86,
        viralPotential: '中高（高收藏率、高长尾搜索价值，极适合做实操手册与思维导图）',
        targetPlatforms: ['公众号', 'YouTube', '实操SOP'],
        researchPrompt: buildPrompt(
          '可执行实操路径、成本收益账与避坑指南',
          '重点调研真实成本结构、工具链选型、新手最常失败的 5 个环节以及经过验证的最小可行闭环。'
        ),
      },
    ];

    return {
      originalTopic: input.topic,
      relatedExisting,
      angles,
      recommendedBrief: angles[0].researchPrompt,
    };
  }

  const system = `你是一位擅长把普通想法打磨成“百万爆款深度选题”的顶级自媒体选题策划与 Deep Research 提示词专家。
创作者画像：${config.creatorProfile.persona}
目标受众：${config.creatorProfile.targetAudience}

任务：用户已经有一个初步想法，请你围绕自媒体高质素材标准（信息差、反常识、一手硬核数据、具体人物企业案例、争议张力），将它锐化成 4 个截然不同的高价值研究切角，并为每个切角写出一段**可直接粘贴进 Gemini Deep Research 的高质量中文研究指令（researchPrompt）**。

要求：
1. 仅返回合法 JSON。
2. 每个 researchPrompt 必须具体、可执行，明确要求 Gemini Deep Research 检索哪些具体维度、一手信源、数据对比表、具名案例与反方观点，彻底杜绝产出平庸教科书科普。`;

  const user = `初步话题：${input.topic}
主要创作目标：${input.goal}
主力分发平台：${platformsText}
偏好信源与约束：${prefsText}
${
  relatedExisting.length > 0
    ? `提示：用户本地知识库中已有以下相关旧报告，请在切角中尽量提供差异化增量视角：\n${relatedExisting.map((r) => `- 《${r.title}》：${r.oneLiner}`).join('\n')}`
    : ''
}

请严格返回如下 JSON：
{
  "angles": [
    {
      "title": "锐利具体的选题方向标题",
      "hook": "这个切角为什么有信息差/为什么读者会点进来（40字内）",
      "angleType": "反常识揭秘|标杆案例拆解|利益与成本深挖|趋势拐点推演|实操避坑指南",
      "infoGapScore": 88,
      "viralPotential": "简评适合的爆款打法与平台适配度",
      "targetPlatforms": ["公众号", "YouTube"],
      "researchPrompt": "完整可直接复制给 Gemini Deep Research 的深度研究指令（250-450字，结构清晰，包含研究子问题、强制要求输出的数据表/具名案例/反方争议与信源出处要求）"
    }
  ],
  "recommendedBrief": "综合最优切角的一版精炼 Deep Research 超级指令"
}`;

  const raw = await chatCompletion(config.llm, {
    system,
    user,
    temperature: 0.6,
    jsonMode: true,
  });

  const parsed = extractJsonFromText<{
    angles?: TopicAngle[];
    recommendedBrief?: string;
  }>(raw);

  const angles = Array.isArray(parsed.angles) ? parsed.angles : [];
  return {
    originalTopic: input.topic,
    relatedExisting,
    angles,
    recommendedBrief: parsed.recommendedBrief || angles[0]?.researchPrompt || input.topic,
  };
}

export async function runFastResearch(
  topic: string,
  researchPrompt: string,
  config: AppConfig
): Promise<string> {
  const system = `你是一位严谨的资深行业研究员与深度商业分析师。请针对用户的深度研究指令，输出一份结构严密、信息密度极高、可直接作为高质量自媒体母本的中文研究报告（Markdown 格式）。

写作规范：
1. 以一级标题 \`# 报告标题\` 开头，紧跟一段高密度执行摘要；
2. 包含清晰的分节结构、至少 1 个 Markdown 对比数据表、具体案例剖析、反常识/争议观点分析以及可执行建议；
3. 严禁虚构不存在的精确统计机构或虚假链接；涉及估算或行业通用区间时请坦诚标注。`;

  return chatCompletion(config.llm, {
    system,
    user: `研究主题：${topic}\n\n研究指令：\n${researchPrompt}`,
    temperature: 0.45,
  });
}

function renderTemplate(template: string, params: Record<string, string>): string {
  // Handle {{#key}}...{{/key}} conditional blocks
  let result = template.replace(
    /\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g,
    (_m, key: string, inner: string) => {
      const val = (params[key] ?? '').trim();
      return val ? inner : '';
    }
  );
  // Handle {{key}} replacements
  result = result.replace(/\{\{(\w+)\}\}/g, (_m, key: string) => {
    return (params[key] ?? '').trim();
  });
  return result;
}

export function buildPluginMessages(input: {
  plugin: TransformerPlugin;
  params: Record<string, string>;
  reports: ReportDetail[];
  atoms: AtomCard[];
  customInstruction?: string;
  config: AppConfig;
}): { system: string; user: string } {
  const { plugin, params, reports, atoms, customInstruction, config } = input;
  const mergedParams: Record<string, string> = {};
  for (const def of plugin.params) {
    mergedParams[def.key] = params[def.key] ?? def.defaultValue;
  }

  const banned = config.creatorProfile.bannedWords.filter(Boolean);
  const antiSlop = [
    ...plugin.antiSlopRules,
    banned.length > 0 ? `全局禁用空洞 AI 套话词汇：${banned.join('、')}` : '',
  ].filter(Boolean);

  const system = `${plugin.systemPrompt}

=== 创作者全局设定 ===
- 创作者人设：${config.creatorProfile.persona}
- 目标受众：${config.creatorProfile.targetAudience}
- 表达风格：${config.creatorProfile.toneStyle}

=== 去 AI 味与事实溯源铁律 ===
${antiSlop.map((r, i) => `${i + 1}. ${r}`).join('\n')}`;

  const materialBlocks: string[] = [];

  if (atoms.length > 0) {
    const atomLines = atoms.map(
      (a, idx) =>
        `[素材 #${idx + 1} | 类型:${a.type} | 来源报告:《${a.reportTitle || a.reportId}》]\n标题：${a.title}\n详情：${a.content}\n原文摘录：${a.sourceQuote}`
    );
    materialBlocks.push(`【精选原子素材包（共 ${atoms.length} 条）】\n${atomLines.join('\n\n')}`);
  }

  if (reports.length > 0) {
    const budgetPerReport = Math.floor(20000 / reports.length);
    for (const r of reports) {
      const body =
        r.content.length > budgetPerReport
          ? `${r.content.slice(0, budgetPerReport)}\n\n[...报告后续内容因长度截断...]`
          : r.content;
      materialBlocks.push(
        `【完整研究报告：《${r.title}》 | 赛道:${r.domain} | 核心结论:${r.oneLiner}】\n${body}`
      );
    }
  }

  const renderedTask = renderTemplate(plugin.userPromptTemplate, mergedParams);

  const user = `${renderedTask}
${customInstruction?.trim() ? `\n【本次额外要求】\n${customInstruction.trim()}\n` : ''}
====================================
以下是可供使用的原始研究素材（严格忠于其中事实与数字）：
====================================

${materialBlocks.join('\n\n---\n\n')}`;

  return { system, user };
}
