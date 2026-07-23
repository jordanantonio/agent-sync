import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  hashMcpServerIR,
  readClaudeMcpFile,
  readCodexMcpFile,
  writeClaudeMcpFile,
  writeCodexMcpFile,
} from '../../src/ir/mcp.js';

describe('MCP JSON <-> TOML translation', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-sync-mcp-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('translates Claude stdio and HTTP MCP servers to Codex TOML and back losslessly', () => {
    const claudePath = path.join(tmpDir, '.mcp.json');
    const codexPath = path.join(tmpDir, 'config.toml');

    fs.writeFileSync(
      claudePath,
      JSON.stringify(
        {
          mcpServers: {
            github: {
              command: 'npx',
              args: ['-y', '@modelcontextprotocol/server-github'],
              env: {
                GITHUB_PERSONAL_ACCESS_TOKEN: '${GITHUB_TOKEN}',
              },
            },
            linear: {
              type: 'http',
              url: 'https://mcp.linear.app/mcp',
              headers: {
                Authorization: 'Bearer ${LINEAR_API_KEY}',
              },
            },
          },
        },
        null,
        2,
      ),
      'utf8',
    );

    const claudeServers = readClaudeMcpFile(claudePath, 'project');
    expect(claudeServers.size).toBe(2);

    const tomlOut = writeCodexMcpFile(codexPath, claudeServers);
    expect(tomlOut).toContain('[mcp_servers.github]');
    expect(tomlOut).toContain('[mcp_servers.github.env]');
    expect(tomlOut).toContain('[mcp_servers.linear]');
    expect(tomlOut).toContain('bearer_token_env_var = "LINEAR_API_KEY"');
    expect(tomlOut).not.toContain('http_headers');

    const codexServers = readCodexMcpFile(codexPath, 'project');
    expect(codexServers.size).toBe(2);
    expect(hashMcpServerIR(codexServers.get('github')!)).toBe(
      hashMcpServerIR(claudeServers.get('github')!),
    );
    expect(hashMcpServerIR(codexServers.get('linear')!)).toBe(
      hashMcpServerIR(claudeServers.get('linear')!),
    );
  });

  it('keeps native bearer references, other headers, enabled state and fractional timeouts', () => {
    const codex = path.join(tmpDir, 'config.toml');
    const claude = path.join(tmpDir, '.mcp.json');
    fs.writeFileSync(codex, [
      '[mcp_servers.docs]',
      'url = "https://example.org/mcp"',
      'enabled = true',
      'tool_timeout_sec = 1.25',
      'bearer_token_env_var = "DOCS_TOKEN"',
      '[mcp_servers.docs.http_headers]',
      'Accept = "application/json"',
    ].join('\n'));

    const original = readCodexMcpFile(codex, 'project');
    writeClaudeMcpFile(claude, original);
    const translated = readClaudeMcpFile(claude, 'project');
    const toml = writeCodexMcpFile(codex, translated);
    expect(toml).toContain('bearer_token_env_var = "DOCS_TOKEN"');
    expect(toml).toContain('Accept = "application/json"');
    expect(toml).not.toContain('Authorization');
    expect(translated.get('docs')?.headers?.Authorization).toBe('Bearer ${DOCS_TOKEN}');
    expect(hashMcpServerIR(readCodexMcpFile(codex, 'project').get('docs')!))
      .toBe(hashMcpServerIR(original.get('docs')!));
  });

  it('retains literal authorization headers as HTTP headers', () => {
    const codex = path.join(tmpDir, 'config.toml');
    fs.writeFileSync(codex, '[mcp_servers.docs.http_headers]\nAuthorization = "Bearer literal"\n');
    const toml = writeCodexMcpFile(codex, readCodexMcpFile(codex, 'project'));
    expect(toml).toContain('Authorization = "Bearer literal"');
    expect(toml).not.toContain('bearer_token_env_var');
  });

  it('preserves unrelated keys in ~/.claude.json and config.toml', () => {
    const claudeJson = path.join(tmpDir, '.claude.json');
    const codexToml = path.join(tmpDir, 'config.toml');

    fs.writeFileSync(
      claudeJson,
      JSON.stringify({ theme: 'dark', numStartups: 12, mcpServers: {} }, null, 2),
      'utf8',
    );
    fs.writeFileSync(
      codexToml,
      'model = "o3"\napproval_policy = "on-request"\n\n[mcp_servers.fs]\ncommand = "mcp-fs"\nargs = ["/tmp"]\n',
      'utf8',
    );

    const codexServers = readCodexMcpFile(codexToml, 'global');
    writeClaudeMcpFile(claudeJson, codexServers);

    const updatedClaude = JSON.parse(fs.readFileSync(claudeJson, 'utf8'));
    expect(updatedClaude.theme).toBe('dark');
    expect(updatedClaude.numStartups).toBe(12);
    expect(updatedClaude.mcpServers.fs.command).toBe('mcp-fs');

    const updatedToml = writeCodexMcpFile(codexToml, codexServers);
    expect(updatedToml).toContain('model = "o3"');
    expect(updatedToml).toContain('approval_policy = "on-request"');
  });

  it('translates Codex bearer_token_env_var into Authorization Bearer header', () => {
    const codexToml = path.join(tmpDir, 'bearer.toml');
    fs.writeFileSync(
      codexToml,
      '[mcp_servers.notion]\nurl = "https://mcp.notion.com/mcp"\nbearer_token_env_var = "NOTION_TOKEN"\n',
      'utf8',
    );
    const servers = readCodexMcpFile(codexToml, 'project');
    expect(servers.get('notion')?.headers?.Authorization).toBe('Bearer ${NOTION_TOKEN}');
  });
});
