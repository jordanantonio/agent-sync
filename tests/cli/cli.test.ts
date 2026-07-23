import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const CLI_PATH = path.resolve(process.cwd(), 'dist', 'cli.js');

function runCli(args: string[], cwd: string, homeDir: string): string {
  return execFileSync(process.execPath, [CLI_PATH, ...args], {
    cwd,
    env: { ...process.env, HOME: homeDir, NO_COLOR: '1' },
    encoding: 'utf8',
  });
}

describe('CLI end-to-end', () => {
  let tmpDir: string;
  let projectDir: string;
  let homeDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-sync-cli-'));
    projectDir = path.join(tmpDir, 'project');
    homeDir = path.join(tmpDir, 'home');
    fs.mkdirSync(projectDir, { recursive: true });
    fs.mkdirSync(homeDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('prints help text cleanly', () => {
    const out = runCli(['--help'], projectDir, homeDir);
    expect(out).toContain('agent-sync');
    expect(out).toContain('status');
    expect(out).toContain('diff');
    expect(out).toContain('sync');
    expect(out).toContain('watch');
    expect(out).toContain('doctor');
    expect(out).toContain('rollback');
  });

  it.each([
    ['init', '--direction', 'sideways'],
    ['init', '--scope', 'everywhere'],
    ['sync', '--strategy', 'latest'],
    ['sync', '--from', 'cluade'],
    ['sync', '--to', 'code'],
    ['sync', '--only', ''],
    ['sync', '--bidirectional', '--from', 'claude'],
    ['watch', '--debounce', '-1'],
    ['watch', '--debounce', 'soon'],
  ])('rejects invalid arguments before writing files (%s %s %s)', (...args) => {
    const result = spawnSync(process.execPath, [CLI_PATH, ...args], {
      cwd: projectDir,
      env: { ...process.env, HOME: homeDir, NO_COLOR: '1' },
      encoding: 'utf8',
      timeout: 3000,
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(args[1]);
    expect(fs.readdirSync(projectDir)).toEqual([]);
  });

  it('runs init, status, diff, sync, doctor, and rollback end-to-end', () => {
    // 1. init
    const initOut = runCli(['init', '--scope', 'project'], projectDir, homeDir);
    expect(initOut).toContain('.agentsyncrc.json');
    expect(fs.existsSync(path.join(projectDir, '.agentsyncrc.json'))).toBe(true);

    // Seed Claude config
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), '# Project Rules\nBe thorough.\n', 'utf8');
    fs.writeFileSync(
      path.join(projectDir, '.mcp.json'),
      JSON.stringify({ mcpServers: { sqlite: { command: 'mcp-sqlite', args: ['db.sqlite'] } } }),
      'utf8',
    );

    // 2. status --json
    const statusJson = JSON.parse(runCli(['status', '--scope', 'project', '--json'], projectDir, homeDir));
    expect(statusJson.items).toHaveLength(2);

    // 3. diff --json
    const diffJson = JSON.parse(runCli(['diff', '--scope', 'project', '--json'], projectDir, homeDir));
    expect(diffJson.driftedItems).toBe(2);

    // 4. sync --dry-run
    const dryOut = runCli(
      ['sync', '--from', 'claude', '--to', 'codex', '--scope', 'project', '--dry-run'],
      projectDir,
      homeDir,
    );
    expect(dryOut).toContain('Dry run');
    expect(fs.existsSync(path.join(projectDir, 'AGENTS.md'))).toBe(false);

    // 5. sync real
    const syncOut = runCli(
      ['sync', '--from', 'claude', '--to', 'codex', '--scope', 'project'],
      projectDir,
      homeDir,
    );
    expect(syncOut).toContain('Sync complete');
    expect(fs.readFileSync(path.join(projectDir, 'AGENTS.md'), 'utf8')).toBe(
      '# Project Rules\nBe thorough.\n',
    );
    expect(fs.readFileSync(path.join(projectDir, '.codex', 'config.toml'), 'utf8')).toContain(
      '[mcp_servers.sqlite]',
    );

    // 6. doctor
    const doctorOut = runCli(['doctor', '--scope', 'project'], projectDir, homeDir);
    expect(doctorOut).toContain('All checks passed');

    // 7. rollback --list and restore
    const listOut = runCli(['rollback', '--list'], projectDir, homeDir);
    expect(listOut).toContain('sync:claude-to-codex');

    const rollbackOut = runCli(['rollback'], projectDir, homeDir);
    expect(rollbackOut).toContain('Restored backup snapshot');
    expect(fs.existsSync(path.join(projectDir, '.agent-sync-state.json'))).toBe(false);
    expect(fs.existsSync(path.join(projectDir, 'AGENTS.md'))).toBe(false);
  });
});
