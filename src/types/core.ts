export type AgentType = 'claude' | 'codex';

export type SyncScope = 'project' | 'global' | 'all';

export type ArtifactCategory = 'rules' | 'skills' | 'mcp' | 'commands';

export type SyncDirection = 'claude-to-codex' | 'codex-to-claude' | 'bidirectional';

export type ConflictStrategy = 'claude' | 'codex' | 'newest' | 'fail';

export type ItemScope = 'project' | 'global';

export interface DiscoveredAgentPaths {
  agent: AgentType;
  scope: ItemScope;
  rootDir: string;
  rulesFile: string;
  skillsDir: string;
  commandsDir: string;
  mcpFile: string;
  settingsFile?: string;
}

export interface DiscoveryResult {
  projectRoot: string;
  homeDir: string;
  scope: SyncScope;
  claude: {
    project?: DiscoveredAgentPaths;
    global?: DiscoveredAgentPaths;
  };
  codex: {
    project?: DiscoveredAgentPaths;
    global?: DiscoveredAgentPaths;
  };
}

export interface SyncItemKey {
  category: ArtifactCategory;
  scope: ItemScope;
  id: string;
}

export function serializeItemKey(key: SyncItemKey): string {
  return `${key.scope}:${key.category}:${key.id}`;
}

export function parseItemKey(raw: string): SyncItemKey {
  const firstColon = raw.indexOf(':');
  const secondColon = raw.indexOf(':', firstColon + 1);
  if (firstColon === -1 || secondColon === -1) {
    throw new Error(`Invalid sync item key: "${raw}"`);
  }
  const scope = raw.slice(0, firstColon) as ItemScope;
  const category = raw.slice(firstColon + 1, secondColon) as ArtifactCategory;
  const id = raw.slice(secondColon + 1);
  return { scope, category, id };
}

export const ALL_CATEGORIES: readonly ArtifactCategory[] = [
  'rules',
  'skills',
  'mcp',
  'commands',
] as const;
