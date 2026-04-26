import type {
  ArtifactCategory,
  ConflictStrategy,
  SyncDirection,
  SyncScope,
} from '../types/index.js';

export interface AgentPathOverrides {
  rootDir?: string;
  rulesFile?: string;
  skillsDir?: string;
  commandsDir?: string;
  mcpFile?: string;
  settingsFile?: string;
}

export interface AgentSyncConfig {
  defaultDirection: SyncDirection;
  defaultScope: SyncScope;
  defaultStrategy: ConflictStrategy;
  categories: ArtifactCategory[];
  ignore: string[];
  backup: {
    enabled: boolean;
    dir: string;
    maxSnapshots: number;
  };
  stateFile: string;
  watch: {
    debounceMs: number;
  };
  paths: {
    claude?: {
      project?: AgentPathOverrides;
      global?: AgentPathOverrides;
    };
    codex?: {
      project?: AgentPathOverrides;
      global?: AgentPathOverrides;
    };
  };
}

export type PartialAgentSyncConfig = {
  defaultDirection?: SyncDirection;
  defaultScope?: SyncScope;
  defaultStrategy?: ConflictStrategy;
  categories?: ArtifactCategory[];
  ignore?: string[];
  backup?: Partial<AgentSyncConfig['backup']>;
  stateFile?: string;
  watch?: Partial<AgentSyncConfig['watch']>;
  paths?: AgentSyncConfig['paths'];
};

export const CONFIG_FILENAME = '.agentsyncrc.json';

export const DEFAULT_CONFIG: AgentSyncConfig = {
  defaultDirection: 'bidirectional',
  defaultScope: 'all',
  defaultStrategy: 'newest',
  categories: ['rules', 'skills', 'mcp', 'commands'],
  ignore: ['.DS_Store', '*.tmp', '*.bak', 'node_modules/**'],
  backup: {
    enabled: true,
    dir: '.agent-sync-backups',
    maxSnapshots: 20,
  },
  stateFile: '.agent-sync-state.json',
  watch: {
    debounceMs: 300,
  },
  paths: {},
};

const VALID_DIRECTIONS = new Set<SyncDirection>([
  'claude-to-codex',
  'codex-to-claude',
  'bidirectional',
]);
const VALID_SCOPES = new Set<SyncScope>(['project', 'global', 'all']);
const VALID_STRATEGIES = new Set<ConflictStrategy>(['claude', 'codex', 'newest', 'fail']);
const VALID_CATEGORIES = new Set<ArtifactCategory>(['rules', 'skills', 'mcp', 'commands']);

export function validateConfig(raw: unknown): string[] {
  const errors: string[] = [];
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return ['Config root must be a JSON object'];
  }
  const obj = raw as Record<string, unknown>;

  if (obj.defaultDirection !== undefined && !VALID_DIRECTIONS.has(obj.defaultDirection as SyncDirection)) {
    errors.push(`Invalid defaultDirection: "${String(obj.defaultDirection)}"`);
  }
  if (obj.defaultScope !== undefined && !VALID_SCOPES.has(obj.defaultScope as SyncScope)) {
    errors.push(`Invalid defaultScope: "${String(obj.defaultScope)}"`);
  }
  if (obj.defaultStrategy !== undefined && !VALID_STRATEGIES.has(obj.defaultStrategy as ConflictStrategy)) {
    errors.push(`Invalid defaultStrategy: "${String(obj.defaultStrategy)}"`);
  }
  if (obj.categories !== undefined) {
    if (!Array.isArray(obj.categories)) {
      errors.push('categories must be an array');
    } else {
      for (const cat of obj.categories) {
        if (!VALID_CATEGORIES.has(cat as ArtifactCategory)) {
          errors.push(`Invalid category: "${String(cat)}"`);
        }
      }
    }
  }
  if (obj.ignore !== undefined && !Array.isArray(obj.ignore)) {
    errors.push('ignore must be an array of glob strings');
  }
  if (obj.backup !== undefined) {
    if (typeof obj.backup !== 'object' || obj.backup === null) {
      errors.push('backup must be an object');
    } else {
      const b = obj.backup as Record<string, unknown>;
      if (b.maxSnapshots !== undefined && (typeof b.maxSnapshots !== 'number' || b.maxSnapshots < 1)) {
        errors.push('backup.maxSnapshots must be a positive number');
      }
    }
  }
  if (obj.watch !== undefined) {
    if (typeof obj.watch !== 'object' || obj.watch === null) {
      errors.push('watch must be an object');
    } else {
      const w = obj.watch as Record<string, unknown>;
      if (w.debounceMs !== undefined && (typeof w.debounceMs !== 'number' || w.debounceMs < 0)) {
        errors.push('watch.debounceMs must be a non-negative number');
      }
    }
  }

  return errors;
}
