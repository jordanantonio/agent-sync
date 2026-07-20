import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runDoctor } from '../../src/doctor/index.js';

describe('doctor diagnostics', () => {
  let tmpDir: string;
  let projectDir: string;
  let homeDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-sync-doctor-'));
    projectDir = path.join(tmpDir, 'project');
    homeDir = path.join(tmpDir, 'home');
    fs.mkdirSync(projectDir, { recursive: true });
    fs.mkdirSync(homeDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('passes cleanly on a valid project workspace', () => {
    fs.mkdirSync(path.join(projectDir, '.claude', 'skills', 'clean'), { recursive: true });
    fs.writeFileSync(
      path.join(projectDir, '.claude', 'skills', 'clean', 'SKILL.md'),
      '---\nname: clean\ndescription: Clean skill\n---\n\nBody.\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(projectDir, '.mcp.json'),
      JSON.stringify({
        mcpServers: {
          gh: { command: 'mcp-gh', env: { GH_TOKEN: '${GH_TOKEN}' } },
        },
      }),
      'utf8',
    );

    const report = runDoctor({
      projectRoot: projectDir,
      homeDir,
      scope: 'project',
      env: { GH_TOKEN: 'secret-value' },
    });

    expect(report.ok).toBe(true);
    expect(report.errorCount).toBe(0);
    expect(report.warningCount).toBe(0);
  });

  it('detects TOML syntax errors, invalid frontmatter, broken symlinks, and missing MCP env vars', () => {
    fs.mkdirSync(path.join(projectDir, '.codex'), { recursive: true });
    fs.mkdirSync(path.join(projectDir, '.claude', 'skills', 'broken-skill'), { recursive: true });

    fs.writeFileSync(path.join(projectDir, '.codex', 'config.toml'), '[invalid toml ===\n', 'utf8');
    fs.writeFileSync(
      path.join(projectDir, '.claude', 'skills', 'broken-skill', 'SKILL.md'),
      '---\nname: [unclosed\n---\n\nBody\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(projectDir, '.mcp.json'),
      JSON.stringify({
        mcpServers: {
          stripe: { command: 'mcp-stripe', env: { STRIPE_KEY: '${STRIPE_KEY}' } },
        },
      }),
      'utf8',
    );
    fs.symlinkSync(
      path.join(projectDir, 'does-not-exist'),
      path.join(projectDir, '.claude', 'dangling-link'),
    );

    const report = runDoctor({
      projectRoot: projectDir,
      homeDir,
      scope: 'project',
      env: {},
    });

    expect(report.ok).toBe(false);
    const codes = report.issues.map((i) => i.code);
    expect(codes).toContain('TOML_SYNTAX');
    expect(codes).toContain('YAML_FRONTMATTER_SYNTAX');
    expect(codes).toContain('BROKEN_SYMLINK');
    expect(codes).toContain('MCP_MISSING_ENV');
  });

  it('reports informational notice when Claude settings.json contains hooks', () => {
    fs.mkdirSync(path.join(projectDir, '.claude'), { recursive: true });
    fs.writeFileSync(
      path.join(projectDir, '.claude', 'settings.json'),
      JSON.stringify({
        permissions: { allow: ['Bash(npm test:*)'] },
        hooks: { PreToolUse: [] },
      }),
      'utf8',
    );

    const report = runDoctor({
      projectRoot: projectDir,
      homeDir,
      scope: 'project',
    });

    expect(report.ok).toBe(true);
    expect(report.issues.some((i) => i.code === 'CLAUDE_SETTINGS_HOOKS')).toBe(true);
  });
});
