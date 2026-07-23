import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import type { ItemScope, McpServerIR, McpTransport } from '../types/index.js';
import { atomicWriteFile, getMtimeMs, safeReadText } from '../utils/index.js';

export interface CodexMcpEntry {
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  cwd?: string;
  url?: string;
  http_headers?: Record<string, string>;
  headers?: Record<string, string>;
  bearer_token_env_var?: string;
  enabled?: boolean;
  tool_timeout_sec?: number;
}

function toStringRecord(val: unknown): Record<string, string> | undefined {
  if (typeof val !== 'object' || val === null || Array.isArray(val)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (v !== undefined && v !== null) {
      out[k] = String(v);
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function inferCodexTransport(entry: CodexMcpEntry): McpTransport {
  if (entry.url) {
    return entry.url.endsWith('/sse') ? 'sse' : 'http';
  }
  return 'stdio';
}

export function readCodexMcpFile(
  filePath: string,
  scope: ItemScope,
): Map<string, McpServerIR> {
  const result = new Map<string, McpServerIR>();
  const raw = safeReadText(filePath);
  if (raw === null || raw.trim().length === 0) return result;

  let parsed: Record<string, unknown>;
  try {
    parsed = parseToml(raw) as Record<string, unknown>;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to parse Codex TOML at ${filePath}: ${msg}`);
  }

  const servers = parsed.mcp_servers;
  if (typeof servers !== 'object' || servers === null || Array.isArray(servers)) {
    return result;
  }

  const mtimeMs = getMtimeMs(filePath);
  for (const [name, entryRaw] of Object.entries(servers as Record<string, unknown>)) {
    if (typeof entryRaw !== 'object' || entryRaw === null || Array.isArray(entryRaw)) {
      continue;
    }
    const entry = entryRaw as CodexMcpEntry;
    const args = Array.isArray(entry.args) ? entry.args.map(String) : undefined;
    const env = toStringRecord(entry.env);
    const headers = toStringRecord(entry.http_headers ?? entry.headers) ?? {};
    if (entry.bearer_token_env_var && !headers.Authorization) {
      headers.Authorization = `Bearer \${${entry.bearer_token_env_var}}`;
    }
    const finalHeaders = Object.keys(headers).length > 0 ? headers : undefined;

    result.set(name, {
      id: name,
      name,
      scope,
      sourceAgent: 'codex',
      sourcePath: filePath,
      transport: inferCodexTransport(entry),
      command: entry.command,
      args: args && args.length > 0 ? args : undefined,
      env,
      cwd: entry.cwd,
      url: entry.url,
      headers: finalHeaders,
      enabled: typeof entry.enabled === 'boolean' ? entry.enabled : undefined,
      timeoutMs:
        typeof entry.tool_timeout_sec === 'number'
          ? Math.round(entry.tool_timeout_sec * 1000)
          : undefined,
      mtimeMs,
    });
  }

  return result;
}

export function serializeCodexMcpEntry(server: McpServerIR): Record<string, unknown> {
  const entry: Record<string, unknown> = {};
  if (server.command) entry.command = server.command;
  if (server.args && server.args.length > 0) entry.args = [...server.args];
  if (server.cwd) entry.cwd = server.cwd;
  if (server.url) entry.url = server.url;
  if (server.enabled !== undefined) entry.enabled = server.enabled;
  if (server.timeoutMs !== undefined) {
    entry.tool_timeout_sec = server.timeoutMs / 1000;
  }
  if (server.env && Object.keys(server.env).length > 0) {
    entry.env = Object.fromEntries(
      Object.entries(server.env).sort(([a], [b]) => a.localeCompare(b)),
    );
  }
  const headers = { ...server.headers };
  const token = /^Bearer \$\{([A-Za-z_][A-Za-z0-9_]*)\}$/.exec(headers.Authorization ?? '');
  if (token) {
    entry.bearer_token_env_var = token[1];
    delete headers.Authorization;
  }
  if (Object.keys(headers).length > 0) {
    entry.http_headers = Object.fromEntries(
      Object.entries(headers).sort(([a], [b]) => a.localeCompare(b)),
    );
  }
  return entry;
}

export function writeCodexMcpFile(
  filePath: string,
  servers: Map<string, McpServerIR>,
): string {
  let root: Record<string, unknown> = {};
  const existing = safeReadText(filePath);
  if (existing !== null && existing.trim().length > 0) {
    root = parseToml(existing) as Record<string, unknown>;
  }

  const mcpServers: Record<string, unknown> = {};
  for (const name of [...servers.keys()].sort()) {
    mcpServers[name] = serializeCodexMcpEntry(servers.get(name)!);
  }

  if (Object.keys(mcpServers).length > 0) {
    root.mcp_servers = mcpServers;
  } else {
    delete root.mcp_servers;
  }

  const serialized = `${stringifyToml(root).trimEnd()}\n`;
  atomicWriteFile(filePath, serialized);
  return serialized;
}
