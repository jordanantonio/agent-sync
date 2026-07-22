#!/usr/bin/env node
import { Command, InvalidArgumentError, Option } from 'commander';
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

function scopeOption(): Option {
  return new Option('--scope <scope>', 'Config scope').choices(['project', 'global', 'all']);
}

function strategyOption(): Option {
  return new Option('--strategy <strategy>', 'Conflict resolution').choices([
    'claude', 'codex', 'newest', 'fail',
  ]);
}

function parseDebounce(value: string): number {
  const ms = Number(value);
  if (!/^\d+$/.test(value) || ms > 2_147_483_647) {
    throw new InvalidArgumentError('Expected an integer between 0 and 2147483647 milliseconds.');
  }
  return ms;
}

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
    .addOption(scopeOption())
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
    .addOption(scopeOption())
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
    .addOption(new Option('--from <agent>', 'Source agent').choices(['claude', 'codex']))
    .addOption(new Option('--to <agent>', 'Target agent').choices(['claude', 'codex']))
    .addOption(new Option('--bidirectional', 'Run bidirectional 3-way sync').conflicts(['from', 'to']))
    .option('--dry-run', 'Preview changes without writing files')
    .addOption(scopeOption())
    .option('--only <categories>', 'Comma-separated categories: rules,skills,mcp,commands')
    .addOption(strategyOption())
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
    .addOption(new Option('--from <agent>', 'Source agent').choices(['claude', 'codex']))
    .addOption(new Option('--to <agent>', 'Target agent').choices(['claude', 'codex']))
    .addOption(new Option('--bidirectional', 'Run bidirectional 3-way sync').conflicts(['from', 'to']))
    .addOption(scopeOption())
    .option('--only <categories>', 'Comma-separated categories: rules,skills,mcp,commands')
    .addOption(strategyOption())
    .option('--debounce <ms>', 'Debounce delay in milliseconds', parseDebounce)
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
    .addOption(new Option('--direction <direction>', 'Default direction').choices([
      'bidirectional', 'claude-to-codex', 'codex-to-claude',
    ]))
    .addOption(scopeOption())
    .addOption(strategyOption())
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
    .addOption(scopeOption())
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
