import YAML from 'yaml';

export interface ParsedMarkdown {
  hasFrontmatter: boolean;
  data: Record<string, unknown>;
  body: string;
}

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

export function parseFrontmatter(raw: string): ParsedMarkdown {
  const match = FRONTMATTER_RE.exec(raw);
  if (!match) {
    return {
      hasFrontmatter: false,
      data: {},
      body: raw,
    };
  }

  const yamlText = match[1];
  const body = raw.slice(match[0].length);
  let parsed: unknown;
  try {
    parsed = YAML.parse(yamlText);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Invalid YAML frontmatter: ${msg}`);
  }

  if (parsed === null || parsed === undefined) {
    return { hasFrontmatter: true, data: {}, body };
  }
  if (typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('YAML frontmatter must be a mapping object');
  }

  return {
    hasFrontmatter: true,
    data: parsed as Record<string, unknown>,
    body,
  };
}

export function serializeFrontmatter(data: Record<string, unknown>, body: string): string {
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) {
      cleaned[k] = v;
    }
  }

  const normalizedBody = body.replace(/^\r?\n/, '');
  if (Object.keys(cleaned).length === 0) {
    return normalizedBody.endsWith('\n') || normalizedBody.length === 0
      ? normalizedBody
      : `${normalizedBody}\n`;
  }

  const yamlStr = YAML.stringify(cleaned, { lineWidth: 100 }).trimEnd();
  const out = `---\n${yamlStr}\n---\n\n${normalizedBody}`;
  return out.endsWith('\n') ? out : `${out}\n`;
}
