export const BLOCK_ID_PREFIX = 'pq-';

export type BlockKind =
  | 'paragraph'
  | 'heading'
  | 'list-item'
  | 'code'
  | 'table'
  | 'blockquote'
  | 'math'
  | 'html'
  | 'hr';

export type AnchorType = 'append-line' | 'append-after' | 'append-quote-line';

export interface Anchor {
  type: AnchorType;
  /** 0-based line number in the source file. */
  line: number;
}

export interface SourceBlock {
  index: number;
  kind: BlockKind;
  startLine: number;
  endLine: number;
  /** Raw markdown for the block (standalone trailing ^id lines are excluded). */
  raw: string;
  existingId: string | null;
  anchor: Anchor | null;
}

export interface QuoteTarget {
  linkPath: string;
  subpath: string;
  blockId: string | null;
}

const ID_BODY = '[A-Za-z0-9][A-Za-z0-9-]*';
const STANDALONE_ID_RE = new RegExp('^\\s*\\^(' + ID_BODY + ')\\s*$');
const TRAILING_ID_RE = new RegExp('(?:^|[^\\p{L}\\p{N}])\\^(' + ID_BODY + ')$', 'u');
const ATX_HEADING_RE = /^ {0,3}#{1,6}(?:[ \t]|$)/;
const HR_RE = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const BLOCKQUOTE_RE = /^ {0,3}>/;
const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const FENCE_CLOSE_RE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;
const TABLE_DELIM_RE = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/;
const LIST_MARKER_LINE_RE = /^\s*(?:[-+*]|\d{1,9}[.)])(?:\s+|$)/;

function matchFenceOpen(line: string): { char: string; len: number } | null {
  const m = FENCE_OPEN_RE.exec(line);
  if (!m) return null;
  const fence = m[1];
  // CommonMark: a backtick fence's info string cannot contain a backtick.
  if (fence[0] === '`' && m[2].includes('`')) return null;
  return { char: fence[0], len: fence.length };
}

function isFenceClose(line: string, char: string, len: number): boolean {
  const m = FENCE_CLOSE_RE.exec(line);
  return !!m && m[1][0] === char && m[1].length >= len;
}

function isStandaloneBlockIdLine(line: string): boolean {
  return STANDALONE_ID_RE.test(line.replace(/^\uFEFF/, ''));
}

function standaloneBlockId(line: string): string | null {
  const m = STANDALONE_ID_RE.exec(line.replace(/^\uFEFF/, ''));
  return m ? m[1] : null;
}

/** Extracts a trailing Obsidian block id. Like Obsidian, ^ must follow line start, whitespace, or punctuation (not a letter/digit). */
export function trailingBlockId(line: string): string | null {
  const trimmed = line.replace(/[ \t]+$/, '');
  const m = TRAILING_ID_RE.exec(trimmed);
  return m ? m[1] : null;
}

function expandTabs(line: string): string {
  return line.replace(/\t/g, '    ');
}

export function indentWidth(line: string): number {
  const m = /^ */.exec(expandTabs(line));
  return m ? m[0].length : 0;
}

function matchTopLevelListMarker(line: string): { rest: string } | null {
  const expanded = expandTabs(line);
  const m = /^ {0,3}(?:[-+*]|\d{1,9}[.)])(?:[ \t]+(.*)|[ \t]*)$/.exec(expanded);
  return m ? { rest: m[1] ?? '' } : null;
}

function listLineHasText(line: string): boolean {
  const expanded = expandTabs(line);
  const stripped = expanded
    .replace(/^\s*(?:[-+*]|\d{1,9}[.)])\s+/, '')
    .replace(/^\[[ xX]\]\s+/, '')
    .trim();
  return stripped.length > 0;
}

function isTableStart(lines: string[], index: number): boolean {
  return (
    index + 1 < lines.length &&
    lines[index].includes('|') &&
    TABLE_DELIM_RE.test(lines[index + 1])
  );
}

