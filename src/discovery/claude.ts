import path from 'node:path';
import type { AgentPathOverrides } from '../config/index.js';
import type { DiscoveredAgentPaths } from '../types/index.js';

function resolveOverride(baseDir: string, override?: string): string | undefined {
  if (!override) return undefined;
  return path.isAbsolute(override) ? override : path.resolve(baseDir, override);
}

export function resolveClaudeProjectPaths(
  projectRoot: string,
  overrides?: AgentPathOverrides,
): DiscoveredAgentPaths {
  const rootDir = resolveOverride(projectRoot, overrides?.rootDir) ?? path.join(projectRoot, '.claude');
  return {
    agent: 'claude',
    scope: 'project',
    rootDir,
    rulesFile: resolveOverride(projectRoot, overrides?.rulesFile) ?? path.join(projectRoot, 'CLAUDE.md'),
    skillsDir: resolveOverride(projectRoot, overrides?.skillsDir) ?? path.join(rootDir, 'skills'),
    commandsDir: resolveOverride(projectRoot, overrides?.commandsDir) ?? path.join(rootDir, 'commands'),
    mcpFile: resolveOverride(projectRoot, overrides?.mcpFile) ?? path.join(projectRoot, '.mcp.json'),
    settingsFile: resolveOverride(projectRoot, overrides?.settingsFile) ?? path.join(rootDir, 'settings.json'),
  };
}

export function resolveClaudeGlobalPaths(
  homeDir: string,
  overrides?: AgentPathOverrides,
): DiscoveredAgentPaths {
  const rootDir = resolveOverride(homeDir, overrides?.rootDir) ?? path.join(homeDir, '.claude');
  return {
    agent: 'claude',
    scope: 'global',
    rootDir,
    rulesFile: resolveOverride(homeDir, overrides?.rulesFile) ?? path.join(rootDir, 'CLAUDE.md'),
    skillsDir: resolveOverride(homeDir, overrides?.skillsDir) ?? path.join(rootDir, 'skills'),
    commandsDir: resolveOverride(homeDir, overrides?.commandsDir) ?? path.join(rootDir, 'commands'),
    mcpFile: resolveOverride(homeDir, overrides?.mcpFile) ?? path.join(homeDir, '.claude.json'),
    settingsFile: resolveOverride(homeDir, overrides?.settingsFile) ?? path.join(rootDir, 'settings.json'),
  };
}
