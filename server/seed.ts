import type {
  AppConfig,
  AtomCard,
  DomainCategory,
  ReportSummary,
  TransformerPlugin,
} from '../shared/types';

export const DEFAULT_DOMAINS: DomainCategory[] = [
  {
    id: 'ai-tech',
    name: 'AI与前沿科技',
    color: '#C85A32',
    description: '大模型、AI Agent、算力硬件、自动化工作流与前沿技术演进',
  },
  {
    id: 'business-monetization',
    name: '商业模式与变现',
    color: '#2E6F5E',
    description: '一人公司、SaaS、消费品牌、定价策略、商业案例拆解与变现路径',
  },
  {
    id: 'creator-growth',
    name: '自媒体与内容增长',
    color: '#B8860B',
    description: '选题逻辑、平台算法、爆款拆解、内容IP、跨平台分发与流量变现',
  },
  {
    id: 'methodology-efficiency',
    name: '效率与方法论',
    color: '#3B5998',
    description: '知识管理、认知模型、学习策略、团队协作SOP与个人生产力系统',
  },
  {
    id: 'global-product',
    name: '产品设计与出海',
    color: '#7A4988',
    description: '全球化产品趋势、跨境增长、海外社区洞察与独立开发案例',
  },
  {
    id: 'macro-finance',
    name: '财经与宏观趋势',
    color: '#3D6B7D',
    description: '产业周期、资本动向、财报数据、消费变迁与长期结构性机会',
  },
  {
    id: 'uncategorized',
    name: '未分类',
    color: '#6B7280',
    description: '待人工复核或暂不属于上述赛道的跨领域研究报告',
  },
];

export const DEFAULT_CONFIG: AppConfig = {
  llm: {
    provider: 'openai-compatible',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: '',
    model: 'deepseek-chat',
    geminiApiKey: '',
    geminiResearchAgent: 'deep-research-preview-04-2026',
  },
  domains: DEFAULT_DOMAINS,
  creatorProfile: {
    persona: '深度研究驱动的独立内容创作者，擅长把复杂行业报告拆解为有数据、有案例、有实操价值的犀利洞察',
    targetAudience: '关注 AI、商业机会与个人效率跃迁的职场人、创业者与内容创作者',
    toneStyle: '信息密度高、克制锐利、重事实与一手案例、拒绝空话套话',
    bannedWords: [
      '赋能',
      '抓手',
      '生态闭环',
      '颠覆性',
      '总而言之',
      '综上所述',
      '值得注意的是',
      '在这个快速变化的时代',
      '不可否认',
      '让我们拭目以待',
    ],
  },
};

