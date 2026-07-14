import pc from 'picocolors';
import {
  colorizeUnifiedDiff,
  generateUnifiedDiff,
  runSync,
} from '../sync/index.js';
import type {
  AgentType,
  ConflictStrategy,
  SyncDirection,
  SyncScope,
} from '../types/index.js';
import {
  formatActionBadge,
  formatTable,
  parseOnlyCategories,
} from '../utils/index.js';

export interface SyncCommandOptions {
  from?: AgentType;
  to?: AgentType;
  bidirectional?: boolean;
  dryRun?: boolean;
  scope?: SyncScope;
  only?: string;
  strategy?: ConflictStrategy;
  backup?: boolean;
  prune?: boolean;
  cwd?: string;
  homeDir?: string;
}

export function resolveDirection(options: SyncCommandOptions): SyncDirection | undefined {
  if (options.bidirectional) {
    return 'bidirectional';
  }
  if (options.from && options.to) {
    if (options.from === options.to) {
      throw new Error(`--from and --to cannot both be "${options.from}"`);
    }
    return options.from === 'claude' ? 'claude-to-codex' : 'codex-to-claude';
  }
  if (options.from && !options.to) {
    return options.from === 'claude' ? 'claude-to-codex' : 'codex-to-claude';
  }
  if (!options.from && options.to) {
    return options.to === 'codex' ? 'claude-to-codex' : 'codex-to-claude';
  }
  return undefined;
}

export function runSyncCommand(options: SyncCommandOptions = {}): number {
  const categories = parseOnlyCategories(options.only);
  const direction = resolveDirection(options);

  const report = runSync({
    projectRoot: options.cwd,
    homeDir: options.homeDir,
    scope: options.scope,
    direction,
    strategy: options.strategy,
    categories,
    dryRun: options.dryRun,
    noBackup: options.backup === false,
    prune: options.prune,
  });

  const { plan, execution } = report;

  if (execution.conflicts.length > 0) {
    console.error(pc.red(pc.bold(`\nSync aborted: ${execution.conflicts.length} conflict(s) detected:\n`)));
    const rows = execution.conflicts.map((c) => [c.scope, c.category, c.id, c.reason]);
    console.error(formatTable(['Scope', 'Category', 'Item', 'Reason'], rows));
    console.error(
      pc.dim('\nRe-run with --strategy claude | codex | newest to resolve conflicts automatically.'),
    );
    return 1;
  }

  if (execution.applied.length === 0) {
    console.log(pc.green('Everything is already in sync. No changes needed.'));
    return 0;
  }

  const header = execution.dryRun
    ? pc.yellow(pc.bold(`Dry run (${plan.direction}) — no files written:`))
    : pc.green(pc.bold(`Sync complete (${plan.direction}):`));

  console.log(header);
  console.log('');

  const rows = execution.applied.map((item) => [
    item.scope,
    item.category,
    item.id,
    formatActionBadge(item.action),
    pc.dim(item.reason),
  ]);
  console.log(formatTable(['Scope', 'Category', 'Item', 'Action', 'Details'], rows));

  if (execution.dryRun) {
    console.log('');
    for (const item of execution.applied) {
      const oldContent =
        item.action === 'write-codex' || item.action === 'delete-codex'
          ? item.codexPreview
          : item.claudePreview;
      const newContent =
        item.action === 'write-codex'
          ? item.claudePreview
          : item.action === 'write-claude'
            ? item.codexPreview
            : '';
      const patch = generateUnifiedDiff({
        key: item.key,
        label: item.id,
        oldLabel: `before/${item.id}`,
        newLabel: `after/${item.id}`,
        oldContent,
        newContent,
      });
      console.log(colorizeUnifiedDiff(patch));
    }
  } else if (execution.backup) {
    console.log(
      pc.dim(`\nBackup snapshot saved: ${execution.backup.id} (restore with \`agent-sync rollback\`)`),
    );
  }

  return 0;
}
