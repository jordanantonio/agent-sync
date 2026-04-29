import type { AgentType, ItemScope, McpServerIR } from '../types/index.js';
import { hashObject } from '../utils/index.js';
import {
  readClaudeMcpFile,
  serializeClaudeMcpEntry,
  writeClaudeMcpFile,
} from './mcp-claude.js';
import {
  readCodexMcpFile,
  serializeCodexMcpEntry,
  writeCodexMcpFile,
} from './mcp-codex.js';

export {
  readClaudeMcpFile,
  serializeClaudeMcpEntry,
  writeClaudeMcpFile,
  readCodexMcpFile,
  serializeCodexMcpEntry,
  writeCodexMcpFile,
};

export function readMcpServers(
  filePath: string,
  agent: AgentType,
  scope: ItemScope,
): Map<string, McpServerIR> {
  return agent === 'claude'
    ? readClaudeMcpFile(filePath, scope)
    : readCodexMcpFile(filePath, scope);
}

export function writeMcpServers(
  filePath: string,
  servers: Map<string, McpServerIR>,
  targetAgent: AgentType,
): string {
  return targetAgent === 'claude'
    ? writeClaudeMcpFile(filePath, servers)
    : writeCodexMcpFile(filePath, servers);
}

export function hashMcpServerIR(server: McpServerIR): string {
  return hashObject({
    name: server.name,
    transport: server.transport,
    command: server.command,
    args: server.args,
    env: server.env,
    cwd: server.cwd,
    url: server.url,
    headers: server.headers,
    enabled: server.enabled,
    timeoutMs: server.timeoutMs,
  });
}

export function formatMcpServerForDiff(server: McpServerIR): string {
  const payload = {
    name: server.name,
    transport: server.transport,
    ...(server.command ? { command: server.command } : {}),
    ...(server.args ? { args: server.args } : {}),
    ...(server.cwd ? { cwd: server.cwd } : {}),
    ...(server.url ? { url: server.url } : {}),
    ...(server.env ? { env: server.env } : {}),
    ...(server.headers ? { headers: server.headers } : {}),
    ...(server.enabled !== undefined ? { enabled: server.enabled } : {}),
    ...(server.timeoutMs !== undefined ? { timeoutMs: server.timeoutMs } : {}),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}
