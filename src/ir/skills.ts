import fs from 'node:fs';
import path from 'node:path';
import type {
  AgentType,
  ItemScope,
  SkillAsset,
  SkillFrontmatter,
  SkillIR,
} from '../types/index.js';
import {
  atomicWriteFile,
  ensureDir,
  getMtimeMs,
  hashObject,
  listFilesRecursive,
  matchesIgnore,
  removeEmptyDirs,
  safeReadBuffer,
  safeReadText,
  sha256,
} from '../utils/index.js';
import { parseFrontmatter, serializeFrontmatter } from './frontmatter.js';

const SKILL_FILENAME = 'SKILL.md';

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

export function extractSkillFrontmatter(
  data: Record<string, unknown>,
  fallbackName: string,
): SkillFrontmatter {
  const extra: Record<string, unknown> = {};
  const knownKeys = new Set([
    'name',
    'description',
    'version',
    'license',
    'allowed-tools',
    'allowedTools',
    'model',
    'user-invocable',
    'userInvocable',
    'disable-model-invocation',
    'disableModelInvocation',
  ]);

  for (const [k, v] of Object.entries(data)) {
    if (!knownKeys.has(k)) {
      extra[k] = v;
    }
  }

  return {
    name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : fallbackName,
    description: typeof data.description === 'string' ? data.description.trim() : '',
    version: typeof data.version === 'string' ? data.version.trim() : undefined,
    license: typeof data.license === 'string' ? data.license.trim() : undefined,
    allowedTools: parseAllowedTools(data['allowed-tools'] ?? data.allowedTools),
    model: typeof data.model === 'string' ? data.model.trim() : undefined,
    userInvocable:
      typeof data['user-invocable'] === 'boolean'
        ? data['user-invocable']
        : typeof data.userInvocable === 'boolean'
          ? data.userInvocable
          : undefined,
    disableModelInvocation:
      typeof data['disable-model-invocation'] === 'boolean'
        ? data['disable-model-invocation']
        : typeof data.disableModelInvocation === 'boolean'
          ? data.disableModelInvocation
          : undefined,
    extra,
  };
}

export function readSkillIR(
  skillDir: string,
  agent: AgentType,
  scope: ItemScope,
  ignorePatterns: readonly string[] = [],
): SkillIR | null {
  const skillMdPath = path.join(skillDir, SKILL_FILENAME);
  const raw = safeReadText(skillMdPath);
  if (raw === null) return null;

  const id = path.basename(skillDir);
  const parsed = parseFrontmatter(raw);
  const frontmatter = extractSkillFrontmatter(parsed.data, id);

  let latestMtime = getMtimeMs(skillMdPath);
  const assets: SkillAsset[] = [];

  for (const fullPath of listFilesRecursive(skillDir)) {
    const rel = path.relative(skillDir, fullPath).split(path.sep).join('/');
    if (rel === SKILL_FILENAME) continue;
    if (matchesIgnore(rel, ignorePatterns)) continue;

    const buf = safeReadBuffer(fullPath);
    if (buf === null) continue;
    const fileMtime = getMtimeMs(fullPath);
    if (fileMtime > latestMtime) {
      latestMtime = fileMtime;
    }
    assets.push({
      relativePath: rel,
      content: buf,
      hash: sha256(buf),
    });
  }

  assets.sort((a, b) => a.relativePath.localeCompare(b.relativePath));

  return {
    id,
    scope,
    sourceAgent: agent,
    sourceDir: skillDir,
    frontmatter,
    body: parsed.body.trim(),
    assets,
    mtimeMs: latestMtime,
  };
}

