import path from 'node:path';
import pc from 'picocolors';
import { loadConfig } from '../config/index.js';
import {
  listBackupSnapshots,
  resolveBackupDir,
  restoreBackupSnapshot,
} from '../sync/index.js';
import { formatTable } from '../utils/index.js';

export interface RollbackCommandOptions {
  list?: boolean;
  snapshotId?: string;
  cwd?: string;
}

export function runRollbackCommand(options: RollbackCommandOptions = {}): number {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const { config } = loadConfig(cwd);
  const backupDir = resolveBackupDir(cwd, config.backup.dir);

  const snapshots = listBackupSnapshots(backupDir);

  if (options.list) {
    if (snapshots.length === 0) {
      console.log(pc.dim(`No backup snapshots found in ${backupDir}.`));
      return 0;
    }

    const rows = snapshots.map((s) => [
      s.id,
      s.createdAt,
      s.reason,
      String(s.files.length),
    ]);
    console.log(formatTable(['Snapshot ID', 'Created At', 'Reason', 'Files'], rows));
    return 0;
  }

  if (snapshots.length === 0) {
    console.error(pc.yellow(`No backup snapshots available to restore in ${backupDir}.`));
    return 1;
  }

  const result = restoreBackupSnapshot(backupDir, options.snapshotId);
  console.log(pc.green(`Restored backup snapshot: ${result.snapshotId}`));
  if (result.restoredPaths.length > 0) {
    console.log(pc.dim(`  Restored ${result.restoredPaths.length} path(s)`));
  }
  if (result.removedPaths.length > 0) {
    console.log(pc.dim(`  Removed ${result.removedPaths.length} newly created path(s)`));
  }
  return 0;
}
