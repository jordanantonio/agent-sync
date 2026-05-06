import type { AgentType, ConflictStrategy } from '../types/index.js';

export interface ConflictContext {
  key: string;
  claudeExists: boolean;
  codexExists: boolean;
  claudeMtimeMs: number;
  codexMtimeMs: number;
}

export type ConflictResolution =
  | { resolved: true; winner: AgentType; reason: string }
  | { resolved: false; reason: string };

export function resolveConflict(
  ctx: ConflictContext,
  strategy: ConflictStrategy,
): ConflictResolution {
  if (strategy === 'fail') {
    return {
      resolved: false,
      reason: `Conflict on "${ctx.key}" (strategy=fail)`,
    };
  }

  if (strategy === 'claude') {
    return {
      resolved: true,
      winner: 'claude',
      reason: 'Resolved by strategy=claude',
    };
  }

  if (strategy === 'codex') {
    return {
      resolved: true,
      winner: 'codex',
      reason: 'Resolved by strategy=codex',
    };
  }

  // strategy === 'newest'
  if (ctx.claudeExists && !ctx.codexExists) {
    return { resolved: true, winner: 'claude', reason: 'Resolved by strategy=newest (only claude present)' };
  }
  if (!ctx.claudeExists && ctx.codexExists) {
    return { resolved: true, winner: 'codex', reason: 'Resolved by strategy=newest (only codex present)' };
  }
  if (ctx.claudeMtimeMs > ctx.codexMtimeMs) {
    return { resolved: true, winner: 'claude', reason: 'Resolved by strategy=newest (claude is newer)' };
  }
  if (ctx.codexMtimeMs > ctx.claudeMtimeMs) {
    return { resolved: true, winner: 'codex', reason: 'Resolved by strategy=newest (codex is newer)' };
  }

  // Tie-breaker when timestamps are identical: claude
  return {
    resolved: true,
    winner: 'claude',
    reason: 'Resolved by strategy=newest (identical mtime, defaulting to claude)',
  };
}
