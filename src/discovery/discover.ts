import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AgentSyncConfig } from '../config/index.js';
import type { DiscoveredAgentPaths, DiscoveryResult, SyncScope } from '../types/index.js';
import { resolveClaudeGlobalPaths, resolveClaudeProjectPaths } from './claude.js';
import { resolveCodexGlobalPaths, resolveCodexProjectPaths } from './codex.js';

export interface DiscoverOptions {
  projectRoot?: string;
  homeDir?: string;
  scope?: SyncScope;
  config?: AgentSyncConfig;
}

export interface AgentPresenceSummary {
  rulesExists: boolean;
  skillsExists: boolean;
  commandsExists: boolean;
  mcpExists: boolean;
  settingsExists: boolean;
  anyExists: boolean;
}

export function inspectAgentPaths(paths: DiscoveredAgentPaths): AgentPresenceSummary {
  const rulesExists = fs.existsSync(paths.rulesFile);
  const skillsExists = fs.existsSync(paths.skillsDir);
  const commandsExists = fs.existsSync(paths.commandsDir);
  const mcpExists = fs.existsSync(paths.mcpFile);
  const settingsExists = paths.settingsFile ? fs.existsSync(paths.settingsFile) : false;
  return {
    rulesExists,
    skillsExists,
    commandsExists,
    mcpExists,
    settingsExists,
    anyExists: rulesExists || skillsExists || commandsExists || mcpExists || settingsExists,
  };
}

export function discoverConfigs(options: DiscoverOptions = {}): DiscoveryResult {
  const projectRoot = path.resolve(options.projectRoot ?? process.cwd());
  const homeDir = path.resolve(options.homeDir ?? os.homedir());
  const scope: SyncScope = options.scope ?? options.config?.defaultScope ?? 'all';
  const pathOverrides = options.config?.paths;

  const includeProject = scope === 'project' || scope === 'all';
  const includeGlobal = scope === 'global' || scope === 'all';

  return {
    projectRoot,
    homeDir,
    scope,
    claude: {
      project: includeProject
        ? resolveClaudeProjectPaths(projectRoot, pathOverrides?.claude?.project)
        : undefined,
      global: includeGlobal
        ? resolveClaudeGlobalPaths(homeDir, pathOverrides?.claude?.global)
        : undefined,
    },
    codex: {
      project: includeProject
        ? resolveCodexProjectPaths(projectRoot, pathOverrides?.codex?.project)
        : undefined,
      global: includeGlobal
        ? resolveCodexGlobalPaths(homeDir, pathOverrides?.codex?.global)
        : undefined,
    },
  };
}
