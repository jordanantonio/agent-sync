import chokidar, { type FSWatcher } from 'chokidar';
import type { DiscoveredAgentPaths, DiscoveryResult } from '../types/index.js';
import { runSync, type RunSyncOptions, type RunSyncReport } from '../sync/index.js';

export interface WatchOptions extends RunSyncOptions {
  debounceMs?: number;
  onSync?: (report: RunSyncReport, triggerPath: string) => void;
  onError?: (err: Error) => void;
  onReady?: (watchedPaths: string[]) => void;
}

export function collectWatchPaths(discovery: DiscoveryResult): string[] {
  const paths = new Set<string>();
  const allAgentPaths: DiscoveredAgentPaths[] = [
    discovery.claude.project,
    discovery.claude.global,
    discovery.codex.project,
    discovery.codex.global,
  ].filter((p): p is DiscoveredAgentPaths => p !== undefined);

  for (const p of allAgentPaths) {
    paths.add(p.rulesFile);
    paths.add(p.skillsDir);
    paths.add(p.commandsDir);
    paths.add(p.mcpFile);
  }

  return [...paths].sort();
}

export interface WatchHandle {
  watcher: FSWatcher;
  watchedPaths: string[];
  close: () => Promise<void>;
}

export function startWatch(
  discovery: DiscoveryResult,
  options: WatchOptions = {},
): WatchHandle {
  const watchedPaths = collectWatchPaths(discovery);
  const debounceMs = options.debounceMs ?? 300;
  let timer: NodeJS.Timeout | null = null;
  let syncing = false;
  let suppressUntil = 0;

  const watcher = chokidar.watch(watchedPaths, {
    ignoreInitial: true,
    persistent: true,
    awaitWriteFinish: {
      stabilityThreshold: 120,
      pollInterval: 40,
    },
  });

  const scheduleSync = (changedPath: string) => {
    if (syncing || Date.now() < suppressUntil) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      syncing = true;
      try {
        const report = runSync(options);
        suppressUntil = Date.now() + Math.max(debounceMs, 250);
        options.onSync?.(report, changedPath);
      } catch (err) {
        options.onError?.(err instanceof Error ? err : new Error(String(err)));
      } finally {
        syncing = false;
      }
    }, debounceMs);
  };

  watcher.on('add', scheduleSync);
  watcher.on('change', scheduleSync);
  watcher.on('unlink', scheduleSync);
  watcher.on('error', (err) => {
    options.onError?.(err instanceof Error ? err : new Error(String(err)));
  });
  watcher.on('ready', () => {
    options.onReady?.(watchedPaths);
  });

  return {
    watcher,
    watchedPaths,
    close: async () => {
      if (timer) clearTimeout(timer);
      await watcher.close();
    },
  };
}
