import pc from 'picocolors';
import { prepareWorkspace } from '../sync/index.js';
import type { ConflictStrategy, SyncScope } from '../types/index.js';
import { parseOnlyCategories } from '../utils/index.js';
import { startWatch } from '../watch/index.js';
import { resolveDirection, type SyncCommandOptions } from './sync.js';

export interface WatchCommandOptions extends SyncCommandOptions {
  debounce?: number;
  scope?: SyncScope;
  strategy?: ConflictStrategy;
}

function timestamp(): string {
  return new Date().toLocaleTimeString();
}

export async function runWatchCommand(options: WatchCommandOptions = {}): Promise<number> {
  const categories = parseOnlyCategories(options.only);
  const direction = resolveDirection(options);

  const prepared = prepareWorkspace({
    projectRoot: options.cwd,
    homeDir: options.homeDir,
    scope: options.scope,
    categories,
  });

  const debounceMs = options.debounce ?? prepared.config.watch.debounceMs;

  console.log(
    pc.bold('agent-sync watch') +
      pc.dim(` (scope: ${prepared.discovery.scope}, direction: ${direction ?? prepared.config.defaultDirection}, debounce: ${debounceMs}ms)`),
  );
  console.log(pc.dim('Press Ctrl+C to stop.\n'));

  const handle = startWatch(prepared.discovery, {
    projectRoot: options.cwd,
    homeDir: options.homeDir,
    scope: options.scope,
    direction,
    strategy: options.strategy,
    categories,
    noBackup: options.backup === false,
    prune: options.prune,
    debounceMs,
    onReady: (watchedPaths) => {
      console.log(pc.green(`[${timestamp()}] Watching ${watchedPaths.length} config path(s)...`));
    },
    onSync: (report, triggerPath) => {
      if (report.execution.conflicts.length > 0) {
        console.error(
          pc.red(
            `[${timestamp()}] Conflict on ${report.execution.conflicts.map((c) => c.id).join(', ')} (triggered by ${triggerPath})`,
          ),
        );
        return;
      }
      if (report.execution.applied.length > 0) {
        const items = report.execution.applied.map((a) => `${a.category}/${a.id}`).join(', ');
        console.log(
          pc.green(`[${timestamp()}] Synced ${report.execution.applied.length} item(s): ${items}`),
        );
      }
    },
    onError: (err) => {
      console.error(pc.red(`[${timestamp()}] Watch error: ${err.message}`));
    },
  });

  await new Promise<void>((resolve) => {
    const shutdown = () => {
      console.log(pc.dim('\nStopping watcher...'));
      void handle.close().then(resolve);
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  });

  return 0;
}
