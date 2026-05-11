import fs from 'node:fs';
import path from 'node:path';
import { atomicWriteFile, ensureDir, listFilesRecursive } from '../utils/index.js';

export interface BackupFileRecord {
  originalPath: string;
  existed: boolean;
  isDirectory?: boolean;
  storedRelPath?: string;
}

export interface BackupSnapshotMetadata {
  id: string;
  createdAt: string;
  reason: string;
  files: BackupFileRecord[];
}

export function resolveBackupDir(projectRoot: string, backupDir: string): string {
  return path.isAbsolute(backupDir) ? backupDir : path.resolve(projectRoot, backupDir);
}

function makeSnapshotId(): string {
  const iso = new Date().toISOString().replace(/[:.]/g, '-');
  const rand = Math.random().toString(36).slice(2, 6);
  return `${iso}-${rand}`;
}

export function createBackupSnapshot(
  backupRoot: string,
  targetPaths: readonly string[],
  reason = 'sync',
): BackupSnapshotMetadata {
  const id = makeSnapshotId();
  const snapshotDir = path.join(backupRoot, id);
  const filesDir = path.join(snapshotDir, 'files');
  ensureDir(filesDir);

  const uniquePaths = [...new Set(targetPaths.map((p) => path.resolve(p)))].sort();
  const records: BackupFileRecord[] = [];

  let counter = 0;
  for (const originalPath of uniquePaths) {
    if (!fs.existsSync(originalPath)) {
      records.push({ originalPath, existed: false });
      continue;
    }

    const stat = fs.statSync(originalPath);
    if (stat.isDirectory()) {
      const dirSlot = `item-${counter++}`;
      const destDir = path.join(filesDir, dirSlot);
      ensureDir(destDir);
      for (const file of listFilesRecursive(originalPath)) {
        const rel = path.relative(originalPath, file);
        const destFile = path.join(destDir, rel);
        ensureDir(path.dirname(destFile));
        fs.copyFileSync(file, destFile);
      }
      records.push({
        originalPath,
        existed: true,
        isDirectory: true,
        storedRelPath: path.join('files', dirSlot),
      });
    } else {
      const fileSlot = `item-${counter++}-${path.basename(originalPath)}`;
      const destFile = path.join(filesDir, fileSlot);
      fs.copyFileSync(originalPath, destFile);
      records.push({
        originalPath,
        existed: true,
        isDirectory: false,
        storedRelPath: path.join('files', fileSlot),
      });
    }
  }

  const metadata: BackupSnapshotMetadata = {
    id,
    createdAt: new Date().toISOString(),
    reason,
    files: records,
  };

  atomicWriteFile(
    path.join(snapshotDir, 'manifest.json'),
    `${JSON.stringify(metadata, null, 2)}\n`,
  );

  return metadata;
}

export function listBackupSnapshots(backupRoot: string): BackupSnapshotMetadata[] {
  if (!fs.existsSync(backupRoot)) return [];

  const entries = fs.readdirSync(backupRoot, { withFileTypes: true });
  const snapshots: BackupSnapshotMetadata[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const manifestPath = path.join(backupRoot, entry.name, 'manifest.json');
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as BackupSnapshotMetadata;
      if (parsed && typeof parsed.id === 'string' && Array.isArray(parsed.files)) {
        snapshots.push(parsed);
      }
    } catch {
      // Skip malformed snapshot
    }
  }

  return snapshots.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function pruneBackupSnapshots(backupRoot: string, maxSnapshots: number): number {
  const snapshots = listBackupSnapshots(backupRoot);
  if (snapshots.length <= maxSnapshots) return 0;

  let removed = 0;
  for (const snap of snapshots.slice(maxSnapshots)) {
    const snapDir = path.join(backupRoot, snap.id);
    if (fs.existsSync(snapDir)) {
      fs.rmSync(snapDir, { recursive: true, force: true });
      removed += 1;
    }
  }
  return removed;
}

export interface RollbackResult {
  snapshotId: string;
  restoredPaths: string[];
  removedPaths: string[];
}

export function restoreBackupSnapshot(backupRoot: string, snapshotId?: string): RollbackResult {
  const snapshots = listBackupSnapshots(backupRoot);
  if (snapshots.length === 0) {
    throw new Error(`No backup snapshots found in ${backupRoot}`);
  }

  const target = snapshotId
    ? snapshots.find((s) => s.id === snapshotId)
    : snapshots[0];

  if (!target) {
    throw new Error(`Backup snapshot "${snapshotId}" not found`);
  }

  const snapshotDir = path.join(backupRoot, target.id);
  const restoredPaths: string[] = [];
  const removedPaths: string[] = [];

  for (const record of target.files) {
    if (!record.existed) {
      if (fs.existsSync(record.originalPath)) {
        fs.rmSync(record.originalPath, { recursive: true, force: true });
        removedPaths.push(record.originalPath);
      }
      continue;
    }

    if (!record.storedRelPath) continue;
    const storedPath = path.join(snapshotDir, record.storedRelPath);
    if (!fs.existsSync(storedPath)) continue;

    if (record.isDirectory) {
      fs.rmSync(record.originalPath, { recursive: true, force: true });
      ensureDir(record.originalPath);
      for (const file of listFilesRecursive(storedPath)) {
        const rel = path.relative(storedPath, file);
        const dest = path.join(record.originalPath, rel);
        ensureDir(path.dirname(dest));
        fs.copyFileSync(file, dest);
      }
    } else {
      ensureDir(path.dirname(record.originalPath));
      fs.copyFileSync(storedPath, record.originalPath);
    }
    restoredPaths.push(record.originalPath);
  }

  return {
    snapshotId: target.id,
    restoredPaths,
    removedPaths,
  };
}

