import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { discoverConfigs } from '../../src/discovery/index.js';
import { loadWorkspaceIR } from '../../src/ir/index.js';

describe('loadWorkspaceIR', () => {
  let tmpDir: string;
  let projectDir: string;
  let homeDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-sync-ir-'));
    projectDir = path.join(tmpDir, 'project');
    homeDir = path.join(tmpDir, 'home');
    fs.mkdirSync(path.join(projectDir, '.claude', 'skills', 'refactor'), { recursive: true });
    fs.mkdirSync(path.join(projectDir, '.claude', 'commands'), { recursive: true });
    fs.mkdirSync(path.join(homeDir, '.codex', 'prompts'), { recursive: true });

    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), '# Project Rules\nBe concise.\n', 'utf8');
    fs.writeFileSync(
      path.join(projectDir, '.claude', 'skills', 'refactor', 'SKILL.md'),
      '---\nname: refactor\ndescription: Refactor code\n---\n\nKeep changes focused.\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(projectDir, '.claude', 'commands', 'test.md'),
      '---\ndescription: Run tests\n---\n\nRun tests for $ARGUMENTS\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(projectDir, '.mcp.json'),
      JSON.stringify({ mcpServers: { docs: { command: 'mcp-docs' } } }),
      'utf8',
    );
    fs.writeFileSync(
      path.join(homeDir, '.codex', 'config.toml'),
      '[mcp_servers.search]\ncommand = "mcp-search"\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(homeDir, '.codex', 'prompts', 'explain.md'),
      'Explain $ARGUMENTS clearly.\n',
      'utf8',
    );
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('loads all 4 categories across project and global scopes', () => {
    const discovery = discoverConfigs({ projectRoot: projectDir, homeDir, scope: 'all' });
    const snapshot = loadWorkspaceIR(discovery);

    expect(snapshot.claude.rules.has('project:rules')).toBe(true);
    expect(snapshot.claude.skills.has('project:refactor')).toBe(true);
    expect(snapshot.claude.commands.has('project:test')).toBe(true);
    expect(snapshot.claude.mcp.has('project:docs')).toBe(true);

    expect(snapshot.codex.mcp.has('global:search')).toBe(true);
    expect(snapshot.codex.commands.has('global:explain')).toBe(true);
  });

  it('filters loaded artifacts by categories', () => {
    const discovery = discoverConfigs({ projectRoot: projectDir, homeDir, scope: 'all' });
    const snapshot = loadWorkspaceIR(discovery, { categories: ['mcp'] });

    expect(snapshot.claude.mcp.size).toBe(1);
    expect(snapshot.codex.mcp.size).toBe(1);
    expect(snapshot.claude.rules.size).toBe(0);
    expect(snapshot.claude.skills.size).toBe(0);
    expect(snapshot.claude.commands.size).toBe(0);
  });
});
