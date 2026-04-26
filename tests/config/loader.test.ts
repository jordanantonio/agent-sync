import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CONFIG_FILENAME, DEFAULT_CONFIG, loadConfig, validateConfig } from '../../src/config/index.js';

describe('config loader', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-sync-config-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('returns default config when no .agentsyncrc.json exists', () => {
    const result = loadConfig(tmpDir);
    expect(result.configPath).toBeNull();
    expect(result.config).toEqual(DEFAULT_CONFIG);
  });

  it('discovers .agentsyncrc.json in parent directories and merges overrides', () => {
    const nested = path.join(tmpDir, 'packages', 'app');
    fs.mkdirSync(nested, { recursive: true });
    const cfgPath = path.join(tmpDir, CONFIG_FILENAME);
    fs.writeFileSync(
      cfgPath,
      JSON.stringify({
        defaultDirection: 'claude-to-codex',
        defaultScope: 'project',
        ignore: ['*.secret'],
        backup: { maxSnapshots: 5 },
      }),
      'utf8',
    );

    const result = loadConfig(nested);
    expect(result.configPath).toBe(cfgPath);
    expect(result.config.defaultDirection).toBe('claude-to-codex');
    expect(result.config.defaultScope).toBe('project');
    expect(result.config.ignore).toEqual(['*.secret']);
    expect(result.config.backup.maxSnapshots).toBe(5);
    expect(result.config.backup.enabled).toBe(true);
  });

  it('throws on invalid JSON syntax', () => {
    fs.writeFileSync(path.join(tmpDir, CONFIG_FILENAME), '{ invalid json', 'utf8');
    expect(() => loadConfig(tmpDir)).toThrow(/Failed to parse/);
  });

  it('validates schema fields and reports invalid values', () => {
    const errors = validateConfig({
      defaultDirection: 'invalid-dir',
      defaultScope: 'workspace',
      categories: ['rules', 'unknown'],
      backup: { maxSnapshots: 0 },
    });
    expect(errors.length).toBeGreaterThanOrEqual(4);
  });
});