function isParagraphBlockStart(lines: string[], index: number): boolean {
  const line = lines[index];
  if (!line.trim()) return true;
  if (isStandaloneBlockIdLine(line)) return true;
  if (matchFenceOpen(line)) return true;
  if (/^\s*\$\$/.test(line)) return true;
  if (ATX_HEADING_RE.test(line)) return true;
  if (HR_RE.test(line)) return true;
  if (BLOCKQUOTE_RE.test(line)) return true;
  if (matchTopLevelListMarker(line)) return true;
  if (isTableStart(lines, index)) return true;
  if (/^ {0,3}</.test(line)) return true;
  return false;
}

function pushBlock(
  blocks: SourceBlock[],
  kind: BlockKind,
  startLine: number,
  endLine: number,
  raw: string,
  existingId: string | null,
  anchor: Anchor | null,
): void {
  blocks.push({ index: blocks.length, kind, startLine, endLine, raw, existingId, anchor });
}

/**
 * Splits markdown into preview/selection blocks and records how to attach a block id.
 * Line numbers refer to the original content (0-based). Frontmatter is skipped.
 */
export function parseSourceBlocks(content: string): SourceBlock[] {
  const lines = content.replace(/\r\n?/g, '\n').split('\n');
  const blocks: SourceBlock[] = [];
  let i = 0;

  // YAML frontmatter is not selectable content.
  if (lines.length > 0 && lines[0].replace(/^\uFEFF/, '').trim() === '---') {
    for (let j = 1; j < lines.length; j++) {
      if (/^(---|\.\.\.)\s*$/.test(lines[j])) {
        i = j + 1;
        break;
      }
    }
  }

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (isStandaloneBlockIdLine(line)) {
      i++;
      continue;
    }

    // Fenced code block.
    const fence = matchFenceOpen(line);
    if (fence) {
      const start = i;
      let end = lines.length - 1;
      let closed = false;
      for (let j = i + 1; j < lines.length; j++) {
        if (isFenceClose(lines[j], fence.char, fence.len)) {
          end = j;
          closed = true;
          break;
        }
      }
      let existingId: string | null = null;
      let next = end + 1;
      if (closed && next < lines.length) {
        const id = standaloneBlockId(lines[next]);
        if (id) {
          existingId = id;
          next++;
        }
      }
      pushBlock(
        blocks,
        'code',
        start,
        end,
        lines.slice(start, end + 1).join('\n'),
        existingId,
        closed && !existingId ? { type: 'append-after', line: end } : null,
      );
      i = next;
      continue;
    }

    // Display math block.
    if (/^\s*\$\$/.test(line)) {
      const start = i;
      let end = i;
      let closed = false;
      const afterOpen = line.trim().slice(2);
      if (afterOpen.includes('$$')) {
        closed = true;
      } else {
        for (let j = i + 1; j < lines.length; j++) {
          if (lines[j].includes('$$')) {
            end = j;
            closed = true;
            break;
          }
        }
        if (!closed) end = lines.length - 1;
      }
      let existingId: string | null = null;
      let next = end + 1;
      if (closed && next < lines.length) {
        const id = standaloneBlockId(lines[next]);
        if (id) {
          existingId = id;
          next++;
        }
      }
      pushBlock(
        blocks,
        'math',
        start,
        end,
        lines.slice(start, end + 1).join('\n'),
        existingId,
        closed && !existingId ? { type: 'append-after', line: end } : null,
      );
      i = next;
      continue;
    }

    // ATX heading.
    if (ATX_HEADING_RE.test(line)) {
      const existingId = trailingBlockId(line);
      pushBlock(
        blocks,
        'heading',
        i,
        i,
        line,
        existingId,
        existingId ? null : { type: 'append-line', line: i },
      );
      i++;
      continue;
    }

    // Thematic break.
    if (HR_RE.test(line)) {
      pushBlock(blocks, 'hr', i, i, line, null, null);
      i++;
      continue;
    }

    // Blockquote / callout.
    if (BLOCKQUOTE_RE.test(line)) {
      const start = i;
      let j = i + 1;
      while (j < lines.length && BLOCKQUOTE_RE.test(lines[j])) j++;
      const end = j - 1;
      const existingId = trailingBlockId(lines[end]);
      pushBlock(
        blocks,
        'blockquote',
        start,
        end,
        lines.slice(start, end + 1).join('\n'),
        existingId,
        existingId ? null : { type: 'append-quote-line', line: end },
      );
      i = j;
      continue;
    }

    // One top-level list item (including its indented continuation / nested list).
    const listMarker = matchTopLevelListMarker(line);
    if (listMarker) {
      const start = i;
      const baseIndent = indentWidth(line);
      let end = i;
      let j = i + 1;
      while (j < lines.length) {
        const cur = lines[j];
        if (!cur.trim()) {
          let k = j;
          while (k < lines.length && !lines[k].trim()) k++;
          if (k < lines.length && indentWidth(lines[k]) > baseIndent) {
            j = k;
            continue;
          }
          break;
        }
        if (indentWidth(cur) > baseIndent) {
          end = j;
          j++;
          continue;
        }
        break;
      }
      const rawLines = lines.slice(start, end + 1);
      let anchorLine = start;
      for (let k = start; k <= end; k++) {
        if (listLineHasText(lines[k])) {
          anchorLine = k;
          break;
        }
      }
      let existingId = trailingBlockId(lines[anchorLine]);
      if (!existingId) {
        const hasNestedList = rawLines.slice(1).some((l) => LIST_MARKER_LINE_RE.test(l));
        if (!hasNestedList) existingId = trailingBlockId(lines[end]);
      }
      pushBlock(
        blocks,
        'list-item',
        start,
        end,
        rawLines.join('\n'),
        existingId,
        existingId ? null : { type: 'append-line', line: anchorLine },
      );
      i = end + 1;
      // A blank line can sit between this item and the next top-level item; it is skipped by the main loop.
      continue;
    }

    // GFM table.
    if (isTableStart(lines, i)) {
      const start = i;
      let j = i + 2;
      while (j < lines.length && lines[j].trim() && lines[j].includes('|')) j++;
      const end = j - 1;
      let existingId: string | null = null;
      let next = end + 1;
      if (next < lines.length) {
        const id = standaloneBlockId(lines[next]);
        if (id) {
          existingId = id;
          next++;
        }
      }
      pushBlock(
        blocks,
        'table',
        start,
        end,
        lines.slice(start, end + 1).join('\n'),
        existingId,
        existingId ? null : { type: 'append-after', line: end },
      );
      i = next;
      continue;
    }

    // Top-level HTML block.
    if (/^ {0,3}</.test(line)) {
      const start = i;
      let j = i + 1;
      while (j < lines.length && lines[j].trim()) j++;
      const end = j - 1;
      let existingId: string | null = null;
      let next = end + 1;
      if (next < lines.length) {
        const id = standaloneBlockId(lines[next]);
        if (id) {
          existingId = id;
          next++;
        }
      }
      pushBlock(
        blocks,
        'html',
        start,
        end,
        lines.slice(start, end + 1).join('\n'),
        existingId,
        existingId ? null : { type: 'append-after', line: end },
      );
      i = next;
      continue;
    }

    // Paragraph.
    const start = i;
    let j = i + 1;
    while (j < lines.length && !isParagraphBlockStart(lines, j)) j++;
    let end = j - 1;
    let existingId = trailingBlockId(lines[end]);
    let next = j;
    if (!existingId && j < lines.length && isStandaloneBlockIdLine(lines[j])) {
      existingId = standaloneBlockId(lines[j]);
      next = j + 1;
    }
    pushBlock(
      blocks,
      'paragraph',
      start,
      end,
      lines.slice(start, end + 1).join('\n'),
      existingId,
      existingId ? null : { type: 'append-line', line: end },
    );
    i = next;
  }

  return blocks;
}