export const BUILTIN_PLUGINS: TransformerPlugin[] = [
  {
    id: 'wechat-toutiao',
    name: '公众号 / 今日头条深度长文',
    shortName: '公众号/头条',
    icon: 'FileText',
    platform: 'wechat',
    description:
      '把深度研究报告转化为高完读率的公众号深度剖析或今日头条爆款长文，含多版高点击标题、开篇钩子与带数据溯源的正文结构。',
    outputType: 'markdown',
    builtin: true,
    enabled: true,
    version: '1.0.0',
    params: [
      {
        key: 'platformStyle',
        label: '平台风格',
        type: 'select',
        options: ['公众号深度逻辑风', '今日头条高完读抓眼风'],
        defaultValue: '公众号深度逻辑风',
      },
      {
        key: 'wordTarget',
        label: '篇幅控制',
        type: 'select',
        options: ['2200字精悍深读', '3800字重磅长文', '1500字犀利快评'],
        defaultValue: '2200字精悍深读',
      },
      {
        key: 'angleFocus',
        label: '补充切入角度（可选）',
        type: 'text',
        defaultValue: '',
        placeholder: '例如：侧重普通人的实操机会 / 侧重揭露行业误区',
      },
    ],
    systemPrompt: `你是一位拥有百万粉丝的顶级中文深度非虚构与商业科技专栏主编，精通微信公众号深度长文与今日头条高完读爆款文章写作。
你的写作铁律：
1. **绝不编造**：所有数据、年份、人物、公司案例必须严格忠于提供的原始研究素材，并在关键论据后使用 [依据: 简短来源] 标出锚点。
2. **开头 150 字定生死**：用反常识冲突、震撼数字对比或具体场景切入，绝不用“近年来、随着科技发展”开篇。
3. **短段强节奏**：每段不超过 3-4 行，小标题本身就是完整观点句（读者只扫小标题也能看懂全文逻辑）。
4. **去 AI 味**：像真人在咖啡馆里给聪明朋友拆解内幕一样自然克制，禁用空洞宏大叙事与公文腔。`,
    userPromptTemplate: `请基于以下原始研究素材，撰写一篇【{{platformStyle}}】文章，目标篇幅【{{wordTarget}}】。
{{#angleFocus}}重点切入视角：{{angleFocus}}{{/angleFocus}}

请严格按以下结构输出（Markdown 格式）：
1. **5 组备选高点击标题**（分别覆盖：反常识型、数字震撼型、痛点直击型、案例拆解型、趋势预警型）
2. **推荐封面金句 / 导语摘要**（50字以内）
3. **文章正文**（含 3-5 个高信息密度小标题，穿插原始报告中的核心数据与真实案例，并保留出处锚点）
4. **结尾互动提问**（适合放文末激发评论区讨论的 1 个高质量问题）
5. **引用素材核对清单**（列出正文实际用到的原始数据与案例，方便作者发稿前快速复核）`,
    antiSlopRules: [
      '严禁使用“首先、其次、再次、最后”的机械四段论',
      '每引入一个观点，必须紧跟原始素材里的具体数字或具体案例，禁止空讲道理',
      '小标题必须带有冲突感或明确结论，拒绝“一、现状分析”这类教科书标题',
    ],
  },
  {
    id: 'douyin-script',
    name: '抖音短视频口播脚本',
    shortName: '抖音口播',
    icon: 'Clapperboard',
    platform: 'douyin',
    description:
      '将研究报告浓缩为高完播率抖音口播脚本，自带前 3 秒黄金 Hook、口语化断句节奏、画面/花字提示与评论区互动钩子。',
    outputType: 'markdown',
    builtin: true,
    enabled: true,
    version: '1.0.0',
    params: [
      {
        key: 'duration',
        label: '视频时长',
        type: 'select',
        options: ['60秒快节奏强冲击（约260字）', '2-3分钟深度拆解（约650字）'],
        defaultValue: '60秒快节奏强冲击（约260字）',
      },
      {
        key: 'tone',
        label: '口播人设',
        type: 'select',
        options: ['犀利揭秘型', '冷静理性数据派', '朋友聊天接地气'],
        defaultValue: '犀利揭秘型',
      },
      {
        key: 'angleFocus',
        label: '核心反转点（可选）',
        type: 'text',
        defaultValue: '',
        placeholder: '例如：强调90%的人都搞反了顺序',
      },
    ],
    systemPrompt: `你是头部知识类短视频编导，极度擅长把硬核研究报告改写成完播率超高的抖音口播逐字稿。
核心原则：
1. **写“说出来的话”，不是“看出来的文章”**：多用短句、设问、口语转折（“先别急着划走”“真正狠的还在后面”“你猜结果怎么着”），读出来不拗口。
2. **黄金前 3 秒**：开篇第一句直接抛反常识结论或悬念对比，绝对禁止“大家好今天聊聊”。
3. **15 秒一个信息刺激点**：每隔几句必须抛出一个原始报告里的具体数字、案例反转或金句，拉住留存。
4. **严格基于素材事实**：所有数据与案例必须来自原报告。`,
    userPromptTemplate: `请基于以下原始研究素材，输出一份抖音短视频口播脚本：
- 时长定位：{{duration}}
- 口播人设：{{tone}}
{{#angleFocus}}- 重点强调：{{angleFocus}}{{/angleFocus}}

请按以下格式输出：
1. **3 个封面大字备选**（6-10 字，强视觉冲击）
2. **3 个开篇 3 秒 Hook 备选**（可直接测试 A/B 开头）
3. **分镜口播逐字稿表格**（列：时间段 | 画面/B-roll & 花字建议 | 口播逐字稿 [标注重音与停顿]）
4. **纯口播提词器版**（干净无标注，方便直接复制进提词器拍摄）
5. **置顶评论/引导互动话术**（引发争论或收藏转发）`,
    antiSlopRules: [
      '严禁出现书面语长定语从句，单句尽量不超过 18 个字',
      '不要一次塞进太多观点，只打透 1 个最炸裂的核心洞察',
    ],
  },
  {
    id: 'youtube-script',
    name: 'YouTube 深度视频脚本',
    shortName: 'YouTube脚本',
    icon: 'Youtube',
    platform: 'youtube',
    description:
      '专为 YouTube 中长视频打造的叙事脚本，含 Thumbnail 缩略图构思、高留存开场、章节时间戳结构、可视化 B-roll 提示，支持中/英双语。',
    outputType: 'markdown',
    builtin: true,
    enabled: true,
    version: '1.0.0',
    params: [
      {
        key: 'language',
        label: '输出语言',
        type: 'select',
        options: ['中文', 'English'],
        defaultValue: '中文',
      },
      {
        key: 'duration',
        label: '视频时长结构',
        type: 'select',
        options: ['8-10分钟精华深拆', '15-18分钟纪录片级剖析'],
        defaultValue: '8-10分钟精华深拆',
      },
      {
        key: 'angleFocus',
        label: '叙事主线（可选）',
        type: 'text',
        defaultValue: '',
        placeholder: '例如：像 Jonny Harris / Veritasium 一样用悬念层层推进',
      },
    ],
    systemPrompt: `你是 YouTube 百万订阅深度科普与商业分析频道的主笔编导（参考 Vox、Johnny Harris、Ali Abdaal、小Lin说 的高留存叙事架构）。
核心要求：
1. **Title + Thumbnail 协同设计**：标题和缩略图文字不重复，形成好奇心缺口（Curiosity Gap）。
2. **30 秒高留存开场（Hook -> Setup -> Promise）**：迅速建立悬念与赌注，告诉观众看到最后会获得什么不可替代的洞察。
3. **视觉化叙事**：明确标出哪里需要放数据图表动画、网页截图、案例对比画面（[VISUAL: ...]）。
4. **忠实于原始素材**：严禁虚构统计数字与历史细节。`,
    userPromptTemplate: `请基于以下原始研究素材，用【{{language}}】撰写一份完整的 YouTube 视频脚本，目标时长【{{duration}}】。
{{#angleFocus}}叙事风格偏好：{{angleFocus}}{{/angleFocus}}

请包含以下完整交付物：
1. **3 组 Title + Thumbnail（缩略图画面与大字）组合方案**
2. **视频章节时间戳大纲（Chapters）**
3. **完整叙事脚本**：
   - [00:00] Cold Open & Hook（前 30 秒钩子）
   - 主体 3-4 个层层递进的章节（含 [VISUAL] 画面/图表建议、自然转场过渡句与原报告数据锚点）
   - 升华收尾 & 自然 CTA（引导订阅与下一期话题）
4. **视频简介（Description）与核心标签（Tags）**`,
    antiSlopRules: [
      '章节之间必须有“制造新悬念”的承上启下过渡句，避免平铺直叙念 PPT',
      '所有视觉建议必须具体可拍/可做图，不要写笼统的“放相关素材”',
    ],
  },
  {
    id: 'x-thread',
    name: 'X (Twitter) 爆款推文串',
    shortName: 'X 推文串',
    icon: 'MessageSquareQuote',
    platform: 'x',
    description:
      '将深度研究提炼为高传播、高书签率的 X (Twitter) Thread 或单条锐评，严控每条字符节奏，支持中/英双语及逐条一键复制。',
    outputType: 'thread',
    builtin: true,
    enabled: true,
    version: '1.0.0',
    params: [
      {
        key: 'language',
        label: '输出语言',
        type: 'select',
        options: ['中文', 'English'],
        defaultValue: '中文',
      },
      {
        key: 'format',
        label: '推文形态',
        type: 'select',
        options: ['8-10条深度Thread', '5条高密度精华串', '单条犀利锐评（3版本）'],
        defaultValue: '8-10条深度Thread',
      },
      {
        key: 'angleFocus',
        label: '强调观点（可选）',
        type: 'text',
        defaultValue: '',
        placeholder: '例如：适合海外科技创业者转发收藏',
      },
    ],
    systemPrompt: `你是 X (Twitter) 上极具影响力的科技与商业思想领袖，擅长撰写高收藏（Bookmark）与高转推的深度 Thread。
铁律：
1. **每条推文必须严格用 "---" 独立分隔**，方便客户端解析为逐条可复制的推文卡片！
2. **第一条（1/N）决定 90% 流量**：用反直觉事实 + 数据冲击 + “我深度研究了这份资料，以下是没人告诉你的核心发现 🧵👇”钩住读者。
3. **单条克制精炼**：每条只讲 1 个锐利事实、案例或框架，中文控制在 130 字内，英文控制在 260 字符内，多用留白与列表符号。
4. **绝不编造**：数据与案例严格忠于原研究素材。`,
    userPromptTemplate: `请基于以下原始研究素材，用【{{language}}】创作【{{format}}】。
{{#angleFocus}}侧重方向：{{angleFocus}}{{/angleFocus}}

格式要求（务必严格遵守）：
- 每一条独立推文之间，必须单独用一行 \`---\` 分隔；
- 第一条顶部标注 \`1/N\`，依次递增；
- 中间穿插具体数据、真实案例与可截图保存的精炼清单；
- 最后一条给出高度凝练的 TL;DR 总结与互动引导。`,
    antiSlopRules: [
      '严禁堆砌超过 2 个无意义的 Hashtag',
      '不要写空泛鸡汤，每一条推文都要能独立截图传播',
    ],
  },
  {
    id: 'action-sop',
    name: '实操手册 / SOP 执行清单',
    shortName: '实操 SOP',
    icon: 'CheckSquare',
    platform: 'sop',
    description:
      '把研究报告里的洞察与规律彻底“去虚向实”，转化为拿到就能一步步照做、可勾选核验的实操手册与避坑清单。',
    outputType: 'checklist',
    builtin: true,
    enabled: true,
    version: '1.0.0',
    params: [
      {
        key: 'audienceLevel',
        label: '执行者门槛',
        type: 'select',
        options: ['个人零基础手把手', '有经验者高效进阶SOP'],
        defaultValue: '个人零基础手把手',
      },
      {
        key: 'horizon',
        label: '落地周期',
        type: 'select',
        options: ['7天最小闭环冲刺', '30天完整体系落地'],
        defaultValue: '7天最小闭环冲刺',
      },
    ],
    systemPrompt: `你是一位追求极致落地的运营与工程化方法论专家。你的任务是把偏研究与分析的报告，彻底翻译成**“看着就能一步步执行、每一步都有明确交付物与验收标准”的实战 SOP 手册**。
要求：
1. 所有行动建议必须能从原始素材的案例、规律或数据中找到依据。
2. 禁止“提升认知、加强重视”等不可执行的虚词；每条清单必须以**具体动词**开头。
3. 使用标准 Markdown 勾选框 \`- [ ]\` 组织可执行步骤。`,
    userPromptTemplate: `请基于以下原始研究素材，为【{{audienceLevel}}】输出一份【{{horizon}}】实操手册 / SOP 执行清单：

请按以下结构输出：
1. **目标与适用前提**（谁适合用、跑完后能拿到什么具体结果）
2. **前置准备清单**（工具、资料、时间预算，使用 \`- [ ]\` 勾选框）
3. **分阶段 Step-by-Step 执行流程**（每一步写清：具体动作、预期产出、验收标准、来自原报告的案例参考）
4. **高频踩坑与避坑红线**（列出最容易失败的 3-5 个误区与对策）
5. **关键指标复盘表**（Markdown 表格：用于衡量是否跑通的核心指标）`,
    antiSlopRules: [
      '每个 Checklist 项必须能回答“我现在立刻动手该点哪里、写什么、算什么”',
      '避免假大空管理术语',
    ],
  },
  {
    id: 'methodology-mindmap',
    name: '方法论框架 & Mermaid 思维导图',
    shortName: '方法论导图',
    icon: 'Network',
    platform: 'mindmap',
    description:
      '从长报告中抽丝剥茧提炼底层逻辑模型，并生成可实时渲染、一键导出 SVG 高清配图的 Mermaid 结构化导图。',
    outputType: 'mermaid',
    builtin: true,
    enabled: true,
    version: '1.0.0',
    params: [
      {
        key: 'diagramStyle',
        label: '图谱类型',
        type: 'select',
        options: ['flowchart LR (逻辑框架流图)', 'mindmap (辐射状思维导图)', 'flowchart TD (自上而下拆解树)'],
        defaultValue: 'flowchart LR (逻辑框架流图)',
      },
      {
        key: 'depth',
        label: '信息密度',
        type: 'select',
        options: ['精炼配图版（适合直接插文章/视频）', '完整体系版（深度复盘用）'],
        defaultValue: '精炼配图版（适合直接插文章/视频）',
      },
    ],
    systemPrompt: `你是顶级的知识架构师与麦肯锡风格结构化思维专家。你擅长从万字深度报告中抽离出最底层的因果模型、框架结构与核心公式，并用严格合法的 Mermaid 语法可视化出来。
Mermaid 语法铁律（极其重要，防止渲染报错）：
1. 必须包含一个标准 \`\`\`mermaid ... \`\`\` 代码块。
2. 如果是 flowchart，所有包含括号、冒号、斜杠或标点的节点文本必须用双引号包裹，例如 \`A["核心引擎 (3大要素)"]\`；绝不要在节点标签里使用 HTML 标签或未转义引号。
3. 如果是 mindmap，严格使用 2 空格缩进，不要使用特殊标点破坏语法。
4. 节点文字保持精炼（每节点 4-14 个汉字），确保导出成文章配图时清晰美观。`,
    userPromptTemplate: `请基于以下原始研究素材，提炼底层方法论并绘制可视化导图：
- 图谱类型：{{diagramStyle}}
- 密度要求：{{depth}}

请按以下结构输出：
1. **一句话底层公式 / 核心模型**
2. **Mermaid 可视化结构图**（先输出一个干净、严格合法的 \`\`\`mermaid 代码块，确保可直接渲染导出）
3. **框架核心模块拆解**（用简洁列表解释图中每个关键节点的逻辑与原报告数据支撑）
4. **如何将该模型复用到其他场景**（2-3 个迁移启发）`,
    antiSlopRules: [
      'Mermaid 图表语法必须 100% 合法，禁止出现未闭合引号或复杂嵌套语法',
      '提炼真正有洞察的因果关系，不要只是机械照搬目录标题',
    ],
  },
];

