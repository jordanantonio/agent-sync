import {
  formatMcpServerForDiff,
  hashCommandIR,
  hashMcpServerIR,
  hashRulesIR,
  hashSkillIR,
  serializeCommandForTarget,
  serializeRulesForTarget,
  serializeSkillMarkdown,
} from '../ir/index.js';
import type {
  AgentType,
  ArtifactCategory,
  CommandIR,
  ConflictStrategy,
  ItemScope,
  McpServerIR,
  RulesIR,
  SkillIR,
  SyncDirection,
  WorkspaceIRSnapshot,
} from '../types/index.js';
import { ALL_CATEGORIES, serializeItemKey } from '../types/index.js';
import { classifyThreeWay, type ThreeWayStatus } from './classifier.js';
import { resolveConflict } from './resolver.js';
import type { SyncManifest } from './state.js';

export type PlannedAction =
  | 'noop'
  | 'write-codex'
  | 'write-claude'
  | 'delete-codex'
  | 'delete-claude'
  | 'conflict';

export interface PlannedSyncItem {
  key: string;
  category: ArtifactCategory;
  scope: ItemScope;
  id: string;
  status: ThreeWayStatus;
  action: PlannedAction;
  reason: string;
  claudeHash: string | null;
  codexHash: string | null;
  baseHash: string | null;
  claudePreview: string;
  codexPreview: string;
  claudeItem?: RulesIR | SkillIR | McpServerIR | CommandIR;
  codexItem?: RulesIR | SkillIR | McpServerIR | CommandIR;
}

export interface SyncPlan {
  direction: SyncDirection;
  strategy: ConflictStrategy;
  items: PlannedSyncItem[];
  hasChanges: boolean;
  hasConflicts: boolean;
}

export interface PlanOptions {
  direction: SyncDirection;
  strategy: ConflictStrategy;
  categories?: readonly ArtifactCategory[];
  prune?: boolean;
}

interface NormalizedEntry {
  key: string;
  category: ArtifactCategory;
  scope: ItemScope;
  id: string;
  claudeHash: string | null;
  codexHash: string | null;
  claudeMtimeMs: number;
  codexMtimeMs: number;
  claudePreview: string;
  codexPreview: string;
  claudeItem?: RulesIR | SkillIR | McpServerIR | CommandIR;
  codexItem?: RulesIR | SkillIR | McpServerIR | CommandIR;
}

function splitScopedKey(scopedKey: string): { scope: ItemScope; id: string } {
  const idx = scopedKey.indexOf(':');
  return {
    scope: scopedKey.slice(0, idx) as ItemScope,
    id: scopedKey.slice(idx + 1),
  };
}

