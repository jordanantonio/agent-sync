import pc from 'picocolors';
import {
  colorizeUnifiedDiff,
  countDiffLines,
  generateUnifiedDiff,
  planSync,
  prepareWorkspace,
} from '../sync/index.js';
import type { SyncScope } from '../types/index.js';
import { formatStatusBadge, parseOnlyCategories } from '../utils/index.js';

export interface DiffCommandOptions {
  scope?: SyncScope;
  only?: string;
  json?: boolean;
  noColor?: boolean;
  cwd?: string;
  homeDir?: string;
}

export function runDiffCommand(options: DiffCommandOptions = {}): number {
  const categories = parseOnlyCategories(options.only);
  const prepared = prepareWorkspace({
    projectRoot: options.cwd,
    homeDir: options.homeDir,
    scope: options.scope,
    categories,
  });

  const plan = planSync(prepared.snapshot, prepared.manifest, {
    direction: 'bidirectional',
    strategy: prepared.config.defaultStrategy,
    categories: categories ?? prepared.config.categories,
  });

  const changed = plan.items.filter((i) => i.status !== 'in-sync');

  const diffs = changed.map((item) => {
    const patch = generateUnifiedDiff({
      key: item.key,
      label: `${item.category}/${item.id}`,
      oldLabel: `claude/${item.scope}/${item.category}/${item.id}`,
      newLabel: `codex/${item.scope}/${item.category}/${item.id}`,
      oldContent: item.claudePreview,
      newContent: item.codexPreview,
    });
    const stats = countDiffLines(patch);
    return { item, patch, stats };
  });

  if (options.json) {
    console.log(
      JSON.stringify(
        {
          totalItems: plan.items.length,
          driftedItems: changed.length,
          diffs: diffs.map((d) => ({
            key: d.item.key,
            scope: d.item.scope,
            category: d.item.category,
            id: d.item.id,
            status: d.item.status,
            additions: d.stats.additions,
            deletions: d.stats.deletions,
            patch: d.patch,
          })),
        },
        null,
        2,
      ),
    );
    return 0;
  }

  if (diffs.length === 0) {
    console.log(pc.green('No differences found between Claude Code and Codex.'));
    return 0;
  }

  for (const { item, patch, stats } of diffs) {
    console.log(
      `${pc.bold(item.key)}  ${formatStatusBadge(item.status)}  ${pc.green(`+${stats.additions}`)} ${pc.red(`-${stats.deletions}`)}`,
    );
    console.log(colorizeUnifiedDiff(patch, !options.noColor));
  }

  return 0;
}
