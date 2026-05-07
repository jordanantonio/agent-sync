import { describe, expect, it } from 'vitest';
import {
  colorizeUnifiedDiff,
  countDiffLines,
  generateUnifiedDiff,
} from '../../src/sync/diff.js';

describe('diff generator', () => {
  it('generates unified patch and counts additions and deletions', () => {
    const patch = generateUnifiedDiff({
      key: 'project:rules:rules',
      label: 'rules',
      oldLabel: 'CLAUDE.md',
      newLabel: 'AGENTS.md',
      oldContent: 'line 1\nline 2\nline 3\n',
      newContent: 'line 1\nline 2 updated\nline 3\nline 4\n',
    });

    expect(patch).toContain('--- CLAUDE.md');
    expect(patch).toContain('+++ AGENTS.md');
    expect(patch).toContain('-line 2');
    expect(patch).toContain('+line 2 updated');
    expect(patch).toContain('+line 4');

    const stats = countDiffLines(patch);
    expect(stats.additions).toBe(2);
    expect(stats.deletions).toBe(1);
  });

  it('supports uncolored passthrough mode', () => {
    const patch = generateUnifiedDiff({
      key: 'k',
      label: 'l',
      oldLabel: 'a',
      newLabel: 'b',
      oldContent: 'a\n',
      newContent: 'b\n',
    });
    expect(colorizeUnifiedDiff(patch, false)).toBe(patch);
  });
});
