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
