# agent-sync

Sync skills, rules, MCP servers, and configurations between **Claude Code** and **Codex**.

## Features

- Auto-discover project and global configurations for Claude Code and Codex
- Bidirectional sync with 3-way conflict detection and resolution strategies
- Lossless translation between `CLAUDE.md` ↔ `AGENTS.md`, skills (`SKILL.md`), JSON ↔ TOML MCP server configs, and slash commands ↔ Codex prompts
- Dry-run diff previews, live file watching, configuration diagnostics (`doctor`), and automatic timestamped backups with `rollback`

## License

MIT
