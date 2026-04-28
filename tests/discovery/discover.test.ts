import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mergeConfig } from '../../src/config/index.js';
import { discoverConfigs, inspectAgentPaths } from '../../src/discovery/index.js';

describe('discoverConfigs', () => {
  let tmpDir: string;
  let projectDir: string;
  let homeDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-sync-disc-'));
    projectDir = path.join(tmpDir, 'project');
    homeDir = path.join(tmpDir, 'home');
    fs.mkdirSync(projectDir, { recursive: true });
    fs.mkdirSync(homeDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('resolves project and global paths for both Claude Code and Codex', () => {
    const result = discoverConfigs({ projectRoot: projectDir, homeDir, scope: 'all' });

    expect(result.claude.project?.rulesFile).toBe(path.join(projectDir, 'CLAUDE.md'));
    expect(result.claude.project?.mcpFile).toBe(path.join(projectDir, '.mcp.json'));
    expect(result.claude.project?.skillsDir).toBe(path.join(projectDir, '.claude', 'skills'));
    expect(result.claude.project?.commandsDir).toBe(path.join(projectDir, '.claude', 'commands'));

    expect(result.claude.global?.mcpFile).toBe(path.join(homeDir, '.claude.json'));
    expect(result.claude.global?.rulesFile).toBe(path.join(homeDir, '.claude', 'CLAUDE.md'));

    expect(result.codex.project?.rulesFile).toBe(path.join(projectDir, 'AGENTS.md'));
    expect(result.codex.project?.mcpFile).toBe(path.join(projectDir, '.codex', 'config.toml'));
    expect(result.codex.project?.commandsDir).toBe(path.join(projectDir, '.codex', 'prompts'));

    expect(result.codex.global?.mcpFile).toBe(path.join(homeDir, '.codex', 'config.toml'));
    expect(result.codex.global?.skillsDir).toBe(path.join(homeDir, '.codex', 'skills'));
  });

  it('respects --scope project and --scope global filtering', () => {
    const projectOnly = discoverConfigs({ projectRoot: projectDir, homeDir, scope: 'project' });
    expect(projectOnly.claude.project).toBeDefined();
    expect(projectOnly.claude.global).toBeUndefined();
    expect(projectOnly.codex.project).toBeDefined();
    expect(projectOnly.codex.global).toBeUndefined();

    const globalOnly = discoverConfigs({ projectRoot: projectDir, homeDir, scope: 'global' });
    expect(globalOnly.claude.project).toBeUndefined();
    expect(globalOnly.claude.global).toBeDefined();
    expect(globalOnly.codex.project).toBeUndefined();
    expect(globalOnly.codex.global).toBeDefined();
  });

  it('applies custom path overrides from config', () => {
    const config = mergeConfig({
      paths: {
        claude: {
          project: {
            rulesFile: 'docs/CUSTOM_CLAUDE.md',
            skillsDir: 'custom-skills',
          },
        },
        codex: {
          global: {
            mcpFile: path.join(tmpDir, 'custom-codex.toml'),
          },
        },
      },
    });

    const result = discoverConfigs({ projectRoot: projectDir, homeDir, scope: 'all', config });
    expect(result.claude.project?.rulesFile).toBe(path.join(projectDir, 'docs/CUSTOM_CLAUDE.md'));
    expect(result.claude.project?.skillsDir).toBe(path.join(projectDir, 'custom-skills'));
    expect(result.codex.global?.mcpFile).toBe(path.join(tmpDir, 'custom-codex.toml'));
  });

  it('inspects presence of discovered config files', () => {
    fs.writeFileSync(path.join(projectDir, 'CLAUDE.md'), '# Rules\n', 'utf8');
    const result = discoverConfigs({ projectRoot: projectDir, homeDir, scope: 'project' });
    const claudeSummary = inspectAgentPaths(result.claude.project!);
    const codexSummary = inspectAgentPaths(result.codex.project!);

    expect(claudeSummary.rulesExists).toBe(true);
    expect(claudeSummary.mcpExists).toBe(false);
    expect(claudeSummary.anyExists).toBe(true);
    expect(codexSummary.anyExists).toBe(false);
  });
});
