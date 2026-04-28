import type { AgentType, ItemScope, RuleBlock, RulesIR } from '../types/index.js';
import { getMtimeMs, safeReadText, sha256 } from '../utils/index.js';

const START_MARKER_RE = /^<!--\s*agent-sync:(claude-only|codex-only)\s*-->$/;
const END_MARKER_RE = /^<!--\s*(?:\/agent-sync:(?:claude-only|codex-only)|agent-sync:end)\s*-->$/;

export function parseRuleBlocks(rawContent: string): RuleBlock[] {
  const lines = rawContent.split('\n');
  const blocks: RuleBlock[] = [];
  let currentType: RuleBlock['type'] = 'shared';
  let buffer: string[] = [];

  const flush = () => {
    if (buffer.length > 0) {
      blocks.push({
        type: currentType,
        content: buffer.join('\n'),
      });
      buffer = [];
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const startMatch = START_MARKER_RE.exec(trimmed);
    if (startMatch && currentType === 'shared') {
      flush();
      currentType = startMatch[1] as 'claude-only' | 'codex-only';
      continue;
    }
    if (END_MARKER_RE.test(trimmed) && currentType !== 'shared') {
      flush();
      currentType = 'shared';
      continue;
    }
    buffer.push(line);
  }

  flush();
  return blocks;
}

export function extractSharedRulesContent(blocks: readonly RuleBlock[]): string {
  return blocks
    .filter((b) => b.type === 'shared')
    .map((b) => b.content)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function readRulesIR(
  filePath: string,
  agent: AgentType,
  scope: ItemScope,
): RulesIR | null {
  const rawContent = safeReadText(filePath);
  if (rawContent === null) return null;

  const blocks = parseRuleBlocks(rawContent);
  const sharedContent = extractSharedRulesContent(blocks);

  return {
    id: 'rules',
    scope,
    sourceAgent: agent,
    sourcePath: filePath,
    sharedContent,
    blocks,
    rawContent,
    mtimeMs: getMtimeMs(filePath),
  };
}

export function hashRulesIR(rules: RulesIR): string {
  return sha256(rules.sharedContent);
}
