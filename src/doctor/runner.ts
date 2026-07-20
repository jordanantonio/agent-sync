import path from 'node:path';
import { CONFIG_FILENAME, loadConfig } from '../config/index.js';
import { discoverConfigs } from '../discovery/index.js';
import { readClaudeSettingsSummary, readMcpServers } from '../ir/index.js';
import type { DiscoveredAgentPaths, SyncScope } from '../types/index.js';
import { validateBrokenSymlinks, validateMcpEnvVars } from './checks.js';
import { validateCommandsDir, validateSkillsDir } from './frontmatter.js';
import { validateJsonFile, validateTomlFile, type DiagnosticIssue } from './syntax.js';

export interface DoctorOptions {
  projectRoot?: string;
  homeDir?: string;
  scope?: SyncScope;
  env?: NodeJS.ProcessEnv;
}

export interface DoctorReport {
  issues: DiagnosticIssue[];
  errorCount: number;
  warningCount: number;
  ok: boolean;
}

function checkAgentPaths(
  paths: DiscoveredAgentPaths,
  env: NodeJS.ProcessEnv,
): DiagnosticIssue[] {
  const issues: DiagnosticIssue[] = [];

  if (paths.agent === 'claude') {
    issues.push(...validateJsonFile(paths.mcpFile));
    if (paths.settingsFile) {
      const settingsSyntaxIssues = validateJsonFile(paths.settingsFile);
      issues.push(...settingsSyntaxIssues);
      if (settingsSyntaxIssues.length === 0) {
        try {
          const summary = readClaudeSettingsSummary(paths.settingsFile);
          if (summary && summary.hookEvents.length > 0) {
            issues.push({
              severity: 'info',
              code: 'CLAUDE_SETTINGS_HOOKS',
              file: paths.settingsFile,
              message: `Found ${summary.hookEvents.length} Claude hook event(s) (${summary.hookEvents.join(', ')}) — hooks are Claude-specific and not synced to Codex`,
            });
          }
        } catch {
          // Handled by syntax validator
        }
      }
    }
  } else {
    issues.push(...validateTomlFile(paths.mcpFile));
  }

  // Only inspect MCP env vars if the MCP file parsed without syntax errors
  const mcpHasSyntaxError = issues.some(
    (i) => i.file === paths.mcpFile && i.severity === 'error',
  );
  if (!mcpHasSyntaxError) {
    try {
      const servers = readMcpServers(paths.mcpFile, paths.agent, paths.scope);
      issues.push(...validateMcpEnvVars(servers.values(), env));
    } catch {
      // Already caught by syntax validator
    }
  }

  issues.push(...validateSkillsDir(paths.skillsDir));
  issues.push(...validateCommandsDir(paths.commandsDir));
  issues.push(
    ...validateBrokenSymlinks([paths.rootDir, paths.skillsDir, paths.commandsDir]),
  );

  return issues;
}

export function runDoctor(options: DoctorOptions = {}): DoctorReport {
  const projectRoot = path.resolve(options.projectRoot ?? process.cwd());
  const env = options.env ?? process.env;
  const issues: DiagnosticIssue[] = [];

  const rcPath = path.join(projectRoot, CONFIG_FILENAME);
  issues.push(...validateJsonFile(rcPath));

  let config;
  try {
    config = loadConfig(projectRoot).config;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    issues.push({
      severity: 'error',
      code: 'CONFIG_INVALID',
      file: rcPath,
      message: msg,
    });
  }

  const discovery = discoverConfigs({
    projectRoot,
    homeDir: options.homeDir,
    scope: options.scope ?? config?.defaultScope ?? 'all',
    config,
  });

  const allPaths: DiscoveredAgentPaths[] = [
    discovery.claude.project,
    discovery.claude.global,
    discovery.codex.project,
    discovery.codex.global,
  ].filter((p): p is DiscoveredAgentPaths => p !== undefined);

  for (const agentPaths of allPaths) {
    issues.push(...checkAgentPaths(agentPaths, env));
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  return {
    issues,
    errorCount,
    warningCount,
    ok: errorCount === 0,
  };
}
