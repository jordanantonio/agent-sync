import type { McpServerIR } from '../types/index.js';
import { findBrokenSymlinks } from '../utils/index.js';
import type { DiagnosticIssue } from './syntax.js';

const ENV_REF_RE = /\$\{([A-Z_][A-Z0-9_]*)\}/g;

export function extractEnvReferences(value: string): string[] {
  const vars: string[] = [];
  let match: RegExpExecArray | null;
  const re = new RegExp(ENV_REF_RE.source, 'g');
  while ((match = re.exec(value)) !== null) {
    vars.push(match[1]);
  }
  return vars;
}

export function validateBrokenSymlinks(dirs: readonly string[]): DiagnosticIssue[] {
  const issues: DiagnosticIssue[] = [];
  const seen = new Set<string>();

  for (const dir of dirs) {
    for (const broken of findBrokenSymlinks(dir)) {
      if (seen.has(broken.path)) continue;
      seen.add(broken.path);
      issues.push({
        severity: 'error',
        code: 'BROKEN_SYMLINK',
        file: broken.path,
        message: `Broken symlink pointing to "${broken.target}"`,
        hint: 'Recreate the target or remove the dangling symlink',
      });
    }
  }

  return issues;
}

export function validateMcpEnvVars(
  servers: Iterable<McpServerIR>,
  env: NodeJS.ProcessEnv = process.env,
): DiagnosticIssue[] {
  const issues: DiagnosticIssue[] = [];

  for (const server of servers) {
    const referenced = new Set<string>();

    if (server.env) {
      for (const val of Object.values(server.env)) {
        for (const v of extractEnvReferences(val)) referenced.add(v);
      }
    }
    if (server.headers) {
      for (const val of Object.values(server.headers)) {
        for (const v of extractEnvReferences(val)) referenced.add(v);
      }
    }
    if (server.args) {
      for (const arg of server.args) {
        for (const v of extractEnvReferences(arg)) referenced.add(v);
      }
    }
    if (server.url) {
      for (const v of extractEnvReferences(server.url)) referenced.add(v);
    }

    for (const varName of [...referenced].sort()) {
      if (!env[varName]) {
        issues.push({
          severity: 'warning',
          code: 'MCP_MISSING_ENV',
          file: server.sourcePath,
          message: `MCP server "${server.name}" references unset env var "\${${varName}}"`,
          hint: `Export ${varName} in your shell environment`,
        });
      }
    }
  }

  return issues;
}
