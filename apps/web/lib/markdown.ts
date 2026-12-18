export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'strong'; children: InlineToken[] }
  | { type: 'em'; children: InlineToken[] }
  | { type: 'link'; label: string; href: string; external: boolean };

export type BlockNode =
  | { type: 'heading'; level: 1 | 2 | 3; children: InlineToken[] }
  | { type: 'paragraph'; children: InlineToken[] }
  | { type: 'codeblock'; lang: string; code: string }
  | { type: 'ul'; items: InlineToken[][] }
  | { type: 'ol'; items: InlineToken[][] };

const WORD_CHAR_RE = /[A-Za-z0-9_]/;
const ESCAPABLE_CHARS = new Set(['$', '*', '_', '`', '\\', '[', ']']);

function hasWhitespaceOrControl(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) return true;
  }
  return false;
}

export function validateSafeMarkdownHref(
  rawHref: string,
): { href: string; external: boolean } | null {
  const href = rawHref.trim();
  if (!href || hasWhitespaceOrControl(href)) return null;
  if (href.startsWith('/') && !href.startsWith('//')) {
    return { href, external: false };
  }
  if (/^https?:\/\//i.test(href)) {
    try {
      const parsed = new URL(href);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return { href: parsed.toString(), external: true };
      }
    } catch {
      return null;
    }
  }
  return null;
}

function pushText(out: InlineToken[], value: string): void {
  if (!value) return;
  const last = out[out.length - 1];
  if (last && last.type === 'text') {
    last.value += value;
  } else {
    out.push({ type: 'text', value });
  }
}

function findClosingDoubleStar(s: string, from: number): number {
  for (let i = from; i < s.length - 1; i++) {
    if (s[i] === '\\') {
      i += 1;
      continue;
    }
    if (s[i] === '`') {
      const closeTick = s.indexOf('`', i + 1);
      if (closeTick > i) {
        i = closeTick;
        continue;
      }
    }
    if (s[i] === '*' && s[i + 1] === '*' && i > from && !/\s/.test(s[i - 1]!)) {
      return i;
    }
  }
  return -1;
}

function findClosingSingleStar(s: string, from: number): number {
  for (let i = from; i < s.length; i++) {
    if (s[i] === '\\') {
      i += 1;
      continue;
    }
    if (s[i] === '`') {
      const closeTick = s.indexOf('`', i + 1);
      if (closeTick > i) {
        i = closeTick;
        continue;
      }
    }
    if (s[i] === '*' && s[i + 1] !== '*' && s[i - 1] !== '*' && i > from && !/\s/.test(s[i - 1]!)) {
      return i;
    }
  }
  return -1;
}

function findClosingWordBoundaryUnderscore(s: string, from: number): number {
  for (let i = from; i < s.length; i++) {
    if (s[i] === '\\') {
      i += 1;
      continue;
    }
    if (s[i] === '`') {
      const closeTick = s.indexOf('`', i + 1);
      if (closeTick > i) {
        i = closeTick;
        continue;
      }
    }
    if (s[i] === '_' && i > from && !/[\s_]/.test(s[i - 1]!)) {
      const next = i + 1 < s.length ? s[i + 1]! : '';
      if (!next || !WORD_CHAR_RE.test(next)) {
        return i;
      }
    }
  }
  return -1;
}

/**
 * Pure XSS-safe inline Markdown tokenizer supporting:
 * - escaped `\$`, `\*`, `\_`, `` \` ``
 * - `` `inline code` ``
 * - `**bold**`
 * - `*italic*` and word-boundary `_italic_` (preserving `snake_case` identifiers)
 * - safe `[label](https://... | /relative)` and bare `https://...` links
 */
