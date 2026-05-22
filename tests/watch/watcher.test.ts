import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { discoverConfigs } from '../../src/discovery/index.js';
import { collectWatchPaths, startWatch } from '../../src/watch/index.js';

describe('watcher', () => {
  let tmpDir: string;
  let projectDir: string;
  let homeDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-sync-watch-'));
    projectDir = path.join(tmpDir, 'project');
    homeDir = path.join(tmpDir, 'home');
    fs.mkdirSync(projectDir, { recursive: true });
    fs.mkdirSync(homeDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('collects Claude and Codex watch paths for the requested scope', () => {
    const discovery = discoverConfigs({ projectRoot: projectDir, homeDir, scope: 'project' });
    const paths = collectWatchPaths(discovery);
    expect(paths).toContain(path.join(projectDir, 'CLAUDE.md'));
    expect(paths).toContain(path.join(projectDir, 'AGENTS.md'));
    expect(paths).toContain(path.join(projectDir, '.mcp.json'));
    expect(paths).toContain(path.join(projectDir, '.codex', 'config.toml'));
  });

  it('triggers debounced sync when a watched file changes', async () => {
    const claudeMd = path.join(projectDir, 'CLAUDE.md');
    fs.writeFileSync(claudeMd, '# Initial\n', 'utf8');

    const discovery = discoverConfigs({ projectRoot: projectDir, homeDir, scope: 'project' });

    let synced = false;
    const syncPromise = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Watch sync timed out')), 5000);
      const handle = startWatch(discovery, {
        projectRoot: projectDir,
        homeDir,
        scope: 'project',
        direction: 'claude-to-codex',
        debounceMs: 80,
        onReady: () => {
          fs.writeFileSync(claudeMd, '# Updated via watch\n', 'utf8');
        },
        onSync: (report) => {
          if (!synced && report.execution.applied.length > 0) {
            synced = true;
            clearTimeout(timeout);
            void handle.close().then(resolve);
          }
        },
        onError: (err) => {
          clearTimeout(timeout);
          void handle.close().then(() => reject(err));
        },
      });
    });

    await syncPromise;
    expect(fs.readFileSync(path.join(projectDir, 'AGENTS.md'), 'utf8')).toBe(
      '# Updated via watch\n',
    );
  });
});
