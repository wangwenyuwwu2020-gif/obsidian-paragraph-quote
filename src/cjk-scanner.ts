// Adapted from CJK Emphasis Fix (https://github.com/JiayuREN1127/cjk-emphasis-fix), MIT License.
// Copyright (c) 2026 Jiayu Ren. Scanner-only subset: source rewriting is intentionally left out,
// because this plugin must never edit the user's notes.

import {
  hasCJKRelatedContent,
  isPunctuation,
  isWhitespace,
  isWhitespaceOrPunctuation,
} from './cjk';

export type EmphasisKind = 'em' | 'strong' | 'strong-em' | 'highlight' | 'strike';

export type DelimiterMarker = '*' | '=' | '~';

export interface EmphasisMatch {
  from: number;
  to: number;
  contentFrom: number;
  contentTo: number;
  delimiterLength: number;
  marker: DelimiterMarker;
  kind: EmphasisKind;
  cjkRelated: boolean;
}

export interface TextMask {
  from: number;
  to: number;
}

interface ScanPass {
  expression: RegExp;
  delimiterLength: number;
  marker: DelimiterMarker;
  kind: EmphasisKind;
}

/**
 * Order matters: longer asterisk runs must win before shorter ones.
 * Highlight and strikethrough use their own marker characters so they never
 * compete with emphasis, but they still run after it so nested markup stays
 * untouched.
 */
const SCAN_PASSES: ScanPass[] = [
  { expression: /\*\*\*(.+?)\*\*\*/g, delimiterLength: 3, marker: '*', kind: 'strong-em' },
  { expression: /\*\*(.+?)\*\*/g, delimiterLength: 2, marker: '*', kind: 'strong' },
  { expression: /\*([^*\n]+)\*/g, delimiterLength: 1, marker: '*', kind: 'em' },
  { expression: /==(.+?)==/g, delimiterLength: 2, marker: '=', kind: 'highlight' },
  { expression: /~~(.+?)~~/g, delimiterLength: 2, marker: '~', kind: 'strike' },
];

function overlaps(a: TextMask, b: TextMask): boolean {
  return a.from < b.to && b.from < a.to;
}

function isMarkerAt(text: string, index: number, marker: DelimiterMarker): boolean {
  return index >= 0 && index < text.length && text[index] === marker;
}

function findBacktickMasks(text: string): TextMask[] {
  const masks: TextMask[] = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] !== '`') {
      i++;
      continue;
    }
    let runEnd = i + 1;
    while (runEnd < text.length && text[runEnd] === '`') runEnd++;
    const delimiter = text.slice(i, runEnd);
    const close = text.indexOf(delimiter, runEnd);
    if (close === -1) {
      i = runEnd;
      continue;
    }
    masks.push({ from: i, to: close + delimiter.length });
    i = close + delimiter.length;
  }
  return masks;
}

function findDisplayMathMasks(text: string): TextMask[] {
  const masks: TextMask[] = [];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('$$', i);
    if (open === -1) break;
    const close = text.indexOf('$$', open + 2);
    if (close === -1) break;
    masks.push({ from: open, to: close + 2 });
    i = close + 2;
  }
  return masks;
}

function findMasks(text: string): TextMask[] {
  return [...findBacktickMasks(text), ...findDisplayMathMasks(text)].sort((a, b) => a.from - b.from);
}

function isValidCandidate(
  text: string,
  from: number,
  to: number,
  contentFrom: number,
  contentTo: number,
  pass: ScanPass,
): EmphasisMatch | null {
  if (contentFrom >= contentTo) return null;
  const content = text.slice(contentFrom, contentTo);
  if (/^\s/u.test(content) || /\s$/u.test(content)) return null;

  const cjkRelated = hasCJKRelatedContent(content);
  if (!cjkRelated) return null;

  const after = text.codePointAt(to);
  const relaxedClosingBoundary = cjkRelated && !isWhitespaceOrPunctuation(after);

  // A CJK-aware match accepts a non-space/non-punctuation character after a
  // punctuation-ending span. Otherwise retain the normal CommonMark boundary.
  if (!relaxedClosingBoundary && after !== undefined && !isWhitespaceOrPunctuation(after)) {
    return null;
  }

  const before = text.codePointAt(contentTo - 1);
  if (before === undefined || isWhitespace(before)) return null;

  return {
    from,
    to,
    contentFrom,
    contentTo,
    delimiterLength: pass.delimiterLength,
    marker: pass.marker,
    kind: pass.kind,
    cjkRelated,
  };
}

/**
 * Scan one segment for one delimiter type.
 * Lookbehind is avoided on purpose: iOS before 16.4 does not support it.
 */
function scanWithRegex(
  text: string,
  start: number,
  end: number,
  pass: ScanPass,
  consumed: TextMask[],
): EmphasisMatch[] {
  const segment = text.slice(start, end);
  const matches: EmphasisMatch[] = [];
  const expression = pass.expression;
  expression.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = expression.exec(segment)) !== null) {
    const from = start + match.index;
    const to = from + match[0].length;
    const range = { from, to };
    if (consumed.some((item) => overlaps(item, range))) continue;

    // Part of a longer run of the same marker, e.g. the inner `**` of `***`.
    if (isMarkerAt(text, from - 1, pass.marker) || isMarkerAt(text, to, pass.marker)) continue;

    const contentFrom = from + pass.delimiterLength;
    const contentTo = to - pass.delimiterLength;
    const candidate = isValidCandidate(text, from, to, contentFrom, contentTo, pass);
    if (!candidate) continue;

    matches.push(candidate);
    consumed.push(range);
  }
  return matches;
}

export function scanLine(text: string): { matches: EmphasisMatch[]; masks: TextMask[] } {
  const masks = findMasks(text);
  const consumed: TextMask[] = [];
  const matches: EmphasisMatch[] = [];
  const segments: TextMask[] = [];
  let cursor = 0;
  for (const mask of masks) {
    if (cursor < mask.from) segments.push({ from: cursor, to: mask.from });
    cursor = Math.max(cursor, mask.to);
  }
  if (cursor < text.length) segments.push({ from: cursor, to: text.length });

  for (const segment of segments) {
    for (const pass of SCAN_PASSES) {
      matches.push(...scanWithRegex(text, segment.from, segment.to, pass, consumed));
    }
  }

  return { matches: matches.sort((a, b) => a.from - b.from), masks };
}

export { isPunctuation };
