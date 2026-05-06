import { describe, expect, it } from 'vitest';
import { resolveConflict } from '../../src/sync/resolver.js';

describe('resolveConflict', () => {
  const baseCtx = {
    key: 'project:rules:rules',
    claudeExists: true,
    codexExists: true,
    claudeMtimeMs: 1000,
    codexMtimeMs: 2000,
  };

  it('fails unresolved on strategy=fail', () => {
    const res = resolveConflict(baseCtx, 'fail');
    expect(res.resolved).toBe(false);
  });

  it('picks claude on strategy=claude and codex on strategy=codex', () => {
    expect(resolveConflict(baseCtx, 'claude')).toMatchObject({ resolved: true, winner: 'claude' });
    expect(resolveConflict(baseCtx, 'codex')).toMatchObject({ resolved: true, winner: 'codex' });
  });

  it('picks the newer timestamp on strategy=newest', () => {
    expect(resolveConflict(baseCtx, 'newest')).toMatchObject({ resolved: true, winner: 'codex' });
    expect(
      resolveConflict({ ...baseCtx, claudeMtimeMs: 5000, codexMtimeMs: 2000 }, 'newest'),
    ).toMatchObject({ resolved: true, winner: 'claude' });
  });

  it('breaks equal timestamp ties deterministically in favor of claude', () => {
    expect(
      resolveConflict({ ...baseCtx, claudeMtimeMs: 3000, codexMtimeMs: 3000 }, 'newest'),
    ).toMatchObject({ resolved: true, winner: 'claude' });
  });
});
