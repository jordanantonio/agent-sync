import fs from 'node:fs';
import path from 'node:path';
import {
  readMcpServers,
  writeCommandIR,
  writeMcpServers,
  writeRulesIR,
  writeSkillIR,
} from '../ir/index.js';
import type {
  AgentType,
  CommandIR,
  DiscoveredAgentPaths,
  DiscoveryResult,
  ItemScope,
  McpServerIR,
  RulesIR,
  SkillIR,
} from '../types/index.js';
import { removeEmptyDirs } from '../utils/index.js';
import {
  createBackupSnapshot,
  pruneBackupSnapshots,
  type BackupSnapshotMetadata,
} from './backup.js';
import type { PlannedSyncItem, SyncPlan } from './planner.js';
import { saveSyncManifest, type SyncManifest } from './state.js';

export interface ExecuteSyncOptions {
  dryRun?: boolean;
  backupEnabled?: boolean;
  backupDir?: string;
  maxSnapshots?: number;
  statePath?: string;
  ignore?: readonly string[];
}

export interface SyncExecutionResult {
  applied: PlannedSyncItem[];
  skipped: PlannedSyncItem[];
  conflicts: PlannedSyncItem[];
  backup: BackupSnapshotMetadata | null;
  dryRun: boolean;
}

function getAgentPaths(
  discovery: DiscoveryResult,
  agent: AgentType,
  scope: ItemScope,
): DiscoveredAgentPaths {
  const paths = discovery[agent][scope];
  if (!paths) {
    throw new Error(`No discovered paths for ${agent} (${scope} scope)`);
  }
  return paths;
}

function collectMutationPaths(
  plan: SyncPlan,
  discovery: DiscoveryResult,
): string[] {
  const paths = new Set<string>();
  for (const item of plan.items) {
    if (item.action === 'noop' || item.action === 'conflict') continue;
    const targetAgent: AgentType =
      item.action === 'write-codex' || item.action === 'delete-codex' ? 'codex' : 'claude';
    const targetPaths = getAgentPaths(discovery, targetAgent, item.scope);

    switch (item.category) {
      case 'rules':
        paths.add(targetPaths.rulesFile);
        break;
      case 'skills':
        paths.add(path.join(targetPaths.skillsDir, item.id));
        break;
      case 'mcp':
        paths.add(targetPaths.mcpFile);
        break;
      case 'commands':
        paths.add(path.join(targetPaths.commandsDir, ...`${item.id}.md`.split('/')));
        break;
    }
  }
  return [...paths];
}

