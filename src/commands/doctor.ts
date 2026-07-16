import pc from 'picocolors';
import { runDoctor } from '../doctor/index.js';
import type { SyncScope } from '../types/index.js';

export interface DoctorCommandOptions {
  scope?: SyncScope;
  json?: boolean;
  cwd?: string;
  homeDir?: string;
}

export function runDoctorCommand(options: DoctorCommandOptions = {}): number {
  const report = runDoctor({
    projectRoot: options.cwd,
    homeDir: options.homeDir,
    scope: options.scope,
  });

  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
    return report.ok ? 0 : 1;
  }

  if (report.issues.length === 0) {
    console.log(pc.green('✓ All checks passed. No configuration issues found.'));
    return 0;
  }

  for (const issue of report.issues) {
    const badge =
      issue.severity === 'error'
        ? pc.red(pc.bold('ERROR'))
        : issue.severity === 'warning'
          ? pc.yellow('WARN ')
          : pc.cyan('INFO ');
    console.log(`${badge} ${pc.dim(`[${issue.code}]`)} ${issue.message}`);
    console.log(`      ${pc.dim(issue.file)}`);
    if (issue.hint) {
      console.log(`      ${pc.dim(`Hint: ${issue.hint}`)}`);
    }
  }

  console.log('');
  const summary = `Doctor finished: ${report.errorCount} error(s), ${report.warningCount} warning(s).`;
  console.log(report.ok ? pc.yellow(summary) : pc.red(summary));

  return report.ok ? 0 : 1;
}
