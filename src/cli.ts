#!/usr/bin/env node
import { Command } from 'commander';
import pc from 'picocolors';
import {
  runDiffCommand,
  runDoctorCommand,
  runInitCommand,
  runRollbackCommand,
  runStatusCommand,
  runSyncCommand,
  runWatchCommand,
} from './commands/index.js';
import type { AgentType, ConflictStrategy, SyncDirection, SyncScope } from './types/index.js';

export function createProgram(): Command {
  const program = new Command();

  program
    .name('agent-sync')
    .description('Sync skills, rules, MCP servers, and configurations between Claude Code and Codex')
    .version('1.1.0')
    .option('--cwd <dir>', 'Working directory (defaults to current directory)');

  program
    .command('status')
    .description('Show detected Claude Code & Codex configs, drift status, and out-of-sync items')
    .option('--scope <scope>', 'Config scope: project | global | all')
    .option('--only <categories>', 'Comma-separated categories: rules,skills,mcp,commands')
    .option('--json', 'Output machine-readable JSON')
    .action((opts) => {
      const parent = program.opts();
      const code = runStatusCommand({
        scope: opts.scope as SyncScope | undefined,
        only: opts.only as string | undefined,
        json: Boolean(opts.json),
        cwd: parent.cwd as string | undefined,
      });
      process.exitCode = code;
    });

  program
    .command('diff')
    .description('Show detailed colorized diffs across rules, skills, MCP servers, and commands')
    .option('--scope <scope>', 'Config scope: project | global | all')
    .option('--only <categories>', 'Comma-separated categories: rules,skills,mcp,commands')
    .option('--json', 'Output machine-readable JSON')
    .option('--no-color', 'Disable ANSI colors')
    .action((opts) => {
      const parent = program.opts();
      const code = runDiffCommand({
        scope: opts.scope as SyncScope | undefined,
        only: opts.only as string | undefined,
        json: Boolean(opts.json),
        noColor: opts.color === false,
        cwd: parent.cwd as string | undefined,
      });
      process.exitCode = code;
    });

  program
    .command('sync')
    .description('Synchronize rules, skills, MCP servers, and commands between Claude Code and Codex')
    .option('--from <agent>', 'Source agent: claude | codex')
    .option('--to <agent>', 'Target agent: claude | codex')
    .option('--bidirectional', 'Run bidirectional 3-way sync')
    .option('--dry-run', 'Preview changes without writing files')
    .option('--scope <scope>', 'Config scope: project | global | all')
    .option('--only <categories>', 'Comma-separated categories: rules,skills,mcp,commands')
    .option('--strategy <strategy>', 'Conflict resolution: claude | codex | newest | fail')
    .option('--no-backup', 'Skip automatic timestamped backup before writing')
    .option('--prune', 'Propagate deletions to the target agent')
    .action((opts) => {
      const parent = program.opts();
      const code = runSyncCommand({
        from: opts.from as AgentType | undefined,
        to: opts.to as AgentType | undefined,
        bidirectional: Boolean(opts.bidirectional),
        dryRun: Boolean(opts.dryRun),
        scope: opts.scope as SyncScope | undefined,
        only: opts.only as string | undefined,
        strategy: opts.strategy as ConflictStrategy | undefined,
        backup: opts.backup as boolean | undefined,
        prune: Boolean(opts.prune),
        cwd: parent.cwd as string | undefined,
      });
      process.exitCode = code;
    });

  program
    .command('watch')
    .description('Watch Claude Code and Codex config files and auto-sync on change')
    .option('--from <agent>', 'Source agent: claude | codex')
    .option('--to <agent>', 'Target agent: claude | codex')
    .option('--bidirectional', 'Run bidirectional 3-way sync')
    .option('--scope <scope>', 'Config scope: project | global | all')
    .option('--only <categories>', 'Comma-separated categories: rules,skills,mcp,commands')
    .option('--strategy <strategy>', 'Conflict resolution: claude | codex | newest | fail')
    .option('--debounce <ms>', 'Debounce delay in milliseconds', (v) => Number(v))
    .option('--no-backup', 'Skip automatic backup on each watch sync')
    .option('--prune', 'Propagate deletions to the target agent')
    .action(async (opts) => {
      const parent = program.opts();
      const code = await runWatchCommand({
        from: opts.from as AgentType | undefined,
        to: opts.to as AgentType | undefined,
        bidirectional: Boolean(opts.bidirectional),
        scope: opts.scope as SyncScope | undefined,
        only: opts.only as string | undefined,
        strategy: opts.strategy as ConflictStrategy | undefined,
        debounce: opts.debounce as number | undefined,
        backup: opts.backup as boolean | undefined,
        prune: Boolean(opts.prune),
        cwd: parent.cwd as string | undefined,
      });
      process.exitCode = code;
    });

  program
    .command('init')
    .description('Generate .agentsyncrc.json with default sync direction and ignore patterns')
    .option('--direction <direction>', 'Default direction: bidirectional | claude-to-codex | codex-to-claude')
    .option('--scope <scope>', 'Default scope: project | global | all')
    .option('--strategy <strategy>', 'Default conflict strategy: newest | claude | codex | fail')
    .option('--force', 'Overwrite existing .agentsyncrc.json')
    .action((opts) => {
      const parent = program.opts();
      const code = runInitCommand({
        direction: opts.direction as SyncDirection | undefined,
        scope: opts.scope as SyncScope | undefined,
        strategy: opts.strategy as ConflictStrategy | undefined,
        force: Boolean(opts.force),
        cwd: parent.cwd as string | undefined,
      });
      process.exitCode = code;
    });

  program
    .command('doctor')
    .description('Validate YAML frontmatter, TOML/JSON syntax, symlinks, and MCP env vars')
    .option('--scope <scope>', 'Config scope: project | global | all')
    .option('--json', 'Output machine-readable JSON')
    .action((opts) => {
      const parent = program.opts();
      const code = runDoctorCommand({
        scope: opts.scope as SyncScope | undefined,
        json: Boolean(opts.json),
        cwd: parent.cwd as string | undefined,
      });
      process.exitCode = code;
    });

  program
    .command('rollback [snapshotId]')
    .description('List and restore automatic timestamped backup snapshots')
    .option('--list', 'List available backup snapshots')
    .action((snapshotId: string | undefined, opts) => {
      const parent = program.opts();
      const code = runRollbackCommand({
        list: Boolean(opts.list),
        snapshotId,
        cwd: parent.cwd as string | undefined,
      });
      process.exitCode = code;
    });

  return program;
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  (process.argv[1].endsWith('cli.js') || process.argv[1].endsWith('agent-sync'));

if (isDirectExecution) {
  const program = createProgram();
  program.parseAsync(process.argv).catch((err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(pc.red(`Error: ${msg}`));
    process.exitCode = 1;
  });
}