export function generateBlockId(content: string, random: () => number = Math.random): string {
  for (let attempt = 0; attempt < 30; attempt++) {
    let suffix = '';
    for (let k = 0; k < 6; k++) {
      suffix += Math.min(35, Math.floor(random() * 36)).toString(36);
    }
    const id = BLOCK_ID_PREFIX + suffix;
    const re = new RegExp('\\^' + id + '(?=\\s|$)', 'm');
    if (!re.test(content)) return id;
  }
  throw new Error('Unable to generate a unique block id');
}

interface LineWithEol {
  text: string;
  eol: string;
}

function splitWithEols(content: string): LineWithEol[] {
  const tokens = content.split(/(\r?\n)/);
  const lines: LineWithEol[] = [];
  for (let i = 0; i < tokens.length; i += 2) {
    lines.push({ text: tokens[i], eol: tokens[i + 1] ?? '' });
  }
  return lines;
}

/**
 * Adds a block id without touching any other line. Existing line endings are preserved.
 * This only edits content in memory; callers persist it through Vault.process.
 */
export function addBlockId(content: string, block: SourceBlock, id: string): string {
  if (!block.anchor) return content;
  const lines = splitWithEols(content);
  const { type, line } = block.anchor;
  if (line < 0 || line >= lines.length) return content;
  const defaultEol = content.includes('\r\n') ? '\r\n' : '\n';

  if (type === 'append-line') {
    lines[line].text = lines[line].text.replace(/[ \t]+$/, '') + ' ^' + id;
  } else {
    const newText = type === 'append-quote-line' ? '> ^' + id : '^' + id;
    if (lines[line].eol) {
      lines.splice(line + 1, 0, { text: newText, eol: lines[line].eol });
    } else {
      lines[line].eol = defaultEol;
      lines.splice(line + 1, 0, { text: newText, eol: '' });
    }
  }
  return lines.map((l) => l.text + l.eol).join('');
}

