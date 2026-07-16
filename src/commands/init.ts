import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import { CONFIG_FILENAME, DEFAULT_CONFIG } from '../config/index.js';
import type { ConflictStrategy, SyncDirection, SyncScope } from '../types/index.js';
import { atomicWriteFile } from '../utils/index.js';

export interface InitCommandOptions {
  direction?: SyncDirection;
  scope?: SyncScope;
  strategy?: ConflictStrategy;
  force?: boolean;
  cwd?: string;
}

export function runInitCommand(options: InitCommandOptions = {}): number {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const targetPath = path.join(cwd, CONFIG_FILENAME);

  if (fs.existsSync(targetPath) && !options.force) {
    console.error(
      pc.yellow(`${CONFIG_FILENAME} already exists at ${targetPath}. Use --force to overwrite.`),
    );
    return 1;
  }

  const configPayload = {
    defaultDirection: options.direction ?? DEFAULT_CONFIG.defaultDirection,
    defaultScope: options.scope ?? DEFAULT_CONFIG.defaultScope,
    defaultStrategy: options.strategy ?? DEFAULT_CONFIG.defaultStrategy,
    categories: DEFAULT_CONFIG.categories,
    ignore: DEFAULT_CONFIG.ignore,
    backup: DEFAULT_CONFIG.backup,
    stateFile: DEFAULT_CONFIG.stateFile,
    watch: DEFAULT_CONFIG.watch,
  };

  atomicWriteFile(targetPath, `${JSON.stringify(configPayload, null, 2)}\n`);
  console.log(pc.green(`Created ${CONFIG_FILENAME} at ${targetPath}`));
  return 0;
}
