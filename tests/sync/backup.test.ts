import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createBackupSnapshot,
  listBackupSnapshots,
  pruneBackupSnapshots,
  restoreBackupSnapshot,
} from '../../src/sync/backup.js';

describe('backup and rollback manager', () => {
  let tmpDir: string;
  let backupRoot: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-sync-backup-'));
    backupRoot = path.join(tmpDir, '.agent-sync-backups');
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('backs up existing files, tracks non-existent targets, and restores cleanly on rollback', () => {
    const existingFile = path.join(tmpDir, 'AGENTS.md');
    const newFile = path.join(tmpDir, 'CLAUDE.md');
    const skillDir = path.join(tmpDir, 'skills', 'demo');
    fs.mkdirSync(skillDir, { recursive: true });
    fs.writeFileSync(existingFile, 'Original AGENTS content\n', 'utf8');
    fs.writeFileSync(path.join(skillDir, 'SKILL.md'), 'Original skill\n', 'utf8');

    const snap = createBackupSnapshot(backupRoot, [existingFile, newFile, skillDir], 'test-sync');
    expect(listBackupSnapshots(backupRoot)).toHaveLength(1);

    // Simulate sync mutations
    fs.writeFileSync(existingFile, 'Modified AGENTS content\n', 'utf8');
    fs.writeFileSync(newFile, 'Created CLAUDE content\n', 'utf8');
    fs.writeFileSync(path.join(skillDir, 'SKILL.md'), 'Modified skill\n', 'utf8');

    const rollback = restoreBackupSnapshot(backupRoot, snap.id);
    expect(rollback.snapshotId).toBe(snap.id);
    expect(fs.readFileSync(existingFile, 'utf8')).toBe('Original AGENTS content\n');
    expect(fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8')).toBe('Original skill\n');
    expect(fs.existsSync(newFile)).toBe(false);
    expect(rollback.removedPaths).toContain(newFile);
  });

  it('prunes old snapshots beyond maxSnapshots', () => {
    const f = path.join(tmpDir, 'file.txt');
    fs.writeFileSync(f, 'v1', 'utf8');

    createBackupSnapshot(backupRoot, [f], 's1');
    createBackupSnapshot(backupRoot, [f], 's2');
    createBackupSnapshot(backupRoot, [f], 's3');

    expect(listBackupSnapshots(backupRoot)).toHaveLength(3);
    const removed = pruneBackupSnapshots(backupRoot, 2);
    expect(removed).toBe(1);
    expect(listBackupSnapshots(backupRoot)).toHaveLength(2);
  });
});