function collectNormalizedEntries(
  snapshot: WorkspaceIRSnapshot,
  categories: Set<ArtifactCategory>,
): NormalizedEntry[] {
  const entries: NormalizedEntry[] = [];

  if (categories.has('rules')) {
    const keys = new Set([...snapshot.claude.rules.keys(), ...snapshot.codex.rules.keys()]);
    for (const sk of [...keys].sort()) {
      const { scope, id } = splitScopedKey(sk);
      const claude = snapshot.claude.rules.get(sk);
      const codex = snapshot.codex.rules.get(sk);
      entries.push({
        key: serializeItemKey({ scope, category: 'rules', id }),
        category: 'rules',
        scope,
        id,
        claudeHash: claude ? hashRulesIR(claude) : null,
        codexHash: codex ? hashRulesIR(codex) : null,
        claudeMtimeMs: claude?.mtimeMs ?? 0,
        codexMtimeMs: codex?.mtimeMs ?? 0,
        claudePreview: claude ? serializeRulesForTarget(claude, 'claude') : '',
        codexPreview: codex ? serializeRulesForTarget(codex, 'codex') : '',
        claudeItem: claude,
        codexItem: codex,
      });
    }
  }

  if (categories.has('skills')) {
    const keys = new Set([...snapshot.claude.skills.keys(), ...snapshot.codex.skills.keys()]);
    for (const sk of [...keys].sort()) {
      const { scope, id } = splitScopedKey(sk);
      const claude = snapshot.claude.skills.get(sk);
      const codex = snapshot.codex.skills.get(sk);
      entries.push({
        key: serializeItemKey({ scope, category: 'skills', id }),
        category: 'skills',
        scope,
        id,
        claudeHash: claude ? hashSkillIR(claude) : null,
        codexHash: codex ? hashSkillIR(codex) : null,
        claudeMtimeMs: claude?.mtimeMs ?? 0,
        codexMtimeMs: codex?.mtimeMs ?? 0,
        claudePreview: claude ? serializeSkillMarkdown(claude, 'claude') : '',
        codexPreview: codex ? serializeSkillMarkdown(codex, 'codex') : '',
        claudeItem: claude,
        codexItem: codex,
      });
    }
  }

  if (categories.has('mcp')) {
    const keys = new Set([...snapshot.claude.mcp.keys(), ...snapshot.codex.mcp.keys()]);
    for (const sk of [...keys].sort()) {
      const { scope, id } = splitScopedKey(sk);
      const claude = snapshot.claude.mcp.get(sk);
      const codex = snapshot.codex.mcp.get(sk);
      entries.push({
        key: serializeItemKey({ scope, category: 'mcp', id }),
        category: 'mcp',
        scope,
        id,
        claudeHash: claude ? hashMcpServerIR(claude) : null,
        codexHash: codex ? hashMcpServerIR(codex) : null,
        claudeMtimeMs: claude?.mtimeMs ?? 0,
        codexMtimeMs: codex?.mtimeMs ?? 0,
        claudePreview: claude ? formatMcpServerForDiff(claude) : '',
        codexPreview: codex ? formatMcpServerForDiff(codex) : '',
        claudeItem: claude,
        codexItem: codex,
      });
    }
  }

  if (categories.has('commands')) {
    const keys = new Set([...snapshot.claude.commands.keys(), ...snapshot.codex.commands.keys()]);
    for (const sk of [...keys].sort()) {
      const { scope, id } = splitScopedKey(sk);
      const claude = snapshot.claude.commands.get(sk);
      const codex = snapshot.codex.commands.get(sk);
      entries.push({
        key: serializeItemKey({ scope, category: 'commands', id }),
        category: 'commands',
        scope,
        id,
        claudeHash: claude ? hashCommandIR(claude) : null,
        codexHash: codex ? hashCommandIR(codex) : null,
        claudeMtimeMs: claude?.mtimeMs ?? 0,
        codexMtimeMs: codex?.mtimeMs ?? 0,
        claudePreview: claude ? serializeCommandForTarget(claude, 'claude') : '',
        codexPreview: codex ? serializeCommandForTarget(codex, 'codex') : '',
        claudeItem: claude,
        codexItem: codex,
      });
    }
  }

  return entries;
}

function decideOneWay(
  entry: NormalizedEntry,
  source: AgentType,
  prune: boolean,
): { action: PlannedAction; reason: string } {
  const srcHash = source === 'claude' ? entry.claudeHash : entry.codexHash;
  const dstHash = source === 'claude' ? entry.codexHash : entry.claudeHash;

  if (srcHash === dstHash) {
    return { action: 'noop', reason: 'Already in sync' };
  }
  if (srcHash !== null) {
    return {
      action: source === 'claude' ? 'write-codex' : 'write-claude',
      reason: dstHash === null ? `Create on ${source === 'claude' ? 'codex' : 'claude'}` : `Update from ${source}`,
    };
  }
  if (prune && dstHash !== null) {
    return {
      action: source === 'claude' ? 'delete-codex' : 'delete-claude',
      reason: `Prune item absent from ${source}`,
    };
  }
  return { action: 'noop', reason: `Only exists on ${source === 'claude' ? 'codex' : 'claude'} (prune disabled)` };
}

