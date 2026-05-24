import pc from 'picocolors';
import { inspectAgentPaths } from '../discovery/index.js';
import { planSync, prepareWorkspace } from '../sync/index.js';
import type { SyncScope } from '../types/index.js';
import { formatStatusBadge, formatTable, parseOnlyCategories } from '../utils/index.js';

export interface StatusCommandOptions {
  scope?: SyncScope;
  only?: string;
  json?: boolean;
  cwd?: string;
  homeDir?: string;
}

export function runStatusCommand(options: StatusCommandOptions = {}): number {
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

  const presence = {
    claude: {
      project: prepared.discovery.claude.project
        ? inspectAgentPaths(prepared.discovery.claude.project)
        : null,
      global: prepared.discovery.claude.global
        ? inspectAgentPaths(prepared.discovery.claude.global)
        : null,
    },
    codex: {
      project: prepared.discovery.codex.project
        ? inspectAgentPaths(prepared.discovery.codex.project)
        : null,
      global: prepared.discovery.codex.global
        ? inspectAgentPaths(prepared.discovery.codex.global)
        : null,
    },
  };

  if (options.json) {
    console.log(
      JSON.stringify(
        {
          projectRoot: prepared.discovery.projectRoot,
          scope: prepared.discovery.scope,
          presence,
          items: plan.items.map((item) => ({
            key: item.key,
            scope: item.scope,
            category: item.category,
            id: item.id,
            status: item.status,
            claudePresent: item.claudeHash !== null,
            codexPresent: item.codexHash !== null,
          })),
        },
        null,
        2,
      ),
    );
    return 0;
  }

  console.log(pc.bold(`agent-sync status`) + pc.dim(` (scope: ${prepared.discovery.scope})`));
  console.log(pc.dim(`Project: ${prepared.discovery.projectRoot}\n`));

  const configRows: string[][] = [];
  if (prepared.discovery.claude.project) {
    configRows.push([
      'Claude Code',
      'project',
      presence.claude.project?.anyExists ? pc.green('detected') : pc.dim('none'),
      prepared.discovery.claude.project.rootDir,
    ]);
  }
  if (prepared.discovery.codex.project) {
    configRows.push([
      'Codex',
      'project',
      presence.codex.project?.anyExists ? pc.green('detected') : pc.dim('none'),
      prepared.discovery.codex.project.rootDir,
    ]);
  }
  if (prepared.discovery.claude.global) {
    configRows.push([
      'Claude Code',
      'global',
      presence.claude.global?.anyExists ? pc.green('detected') : pc.dim('none'),
      prepared.discovery.claude.global.rootDir,
    ]);
  }
  if (prepared.discovery.codex.global) {
    configRows.push([
      'Codex',
      'global',
      presence.codex.global?.anyExists ? pc.green('detected') : pc.dim('none'),
      prepared.discovery.codex.global.rootDir,
    ]);
  }

  console.log(formatTable(['Agent', 'Scope', 'Config', 'Root'], configRows));
  console.log('');

  if (plan.items.length === 0) {
    console.log(pc.dim('No syncable artifacts found in the selected scope.'));
    return 0;
  }

  const itemRows = plan.items.map((item) => [
    item.scope,
    item.category,
    item.id,
    item.claudeHash ? pc.green('✓') : pc.dim('—'),
    item.codexHash ? pc.green('✓') : pc.dim('—'),
    formatStatusBadge(item.status),
  ]);

  console.log(formatTable(['Scope', 'Category', 'Item', 'Claude', 'Codex', 'Status'], itemRows));

  const drifted = plan.items.filter((i) => i.status !== 'in-sync');
  console.log('');
  if (drifted.length === 0) {
    console.log(pc.green(`All ${plan.items.length} item(s) are in sync.`));
  } else {
    console.log(
      pc.yellow(
        `${drifted.length} of ${plan.items.length} item(s) out of sync. Run \`agent-sync diff\` or \`agent-sync sync\`.`,
      ),
    );
  }

  return 0;
}
