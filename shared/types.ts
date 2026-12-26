export type AssetType =
  | '行业趋势'
  | '案例拆解'
  | '方法论'
  | '实操SOP'
  | '数据报告';

export type LifecycleStatus =
  | '待挖掘'
  | '已部分转化'
  | '已多平台发布'
  | '常青底座';

export type AtomType = 'data' | 'case' | 'hook' | 'framework';

export type PlatformKey =
  | 'wechat'
  | 'toutiao'
  | 'douyin'
  | 'youtube'
  | 'x'
  | 'sop'
  | 'mindmap'
  | 'custom';

export interface DomainCategory {
  id: string;
  name: string;
  color: string;
  description: string;
}

export interface AtomCard {
  id: string;
  reportId: string;
  reportTitle?: string;
  reportDomain?: string;
  type: AtomType;
  title: string;
  content: string;
  sourceQuote: string;
  tags: string[];
  starred: boolean;
  createdAt: string;
}

export interface ReportSummary {
  id: string;
  slug: string;
  title: string;
  domain: string;
  assetType: AssetType;
  status: LifecycleStatus;
  tags: string[];
  oneLiner: string;
  highlights: string[];
  sourceEngine: 'gemini-web' | 'fast-api' | 'gemini-deep-research' | 'manual';
  sourceFileName?: string;
  wordCount: number;
  atomCount: number;
  outputCount: number;
  publishedPlatforms: PlatformKey[];
  createdAt: string;
  updatedAt: string;
}

export interface ReportDetail extends ReportSummary {
  content: string;
  filePath: string;
  absFilePath: string;
  atoms: AtomCard[];
  outputs: DerivedOutput[];
  relatedReports: Array<{
    id: string;
    title: string;
    domain: string;
    score: number;
    sharedTags: string[];
  }>;
}

export interface DerivedOutput {
  id: string;
  reportIds: string[];
  atomIds: string[];
  pluginId: string;
  pluginName: string;
  platform: PlatformKey;
  title: string;
  content: string;
  outputType: PluginOutputType;
  params: Record<string, string>;
  filePath: string;
  createdAt: string;
}

export type PluginOutputType = 'markdown' | 'mermaid' | 'thread' | 'checklist';

export interface PluginParamDef {
  key: string;
  label: string;
  type: 'select' | 'text';
  options?: string[];
  defaultValue: string;
  placeholder?: string;
}

export interface TransformerPlugin {
  id: string;
  name: string;
  shortName: string;
  icon: string;
  platform: PlatformKey;
  description: string;
  outputType: PluginOutputType;
  builtin: boolean;
  enabled: boolean;
  params: PluginParamDef[];
  systemPrompt: string;
  userPromptTemplate: string;
  antiSlopRules: string[];
  version: string;
}

export interface InboxFileItem {
  fileName: string;
  ext: string;
  size: number;
  modifiedAt: string;
}

export interface GraphNode {
  id: string;
  title: string;
  domain: string;
  domainColor: string;
  assetType: AssetType;
  status: LifecycleStatus;
  atomCount: number;
  outputCount: number;
  tags: string[];
  filePath: string;
  absFilePath: string;
}

export interface GraphEdge {
  source: string;
  target: string;
  weight: number;
  sharedTags: string[];
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  domainStats: Array<{
    domain: string;
    color: string;
    count: number;
    unminedCount: number;
  }>;
}

export interface TopicAngle {
  title: string;
  hook: string;
  angleType: string;
  infoGapScore: number;
  viralPotential: string;
  targetPlatforms: string[];
  researchPrompt: string;
}

export interface TopicSharpenResult {
  originalTopic: string;
  relatedExisting: Array<{
    id: string;
    title: string;
    domain: string;
    oneLiner: string;
  }>;
  angles: TopicAngle[];
  recommendedBrief: string;
}

export interface DeepResearchJob {
  id: string;
  interactionId: string;
  topic: string;
  prompt: string;
  agent: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  thoughtSummary?: string;
  reportId?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LlmConfig {
  provider: 'openai-compatible' | 'minimax' | 'gemini';
  baseUrl: string;
  apiKey: string;
  model: string;
  geminiApiKey: string;
  geminiResearchAgent: 'deep-research-preview-04-2026' | 'deep-research-max-preview-04-2026';
}

export interface CreatorProfile {
  persona: string;
  targetAudience: string;
  toneStyle: string;
  bannedWords: string[];
}

export interface AppConfig {
  llm: LlmConfig;
  domains: DomainCategory[];
  creatorProfile: CreatorProfile;
}

export interface LlmTestResult {
  ok: boolean;
  latencyMs?: number;
  endpoint?: string;
  model?: string;
  reply?: string;
  warning?: string;
  error?: string;
  hints?: string[];
}

export interface VaultStats {
  totalReports: number;
  unminedReports: number;
  totalAtoms: number;
  totalOutputs: number;
  inboxCount: number;
  pluginCount: number;
  llmConfigured: boolean;
  geminiConfigured: boolean;
}
