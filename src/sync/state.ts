import path from 'node:path';
import type { ArtifactCategory, ItemScope } from '../types/index.js';
import { atomicWriteFile, safeReadText } from '../utils/index.js';

export interface SyncStateEntry {
  key: string;
  category: ArtifactCategory;
  scope: ItemScope;
  id: string;
  lastSyncedHash: string;
  lastSyncedAt: string;
}

export interface SyncManifest {
  version: 1;
  updatedAt: string;
  entries: Record<string, SyncStateEntry>;
}

export function createEmptyManifest(): SyncManifest {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    entries: {},
  };
}

export function resolveStatePath(projectRoot: string, stateFile: string): string {
  return path.isAbsolute(stateFile) ? stateFile : path.resolve(projectRoot, stateFile);
}

export function loadSyncManifest(statePath: string): SyncManifest {
  const raw = safeReadText(statePath);
  if (raw === null || raw.trim().length === 0) {
    return createEmptyManifest();
  }
  try {
    const parsed = JSON.parse(raw) as SyncManifest;
    if (parsed && parsed.version === 1 && typeof parsed.entries === 'object' && parsed.entries !== null) {
      return parsed;
    }
    return createEmptyManifest();
  } catch {
    return createEmptyManifest();
  }
}

export function saveSyncManifest(statePath: string, manifest: SyncManifest): void {
  const updated: SyncManifest = {
    ...manifest,
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  atomicWriteFile(statePath, `${JSON.stringify(updated, null, 2)}\n`);
}
