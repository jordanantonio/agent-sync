import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { listBackupSnapshots, runSync } from '../../src/sync/index.js';

describe('one-way sync integration', () => {
  let tmpDir: string;
  let projectDir: string;
  let homeDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-sync-oneway-'));
    projectDir = path.join(tmpDir, 'project');
    homeDir = path.join(tmpDir, 'home');
    fs.mkdirSync(path.join(projectDir, '.claude', 'skills', 'audit'), { recursive: true });
    fs.mkdirSync(path.join(projectDir, '.claude', 'commands'), { recursive: true });
    fs.mkdirSync(homeDir, { recursive: true });

    fs.writeFileSync(
      path.join(projectDir, 'CLAUDE.md'),
      '# Shared Rules\nAlways write tests.\n\n<!-- agent-sync:claude-only -->\nClaude tip.\n<!-- /agent-sync:claude-only -->\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(projectDir, '.claude', 'skills', 'audit', 'SKILL.md'),
      '---\nname: audit\ndescription: Security audit\nallowed-tools: Read, Grep\n---\n\nInspect auth flows.\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(projectDir, '.claude', 'commands', 'review.md'),
      '---\ndescription: Code review\n---\n\nReview $ARGUMENTS carefully.\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(projectDir, '.mcp.json'),
      JSON.stringify({
        mcpServers: {
          postgres: {
            command: 'npx',
            args: ['-y', '@modelcontextprotocol/server-postgres'],
            env: { DATABASE_URL: '${DATABASE_URL}' },
          },
        },
      }),
      'utf8',
    );
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('syncs Claude project config to Codex across all 4 categories and creates backup', () => {
    const report = runSync({
      projectRoot: projectDir,
      homeDir,
      scope: 'project',
      direction: 'claude-to-codex',
    });

    expect(report.execution.conflicts).toHaveLength(0);
    expect(report.execution.applied).toHaveLength(4);
    expect(report.execution.backup).not.toBeNull();
    expect(listBackupSnapshots(report.prepared.backupDir)).toHaveLength(1);

    const agentsMd = fs.readFileSync(path.join(projectDir, 'AGENTS.md'), 'utf8');
    expect(agentsMd).toContain('# Shared Rules');
    expect(agentsMd).not.toContain('Claude tip.');

    const codexSkill = fs.readFileSync(
      path.join(projectDir, '.codex', 'skills', 'audit', 'SKILL.md'),
      'utf8',
    );
    expect(codexSkill).toContain('name: audit');
    expect(codexSkill).toContain('Inspect auth flows.');

    const codexPrompt = fs.readFileSync(
      path.join(projectDir, '.codex', 'prompts', 'review.md'),
      'utf8',
    );
    expect(codexPrompt).toContain('Review $ARGUMENTS carefully.');

    const codexToml = fs.readFileSync(path.join(projectDir, '.codex', 'config.toml'), 'utf8');
    expect(codexToml).toContain('[mcp_servers.postgres]');
    expect(codexToml).toContain('DATABASE_URL');

    // Second run should be completely in sync
    const second = runSync({
      projectRoot: projectDir,
      homeDir,
      scope: 'project',
      direction: 'claude-to-codex',
    });
    expect(second.execution.applied).toHaveLength(0);
  });

  it('syncs Codex to Claude and respects --only category filtering', () => {
    fs.mkdirSync(path.join(projectDir, '.codex'), { recursive: true });
    fs.writeFileSync(
      path.join(projectDir, '.codex', 'config.toml'),
      '[mcp_servers.redis]\ncommand = "mcp-redis"\n',
      'utf8',
    );

    const report = runSync({
      projectRoot: projectDir,
      homeDir,
      scope: 'project',
      direction: 'codex-to-claude',
      categories: ['mcp'],
    });

    expect(report.execution.applied.map((i) => i.id)).toEqual(['redis']);
    const mcpJson = JSON.parse(fs.readFileSync(path.join(projectDir, '.mcp.json'), 'utf8'));
    expect(mcpJson.mcpServers.redis.command).toBe('mcp-redis');
    expect(mcpJson.mcpServers.postgres.command).toBe('npx');
  });
});
