import type { AgentType, ItemScope } from './core.js';

export interface RuleBlock {
  type: 'shared' | 'claude-only' | 'codex-only';
  content: string;
}

export interface RulesIR {
  id: string;
  scope: ItemScope;
  sourceAgent: AgentType;
  sourcePath: string;
  /** Canonical shared markdown content with agent-only blocks stripped */
  sharedContent: string;
  /** Full parsed block sequence preserving order */
  blocks: RuleBlock[];
  /** Raw file contents as read from disk */
  rawContent: string;
  mtimeMs: number;
}

export interface SkillFrontmatter {
  name: string;
  description: string;
  version?: string;
  license?: string;
  allowedTools?: string[];
  model?: string;
  userInvocable?: boolean;
  disableModelInvocation?: boolean;
  extra: Record<string, unknown>;
}

export interface SkillAsset {
  /** Path relative to the skill directory (posix separators) */
  relativePath: string;
  content: Buffer;
  hash: string;
}

export interface SkillIR {
  id: string;
  scope: ItemScope;
  sourceAgent: AgentType;
  sourceDir: string;
  frontmatter: SkillFrontmatter;
  body: string;
  assets: SkillAsset[];
  mtimeMs: number;
}

export type McpTransport = 'stdio' | 'http' | 'sse';

export interface McpServerIR {
  id: string;
  scope: ItemScope;
  sourceAgent: AgentType;
  sourcePath: string;
  name: string;
  transport: McpTransport;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  cwd?: string;
  url?: string;
  headers?: Record<string, string>;
  enabled?: boolean;
  timeoutMs?: number;
  mtimeMs: number;
}

export interface CommandIR {
  id: string;
  scope: ItemScope;
  sourceAgent: AgentType;
  sourcePath: string;
  name: string;
  description?: string;
  argumentHint?: string;
  allowedTools?: string[];
  frontmatterExtra: Record<string, unknown>;
  /** Body with canonical placeholder syntax: {{ARGUMENTS}}, {{ARG_1}}..{{ARG_9}} */
  canonicalBody: string;
  rawContent: string;
  mtimeMs: number;
}

export interface AgentIRSnapshot {
  agent: AgentType;
  rules: Map<string, RulesIR>;
  skills: Map<string, SkillIR>;
  mcp: Map<string, McpServerIR>;
  commands: Map<string, CommandIR>;
}

export interface WorkspaceIRSnapshot {
  claude: AgentIRSnapshot;
  codex: AgentIRSnapshot;
}