export interface InsertionPlan {
  /** Text to insert at [fromOffset, toOffset). */
  text: string;
  /** Cursor offset in the document after the insertion. */
  cursorOffset: number;
}

/**
 * Ensures the quote callout is its own block with blank lines around it and leaves the cursor
 * on an empty line below the quote, separated from both the quote and any following text.
 */
export function planQuoteInsertion(
  doc: string,
  fromOffset: number,
  toOffset: number,
  quoteBlock: string,
): InsertionPlan {
  const from = Math.max(0, Math.min(fromOffset, doc.length));
  const to = Math.max(from, Math.min(toOffset, doc.length));
  const before = doc.slice(0, from);
  const after = doc.slice(to);

  const prefix = before.length === 0 ? '' : before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';

  let newlinesAfter: number;
  if (after.trim().length === 0) {
    newlinesAfter = 2;
  } else {
    let leading = 0;
    while (leading < after.length && after.charCodeAt(leading) === 10) leading++;
    // quote line end + blank separator + cursor line end + blank separator before following text
    newlinesAfter = Math.max(0, 4 - leading);
  }

  const text = prefix + quoteBlock + '\n'.repeat(newlinesAfter);
  const cursorOffset = from + prefix.length + quoteBlock.length + 2;
  return { text, cursorOffset };
}

export function parseQuoteHref(href: string): QuoteTarget {
  let raw = (href || '').trim();
  if (raw.startsWith('[[') && raw.endsWith(']]')) raw = raw.slice(2, -2);
  raw = raw.split('|')[0];
  const hash = raw.indexOf('#');
  const pathPart = hash === -1 ? raw : raw.slice(0, hash);
  const subpath = hash === -1 ? '' : raw.slice(hash + 1).trim();
  const linkPath = pathPart
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\.md$/i, '')
    .trim();
  const m = new RegExp('^\\^(' + ID_BODY + ')$').exec(subpath);
  return { linkPath, subpath, blockId: m ? m[1] : null };
}

export interface QuoteCalloutInput {
  linkPath: string;
  title: string;
  id: string | null;
  text: string;
}

export function formatQuoteCallout(input: QuoteCalloutInput): string {
  const alias =
    input.title
      .replace(/[\[\]|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || '未命名';
  const target = input.id ? input.linkPath + '#^' + input.id : input.linkPath;
  const body = cleanSelectedText(input.text);
  if (!body) return '';
  const lines = ['> [!para-quote] 引自 [[' + target + '|' + alias + ']]'];
  for (const line of body.split('\n')) {
    lines.push(line.length ? '> ' + line : '>');
  }
  return lines.join('\n');
}

/** Normalizes DOM selection text while keeping paragraph/line breaks. */
export function cleanSelectedText(raw: string): string {
  const lines = raw
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t\f\v]+/g, ' ').trim());
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  const out: string[] = [];
  for (const line of lines) {
    if (!line && out.length && out[out.length - 1] === '') continue;
    out.push(line);
  }
  return out.join('\n');
}

