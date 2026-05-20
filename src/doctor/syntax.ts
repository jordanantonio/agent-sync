import fs from 'node:fs';
import { parse as parseToml } from 'smol-toml';

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export interface DiagnosticIssue {
  severity: DiagnosticSeverity;
  code: string;
  file: string;
  message: string;
  hint?: string;
}

export function validateJsonFile(filePath: string): DiagnosticIssue[] {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf8');
  if (raw.trim().length === 0) {
    return [
      {
        severity: 'warning',
        code: 'JSON_EMPTY',
        file: filePath,
        message: 'JSON file is empty',
      },
    ];
  }
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return [
        {
          severity: 'error',
          code: 'JSON_NOT_OBJECT',
          file: filePath,
          message: 'Expected top-level JSON object',
        },
      ];
    }
    return [];
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return [
      {
        severity: 'error',
        code: 'JSON_SYNTAX',
        file: filePath,
        message: `Invalid JSON syntax: ${msg}`,
      },
    ];
  }
}

export function validateTomlFile(filePath: string): DiagnosticIssue[] {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf8');
  if (raw.trim().length === 0) return [];
  try {
    parseToml(raw);
    return [];
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return [
      {
        severity: 'error',
        code: 'TOML_SYNTAX',
        file: filePath,
        message: `Invalid TOML syntax: ${msg}`,
      },
    ];
  }
}
