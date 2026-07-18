import type { AgentType, ItemScope, RuleBlock, RulesIR } from '../types/index.js';
import { atomicWriteFile, getMtimeMs, safeReadText, sha256 } from '../utils/index.js';

const START_MARKER_RE = /^<!--\s*agent-sync:(claude-only|codex-only)\s*-->$/;
const END_MARKER_RE = /^<!--\s*(?:\/agent-sync:(?:claude-only|codex-only)|agent-sync:end)\s*-->$/;

export function parseRuleBlocks(rawContent: string): RuleBlock[] {
  const lines = rawContent.replace(/\r\n/g, '\n').split('\n');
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

function wrapAgentBlock(type: 'claude-only' | 'codex-only', content: string): string {
  return `<!-- agent-sync:${type} -->\n${content}\n<!-- /agent-sync:${type} -->`;
}

export function serializeRulesForTarget(
  source: RulesIR,
  targetAgent: AgentType,
  existingTargetContent?: string | null,
): string {
  const targetOnlyType: 'claude-only' | 'codex-only' =
    targetAgent === 'claude' ? 'claude-only' : 'codex-only';

  // Extract any existing target-agent-only blocks from the destination file
  const preservedTargetBlocks: RuleBlock[] = existingTargetContent
    ? parseRuleBlocks(existingTargetContent).filter((b) => b.type === targetOnlyType)
    : [];

  // Also include target-agent-only blocks if they happened to exist in the source
  const sourceTargetBlocks = source.blocks.filter((b) => b.type === targetOnlyType);

  const parts: string[] = [];
  if (source.sharedContent.length > 0) {
    parts.push(source.sharedContent);
  }

  const allTargetOnly =
    preservedTargetBlocks.length > 0 ? preservedTargetBlocks : sourceTargetBlocks;

  for (const block of allTargetOnly) {
    parts.push(wrapAgentBlock(targetOnlyType, block.content));
  }

  const combined = parts.join('\n\n').trim();
  return combined.length > 0 ? `${combined}\n` : '';
}

export function writeRulesIR(
  targetPath: string,
  source: RulesIR,
  targetAgent: AgentType,
): string {
  const existing = safeReadText(targetPath);
  const serialized = serializeRulesForTarget(source, targetAgent, existing);
  atomicWriteFile(targetPath, serialized);
  return serialized;
}