function wikilinkDisplay(inner: string): string {
  const [targetPart, aliasPart] = inner.split('|');
  if (aliasPart !== undefined) return aliasPart.trim();
  const target = targetPart.replace(/^!/, '');
  const [note, heading] = target.split('#');
  return heading ? (note ? note.trim() + ' ' + heading.trim() : heading.trim()) : note.trim();
}

/** Approximate plain text of a block, used only for the missing-block-id fallback. */
export function markdownToPlainText(markdown: string): string {
  const out: string[] = [];
  for (let line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    if (matchFenceOpen(line)) continue;
    if (FENCE_CLOSE_RE.test(line)) continue;
    if (isStandaloneBlockIdLine(line)) continue;
    line = line.replace(/^(\s{0,3}>\s?)+/, '');
    if (/^\s*\^[A-Za-z0-9][A-Za-z0-9-]*\s*$/.test(line)) continue;
    line = line.replace(/^ {0,3}#{1,6}[ \t]+/, '');
    line = line.replace(/^\s{0,3}(?:[-+*]|\d{1,9}[.)])[ \t]+/, '');
    line = line.replace(/^\[[ xX]\][ \t]+/, '');
    line = line.replace(new RegExp('[ \\t]\\^' + ID_BODY + '[ \\t]*$'), '');
    line = line.replace(/!\[\[([^\]]+)\]\]/g, (_m, inner: string) => wikilinkDisplay(inner));
    line = line.replace(/\[\[([^\]]+)\]\]/g, (_m, inner: string) => wikilinkDisplay(inner));
    line = line.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
    line = line.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
    line = line.replace(/<\/?[A-Za-z][^>]*>/g, '');
    line = line.replace(/(\*\*|__|~~|==)(.+?)\1/g, '$2');
    line = line.replace(/`([^`]+)`/g, '$1');
    out.push(line);
  }
  return out.join('\n');
}

export function normalizeLoose(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\u00a0\u200b]+/g, '');
}

/** Fallback locator: find the block containing the first quoted paragraph's plain text. */
export function findBlockForQuote(blocks: SourceBlock[], quoteText: string): SourceBlock | null {
  const cleaned = cleanSelectedText(quoteText);
  const firstParagraph = cleaned.split(/\n\s*\n/)[0] || '';
  const needle = normalizeLoose(markdownToPlainText(firstParagraph));
  if (!needle) return null;
  let best: SourceBlock | null = null;
  let bestScore = 0;
  for (const block of blocks) {
    if (block.kind === 'hr') continue;
    const plain = normalizeLoose(markdownToPlainText(block.raw));
    if (!plain) continue;
    let score = 0;
    if (plain.includes(needle)) score = needle.length / plain.length;
    else if (needle.includes(plain) && plain.length >= 4) score = plain.length / needle.length / 2;
    if (score > bestScore) {
      best = block;
      bestScore = score;
    }
  }
  return best;
}

/** Maps a preview-time block to its current counterpart after the file may have changed. */
export function findAnchorBlock(
  blocks: SourceBlock[],
  captured: SourceBlock,
  quoteText: string,
): SourceBlock | null {
  if (captured.existingId) {
    const byId = blocks.find((b) => b.existingId === captured.existingId);
    if (byId) return byId;
  }
  const sameLine = blocks.find(
    (b) => b.startLine === captured.startLine && b.kind === captured.kind && b.raw === captured.raw,
  );
  if (sameLine) return sameLine;
  const sameRaw = blocks.filter((b) => b.raw === captured.raw);
  if (sameRaw.length === 1) return sameRaw[0];
  if (sameRaw.length > 1) {
    return sameRaw.reduce((a, b) =>
      Math.abs(a.startLine - captured.startLine) <= Math.abs(b.startLine - captured.startLine) ? a : b,
    );
  }
  return findBlockForQuote(blocks, quoteText);
}
