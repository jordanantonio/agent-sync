import fs from 'node:fs';
import path from 'node:path';
import {
  CONFIG_FILENAME,
  DEFAULT_CONFIG,
  validateConfig,
  type AgentSyncConfig,
  type PartialAgentSyncConfig,
} from './schema.js';

export interface LoadedConfig {
  config: AgentSyncConfig;
  configPath: string | null;
}

export function findConfigFile(startDir: string): string | null {
  let current = path.resolve(startDir);
  while (true) {
    const candidate = path.join(current, CONFIG_FILENAME);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}

export function mergeConfig(partial: PartialAgentSyncConfig): AgentSyncConfig {
  return {
    defaultDirection: partial.defaultDirection ?? DEFAULT_CONFIG.defaultDirection,
    defaultScope: partial.defaultScope ?? DEFAULT_CONFIG.defaultScope,
    defaultStrategy: partial.defaultStrategy ?? DEFAULT_CONFIG.defaultStrategy,
    categories: partial.categories ? [...partial.categories] : [...DEFAULT_CONFIG.categories],
    ignore: partial.ignore ? [...partial.ignore] : [...DEFAULT_CONFIG.ignore],
    backup: {
      enabled: partial.backup?.enabled ?? DEFAULT_CONFIG.backup.enabled,
      dir: partial.backup?.dir ?? DEFAULT_CONFIG.backup.dir,
      maxSnapshots: partial.backup?.maxSnapshots ?? DEFAULT_CONFIG.backup.maxSnapshots,
    },
    stateFile: partial.stateFile ?? DEFAULT_CONFIG.stateFile,
    watch: {
      debounceMs: partial.watch?.debounceMs ?? DEFAULT_CONFIG.watch.debounceMs,
    },
    paths: {
      claude: partial.paths?.claude
        ? {
            project: partial.paths.claude.project ? { ...partial.paths.claude.project } : undefined,
            global: partial.paths.claude.global ? { ...partial.paths.claude.global } : undefined,
          }
        : undefined,
      codex: partial.paths?.codex
        ? {
            project: partial.paths.codex.project ? { ...partial.paths.codex.project } : undefined,
            global: partial.paths.codex.global ? { ...partial.paths.codex.global } : undefined,
          }
        : undefined,
    },
  };
}

export function loadConfig(cwd: string = process.cwd(), explicitPath?: string): LoadedConfig {
  const configPath = explicitPath ? path.resolve(cwd, explicitPath) : findConfigFile(cwd);

  if (!configPath || !fs.existsSync(configPath)) {
    return {
      config: mergeConfig({}),
      configPath: null,
    };
  }

  let parsed: unknown;
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    parsed = JSON.parse(raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to parse ${configPath}: ${msg}`);
  }

  const errors = validateConfig(parsed);
  if (errors.length > 0) {
    throw new Error(`Invalid configuration in ${configPath}:\n  - ${errors.join('\n  - ')}`);
  }

  return {
    config: mergeConfig(parsed as PartialAgentSyncConfig),
    configPath,
  };
}
