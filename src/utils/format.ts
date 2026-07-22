import pc from 'picocolors';
import type { ArtifactCategory } from '../types/index.js';
import { ALL_CATEGORIES } from '../types/index.js';
import type { PlannedAction } from '../sync/planner.js';
import type { ThreeWayStatus } from '../sync/classifier.js';

export function formatTable(headers: string[], rows: string[][]): string {
  const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '');
  const widths = headers.map((h, col) =>
    Math.max(
      stripAnsi(h).length,
      ...rows.map((r) => stripAnsi(r[col] ?? '').length),
    ),
  );

  const pad = (val: string, width: number) => {
    const visible = stripAnsi(val).length;
    return val + ' '.repeat(Math.max(0, width - visible));
  };

  const headerLine = headers.map((h, i) => pc.bold(pad(h, widths[i]))).join('  ');
  const sepLine = widths.map((w) => pc.dim('─'.repeat(w))).join('  ');
  const bodyLines = rows.map((r) => r.map((c, i) => pad(c ?? '', widths[i])).join('  '));

  return [headerLine, sepLine, ...bodyLines].join('\n');
}

export function formatStatusBadge(status: ThreeWayStatus): string {
  switch (status) {
    case 'in-sync':
      return pc.green('in-sync');
    case 'claude-added':
    case 'claude-modified':
      return pc.cyan(status);
    case 'codex-added':
    case 'codex-modified':
      return pc.blue(status);
    case 'claude-deleted':
    case 'codex-deleted':
    case 'both-deleted':
      return pc.yellow(status);
    case 'conflict':
      return pc.red(pc.bold('CONFLICT'));
  }
}

export function formatActionBadge(action: PlannedAction): string {
  switch (action) {
    case 'noop':
      return pc.dim('noop');
    case 'write-codex':
      return pc.green('claude → codex');
    case 'write-claude':
      return pc.blue('codex → claude');
    case 'delete-codex':
      return pc.yellow('delete codex');
    case 'delete-claude':
      return pc.yellow('delete claude');
    case 'conflict':
      return pc.red(pc.bold('conflict'));
  }
}

export function parseOnlyCategories(raw?: string): ArtifactCategory[] | undefined {
  if (raw === undefined) return undefined;
  const valid = new Set<string>(ALL_CATEGORIES);
  const parsed = raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  if (!parsed.length) {
    throw new Error('--only requires at least one category');
  }
  for (const item of parsed) {
    if (!valid.has(item)) {
      throw new Error(
        `Invalid category "${item}" in --only. Allowed: ${ALL_CATEGORIES.join(', ')}`,
      );
    }
  }
  return parsed as ArtifactCategory[];
}
