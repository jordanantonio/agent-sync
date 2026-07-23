import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { restoreBackupSnapshot, runSync } from '../../src/sync/index.js';

describe('bidirectional sync, conflicts, and dry-run', () => {
  let tmpDir: string;
  let projectDir: string;
  let homeDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-sync-bidi-'));
    projectDir = path.join(tmpDir, 'project');
    homeDir = path.join(tmpDir, 'home');
    fs.mkdirSync(projectDir, { recursive: true });
    fs.mkdirSync(homeDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('performs bidirectional sync and detects 3-way conflicts when both sides diverge', () => {
    const claudeRules = path.join(projectDir, 'CLAUDE.md');
    const codexRules = path.join(projectDir, 'AGENTS.md');
    fs.writeFileSync(claudeRules, '# Rules v1\n', 'utf8');

    // Initial sync creates AGENTS.md and saves state manifest
    const initial = runSync({
      projectRoot: projectDir,
      homeDir,
      scope: 'project',
      direction: 'bidirectional',
    });
    expect(initial.execution.applied).toHaveLength(1);
    expect(fs.readFileSync(codexRules, 'utf8')).toBe('# Rules v1\n');

    // Modify both sides differently -> 3-way conflict
    fs.writeFileSync(claudeRules, '# Rules v2 from Claude\n', 'utf8');
    fs.writeFileSync(codexRules, '# Rules v2 from Codex\n', 'utf8');

    const failRun = runSync({
      projectRoot: projectDir,
      homeDir,
      scope: 'project',
      direction: 'bidirectional',
      strategy: 'fail',
    });
    expect(failRun.execution.conflicts).toHaveLength(1);
    expect(failRun.execution.applied).toHaveLength(0);

    // Resolve with strategy=codex
    const codexWins = runSync({
      projectRoot: projectDir,
      homeDir,
      scope: 'project',
      direction: 'bidirectional',
      strategy: 'codex',
    });
    expect(codexWins.execution.conflicts).toHaveLength(0);
    expect(codexWins.execution.applied).toHaveLength(1);
    expect(fs.readFileSync(claudeRules, 'utf8')).toBe('# Rules v2 from Codex\n');
  });

  it('restores the previous comparison base when rolling back a second sync', () => {
    const options = { projectRoot: projectDir, homeDir, scope: 'project', strategy: 'fail' } as const;
    const source = path.join(projectDir, 'CLAUDE.md');
    fs.writeFileSync(source, 'First version\n');
    const initial = runSync(options);
    const previousState = fs.readFileSync(initial.prepared.statePath, 'utf8');

    fs.writeFileSync(source, 'Second version\n');
    const update = runSync(options);
    restoreBackupSnapshot(update.prepared.backupDir, update.execution.backup!.id);

    expect(fs.readFileSync(initial.prepared.statePath, 'utf8')).toBe(previousState);
    const retry = runSync({ ...options, dryRun: true });
    expect(retry.execution.applied.map((item) => item.action)).toEqual(['write-codex']);
  });

  it('does not write any files or backups during --dry-run', () => {
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), '# Dry Run Test\n', 'utf8');

    const report = runSync({
      projectRoot: projectDir,
      homeDir,
      scope: 'project',
      direction: 'claude-to-codex',
      dryRun: true,
    });

    expect(report.execution.dryRun).toBe(true);
    expect(report.execution.applied).toHaveLength(1);
    expect(report.execution.backup).toBeNull();
    expect(fs.existsSync(path.join(projectDir, 'AGENTS.md'))).toBe(false);
    expect(fs.existsSync(report.prepared.statePath)).toBe(false);
  });

  it('records matching files as the baseline for later single-sided edits', () => {
    const options = { projectRoot: projectDir, homeDir, scope: 'project', strategy: 'fail' } as const;
    const claude = path.join(projectDir, 'CLAUDE.md');
    const codex = path.join(projectDir, 'AGENTS.md');
    fs.writeFileSync(claude, 'Shared\n');
    fs.writeFileSync(codex, 'Shared\n');
    const initial = runSync(options);
    expect(initial.execution.applied).toHaveLength(0);
    expect(initial.execution.backup).toBeNull();

    fs.writeFileSync(codex, 'Updated\n');
    expect(runSync(options).execution.conflicts).toHaveLength(0);
    expect(fs.readFileSync(claude, 'utf8')).toBe('Updated\n');
  });

  it('requires prune when the selected conflict winner deleted an edited item', () => {
    const options = { projectRoot: projectDir, homeDir, scope: 'project', strategy: 'claude' } as const;
    const claude = path.join(projectDir, 'CLAUDE.md');
    const codex = path.join(projectDir, 'AGENTS.md');
    fs.writeFileSync(claude, 'Shared\n');
    runSync(options);
    fs.unlinkSync(claude);
    fs.writeFileSync(codex, 'Keep this edit\n');

    expect(runSync(options).execution.conflicts).toHaveLength(1);
    expect(fs.readFileSync(codex, 'utf8')).toBe('Keep this edit\n');
    runSync({ ...options, prune: true });
    expect(fs.existsSync(codex)).toBe(false);
  });

  it('propagates deletions when prune=true', () => {
    const claudeCmds = path.join(projectDir, '.claude', 'commands');
    fs.mkdirSync(claudeCmds, { recursive: true });
    fs.writeFileSync(path.join(claudeCmds, 'hello.md'), 'Say hi\n', 'utf8');

    runSync({
      projectRoot: projectDir,
      homeDir,
      scope: 'project',
      direction: 'bidirectional',
    });

    const codexPrompt = path.join(projectDir, '.codex', 'prompts', 'hello.md');
    expect(fs.existsSync(codexPrompt)).toBe(true);

    fs.unlinkSync(path.join(claudeCmds, 'hello.md'));

    const pruned = runSync({
      projectRoot: projectDir,
      homeDir,
      scope: 'project',
      direction: 'bidirectional',
      prune: true,
    });

    expect(pruned.execution.applied).toHaveLength(1);
    expect(pruned.execution.applied[0].action).toBe('delete-codex');
    expect(fs.existsSync(codexPrompt)).toBe(false);
  });
});
