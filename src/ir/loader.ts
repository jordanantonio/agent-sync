import type {
  AgentIRSnapshot,
  AgentType,
  ArtifactCategory,
  DiscoveredAgentPaths,
  DiscoveryResult,
  WorkspaceIRSnapshot,
} from '../types/index.js';
import { ALL_CATEGORIES } from '../types/index.js';
import { readCommandsDirectory } from './commands.js';
import { readMcpServers } from './mcp.js';
import { readRulesIR } from './rules.js';
import { readSkillsDirectory } from './skills.js';

export interface LoadIROptions {
  categories?: readonly ArtifactCategory[];
  ignore?: readonly string[];
}

function createEmptySnapshot(agent: AgentType): AgentIRSnapshot {
  return {
    agent,
    rules: new Map(),
    skills: new Map(),
    mcp: new Map(),
    commands: new Map(),
  };
}

function scopedKey(scope: 'project' | 'global', id: string): string {
  return `${scope}:${id}`;
}

function loadAgentPathsIntoSnapshot(
  paths: DiscoveredAgentPaths,
  snapshot: AgentIRSnapshot,
  categories: Set<ArtifactCategory>,
  ignore: readonly string[],
): void {
  const { agent, scope } = paths;

  if (categories.has('rules')) {
    const rules = readRulesIR(paths.rulesFile, agent, scope);
    if (rules) {
      snapshot.rules.set(scopedKey(scope, rules.id), rules);
    }
  }

  if (categories.has('skills')) {
    const skills = readSkillsDirectory(paths.skillsDir, agent, scope, ignore);
    for (const [id, skill] of skills) {
      snapshot.skills.set(scopedKey(scope, id), skill);
    }
  }

  if (categories.has('mcp')) {
    const servers = readMcpServers(paths.mcpFile, agent, scope);
    for (const [id, server] of servers) {
      snapshot.mcp.set(scopedKey(scope, id), server);
    }
  }

  if (categories.has('commands')) {
    const commands = readCommandsDirectory(paths.commandsDir, agent, scope, ignore);
    for (const [id, cmd] of commands) {
      snapshot.commands.set(scopedKey(scope, id), cmd);
    }
  }
}

export function loadWorkspaceIR(
  discovery: DiscoveryResult,
  options: LoadIROptions = {},
): WorkspaceIRSnapshot {
  const categories = new Set<ArtifactCategory>(options.categories ?? ALL_CATEGORIES);
  const ignore = options.ignore ?? [];

  const claude = createEmptySnapshot('claude');
  const codex = createEmptySnapshot('codex');

  if (discovery.claude.project) {
    loadAgentPathsIntoSnapshot(discovery.claude.project, claude, categories, ignore);
  }
  if (discovery.claude.global) {
    loadAgentPathsIntoSnapshot(discovery.claude.global, claude, categories, ignore);
  }
  if (discovery.codex.project) {
    loadAgentPathsIntoSnapshot(discovery.codex.project, codex, categories, ignore);
  }
  if (discovery.codex.global) {
    loadAgentPathsIntoSnapshot(discovery.codex.global, codex, categories, ignore);
  }

  return { claude, codex };
}
