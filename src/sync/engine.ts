import { loadConfig, type AgentSyncConfig } from '../config/index.js';
import { discoverConfigs } from '../discovery/index.js';
import { loadWorkspaceIR } from '../ir/index.js';
import type {
  ArtifactCategory,
  ConflictStrategy,
  DiscoveryResult,
  SyncDirection,
  SyncScope,
  WorkspaceIRSnapshot,
} from '../types/index.js';
import { resolveBackupDir } from './backup.js';
import { executeSyncPlan, type SyncExecutionResult } from './executor.js';
import { planSync, type SyncPlan } from './planner.js';
import { loadSyncManifest, resolveStatePath, type SyncManifest } from './state.js';

export interface RunSyncOptions {
  projectRoot?: string;
  homeDir?: string;
  configPath?: string;
  config?: AgentSyncConfig;
  scope?: SyncScope;
  direction?: SyncDirection;
  strategy?: ConflictStrategy;
  categories?: readonly ArtifactCategory[];
  dryRun?: boolean;
  noBackup?: boolean;
  prune?: boolean;
}

export interface PreparedWorkspace {
  config: AgentSyncConfig;
  discovery: DiscoveryResult;
  snapshot: WorkspaceIRSnapshot;
  manifest: SyncManifest;
  statePath: string;
  backupDir: string;
}

export function prepareWorkspace(options: RunSyncOptions = {}): PreparedWorkspace {
  const projectRoot = options.projectRoot ?? process.cwd();
  const config = options.config ?? loadConfig(projectRoot, options.configPath).config;
  const scope = options.scope ?? config.defaultScope;
  const categories = options.categories ?? config.categories;

  const discovery = discoverConfigs({
    projectRoot,
    homeDir: options.homeDir,
    scope,
    config,
  });

  const snapshot = loadWorkspaceIR(discovery, {
    categories,
    ignore: config.ignore,
  });

  const statePath = resolveStatePath(discovery.projectRoot, config.stateFile);
  const backupDir = resolveBackupDir(discovery.projectRoot, config.backup.dir);
  const manifest = loadSyncManifest(statePath);

  return {
    config,
    discovery,
    snapshot,
    manifest,
    statePath,
    backupDir,
  };
}

export interface RunSyncReport {
  prepared: PreparedWorkspace;
  plan: SyncPlan;
  execution: SyncExecutionResult;
}

export function runSync(options: RunSyncOptions = {}): RunSyncReport {
  const prepared = prepareWorkspace(options);
  const direction = options.direction ?? prepared.config.defaultDirection;
  const strategy = options.strategy ?? prepared.config.defaultStrategy;
  const categories = options.categories ?? prepared.config.categories;

  const plan = planSync(prepared.snapshot, prepared.manifest, {
    direction,
    strategy,
    categories,
    prune: options.prune ?? false,
  });

  const execution = executeSyncPlan(plan, prepared.discovery, prepared.manifest, {
    dryRun: options.dryRun ?? false,
    backupEnabled: options.noBackup ? false : prepared.config.backup.enabled,
    backupDir: prepared.backupDir,
    maxSnapshots: prepared.config.backup.maxSnapshots,
    statePath: prepared.statePath,
    ignore: prepared.config.ignore,
  });

  return {
    prepared,
    plan,
    execution,
  };
}
