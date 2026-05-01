import fs from 'node:fs';
import path from 'node:path';
import type { AgentType, CommandIR, ItemScope } from '../types/index.js';
import {
  getMtimeMs,
  hashObject,
  listFilesRecursive,
  matchesIgnore,
  safeReadText,
} from '../utils/index.js';
import { parseFrontmatter } from './frontmatter.js';

function parseAllowedTools(raw: unknown): string[] | undefined {
  if (Array.isArray(raw)) {
    return raw.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    return raw
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return undefined;
}

export function readCommandIR(
  filePath: string,
  commandsRoot: string,
  agent: AgentType,
  scope: ItemScope,
): CommandIR | null {
  const rawContent = safeReadText(filePath);
  if (rawContent === null) return null;

  const rel = path.relative(commandsRoot, filePath).split(path.sep).join('/');
  const id = rel.replace(/\.md$/i, '');
  const parsed = parseFrontmatter(rawContent);

  const knownKeys = new Set([
    'description',
    'argument-hint',
    'argumentHint',
    'allowed-tools',
    'allowedTools',
  ]);
  const frontmatterExtra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(parsed.data)) {
    if (!knownKeys.has(k)) {
      frontmatterExtra[k] = v;
    }
  }

  return {
    id,
    name: id,
    scope,
    sourceAgent: agent,
    sourcePath: filePath,
    description:
      typeof parsed.data.description === 'string' ? parsed.data.description.trim() : undefined,
    argumentHint:
      typeof parsed.data['argument-hint'] === 'string'
        ? parsed.data['argument-hint'].trim()
        : typeof parsed.data.argumentHint === 'string'
          ? parsed.data.argumentHint.trim()
          : undefined,
    allowedTools: parseAllowedTools(parsed.data['allowed-tools'] ?? parsed.data.allowedTools),
    frontmatterExtra,
    canonicalBody: parsed.body.trim(),
    rawContent,
    mtimeMs: getMtimeMs(filePath),
  };
}

export function readCommandsDirectory(
  commandsDir: string,
  agent: AgentType,
  scope: ItemScope,
  ignorePatterns: readonly string[] = [],
): Map<string, CommandIR> {
  const map = new Map<string, CommandIR>();
  if (!fs.existsSync(commandsDir)) return map;

  for (const fullPath of listFilesRecursive(commandsDir)) {
    if (!fullPath.toLowerCase().endsWith('.md')) continue;
    const rel = path.relative(commandsDir, fullPath).split(path.sep).join('/');
    if (matchesIgnore(rel, ignorePatterns)) continue;

    const cmd = readCommandIR(fullPath, commandsDir, agent, scope);
    if (cmd) {
      map.set(cmd.id, cmd);
    }
  }

  return map;
}

export function hashCommandIR(cmd: CommandIR): string {
  return hashObject({
    id: cmd.id,
    description: cmd.description,
    argumentHint: cmd.argumentHint,
    allowedTools: cmd.allowedTools,
    frontmatterExtra: cmd.frontmatterExtra,
    canonicalBody: cmd.canonicalBody,
  });
}
