import { safeReadText } from '../utils/index.js';

export interface ClaudeSettingsSummary {
  filePath: string;
  allowRules: string[];
  denyRules: string[];
  hookEvents: string[];
  envKeys: string[];
}

export function readClaudeSettingsSummary(filePath: string): ClaudeSettingsSummary | null {
  const raw = safeReadText(filePath);
  if (raw === null || raw.trim().length === 0) return null;

  const parsed = JSON.parse(raw) as Record<string, unknown>;
  const permissions =
    typeof parsed.permissions === 'object' && parsed.permissions !== null
      ? (parsed.permissions as Record<string, unknown>)
      : {};

  const allowRules = Array.isArray(permissions.allow)
    ? permissions.allow.map(String)
    : [];
  const denyRules = Array.isArray(permissions.deny)
    ? permissions.deny.map(String)
    : [];

  const hooks =
    typeof parsed.hooks === 'object' && parsed.hooks !== null && !Array.isArray(parsed.hooks)
      ? Object.keys(parsed.hooks as Record<string, unknown>).sort()
      : [];

  const envKeys =
    typeof parsed.env === 'object' && parsed.env !== null && !Array.isArray(parsed.env)
      ? Object.keys(parsed.env as Record<string, unknown>).sort()
      : [];

  return {
    filePath,
    allowRules,
    denyRules,
    hookEvents: hooks,
    envKeys,
  };
}
