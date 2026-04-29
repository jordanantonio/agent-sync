import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  hashSkillIR,
  readSkillIR,
  readSkillsDirectory,
  writeSkillIR,
} from '../../src/ir/skills.js';

describe('skills IR', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-sync-skills-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('reads SKILL.md and supporting nested assets while ignoring configured patterns', () => {
    const skillDir = path.join(tmpDir, 'claude-skills', 'code-review');
    fs.mkdirSync(path.join(skillDir, 'scripts'), { recursive: true });
    fs.writeFileSync(
      path.join(skillDir, 'SKILL.md'),
      [
        '---',
        'name: code-review',
        'description: Review PR diffs thoroughly',
        'allowed-tools: Read, Grep, Bash',
        'user-invocable: true',
        '---',
        '',
        '# Code Review',
        'Check correctness and test coverage.',
      ].join('\n'),
      'utf8',
    );
    fs.writeFileSync(path.join(skillDir, 'scripts', 'lint.sh'), '#!/bin/sh\necho ok\n', 'utf8');
    fs.writeFileSync(path.join(skillDir, '.DS_Store'), 'junk', 'utf8');

    const skill = readSkillIR(skillDir, 'claude', 'project', ['.DS_Store'])!;
    expect(skill.frontmatter.name).toBe('code-review');
    expect(skill.frontmatter.allowedTools).toEqual(['Read', 'Grep', 'Bash']);
    expect(skill.frontmatter.userInvocable).toBe(true);
    expect(skill.assets.map((a) => a.relativePath)).toEqual(['scripts/lint.sh']);
  });

  it('round-trips skills between Claude and Codex with identical canonical hash', () => {
    const claudeDir = path.join(tmpDir, 'claude-skills', 'deploy-check');
    const codexDir = path.join(tmpDir, 'codex-skills', 'deploy-check');
    fs.mkdirSync(path.join(claudeDir, 'templates'), { recursive: true });

    fs.writeFileSync(
      path.join(claudeDir, 'SKILL.md'),
      [
        '---',
        'name: deploy-check',
        'description: Verify deployment readiness',
        'allowed-tools: Read, Bash',
        '---',
        '',
        'Run smoke checks before deploy.',
      ].join('\n'),
      'utf8',
    );
    fs.writeFileSync(path.join(claudeDir, 'templates', 'checklist.md'), '- [ ] Tests pass\n', 'utf8');

    const claudeSkill = readSkillIR(claudeDir, 'claude', 'project')!;
    writeSkillIR(codexDir, claudeSkill, 'codex');

    const codexSkill = readSkillIR(codexDir, 'codex', 'project')!;
    expect(hashSkillIR(codexSkill)).toBe(hashSkillIR(claudeSkill));
    expect(codexSkill.assets).toHaveLength(1);
    expect(fs.readFileSync(path.join(codexDir, 'SKILL.md'), 'utf8')).toContain('allowed-tools:');
  });

  it('cleans up stale assets removed from source skill', () => {
    const srcDir = path.join(tmpDir, 'src-skills', 'docs');
    const dstDir = path.join(tmpDir, 'dst-skills', 'docs');
    fs.mkdirSync(srcDir, { recursive: true });
    fs.mkdirSync(path.join(dstDir, 'old'), { recursive: true });

    fs.writeFileSync(
      path.join(srcDir, 'SKILL.md'),
      '---\nname: docs\ndescription: Docs helper\n---\n\nWrite docs.\n',
      'utf8',
    );
    fs.writeFileSync(path.join(dstDir, 'old', 'obsolete.txt'), 'remove me', 'utf8');

    const skills = readSkillsDirectory(path.join(tmpDir, 'src-skills'), 'claude', 'project');
    writeSkillIR(dstDir, skills.get('docs')!, 'codex');

    expect(fs.existsSync(path.join(dstDir, 'old', 'obsolete.txt'))).toBe(false);
    expect(fs.existsSync(path.join(dstDir, 'old'))).toBe(false);
  });
});