export function readSkillsDirectory(
  skillsDir: string,
  agent: AgentType,
  scope: ItemScope,
  ignorePatterns: readonly string[] = [],
): Map<string, SkillIR> {
  const map = new Map<string, SkillIR>();
  if (!fs.existsSync(skillsDir)) return map;

  const entries = fs.readdirSync(skillsDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
    if (matchesIgnore(entry.name, ignorePatterns)) continue;
    const fullDir = path.join(skillsDir, entry.name);
    try {
      if (!fs.statSync(fullDir).isDirectory()) continue;
    } catch {
      continue;
    }
    const skill = readSkillIR(fullDir, agent, scope, ignorePatterns);
    if (skill) {
      map.set(skill.id, skill);
    }
  }

  return map;
}

export function hashSkillIR(skill: SkillIR): string {
  return hashObject({
    frontmatter: {
      name: skill.frontmatter.name,
      description: skill.frontmatter.description,
      version: skill.frontmatter.version,
      license: skill.frontmatter.license,
      allowedTools: skill.frontmatter.allowedTools,
      model: skill.frontmatter.model,
      userInvocable: skill.frontmatter.userInvocable,
      disableModelInvocation: skill.frontmatter.disableModelInvocation,
      extra: skill.frontmatter.extra,
    },
    body: skill.body,
    assets: skill.assets.map((a) => ({ path: a.relativePath, hash: a.hash })),
  });
}

export function normalizeSkillFrontmatterForTarget(
  fm: SkillFrontmatter,
  targetAgent: AgentType,
): Record<string, unknown> {
  const out: Record<string, unknown> = {
    name: fm.name,
    description: fm.description,
  };

  if (fm.version) out.version = fm.version;
  if (fm.license) out.license = fm.license;

  if (targetAgent === 'claude') {
    if (fm.allowedTools && fm.allowedTools.length > 0) {
      out['allowed-tools'] = fm.allowedTools.join(', ');
    }
    if (fm.model) out.model = fm.model;
    if (fm.userInvocable !== undefined) out['user-invocable'] = fm.userInvocable;
    if (fm.disableModelInvocation !== undefined) {
      out['disable-model-invocation'] = fm.disableModelInvocation;
    }
  } else {
    // Codex skill frontmatter: keep standard fields and preserve optional hints cleanly
    if (fm.allowedTools && fm.allowedTools.length > 0) {
      out['allowed-tools'] = fm.allowedTools;
    }
    if (fm.model) out.model = fm.model;
    if (fm.userInvocable !== undefined) out['user-invocable'] = fm.userInvocable;
    if (fm.disableModelInvocation !== undefined) {
      out['disable-model-invocation'] = fm.disableModelInvocation;
    }
  }

  for (const [k, v] of Object.entries(fm.extra)) {
    if (!(k in out)) {
      out[k] = v;
    }
  }

  return out;
}

export function serializeSkillMarkdown(skill: SkillIR, targetAgent: AgentType): string {
  const fmData = normalizeSkillFrontmatterForTarget(skill.frontmatter, targetAgent);
  return serializeFrontmatter(fmData, skill.body);
}

export function writeSkillIR(
  targetSkillDir: string,
  skill: SkillIR,
  targetAgent: AgentType,
  ignorePatterns: readonly string[] = [],
): void {
  ensureDir(targetSkillDir);

  const skillMdContent = serializeSkillMarkdown(skill, targetAgent);
  atomicWriteFile(path.join(targetSkillDir, SKILL_FILENAME), skillMdContent);

  const expectedAssetPaths = new Set<string>();
  for (const asset of skill.assets) {
    expectedAssetPaths.add(asset.relativePath);
    const destPath = path.join(targetSkillDir, ...asset.relativePath.split('/'));
    atomicWriteFile(destPath, asset.content);
  }

  // Remove stale asset files that no longer exist in source skill
  for (const existingFile of listFilesRecursive(targetSkillDir)) {
    const rel = path.relative(targetSkillDir, existingFile).split(path.sep).join('/');
    if (rel === SKILL_FILENAME) continue;
    if (matchesIgnore(rel, ignorePatterns)) continue;
    if (!expectedAssetPaths.has(rel)) {
      fs.unlinkSync(existingFile);
      removeEmptyDirs(path.dirname(existingFile), targetSkillDir);
    }
  }
}


