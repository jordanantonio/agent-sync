import type { ItemScope, McpServerIR, McpTransport } from '../types/index.js';
import { atomicWriteFile, getMtimeMs, safeReadText } from '../utils/index.js';

export interface ClaudeMcpEntry {
  type?: 'stdio' | 'http' | 'sse';
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  cwd?: string;
  url?: string;
  headers?: Record<string, string>;
  disabled?: boolean;
  timeout?: number;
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

export function inferTransport(entry: ClaudeMcpEntry): McpTransport {
  if (entry.type === 'http' || entry.type === 'sse' || entry.type === 'stdio') {
    return entry.type;
  }
  if (entry.url) {
    return entry.url.endsWith('/sse') ? 'sse' : 'http';
  }
  return 'stdio';
}

export function readClaudeMcpFile(
  filePath: string,
  scope: ItemScope,
): Map<string, McpServerIR> {
  const result = new Map<string, McpServerIR>();
  const raw = safeReadText(filePath);
  if (raw === null) return result;

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to parse Claude MCP JSON at ${filePath}: ${msg}`);
  }

  const servers = parsed.mcpServers;
  if (typeof servers !== 'object' || servers === null || Array.isArray(servers)) {
    return result;
  }

  const mtimeMs = getMtimeMs(filePath);
  for (const [name, entryRaw] of Object.entries(servers as Record<string, unknown>)) {
    if (typeof entryRaw !== 'object' || entryRaw === null || Array.isArray(entryRaw)) {
      continue;
    }
    const entry = entryRaw as ClaudeMcpEntry;
    const transport = inferTransport(entry);
    const args = Array.isArray(entry.args) ? entry.args.map(String) : undefined;
    const env = toStringRecord(entry.env);
    const headers = toStringRecord(entry.headers);

    result.set(name, {
      id: name,
      name,
      scope,
      sourceAgent: 'claude',
      sourcePath: filePath,
      transport,
      command: entry.command,
      args: args && args.length > 0 ? args : undefined,
      env,
      cwd: entry.cwd,
      url: entry.url,
      headers,
      enabled: entry.disabled === undefined ? undefined : !entry.disabled,
      timeoutMs: typeof entry.timeout === 'number' ? entry.timeout : undefined,
      mtimeMs,
    });
  }

  return result;
}

export function serializeClaudeMcpEntry(server: McpServerIR): ClaudeMcpEntry {
  const entry: ClaudeMcpEntry = {};
  if (server.transport !== 'stdio') {
    entry.type = server.transport;
  }
  if (server.command) entry.command = server.command;
  if (server.args && server.args.length > 0) entry.args = [...server.args];
  if (server.env && Object.keys(server.env).length > 0) {
    entry.env = Object.fromEntries(
      Object.entries(server.env).sort(([a], [b]) => a.localeCompare(b)),
    );
  }
  if (server.cwd) entry.cwd = server.cwd;
  if (server.url) entry.url = server.url;
  if (server.headers && Object.keys(server.headers).length > 0) {
    entry.headers = Object.fromEntries(
      Object.entries(server.headers).sort(([a], [b]) => a.localeCompare(b)),
    );
  }
  if (server.enabled !== undefined) {
    entry.disabled = !server.enabled;
  }
  if (server.timeoutMs !== undefined) {
    entry.timeout = server.timeoutMs;
  }
  return entry;
}

export function writeClaudeMcpFile(
  filePath: string,
  servers: Map<string, McpServerIR>,
): string {
  let root: Record<string, unknown> = {};
  const existing = safeReadText(filePath);
  if (existing !== null && existing.trim().length > 0) {
    root = JSON.parse(existing) as Record<string, unknown>;
  }

  const mcpServers: Record<string, ClaudeMcpEntry> = {};
  for (const name of [...servers.keys()].sort()) {
    mcpServers[name] = serializeClaudeMcpEntry(servers.get(name)!);
  }

  root.mcpServers = mcpServers;
  const serialized = `${JSON.stringify(root, null, 2)}\n`;
  atomicWriteFile(filePath, serialized);
  return serialized;
}
