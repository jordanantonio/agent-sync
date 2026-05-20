import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter } from '../ir/frontmatter.js';
import { listFilesRecursive } from '../utils/index.js';
import type { DiagnosticIssue } from './syntax.js';

export function validateSkillsDir(skillsDir: string): DiagnosticIssue[] {
  if (!fs.existsSync(skillsDir)) return [];
  const issues: DiagnosticIssue[] = [];

  const entries = fs.readdirSync(skillsDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const skillDir = path.join(skillsDir, entry.name);
    const skillMd = path.join(skillDir, 'SKILL.md');

    if (!fs.existsSync(skillMd)) {
      issues.push({
        severity: 'warning',
        code: 'SKILL_MISSING_MD',
        file: skillDir,
        message: `Skill directory "${entry.name}" is missing SKILL.md`,
        hint: 'Add a SKILL.md with YAML frontmatter (name, description)',
      });
      continue;
    }

    const raw = fs.readFileSync(skillMd, 'utf8');
    try {
      const parsed = parseFrontmatter(raw);
      if (!parsed.hasFrontmatter) {
        issues.push({
          severity: 'warning',
          code: 'SKILL_NO_FRONTMATTER',
          file: skillMd,
          message: `Skill "${entry.name}" has no YAML frontmatter`,
          hint: 'Add --- frontmatter with name and description',
        });
        continue;
      }
      if (typeof parsed.data.name !== 'string' || !parsed.data.name.trim()) {
        issues.push({
          severity: 'error',
          code: 'SKILL_MISSING_NAME',
          file: skillMd,
          message: `Skill "${entry.name}" frontmatter is missing required "name" field`,
        });
      }
      if (typeof parsed.data.description !== 'string' || !parsed.data.description.trim()) {
        issues.push({
          severity: 'warning',
          code: 'SKILL_MISSING_DESCRIPTION',
          file: skillMd,
          message: `Skill "${entry.name}" frontmatter is missing "description" field`,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      issues.push({
        severity: 'error',
        code: 'YAML_FRONTMATTER_SYNTAX',
        file: skillMd,
        message: msg,
      });
    }
  }

  return issues;
}

export function validateCommandsDir(commandsDir: string): DiagnosticIssue[] {
  if (!fs.existsSync(commandsDir)) return [];
  const issues: DiagnosticIssue[] = [];

  for (const file of listFilesRecursive(commandsDir)) {
    if (!file.toLowerCase().endsWith('.md')) continue;
    const raw = fs.readFileSync(file, 'utf8');
    try {
      parseFrontmatter(raw);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      issues.push({
        severity: 'error',
        code: 'YAML_FRONTMATTER_SYNTAX',
        file,
        message: msg,
      });
    }
  }

  return issues;
}
