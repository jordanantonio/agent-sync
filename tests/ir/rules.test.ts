import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  hashRulesIR,
  parseRuleBlocks,
  readRulesIR,
  serializeRulesForTarget,
  writeRulesIR,
} from '../../src/ir/rules.js';

describe('rules IR', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-sync-rules-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('parses shared and agent-only HTML comment blocks', () => {
    const content = [
      '# Project Guidelines',
      'Use TypeScript strict mode.',
      '',
      '<!-- agent-sync:claude-only -->',
      'Use /compact when context grows.',
      '<!-- /agent-sync:claude-only -->',
      '',
      'Always run vitest before committing.',
    ].join('\n');

    const blocks = parseRuleBlocks(content);
    expect(blocks.map((b) => b.type)).toEqual(['shared', 'claude-only', 'shared']);
    expect(blocks[1].content).toContain('/compact');
  });

  it('strips claude-only blocks when serializing for codex and preserves codex-only blocks', () => {
    const claudeFile = path.join(tmpDir, 'CLAUDE.md');
    const codexFile = path.join(tmpDir, 'AGENTS.md');

    fs.writeFileSync(
      claudeFile,
      [
        '# Core Rules',
        'Prefer pure functions.',
        '',
        '<!-- agent-sync:claude-only -->',
        'Claude specific hint.',
        '<!-- /agent-sync:claude-only -->',
      ].join('\n'),
      'utf8',
    );

    fs.writeFileSync(
      codexFile,
      [
        '# Old Rules',
        '',
        '<!-- agent-sync:codex-only -->',
        'Codex sandbox hint.',
        '<!-- /agent-sync:codex-only -->',
      ].join('\n'),
      'utf8',
    );

    const claudeIR = readRulesIR(claudeFile, 'claude', 'project')!;
    const out = writeRulesIR(codexFile, claudeIR, 'codex');

    expect(out).toContain('# Core Rules');
    expect(out).toContain('Prefer pure functions.');
    expect(out).not.toContain('Claude specific hint.');
    expect(out).toContain('<!-- agent-sync:codex-only -->');
    expect(out).toContain('Codex sandbox hint.');

    const codexIR = readRulesIR(codexFile, 'codex', 'project')!;
    expect(hashRulesIR(claudeIR)).toBe(hashRulesIR(codexIR));
  });

  it('supports shorthand <!-- agent-sync:end --> closing marker', () => {
    const raw = [
      'Shared line',
      '<!-- agent-sync:codex-only -->',
      'Only codex',
      '<!-- agent-sync:end -->',
      'More shared',
    ].join('\n');
    const blocks = parseRuleBlocks(raw);
    expect(blocks).toHaveLength(3);
    expect(blocks[1].type).toBe('codex-only');

    const ir = {
      id: 'rules',
      scope: 'project' as const,
      sourceAgent: 'codex' as const,
      sourcePath: '/tmp/AGENTS.md',
      sharedContent: 'Shared line\nMore shared',
      blocks,
      rawContent: raw,
      mtimeMs: 0,
    };
    const forClaude = serializeRulesForTarget(ir, 'claude');
    expect(forClaude).toBe('Shared line\nMore shared\n');
  });

  it('normalizes CRLF line endings so hashes match LF files', () => {
    const lfFile = path.join(tmpDir, 'CLAUDE.md');
    const crlfFile = path.join(tmpDir, 'AGENTS.md');
    fs.writeFileSync(lfFile, '# Rules\nLine 1\nLine 2\n', 'utf8');
    fs.writeFileSync(crlfFile, '# Rules\r\nLine 1\r\nLine 2\r\n', 'utf8');

    const lfIR = readRulesIR(lfFile, 'claude', 'project')!;
    const crlfIR = readRulesIR(crlfFile, 'codex', 'project')!;
    expect(hashRulesIR(lfIR)).toBe(hashRulesIR(crlfIR));
  });
});