function decideBidirectional(
  entry: NormalizedEntry,
  status: ThreeWayStatus,
  strategy: ConflictStrategy,
  prune: boolean,
): { action: PlannedAction; reason: string } {
  switch (status) {
    case 'in-sync':
    case 'both-deleted':
      return { action: 'noop', reason: 'In sync' };
    case 'claude-added':
    case 'claude-modified':
      return { action: 'write-codex', reason: `Sync ${status} -> codex` };
    case 'codex-added':
    case 'codex-modified':
      return { action: 'write-claude', reason: `Sync ${status} -> claude` };
    case 'claude-deleted':
      return prune
        ? { action: 'delete-codex', reason: 'Propagate deletion from claude -> codex' }
        : { action: 'write-claude', reason: 'Restore deleted item from codex (prune disabled)' };
    case 'codex-deleted':
      return prune
        ? { action: 'delete-claude', reason: 'Propagate deletion from codex -> claude' }
        : { action: 'write-codex', reason: 'Restore deleted item from claude (prune disabled)' };
    case 'conflict': {
      const resolution = resolveConflict(
        {
          key: entry.key,
          claudeExists: entry.claudeHash !== null,
          codexExists: entry.codexHash !== null,
          claudeMtimeMs: entry.claudeMtimeMs,
          codexMtimeMs: entry.codexMtimeMs,
        },
        strategy,
      );
      if (!resolution.resolved) {
        return { action: 'conflict', reason: resolution.reason };
      }
      const winnerHash = resolution.winner === 'claude' ? entry.claudeHash : entry.codexHash;
      if (winnerHash === null && !prune) {
        return { action: 'conflict', reason: 'Resolving this conflict would delete an edited item without --prune' };
      }
      if (resolution.winner === 'claude') {
        return entry.claudeHash !== null
          ? { action: 'write-codex', reason: resolution.reason }
          : { action: 'delete-codex', reason: resolution.reason };
      }
      return entry.codexHash !== null
        ? { action: 'write-claude', reason: resolution.reason }
        : { action: 'delete-claude', reason: resolution.reason };
    }
  }
}

export function planSync(
  snapshot: WorkspaceIRSnapshot,
  manifest: SyncManifest,
  options: PlanOptions,
): SyncPlan {
  const categories = new Set<ArtifactCategory>(options.categories ?? ALL_CATEGORIES);
  const prune = options.prune ?? false;
  const normalized = collectNormalizedEntries(snapshot, categories);

  const items: PlannedSyncItem[] = normalized.map((entry) => {
    const baseHash = manifest.entries[entry.key]?.lastSyncedHash ?? null;
    const status = classifyThreeWay({
      baseHash,
      claudeHash: entry.claudeHash,
      codexHash: entry.codexHash,
    });

    const decision =
      options.direction === 'claude-to-codex'
        ? decideOneWay(entry, 'claude', prune)
        : options.direction === 'codex-to-claude'
          ? decideOneWay(entry, 'codex', prune)
          : decideBidirectional(entry, status, options.strategy, prune);

    return {
      key: entry.key,
      category: entry.category,
      scope: entry.scope,
      id: entry.id,
      status,
      action: decision.action,
      reason: decision.reason,
      claudeHash: entry.claudeHash,
      codexHash: entry.codexHash,
      baseHash,
      claudePreview: entry.claudePreview,
      codexPreview: entry.codexPreview,
      claudeItem: entry.claudeItem,
      codexItem: entry.codexItem,
    };
  });

  const hasChanges = items.some((i) => i.action !== 'noop' && i.action !== 'conflict');
  const hasConflicts = items.some((i) => i.action === 'conflict');

  return {
    direction: options.direction,
    strategy: options.strategy,
    items,
    hasChanges,
    hasConflicts,
  };
}
