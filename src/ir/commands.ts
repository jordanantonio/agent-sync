import fs from 'node:fs';
import path from 'node:path';
import type { AgentType, CommandIR, ItemScope } from '../types/index.js';
import {
  atomicWriteFile,
  getMtimeMs,
  hashObject,
  listFilesRecursive,
  matchesIgnore,
  safeReadText,
} from '../utils/index.js';
import { parseFrontmatter, serializeFrontmatter } from './frontmatter.js';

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

export function toCanonicalPlaceholders(body: string, sourceAgent: AgentType): string {
  let out = body.replace(/\r\n/g, '\n');
  if (sourceAgent === 'claude') {
    out = out.replace(/\$ARGUMENTS\b/g, '{{ARGUMENTS}}');
    out = out.replace(/\$([1-9])\b/g, '{{ARG_$1}}');
  } else {
    // Codex prompts support $ARGUMENTS, $1..$9, and sometimes {{args}} / {{input}}
    out = out.replace(/\$ARGUMENTS\b/g, '{{ARGUMENTS}}');
    out = out.replace(/\{\{\s*(?:args|arguments|input)\s*\}\}/gi, '{{ARGUMENTS}}');
    out = out.replace(/\$([1-9])\b/g, '{{ARG_$1}}');
  }
  return out;
}

export function fromCanonicalPlaceholders(canonicalBody: string, targetAgent: AgentType): string {
  let out = canonicalBody;
  if (targetAgent === 'claude') {
    out = out.replace(/\{\{ARGUMENTS\}\}/g, '$ARGUMENTS');
    out = out.replace(/\{\{ARG_([1-9])\}\}/g, '$$$1');
  } else {
    out = out.replace(/\{\{ARGUMENTS\}\}/g, '$ARGUMENTS');
    out = out.replace(/\{\{ARG_([1-9])\}\}/g, '$$$1');
  }
  return out;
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
    canonicalBody: toCanonicalPlaceholders(parsed.body.trim(), agent),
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

export function serializeCommandForTarget(cmd: CommandIR, targetAgent: AgentType): string {
  const fm: Record<string, unknown> = {};
  if (cmd.description) fm.description = cmd.description;
  if (cmd.argumentHint) fm['argument-hint'] = cmd.argumentHint;
  if (cmd.allowedTools && cmd.allowedTools.length > 0) {
    fm['allowed-tools'] =
      targetAgent === 'claude' ? cmd.allowedTools.join(', ') : cmd.allowedTools;
  }
  for (const [k, v] of Object.entries(cmd.frontmatterExtra)) {
    if (!(k in fm)) fm[k] = v;
  }

  const body = fromCanonicalPlaceholders(cmd.canonicalBody, targetAgent);
  return serializeFrontmatter(fm, body);
}

export function writeCommandIR(
  commandsDir: string,
  cmd: CommandIR,
  targetAgent: AgentType,
): string {
  const targetPath = path.join(commandsDir, ...`${cmd.id}.md`.split('/'));
  const serialized = serializeCommandForTarget(cmd, targetAgent);
  atomicWriteFile(targetPath, serialized);
  return serialized;
}