export function parseInlineMarkdown(input: string): InlineToken[] {
  const out: InlineToken[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i]!;

    // 1. Escaped characters (e.g. `\$` -> `$`)
    if (ch === '\\' && i + 1 < input.length && ESCAPABLE_CHARS.has(input[i + 1]!)) {
      pushText(out, input[i + 1]!);
      i += 2;
      continue;
    }

    // 2. Inline code (`...`)
    if (ch === '`') {
      const end = input.indexOf('`', i + 1);
      if (end > i + 1) {
        out.push({ type: 'code', value: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // 3. Markdown link [label](url)
    if (ch === '[') {
      const closeBracket = input.indexOf(']', i + 1);
      if (closeBracket > i + 1 && input[closeBracket + 1] === '(') {
        const closeParen = input.indexOf(')', closeBracket + 2);
        if (closeParen > closeBracket + 2) {
          const label = input.slice(i + 1, closeBracket);
          const rawHref = input.slice(closeBracket + 2, closeParen);
          const safe = validateSafeMarkdownHref(rawHref);
          if (safe) {
            out.push({ type: 'link', label, href: safe.href, external: safe.external });
            i = closeParen + 1;
            continue;
          }
        }
      }
    }

    // 4. Bare http(s):// auto-link
    if (
      (ch === 'h' || ch === 'H') &&
      (input.startsWith('https://', i) || input.startsWith('http://', i))
    ) {
      const match = /^https?:\/\/[^\s<>()]+/i.exec(input.slice(i));
      if (match) {
        let rawUrl = match[0];
        while (rawUrl.length > 0 && /[.,;:!?]$/.test(rawUrl)) {
          rawUrl = rawUrl.slice(0, -1);
        }
        const safe = validateSafeMarkdownHref(rawUrl);
        if (safe) {
          out.push({ type: 'link', label: rawUrl, href: safe.href, external: true });
          i += rawUrl.length;
          continue;
        }
      }
    }

    // 5. Bold (**text**)
    if (ch === '*' && input[i + 1] === '*' && i + 2 < input.length && !/\s/.test(input[i + 2]!)) {
      const end = findClosingDoubleStar(input, i + 2);
      if (end > i + 2) {
        out.push({
          type: 'strong',
          children: parseInlineMarkdown(input.slice(i + 2, end)),
        });
        i = end + 2;
        continue;
      }
    }

    // 6. Italic (*text*)
    if (ch === '*' && input[i + 1] !== '*' && i + 1 < input.length && !/\s/.test(input[i + 1]!)) {
      const end = findClosingSingleStar(input, i + 1);
      if (end > i + 1) {
        out.push({
          type: 'em',
          children: parseInlineMarkdown(input.slice(i + 1, end)),
        });
        i = end + 1;
        continue;
      }
    }

    // 7. Word-boundary italic (_text_) — never italicizes snake_case identifiers
    if (ch === '_' && i + 1 < input.length && !/[\s_]/.test(input[i + 1]!)) {
      const prev = i > 0 ? input[i - 1]! : '';
      if (!prev || !WORD_CHAR_RE.test(prev)) {
        const end = findClosingWordBoundaryUnderscore(input, i + 1);
        if (end > i + 1) {
          out.push({
            type: 'em',
            children: parseInlineMarkdown(input.slice(i + 1, end)),
          });
          i = end + 1;
          continue;
        }
      }
    }

    pushText(out, ch);
    i += 1;
  }

  return out;
}

const HEADING_RE = /^(#{1,3})\s+(.+)$/;
const UL_ITEM_RE = /^\s*[-*]\s+(.+)$/;
const OL_ITEM_RE = /^\s*\d+\.\s+(.+)$/;

/**
 * Pure block-level Markdown parser supporting headings (#/##/###), fenced code blocks (```),
 * unordered lists (- / *), ordered lists (1.), and paragraphs.
 */
export function parseMarkdownBlocks(text: string): BlockNode[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i]!.trim().startsWith('```')) {
        codeLines.push(lines[i]!);
        i += 1;
      }
      if (i < lines.length && lines[i]!.trim().startsWith('```')) {
        i += 1;
      }
      blocks.push({ type: 'codeblock', lang, code: codeLines.join('\n') });
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = HEADING_RE.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1]!.length as 1 | 2 | 3;
      blocks.push({
        type: 'heading',
        level,
        children: parseInlineMarkdown(headingMatch[2]!.trim()),
      });
      i += 1;
      continue;
    }

    // Unordered list (- or *)
    if (UL_ITEM_RE.test(line)) {
      const items: InlineToken[][] = [];
      while (i < lines.length) {
        const m = UL_ITEM_RE.exec(lines[i]!);
        if (!m) break;
        items.push(parseInlineMarkdown(m[1]!.trim()));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list (1. 2. ...)
    if (OL_ITEM_RE.test(line)) {
      const items: InlineToken[][] = [];
      while (i < lines.length) {
        const m = OL_ITEM_RE.exec(lines[i]!);
        if (!m) break;
        items.push(parseInlineMarkdown(m[1]!.trim()));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (collect consecutive plain lines until blank line or another block opener)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i]!;
      const curTrim = cur.trim();
      if (
        !curTrim ||
        curTrim.startsWith('```') ||
        HEADING_RE.test(curTrim) ||
        UL_ITEM_RE.test(cur) ||
        OL_ITEM_RE.test(cur)
      ) {
        break;
      }
      paraLines.push(curTrim);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({
        type: 'paragraph',
        children: parseInlineMarkdown(paraLines.join(' ')),
      });
    }
  }

  return blocks;
}
