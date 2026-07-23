# agent-sync

Keep Claude Code and Codex rules, skills, MCP servers, and commands in sync.
Preview changes, copy in one direction, or compare both sides with the last
successful sync. Everything runs locally.

## Install from source

Use Node.js 22.12 or later and npm. From a terminal, run

```sh
git clone https://github.com/jordanantonio/agent-sync.git
cd agent-sync
npm ci
npm pack
npm install --global ./agent-sync-1.1.0.tgz
agent-sync --help
```

To run directly from the checkout, use `npm run build` followed by
`node dist/cli.js --help`.

## Try it in one project

Run these commands in the project where you keep your agent files. This
example limits changes to project rules and stops on conflicts.

```sh
agent-sync init --scope project --strategy fail
agent-sync status
agent-sync diff --only rules
agent-sync sync --only rules --dry-run
```

If the preview looks right, run `agent-sync sync --only rules`. With only a
`CLAUDE.md` present, this creates `AGENTS.md`. If both files exist and differ
on the first run, review the diff and choose which file to keep. For example,
to use Claude's rules, run

```sh
agent-sync sync --from claude --to codex --only rules --dry-run
agent-sync sync --from claude --to codex --only rules
```

**Without a configuration file, the defaults are bidirectional sync, both
project and global scopes, and the newest version on conflict.** Pass
`--scope project` to leave home-directory files alone. Use
`agent-sync --cwd /path/to/project status` to select a different working directory.

## File locations

| Category | Claude Code project | Codex project |
| --- | --- | --- |
| `rules` | `CLAUDE.md` | `AGENTS.md` |
| `skills` | `.claude/skills/<name>/` | `.codex/skills/<name>/` |
| `mcp` | `.mcp.json` | `.codex/config.toml` |
| `commands` | `.claude/commands/` | `.codex/prompts/` |

Global skills and commands use the same paths under your home directory.
Global rules live in `~/.claude/CLAUDE.md` and `~/.codex/AGENTS.md`.
Global MCP settings live in `~/.claude.json` and `~/.codex/config.toml`.

- Wrap agent-specific rules in paired markers on their own lines, such as
  `<!-- agent-sync:claude-only -->` and `<!-- /agent-sync:claude-only -->`.
  Use `codex-only` for Codex. The shared text drives change detection.
- Skills include `SKILL.md` and supporting files. Updating a skill replaces
  its non-ignored assets, including removing stale ones.
- MCP translation rewrites JSON or TOML. Comments, formatting, and unsupported
  per-server fields may be lost. A Codex `bearer_token_env_var` round-trips
  through a Claude header such as `Bearer ${API_TOKEN}`.
- `doctor` checks Claude settings and reports hooks. Sync leaves hooks and
  permissions in Claude's settings file.

## Commands

| Command | What it does |
| --- | --- |
| `agent-sync init` | Write `.agentsyncrc.json`. Use `--force` to replace it. |
| `agent-sync status --json` | Report detected files and per-item sync status. |
| `agent-sync diff --only rules,skills` | Compare Claude and Codex content. Also accepts `--json` and `--no-color`. |
| `agent-sync sync --bidirectional --strategy fail` | Apply one-sided edits and abort the whole sync on unresolved conflicts. |
| `agent-sync watch --scope project` | Sync on file changes. Use Ctrl+C to stop. |
| `agent-sync doctor --json` | Check syntax, frontmatter, broken links, and MCP environment references. Exit code 1 indicates errors. |
| `agent-sync rollback --list` | Show available snapshots and their IDs. |
| `agent-sync rollback [snapshotId]` | Restore the selected snapshot, or the latest if no ID is given. |

Use `--only` with a comma-separated list of categories on `status`, `diff`,
`sync`, or `watch`. Run `agent-sync <command> --help` for all options.

## Conflicts and recovery

The CLI searches the working directory and its parents for `.agentsyncrc.json`.
Command-line options override its defaults. In bidirectional mode,
`--strategy newest` uses modification times and favors Claude on ties.
Choose `claude` or `codex` to prefer that side on conflicts, or `fail` to stop
and review. A one-way sync overwrites differing target items.

Use `--prune` carefully. In one-way mode it removes target-only items. In
bidirectional mode it propagates deletions of previously synced items.
Preview with `--dry-run` first.

The default backup directory is `.agent-sync-backups/` in the working directory.
It retains 20 snapshots. Each snapshot covers the paths changed by that sync
and the previous `.agent-sync-state.json` comparison history. Rollback can
overwrite subsequent edits and remove files created by the sync. Stop any
watcher before restoring. Use `--no-backup` to skip creating a snapshot.

Keep backups and state out of version control. Backups, diffs, and dry-run
output can contain credentials, especially when syncing global MCP files.

## Development

```sh
npm ci
npm run typecheck
npm test
npm run build
node dist/cli.js --help
```

`npm test` builds the CLI before running Vitest, including the end-to-end tests.
The package also exports library functions such as `runSync` and `runDoctor`.

## License

[MIT](LICENSE)