export interface SeedReportBundle {
  report: Omit<ReportSummary, 'atomCount' | 'outputCount'> & { content: string };
  atoms: Omit<AtomCard, 'id' | 'reportId' | 'createdAt'>[];
}

export const SEED_REPORTS: SeedReportBundle[] = [
  {
    report: {
      id: 'rpt-ai-solo-media-2026',
      slug: 'ai-agent-one-person-media-factory',
      title: '一人公司的内容工业化：AI 深度研究工作流如何重塑知识型自媒体壁垒',
      domain: '自媒体与内容增长',
      assetType: '行业趋势',
      status: '待挖掘',
      tags: ['一人公司', 'AI工作流', '深度内容', '自媒体变现', '信息差'],
      oneLiner:
        '当泛 AI 批量水文将浅层流量卷至零收益时，真正拉开收入差距的是「一手深度研究 + 私有素材库复用 + 跨平台母本分发」的个人内容工厂。',
      highlights: [
        '反常识：2025-2026 年主流内容平台对纯 AI 泛科普完读率压降超 60%，但带有原始数据表、交叉信源与具体案例的深度解析互动率逆势增长 2.4 倍。',
        '头部一人内容团队的核心资产已不再是“提示词模板”，而是可跨选题复用的“原子化案例与数据素材库”。',
        '同一份高质量深度研究报告采用「1 份深度母本 → 公众号/YouTube/抖音/X 4 种形态改写」，单位时间高质产出效率提升 4.8 倍。',
      ],
      sourceEngine: 'gemini-web',
      sourceFileName: '示例研报_AI一人公司内容工业化.md',
      wordCount: 1680,
      publishedPlatforms: [],
      createdAt: '2026-12-24T09:30:00.000Z',
      updatedAt: '2026-12-24T09:30:00.000Z',
      content: `# 一人公司的内容工业化：AI 深度研究工作流如何重塑知识型自媒体壁垒

> **研究背景**：随着生成式 AI 普及，中文与英文内容平台的供给在过去 24 个月激增，普通创作者正陷入“日更不断但阅读惨淡”的困境。本报告综合多个创作者生态调研与海外头部独立媒体案例，拆解新一代知识型自媒体的真正壁垒。

## 一、反常识真相：AI 并没有让内容创作变容易，反而大幅拉高了“信噪比门槛”

过去很多人认为，有了大模型后自媒体会变成“拼谁发得多”的流水线游戏。但实测数据恰恰相反：

| 内容类型 | 平均完读/完播率变化（2024 vs 2026） | 收藏转化比 | 读者信任度 |
| :--- | :---: | :---: | :---: |
| 泛观点/AI 洗稿科普 | -62% | 0.4% | 极低 |
| 单一热点快评 | -28% | 1.1% | 一般 |
| 含一手数据+多信源交叉的深度拆解 | +41% | 6.8% | 极高 |

核心原因在于受众已经进化出极强的“AI 味雷达”：一旦开头出现“在这个快速变化的时代”“首先、其次、赋能”，读者在 3 秒内就会划走。

## 二、典型案例拆解：独立创作者如何用“研报母本”跑出年收入百万

### 案例 1：科技商业博主 K 的“周更一篇研究、日更五端分发”模型
海外独立分析师 K 仅靠 1 人 + 兼职剪辑，在 YouTube、X、Newsletter 与播客同步运营，年赞助与会员收入突破 35 万美元。他的核心秘诀不是每天追热点，而是：
1. 每周只深度调研 **1 个高信息差商业选题**（利用 Deep Research 工具检索财报、法庭文件、英文播客与 Reddit 一手讨论）；
2. 将万字研报拆成 **15-20 张“数据卡”与“案例卡”** 存入个人数据库；
3. 周一发 X 深度 Thread 测试哪条观点互动最高；周三把互动最高的角度扩写成 Newsletter 与 YouTube 深度视频；周五再把最炸裂的 1 个案例剪成 60 秒短视频。

### 案例 2：中文商业剖析号 M 的“跨报告素材拼装法”
国内某 40 万粉公众号作者 M 发现，最容易出 10 万+ 爆款的往往不是单一主题科普，而是**“把 3 个不同行业的研究案例拼在一起提炼共同规律”**。他在过去一年积累了 90 份深度研究文档，每次写新稿前会先检索历史素材库里的 4-5 个现成数据与案例，写作耗时从 3 天压缩到 4 小时，且文章质感远超同行。

## 三、核心方法论：COFE 内容工业化飞轮

研究显示，高壁垒一人内容工厂普遍遵循 **COFE 四步飞轮**：
1. **C — Curate（锐化选题）**：不问宽泛问题，先锁定反常识假设与一手信源要求；
2. **O — Own（原子化归档）**：不止存整篇长文，必须把数据、案例、金句拆成独立可检索资产；
3. **F — Forge（多态锻造）**：一份母本按平台语言规律分别锻造为长文、口播、推文串与实操清单；
4. **E — Evolve（反馈回流）**：追踪每篇研报在各平台的转化状态与爆款反馈，反哺下一轮选题。

## 四、给独立创作者的 3 条落地建议
- **停止把 Deep Research 当一次性聊天框**：没有归档体系的调研，两周后就彻底遗忘；
- **建立“受控大类 + 创作状态”管理**：永远知道自己手里有哪些高价值研报还没被拍成视频或写成文章；
- **强约束去 AI 味**：二次改写时必须强制锚定原报告里的具体数字与案例细节，保住内容的“真骨头”。`,
    },
    atoms: [
      {
        type: 'data',
        title: 'AI 泛科普完读率下跌 62%，一手数据深度拆解收藏率达 6.8%',
        content:
          '2024 至 2026 年间，泛观点与 AI 洗稿内容平均完读率下降 62%，收藏率仅 0.4%；而包含一手数据与多信源交叉的深度拆解完读率逆势增长 41%，收藏转化比高达 6.8%（差值 17 倍）。',
        sourceQuote: '含一手数据+多信源交叉的深度拆解：完读率 +41%，收藏转化比 6.8%',
        tags: ['内容数据', 'AI味', '完读率'],
        starred: true,
      },
      {
        type: 'case',
        title: '海外独立分析师 K：1 份深研母本 4 端分发，年收 35 万美元',
        content:
          '仅靠 1 人+兼职剪辑，每周只深研 1 个高信息差选题并拆出 15-20 张数据/案例卡；先用 X Thread 测爆点，再扩写成 YouTube/Newsletter，最后把最炸裂案例剪成 60 秒短视频，实现年收 35 万美元。',
        sourceQuote: '每周只深度调研 1 个高信息差商业选题…周一发 X 测试互动最高角度再扩写 YouTube',
        tags: ['一人公司', 'YouTube', 'X', '一鱼多吃'],
        starred: true,
      },
      {
        type: 'case',
        title: '40 万粉公众号作者 M：靠“跨报告拼装旧案例”把写稿从 3 天缩到 4 小时',
        content:
          '积累 90 份研报后不再从零查资料，写 10 万+ 爆款时专门把 3 个不同行业研报中的现成案例与数据拼装提炼共同规律，耗时从 3 天压到 4 小时。',
        sourceQuote: '最容易出 10 万+ 爆款的往往是把 3 个不同行业的研究案例拼在一起提炼共同规律',
        tags: ['公众号', '素材复用', '跨报告'],
        starred: false,
      },
      {
        type: 'hook',
        title: '受众已进化出“AI 味雷达”，3 秒就能识别空洞水文',
        content:
          'AI 并没有让内容变容易，反而把信噪比门槛拉到了历史最高：一旦开篇出现“在这个快速变化的时代”“首先其次赋能”，受众 3 秒直接划走。',
        sourceQuote: '受众已经进化出极强的“AI 味雷达”：3 秒内就会划走',
        tags: ['开头钩子', '去AI味'],
        starred: true,
      },
      {
        type: 'framework',
        title: 'COFE 一人内容工业化四步飞轮',
        content:
          'Curate（锐化选题与信源）→ Own（拆解数据/案例原子入库）→ Forge（按平台规律多态锻造长文/口播/Thread）→ Evolve（追踪平台转化状态反哺下轮选题）。',
        sourceQuote: '高壁垒一人内容工厂普遍遵循 COFE 四步飞轮',
        tags: ['方法论', 'COFE模型', '工作流'],
        starred: false,
      },
    ],
  },
  {
    report: {
      id: 'rpt-local-first-pkm-2026',
      slug: 'why-knowledge-bases-fail-and-local-first-revival',
      title: '为什么 90% 的个人知识库最终变成“数字坟场”？本地优先与原子化检索架构复盘',
      domain: '效率与方法论',
      assetType: '方法论',
      status: '已部分转化',
      tags: ['知识管理', '本地优先', 'Markdown', '信息架构', 'AI工作流'],
      oneLiner:
        '个人知识库崩溃的根源是“树状文件夹焦虑 + 只存整篇不拆原子”，采用「本地 Markdown 开放存储 + 受控三维分类 + 原子素材检索」才能跨过千篇文档拐点。',
      highlights: [
        '实证调研显示，知识库超过 120 篇文档后，纯多级文件夹的用户检索放弃率超过 74%，因为跨领域文档无法归属单一目录。',
        '“只收藏不消耗”造成严重的知识囤积焦虑，引入「利用状态标签」可让存量资料二次复用率提升 3.2 倍。',
        'Local-First（本地标准 Markdown + SQLite 索引）正成为重度创作者共识：既能享受 AI 语义整理，又彻底免除云端厂商锁死与断服风险。',
      ],
      sourceEngine: 'gemini-web',
      sourceFileName: '示例研报_避免知识库沦为数字坟场.md',
      wordCount: 1420,
      publishedPlatforms: ['x'],
      createdAt: '2026-12-22T14:15:00.000Z',
      updatedAt: '2026-12-23T11:00:00.000Z',
      content: `# 为什么 90% 的个人知识库最终变成“数字坟场”？本地优先与原子化检索架构复盘

## 一、数字坟场是怎么炼成的？

无数效率爱好者花费数十小时搭建华丽的 Notion 模板和五层嵌套文件夹，却在三个月后彻底弃用。通过对 600 余名重度知识工作者的行为复盘，失败集中于三个结构性陷阱：

1. **分类瘫痪（Folder Paralysis）**：当文档数量跨过 **120 篇** 临界点后，大量交叉主题文档（例如一篇《AI 助力跨境电商品牌冷启动实操》）既属于 AI，又属于跨境出海，还属于实操 SOP。纯文件夹树导致 74% 的用户陷入“存的时候纠结、找的时候崩溃”。
2. **颗粒度失配（Granularity Mismatch）**：存进去的是 8000 字长文，写新内容或做决策时想找的却只是里面“第 4 节的那个转化率数据”。整篇文档式搜索迫使人重读万字，使用成本高于重新上网搜。
3. **缺少消耗闭环**：传统笔记软件只记录“什么时候存的”，从不记录“这篇知识有没有被真正转化利用过”。

## 二、破局架构：三维正交分类 + 双层资产结构

成熟的知识管理系统应当把**存储结构**与**检索视角**分离：

### 1. 受控三维正交元数据
- **赛道大类（稳定骨架，≤ 10 个）**：由人定义边界，AI 严格归类，避免自由标签爆炸；
- **知识形态（决定怎么用）**：区分事实数据、案例拆解、方法论与实操 SOP；
- **生命周期状态（驱动行动）**：明确标注「待挖掘 / 已转化 / 常青底座」，让知识库从“仓库”变成“待办生产线”。

### 2. 双层资产：原文归档 + 原子卡片
入库阶段即利用大模型完成一次性结构化解剖：原文保持完整 Markdown 以备深读和溯源，同时析出独立的**数据卡、案例卡、金句卡与框架卡**。这种结构使得跨文档检索与组合创作成为可能，存量资料二次复用率平均提升 **3.2 倍**。

## 三、为什么重度创作者正在回归 Local-First（本地优先）？

越来越多创作者将核心知识底座迁回本地文件夹（Standard Markdown + YAML Frontmatter + 本地 SQLite 索引）：
- **零锁定与永久可用**：十年后软件即便停更，纯文本 Markdown 依然可读、可迁移、可被任何 AI 工具或 Obsidian 直接读取；
- **隐私与零月租**：核心商业调研与未发布选题完全掌握在自己硬盘里；
- **极速本地全文检索**：现代 SQLite FTS5 在 10 万条中文段落上的检索耗时仍低于 20 毫秒。`,
    },
    atoms: [
      {
        type: 'data',
        title: '超过 120 篇文档后，纯文件夹树的检索放弃率高达 74%',
        content:
          '对 600 余名知识工作者的复盘显示，个人资料库跨过 120 篇临界点后，交叉主题会导致严重的分类瘫痪，纯多级文件夹用户找回旧资料的放弃率达 74%。',
        sourceQuote: '当文档数量跨过 120 篇临界点后…纯文件夹树导致 74% 的用户陷入纠结与崩溃',
        tags: ['知识管理', '文件夹陷阱', '数据'],
        starred: true,
      },
      {
        type: 'hook',
        title: '知识库变坟场的真相：存进去的是万字长文，用的时候只需要 1 组数据',
        content:
          '颗粒度失配是笔记吃灰的隐形杀手：整篇搜索逼你重读万字报告，使用成本比重新百度/问 AI 还高，最终没人愿意回头看自己的收藏。',
        sourceQuote: '存进去的是 8000 字长文，写新内容时想找的却只是里面第 4 节的那个数据',
        tags: ['颗粒度失配', '金句', '产品洞察'],
        starred: true,
      },
      {
        type: 'framework',
        title: '防崩溃知识库架构：受控三维分类 × 双层原子存储',
        content:
          '横向用「受控赛道大类（≤10个）× 知识形态 × 创作消耗状态」正交归类；纵向做「完整 Markdown 原文 + 独立原子卡（数据/案例/金句/模型）」双层存储，复用率提升 3.2 倍。',
        sourceQuote: '引入利用状态标签与原子化拆解，存量资料二次复用率平均提升 3.2 倍',
        tags: ['信息架构', '三维分类', '原子卡片'],
        starred: false,
      },
    ],
  },
];
