import { createTwoFilesPatch } from 'diff';
import pc from 'picocolors';

export interface DiffEntry {
  key: string;
  label: string;
  oldLabel: string;
  newLabel: string;
  oldContent: string;
  newContent: string;
}

export function generateUnifiedDiff(entry: DiffEntry): string {
  return createTwoFilesPatch(
    entry.oldLabel,
    entry.newLabel,
    entry.oldContent,
    entry.newContent,
    '',
    '',
    { context: 3 },
  );
}

export function colorizeUnifiedDiff(patch: string, useColor = true): string {
  if (!useColor) return patch;
  return patch
    .split('\n')
    .map((line) => {
      if (line.startsWith('+++') || line.startsWith('---')) {
        return pc.bold(line);
      }
      if (line.startsWith('@@')) {
        return pc.cyan(line);
      }
      if (line.startsWith('+')) {
        return pc.green(line);
      }
      if (line.startsWith('-')) {
        return pc.red(line);
      }
      if (line.startsWith('===')) {
        return pc.dim(line);
      }
      return line;
    })
    .join('\n');
}

export interface DiffStats {
  additions: number;
  deletions: number;
}

export function countDiffLines(patch: string): DiffStats {
  let additions = 0;
  let deletions = 0;
  for (const line of patch.split('\n')) {
    if (line.startsWith('+') && !line.startsWith('+++')) {
      additions += 1;
    } else if (line.startsWith('-') && !line.startsWith('---')) {
      deletions += 1;
    }
  }
  return { additions, deletions };
}
