import path from 'node:path';
import type { AgentPathOverrides } from '../config/index.js';
import type { DiscoveredAgentPaths } from '../types/index.js';

function resolveOverride(baseDir: string, override?: string): string | undefined {
  if (!override) return undefined;
  return path.isAbsolute(override) ? override : path.resolve(baseDir, override);
}

export function resolveCodexProjectPaths(
  projectRoot: string,
  overrides?: AgentPathOverrides,
): DiscoveredAgentPaths {
  const rootDir = resolveOverride(projectRoot, overrides?.rootDir) ?? path.join(projectRoot, '.codex');
  return {
    agent: 'codex',
    scope: 'project',
    rootDir,
    rulesFile: resolveOverride(projectRoot, overrides?.rulesFile) ?? path.join(projectRoot, 'AGENTS.md'),
    skillsDir: resolveOverride(projectRoot, overrides?.skillsDir) ?? path.join(rootDir, 'skills'),
    commandsDir: resolveOverride(projectRoot, overrides?.commandsDir) ?? path.join(rootDir, 'prompts'),
    mcpFile: resolveOverride(projectRoot, overrides?.mcpFile) ?? path.join(rootDir, 'config.toml'),
  };
}

export function resolveCodexGlobalPaths(
  homeDir: string,
  overrides?: AgentPathOverrides,
): DiscoveredAgentPaths {
  const rootDir = resolveOverride(homeDir, overrides?.rootDir) ?? path.join(homeDir, '.codex');
  return {
    agent: 'codex',
    scope: 'global',
    rootDir,
    rulesFile: resolveOverride(homeDir, overrides?.rulesFile) ?? path.join(rootDir, 'AGENTS.md'),
    skillsDir: resolveOverride(homeDir, overrides?.skillsDir) ?? path.join(rootDir, 'skills'),
    commandsDir: resolveOverride(homeDir, overrides?.commandsDir) ?? path.join(rootDir, 'prompts'),
    mcpFile: resolveOverride(homeDir, overrides?.mcpFile) ?? path.join(rootDir, 'config.toml'),
  };
}
