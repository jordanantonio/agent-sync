import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  fromCanonicalPlaceholders,
  hashCommandIR,
  readCommandsDirectory,
  toCanonicalPlaceholders,
  writeCommandIR,
} from '../../src/ir/commands.js';

describe('commands / prompts IR', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-sync-cmds-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('normalizes and restores argument placeholders across Claude and Codex', () => {
    const canonical = toCanonicalPlaceholders('Fix issue $1 with notes: $ARGUMENTS', 'claude');
    expect(canonical).toBe('Fix issue {{ARG_1}} with notes: {{ARGUMENTS}}');
    expect(fromCanonicalPlaceholders(canonical, 'codex')).toBe(
      'Fix issue $1 with notes: $ARGUMENTS',
    );
    expect(toCanonicalPlaceholders('Handle {{args}} now', 'codex')).toBe(
      'Handle {{ARGUMENTS}} now',
    );
  });

  it('round-trips nested commands between .claude/commands and .codex/prompts', () => {
    const claudeCmds = path.join(tmpDir, 'claude-commands');
    const codexPrompts = path.join(tmpDir, 'codex-prompts');
    fs.mkdirSync(path.join(claudeCmds, 'git'), { recursive: true });

    fs.writeFileSync(
      path.join(claudeCmds, 'git', 'pr.md'),
      [
        '---',
        'description: Create a pull request',
        'argument-hint: "[title]"',
        'allowed-tools: Bash, Read',
        '---',
        '',
        'Create a PR with title $1 and details: $ARGUMENTS',
      ].join('\n'),
      'utf8',
    );

    const claudeMap = readCommandsDirectory(claudeCmds, 'claude', 'project');
    expect(claudeMap.has('git/pr')).toBe(true);
    const cmd = claudeMap.get('git/pr')!;

    writeCommandIR(codexPrompts, cmd, 'codex');
    const codexMap = readCommandsDirectory(codexPrompts, 'codex', 'project');
    expect(codexMap.has('git/pr')).toBe(true);
    expect(hashCommandIR(codexMap.get('git/pr')!)).toBe(hashCommandIR(cmd));
  });
});
