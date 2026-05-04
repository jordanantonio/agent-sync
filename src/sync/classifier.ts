export type ThreeWayStatus =
  | 'in-sync'
  | 'claude-added'
  | 'codex-added'
  | 'claude-modified'
  | 'codex-modified'
  | 'claude-deleted'
  | 'codex-deleted'
  | 'both-deleted'
  | 'conflict';

export interface ThreeWayInput {
  baseHash: string | null;
  claudeHash: string | null;
  codexHash: string | null;
}

export function classifyThreeWay(input: ThreeWayInput): ThreeWayStatus {
  const { baseHash, claudeHash, codexHash } = input;

  // Both absent
  if (claudeHash === null && codexHash === null) {
    return baseHash === null ? 'in-sync' : 'both-deleted';
  }

  // Both present and identical
  if (claudeHash !== null && codexHash !== null && claudeHash === codexHash) {
    return 'in-sync';
  }

  // No prior sync base (first time seeing this item)
  if (baseHash === null) {
    if (claudeHash !== null && codexHash === null) return 'claude-added';
    if (claudeHash === null && codexHash !== null) return 'codex-added';
    // Both exist with different contents and no common ancestor
    return 'conflict';
  }

  // Prior base exists: check which side diverged from base
  const claudeChanged = claudeHash !== baseHash;
  const codexChanged = codexHash !== baseHash;

  if (!claudeChanged && !codexChanged) {
    return 'in-sync';
  }

  if (claudeChanged && !codexChanged) {
    return claudeHash === null ? 'claude-deleted' : 'claude-modified';
  }

  if (!claudeChanged && codexChanged) {
    return codexHash === null ? 'codex-deleted' : 'codex-modified';
  }

  // Both sides changed relative to base and are not equal
  return 'conflict';
}
