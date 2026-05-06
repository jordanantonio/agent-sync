import { describe, expect, it } from 'vitest';
import { classifyThreeWay } from '../../src/sync/classifier.js';

describe('classifyThreeWay', () => {
  it('returns in-sync when both sides match with or without base', () => {
    expect(classifyThreeWay({ baseHash: null, claudeHash: 'a', codexHash: 'a' })).toBe('in-sync');
    expect(classifyThreeWay({ baseHash: 'a', claudeHash: 'a', codexHash: 'a' })).toBe('in-sync');
    expect(classifyThreeWay({ baseHash: 'a', claudeHash: 'b', codexHash: 'b' })).toBe('in-sync');
    expect(classifyThreeWay({ baseHash: null, claudeHash: null, codexHash: null })).toBe('in-sync');
  });

  it('detects single-side additions when no base exists', () => {
    expect(classifyThreeWay({ baseHash: null, claudeHash: 'a', codexHash: null })).toBe('claude-added');
    expect(classifyThreeWay({ baseHash: null, claudeHash: null, codexHash: 'b' })).toBe('codex-added');
  });

  it('detects conflict when both sides exist differently with no base', () => {
    expect(classifyThreeWay({ baseHash: null, claudeHash: 'a', codexHash: 'b' })).toBe('conflict');
  });

  it('detects single-side modifications and deletions relative to base', () => {
    expect(classifyThreeWay({ baseHash: 'a', claudeHash: 'b', codexHash: 'a' })).toBe('claude-modified');
    expect(classifyThreeWay({ baseHash: 'a', claudeHash: 'a', codexHash: 'c' })).toBe('codex-modified');
    expect(classifyThreeWay({ baseHash: 'a', claudeHash: null, codexHash: 'a' })).toBe('claude-deleted');
    expect(classifyThreeWay({ baseHash: 'a', claudeHash: 'a', codexHash: null })).toBe('codex-deleted');
    expect(classifyThreeWay({ baseHash: 'a', claudeHash: null, codexHash: null })).toBe('both-deleted');
  });

  it('detects conflict when both sides diverge differently from base', () => {
    expect(classifyThreeWay({ baseHash: 'a', claudeHash: 'b', codexHash: 'c' })).toBe('conflict');
    expect(classifyThreeWay({ baseHash: 'a', claudeHash: null, codexHash: 'c' })).toBe('conflict');
  });
});
