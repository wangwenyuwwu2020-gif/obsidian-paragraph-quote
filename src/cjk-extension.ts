// Adapted from CJK Emphasis Fix (https://github.com/JiayuREN1127/cjk-emphasis-fix), MIT License.
// Copyright (c) 2026 Jiayu Ren. Live-preview-only fix for CommonMark's CJK punctuation
// flanking issue (commonmark/commonmark-spec#650): the parser merges **...？**需 with a later
// **实践** into one oversized range and leaves literal ** inside it. We restyle the tracked
// span, hide its delimiters, and roll back the parser's excess styling. Note text is untouched.

import { ViewPlugin, ViewUpdate, Decoration, DecorationSet, EditorView } from '@codemirror/view';
import { Extension, Prec, Range } from '@codemirror/state';
import { syntaxTree } from '@codemirror/language';
import { editorLivePreviewField } from 'obsidian';
import { scanLine, EmphasisMatch } from './cjk-scanner';
import { hasCJKRelatedContent } from './cjk';

interface DocRange {
  from: number;
  to: number;
}

function collectParserEmphasis(view: EditorView): DocRange[] {
  const ranges: DocRange[] = [];
  syntaxTree(view.state).iterate({
    enter(node) {
      const name = node.name.toLowerCase();
      if (name.includes('formatting')) return;
      const isDelimited =
        name.includes('strong') ||
        name.includes('em') ||
        name.includes('highlight') ||
        name.includes('strikethrough') ||
        name.includes('strike');
      if (!isDelimited) return;
      if (name.includes('mark')) return;
      ranges.push({ from: node.from, to: node.to });
    },
  });
  return ranges;
}

/** Class names Obsidian itself uses, so themes style the span like regular emphasis. */
function classesFor(kind: EmphasisMatch['kind']): string[] {
  switch (kind) {
    case 'strong-em':
      return ['cm-strong', 'cm-em', 'cm-pq-strong-em'];
    case 'strong':
      return ['cm-strong', 'cm-pq-strong'];
    case 'highlight':
      return ['cm-highlight', 'cm-pq-highlight'];
    case 'strike':
      return ['cm-strikethrough', 'cm-pq-strike'];
    default:
      return ['cm-em', 'cm-pq-emphasis'];
  }
}

function buildDecorations(view: EditorView): DecorationSet {
  // Source mode shows raw markdown; decorations would corrupt it visually.
  const livePreview = view.state.field(editorLivePreviewField, false);
  if (livePreview === false) return Decoration.none;

  const decorations: Range<Decoration>[] = [];
  const doc = view.state.doc;
  const parserRanges = collectParserEmphasis(view);

  const marks = new Map<string, Decoration>();
  const markFor = (kind: EmphasisMatch['kind']) => {
    let mark = marks.get(kind);
    if (!mark) {
      mark = Decoration.mark({ class: classesFor(kind).join(' ') });
      marks.set(kind, mark);
    }
    return mark;
  };

  const hideMarkerMark = Decoration.mark({ class: 'cm-pq-hide-marker' });
  const plainMark = Decoration.mark({ class: 'cm-pq-plain' });
  const neutralised = new Set<string>();
  const resetParserRange = (from: number, to: number) => {
    const key = from + ':' + to;
    if (to > from && !neutralised.has(key)) {
      neutralised.add(key);
      decorations.push(plainMark.range(from, to));
    }
  };

  for (const { from, to } of view.visibleRanges) {
    const startLine = doc.lineAt(from).number;
    const endLine = doc.lineAt(to).number;

    for (let lineNumber = startLine; lineNumber <= endLine; lineNumber++) {
      const line = doc.line(lineNumber);
      const { matches } = scanLine(line.text);
      if (matches.length === 0) continue;

      const contents = matches.map((m) => ({
        from: line.from + m.contentFrom,
        to: line.from + m.contentTo,
      }));

      // The parser sometimes styles text outside any real marked span (e.g.
      // 前面**“引用”**后面 makes 后面 bold, 后面**实践**是必 makes 是必 bold).
      // Any CJK parser emphasis range beyond the scanned content is rolled back;
      // legitimate non-CJK emphasis is left to the parser.
      for (const range of parserRanges) {
        const clippedFrom = Math.max(range.from, line.from);
        const clippedTo = Math.min(range.to, line.to);
        if (clippedTo <= clippedFrom) continue;
        const piece = line.text.slice(clippedFrom - line.from, clippedTo - line.from);
        if (!hasCJKRelatedContent(piece)) continue;

        let gaps: Array<{ from: number; to: number }> = [{ from: clippedFrom, to: clippedTo }];
        for (const content of contents) {
          const next: Array<{ from: number; to: number }> = [];
          for (const gap of gaps) {
            if (content.to <= gap.from || content.from >= gap.to) {
              next.push(gap);
              continue;
            }
            if (content.from > gap.from) next.push({ from: gap.from, to: content.from });
            if (content.to < gap.to) next.push({ from: content.to, to: gap.to });
          }
          gaps = next;
        }
        for (const gap of gaps) resetParserRange(gap.from, gap.to);
      }

      for (const match of matches) {
        const mFrom = line.from + match.from;
        const mTo = line.from + match.to;
        const cFrom = line.from + match.contentFrom;
        const cTo = line.from + match.contentTo;

        // Always style the content: the syntax tree is not a reliable signal
        // that the editor rendered it, and restyling is harmless.
        decorations.push(markFor(match.kind).range(cFrom, cTo));

        const delimiter = match.delimiterLength;
        decorations.push(hideMarkerMark.range(mFrom, mFrom + delimiter));
        decorations.push(hideMarkerMark.range(mTo - delimiter, mTo));
      }
    }
  }

  decorations.sort((a, b) => a.from - b.from || a.to - b.to);
  return Decoration.set(decorations, true);
}

const cjkEmphasisViewPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildDecorations(view);
    }

    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged || update.selectionSet) {
        this.decorations = buildDecorations(update.view);
      }
    }
  },
  { decorations: (view) => view.decorations },
);

const cjkEmphasisTheme = EditorView.baseTheme({
  // Roll back the parser's excess emphasis to plain text. Doubled selector outranks
  // single-class theme rules; colours come from Obsidian's own variables.
  '.cm-pq-plain.cm-pq-plain': {
    color: 'var(--text-normal) !important',
    fontWeight: 'normal !important',
    fontStyle: 'normal !important',
    textDecoration: 'none !important',
    backgroundColor: 'transparent !important',
    textShadow: 'none !important',
    borderBottom: 'none !important',
    letterSpacing: 'normal !important',
  },
  '.cm-pq-hide-marker': {
    fontSize: '0 !important',
    overflow: 'hidden !important',
  },
});

export function cjkEmphasisExtension(): Extension {
  return [Prec.highest(cjkEmphasisViewPlugin), cjkEmphasisTheme];
}