export function executeSyncPlan(
  plan: SyncPlan,
  discovery: DiscoveryResult,
  manifest: SyncManifest,
  options: ExecuteSyncOptions = {},
): SyncExecutionResult {
  const dryRun = options.dryRun ?? false;
  const conflicts = plan.items.filter((i) => i.action === 'conflict');
  const actionable = plan.items.filter((i) => i.action !== 'noop' && i.action !== 'conflict');
  const skipped = plan.items.filter((i) => i.action === 'noop');

  if (conflicts.length > 0) {
    return {
      applied: [],
      skipped,
      conflicts,
      backup: null,
      dryRun,
    };
  }

  // Matching files can establish a new baseline even when no copy is needed.
  const baselineChanged = skipped.some(
    (item) => item.status === 'in-sync' && item.claudeHash !== item.baseHash,
  );
  if (dryRun || (actionable.length === 0 && !baselineChanged)) {
    return {
      applied: actionable,
      skipped,
      conflicts: [],
      backup: null,
      dryRun,
    };
  }

  let backup: BackupSnapshotMetadata | null = null;
  if (actionable.length > 0 && options.backupEnabled !== false && options.backupDir) {
    const mutationPaths = collectMutationPaths(plan, discovery);
    // Rollback must restore the three-way comparison base along with the target files.
    if (options.statePath) mutationPaths.push(options.statePath);
    if (mutationPaths.length > 0) {
      backup = createBackupSnapshot(options.backupDir, mutationPaths, `sync:${plan.direction}`);
      if (options.maxSnapshots && options.maxSnapshots > 0) {
        pruneBackupSnapshots(options.backupDir, options.maxSnapshots);
      }
    }
  }

  // Group MCP updates per (agent, scope) file so each MCP config file is written once atomically
  const mcpBatches = new Map<string, { agent: AgentType; scope: ItemScope; items: PlannedSyncItem[] }>();
  const ignore = options.ignore ?? [];

  for (const item of actionable) {
    const targetAgent: AgentType =
      item.action === 'write-codex' || item.action === 'delete-codex' ? 'codex' : 'claude';
    const targetPaths = getAgentPaths(discovery, targetAgent, item.scope);

    if (item.category === 'mcp') {
      const batchKey = `${targetAgent}:${item.scope}`;
      let batch = mcpBatches.get(batchKey);
      if (!batch) {
        batch = { agent: targetAgent, scope: item.scope, items: [] };
        mcpBatches.set(batchKey, batch);
      }
      batch.items.push(item);
      continue;
    }

    if (item.category === 'rules') {
      if (item.action === 'write-codex' || item.action === 'write-claude') {
        const src = (targetAgent === 'codex' ? item.claudeItem : item.codexItem) as RulesIR;
        writeRulesIR(targetPaths.rulesFile, src, targetAgent);
      } else if (fs.existsSync(targetPaths.rulesFile)) {
        fs.unlinkSync(targetPaths.rulesFile);
      }
    } else if (item.category === 'skills') {
      const skillDir = path.join(targetPaths.skillsDir, item.id);
      if (item.action === 'write-codex' || item.action === 'write-claude') {
        const src = (targetAgent === 'codex' ? item.claudeItem : item.codexItem) as SkillIR;
        writeSkillIR(skillDir, src, targetAgent, ignore);
      } else if (fs.existsSync(skillDir)) {
        fs.rmSync(skillDir, { recursive: true, force: true });
      }
    } else if (item.category === 'commands') {
      const cmdFile = path.join(targetPaths.commandsDir, ...`${item.id}.md`.split('/'));
      if (item.action === 'write-codex' || item.action === 'write-claude') {
        const src = (targetAgent === 'codex' ? item.claudeItem : item.codexItem) as CommandIR;
        writeCommandIR(targetPaths.commandsDir, src, targetAgent);
      } else if (fs.existsSync(cmdFile)) {
        fs.unlinkSync(cmdFile);
        removeEmptyDirs(path.dirname(cmdFile), targetPaths.commandsDir);
      }
    }
  }

  // Apply batched MCP changes
  for (const batch of mcpBatches.values()) {
    const targetPaths = getAgentPaths(discovery, batch.agent, batch.scope);
    const existingServers = readMcpServers(targetPaths.mcpFile, batch.agent, batch.scope);

    for (const item of batch.items) {
      if (item.action === 'write-codex' || item.action === 'write-claude') {
        const src = (batch.agent === 'codex' ? item.claudeItem : item.codexItem) as McpServerIR;
        existingServers.set(item.id, src);
      } else {
        existingServers.delete(item.id);
      }
    }

    writeMcpServers(targetPaths.mcpFile, existingServers, batch.agent);
  }

  // Update sync manifest
  const now = new Date().toISOString();
  for (const item of plan.items) {
    if (item.action === 'delete-codex' || item.action === 'delete-claude') {
      delete manifest.entries[item.key];
      continue;
    }
    const syncedHash =
      item.action === 'write-codex'
        ? item.claudeHash
        : item.action === 'write-claude'
          ? item.codexHash
          : item.claudeHash && item.claudeHash === item.codexHash
            ? item.claudeHash
            : null;

    if (syncedHash) {
      manifest.entries[item.key] = {
        key: item.key,
        category: item.category,
        scope: item.scope,
        id: item.id,
        lastSyncedHash: syncedHash,
        lastSyncedAt: now,
      };
    }
  }

  if (options.statePath) {
    saveSyncManifest(options.statePath, manifest);
  }

  return {
    applied: actionable,
    skipped,
    conflicts: [],
    backup,
    dryRun: false,
  };
}
