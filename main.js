"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => ParagraphQuotePlugin,
  insertQuoteIntoEditor: () => insertQuoteIntoEditor
});
module.exports = __toCommonJS(main_exports);
var import_obsidian2 = require("obsidian");

// src/locator.ts
var BLOCK_ID_PREFIX = "pq-";
var ID_BODY = "[A-Za-z0-9][A-Za-z0-9-]*";
var STANDALONE_ID_RE = new RegExp("^\\s*\\^(" + ID_BODY + ")\\s*$");
var TRAILING_ID_RE = new RegExp("(?:^|[^\\p{L}\\p{N}])\\^(" + ID_BODY + ")$", "u");
var ATX_HEADING_RE = /^ {0,3}#{1,6}(?:[ \t]|$)/;
var HR_RE = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
var BLOCKQUOTE_RE = /^ {0,3}>/;
var FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
var FENCE_CLOSE_RE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;
var TABLE_DELIM_RE = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/;
var LIST_MARKER_LINE_RE = /^\s*(?:[-+*]|\d{1,9}[.)])(?:\s+|$)/;
function matchFenceOpen(line) {
  const m = FENCE_OPEN_RE.exec(line);
  if (!m) return null;
  const fence = m[1];
  if (fence[0] === "`" && m[2].includes("`")) return null;
  return { char: fence[0], len: fence.length };
}
function isFenceClose(line, char, len) {
  const m = FENCE_CLOSE_RE.exec(line);
  return !!m && m[1][0] === char && m[1].length >= len;
}
function isStandaloneBlockIdLine(line) {
  return STANDALONE_ID_RE.test(line.replace(/^\uFEFF/, ""));
}
function standaloneBlockId(line) {
  const m = STANDALONE_ID_RE.exec(line.replace(/^\uFEFF/, ""));
  return m ? m[1] : null;
}
function trailingBlockId(line) {
  const trimmed = line.replace(/[ \t]+$/, "");
  const m = TRAILING_ID_RE.exec(trimmed);
  return m ? m[1] : null;
}
function expandTabs(line) {
  return line.replace(/\t/g, "    ");
}
function indentWidth(line) {
  const m = /^ */.exec(expandTabs(line));
  return m ? m[0].length : 0;
}
function matchTopLevelListMarker(line) {
  const expanded = expandTabs(line);
  const m = /^ {0,3}(?:[-+*]|\d{1,9}[.)])(?:[ \t]+(.*)|[ \t]*)$/.exec(expanded);
  return m ? { rest: m[1] ?? "" } : null;
}
function listLineHasText(line) {
  const expanded = expandTabs(line);
  const stripped = expanded.replace(/^\s*(?:[-+*]|\d{1,9}[.)])\s+/, "").replace(/^\[[ xX]\]\s+/, "").trim();
  return stripped.length > 0;
}
function isTableStart(lines, index) {
  return index + 1 < lines.length && lines[index].includes("|") && TABLE_DELIM_RE.test(lines[index + 1]);
}
function isParagraphBlockStart(lines, index) {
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
function pushBlock(blocks, kind, startLine, endLine, raw, existingId, anchor) {
  blocks.push({ index: blocks.length, kind, startLine, endLine, raw, existingId, anchor });
}
function parseSourceBlocks(content) {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let i = 0;
  if (lines.length > 0 && lines[0].replace(/^\uFEFF/, "").trim() === "---") {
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
    const fence = matchFenceOpen(line);
    if (fence) {
      const start2 = i;
      let end2 = lines.length - 1;
      let closed = false;
      for (let j2 = i + 1; j2 < lines.length; j2++) {
        if (isFenceClose(lines[j2], fence.char, fence.len)) {
          end2 = j2;
          closed = true;
          break;
        }
      }
      let existingId2 = null;
      let next2 = end2 + 1;
      if (closed && next2 < lines.length) {
        const id = standaloneBlockId(lines[next2]);
        if (id) {
          existingId2 = id;
          next2++;
        }
      }
      pushBlock(
        blocks,
        "code",
        start2,
        end2,
        lines.slice(start2, end2 + 1).join("\n"),
        existingId2,
        closed && !existingId2 ? { type: "append-after", line: end2 } : null
      );
      i = next2;
      continue;
    }
    if (/^\s*\$\$/.test(line)) {
      const start2 = i;
      let end2 = i;
      let closed = false;
      const afterOpen = line.trim().slice(2);
      if (afterOpen.includes("$$")) {
        closed = true;
      } else {
        for (let j2 = i + 1; j2 < lines.length; j2++) {
          if (lines[j2].includes("$$")) {
            end2 = j2;
            closed = true;
            break;
          }
        }
        if (!closed) end2 = lines.length - 1;
      }
      let existingId2 = null;
      let next2 = end2 + 1;
      if (closed && next2 < lines.length) {
        const id = standaloneBlockId(lines[next2]);
        if (id) {
          existingId2 = id;
          next2++;
        }
      }
      pushBlock(
        blocks,
        "math",
        start2,
        end2,
        lines.slice(start2, end2 + 1).join("\n"),
        existingId2,
        closed && !existingId2 ? { type: "append-after", line: end2 } : null
      );
      i = next2;
      continue;
    }
    if (ATX_HEADING_RE.test(line)) {
      const existingId2 = trailingBlockId(line);
      pushBlock(
        blocks,
        "heading",
        i,
        i,
        line,
        existingId2,
        existingId2 ? null : { type: "append-line", line: i }
      );
      i++;
      continue;
    }
    if (HR_RE.test(line)) {
      pushBlock(blocks, "hr", i, i, line, null, null);
      i++;
      continue;
    }
    if (BLOCKQUOTE_RE.test(line)) {
      const start2 = i;
      let j2 = i + 1;
      while (j2 < lines.length && BLOCKQUOTE_RE.test(lines[j2])) j2++;
      const end2 = j2 - 1;
      const existingId2 = trailingBlockId(lines[end2]);
      pushBlock(
        blocks,
        "blockquote",
        start2,
        end2,
        lines.slice(start2, end2 + 1).join("\n"),
        existingId2,
        existingId2 ? null : { type: "append-quote-line", line: end2 }
      );
      i = j2;
      continue;
    }
    const listMarker = matchTopLevelListMarker(line);
    if (listMarker) {
      const start2 = i;
      const baseIndent = indentWidth(line);
      let end2 = i;
      let j2 = i + 1;
      while (j2 < lines.length) {
        const cur = lines[j2];
        if (!cur.trim()) {
          let k = j2;
          while (k < lines.length && !lines[k].trim()) k++;
          if (k < lines.length && indentWidth(lines[k]) > baseIndent) {
            j2 = k;
            continue;
          }
          break;
        }
        if (indentWidth(cur) > baseIndent) {
          end2 = j2;
          j2++;
          continue;
        }
        break;
      }
      const rawLines = lines.slice(start2, end2 + 1);
      let anchorLine = start2;
      for (let k = start2; k <= end2; k++) {
        if (listLineHasText(lines[k])) {
          anchorLine = k;
          break;
        }
      }
      let existingId2 = trailingBlockId(lines[anchorLine]);
      if (!existingId2) {
        const hasNestedList = rawLines.slice(1).some((l) => LIST_MARKER_LINE_RE.test(l));
        if (!hasNestedList) existingId2 = trailingBlockId(lines[end2]);
      }
      pushBlock(
        blocks,
        "list-item",
        start2,
        end2,
        rawLines.join("\n"),
        existingId2,
        existingId2 ? null : { type: "append-line", line: anchorLine }
      );
      i = end2 + 1;
      continue;
    }
    if (isTableStart(lines, i)) {
      const start2 = i;
      let j2 = i + 2;
      while (j2 < lines.length && lines[j2].trim() && lines[j2].includes("|")) j2++;
      const end2 = j2 - 1;
      let existingId2 = null;
      let next2 = end2 + 1;
      if (next2 < lines.length) {
        const id = standaloneBlockId(lines[next2]);
        if (id) {
          existingId2 = id;
          next2++;
        }
      }
      pushBlock(
        blocks,
        "table",
        start2,
        end2,
        lines.slice(start2, end2 + 1).join("\n"),
        existingId2,
        existingId2 ? null : { type: "append-after", line: end2 }
      );
      i = next2;
      continue;
    }
    if (/^ {0,3}</.test(line)) {
      const start2 = i;
      let j2 = i + 1;
      while (j2 < lines.length && lines[j2].trim()) j2++;
      const end2 = j2 - 1;
      let existingId2 = null;
      let next2 = end2 + 1;
      if (next2 < lines.length) {
        const id = standaloneBlockId(lines[next2]);
        if (id) {
          existingId2 = id;
          next2++;
        }
      }
      pushBlock(
        blocks,
        "html",
        start2,
        end2,
        lines.slice(start2, end2 + 1).join("\n"),
        existingId2,
        existingId2 ? null : { type: "append-after", line: end2 }
      );
      i = next2;
      continue;
    }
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
      "paragraph",
      start,
      end,
      lines.slice(start, end + 1).join("\n"),
      existingId,
      existingId ? null : { type: "append-line", line: end }
    );
    i = next;
  }
  return blocks;
}
function generateBlockId(content, random = Math.random) {
  for (let attempt = 0; attempt < 30; attempt++) {
    let suffix = "";
    for (let k = 0; k < 6; k++) {
      suffix += Math.min(35, Math.floor(random() * 36)).toString(36);
    }
    const id = BLOCK_ID_PREFIX + suffix;
    const re = new RegExp("\\^" + id + "(?=\\s|$)", "m");
    if (!re.test(content)) return id;
  }
  throw new Error("Unable to generate a unique block id");
}
function splitWithEols(content) {
  const tokens = content.split(/(\r?\n)/);
  const lines = [];
  for (let i = 0; i < tokens.length; i += 2) {
    lines.push({ text: tokens[i], eol: tokens[i + 1] ?? "" });
  }
  return lines;
}
function addBlockId(content, block, id) {
  if (!block.anchor) return content;
  const lines = splitWithEols(content);
  const { type, line } = block.anchor;
  if (line < 0 || line >= lines.length) return content;
  const defaultEol = content.includes("\r\n") ? "\r\n" : "\n";
  if (type === "append-line") {
    lines[line].text = lines[line].text.replace(/[ \t]+$/, "") + " ^" + id;
  } else {
    const newText = type === "append-quote-line" ? "> ^" + id : "^" + id;
    if (lines[line].eol) {
      lines.splice(line + 1, 0, { text: newText, eol: lines[line].eol });
    } else {
      lines[line].eol = defaultEol;
      lines.splice(line + 1, 0, { text: newText, eol: "" });
    }
  }
  return lines.map((l) => l.text + l.eol).join("");
}
function planQuoteInsertion(doc, fromOffset, toOffset, quoteBlock) {
  const from = Math.max(0, Math.min(fromOffset, doc.length));
  const to = Math.max(from, Math.min(toOffset, doc.length));
  const before = doc.slice(0, from);
  const after = doc.slice(to);
  const prefix = before.length === 0 ? "" : before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  let newlinesAfter;
  if (after.trim().length === 0) {
    newlinesAfter = 2;
  } else {
    let leading = 0;
    while (leading < after.length && after.charCodeAt(leading) === 10) leading++;
    newlinesAfter = Math.max(0, 4 - leading);
  }
  const text = prefix + quoteBlock + "\n".repeat(newlinesAfter);
  const cursorOffset = from + prefix.length + quoteBlock.length + 2;
  return { text, cursorOffset };
}
function parseQuoteHref(href) {
  let raw = (href || "").trim();
  if (raw.startsWith("[[") && raw.endsWith("]]")) raw = raw.slice(2, -2);
  raw = raw.split("|")[0];
  const hash = raw.indexOf("#");
  const pathPart = hash === -1 ? raw : raw.slice(0, hash);
  const subpath = hash === -1 ? "" : raw.slice(hash + 1).trim();
  const linkPath = pathPart.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\.md$/i, "").trim();
  const m = new RegExp("^\\^(" + ID_BODY + ")$").exec(subpath);
  return { linkPath, subpath, blockId: m ? m[1] : null };
}
function formatQuoteCallout(input) {
  const alias = input.title.replace(/[\[\]|]/g, " ").replace(/\s+/g, " ").trim() || "\u672A\u547D\u540D";
  const target = input.id ? input.linkPath + "#^" + input.id : input.linkPath;
  const body = cleanSelectedText(input.text);
  if (!body) return "";
  const lines = ["> [!para-quote] \u5F15\u81EA [[" + target + "|" + alias + "]]"];
  for (const line of body.split("\n")) {
    lines.push(line.length ? "> " + line : ">");
  }
  return lines.join("\n");
}
function cleanSelectedText(raw) {
  const lines = raw.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").split("\n").map((line) => line.replace(/[ \t\f\v]+/g, " ").trim());
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  const out = [];
  for (const line of lines) {
    if (!line && out.length && out[out.length - 1] === "") continue;
    out.push(line);
  }
  return out.join("\n");
}
function wikilinkDisplay(inner) {
  const [targetPart, aliasPart] = inner.split("|");
  if (aliasPart !== void 0) return aliasPart.trim();
  const target = targetPart.replace(/^!/, "");
  const [note, heading] = target.split("#");
  return heading ? note ? note.trim() + " " + heading.trim() : heading.trim() : note.trim();
}
function markdownToPlainText(markdown) {
  const out = [];
  for (let line of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    if (matchFenceOpen(line)) continue;
    if (FENCE_CLOSE_RE.test(line)) continue;
    if (isStandaloneBlockIdLine(line)) continue;
    line = line.replace(/^(\s{0,3}>\s?)+/, "");
    if (/^\s*\^[A-Za-z0-9][A-Za-z0-9-]*\s*$/.test(line)) continue;
    line = line.replace(/^ {0,3}#{1,6}[ \t]+/, "");
    line = line.replace(/^\s{0,3}(?:[-+*]|\d{1,9}[.)])[ \t]+/, "");
    line = line.replace(/^\[[ xX]\][ \t]+/, "");
    line = line.replace(new RegExp("[ \\t]\\^" + ID_BODY + "[ \\t]*$"), "");
    line = line.replace(/!\[\[([^\]]+)\]\]/g, (_m, inner) => wikilinkDisplay(inner));
    line = line.replace(/\[\[([^\]]+)\]\]/g, (_m, inner) => wikilinkDisplay(inner));
    line = line.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1");
    line = line.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
    line = line.replace(/<\/?[A-Za-z][^>]*>/g, "");
    line = line.replace(/(\*\*|__|~~|==)(.+?)\1/g, "$2");
    line = line.replace(/`([^`]+)`/g, "$1");
    out.push(line);
  }
  return out.join("\n");
}
function normalizeLoose(text) {
  return text.normalize("NFKC").toLowerCase().replace(/[\s\u00a0\u200b]+/g, "");
}
function findBlockForQuote(blocks, quoteText) {
  const cleaned = cleanSelectedText(quoteText);
  const firstParagraph = cleaned.split(/\n\s*\n/)[0] || "";
  const needle = normalizeLoose(markdownToPlainText(firstParagraph));
  if (!needle) return null;
  let best = null;
  let bestScore = 0;
  for (const block of blocks) {
    if (block.kind === "hr") continue;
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
function findAnchorBlock(blocks, captured, quoteText) {
  if (captured.existingId) {
    const byId = blocks.find((b) => b.existingId === captured.existingId);
    if (byId) return byId;
  }
  const sameLine = blocks.find(
    (b) => b.startLine === captured.startLine && b.kind === captured.kind && b.raw === captured.raw
  );
  if (sameLine) return sameLine;
  const sameRaw = blocks.filter((b) => b.raw === captured.raw);
  if (sameRaw.length === 1) return sameRaw[0];
  if (sameRaw.length > 1) {
    return sameRaw.reduce(
      (a, b) => Math.abs(a.startLine - captured.startLine) <= Math.abs(b.startLine - captured.startLine) ? a : b
    );
  }
  return findBlockForQuote(blocks, quoteText);
}

// src/cjk-extension.ts
var import_view = require("@codemirror/view");
var import_state = require("@codemirror/state");
var import_language = require("@codemirror/language");
var import_obsidian = require("obsidian");

// src/cjk.ts
function isCJKCharacter(code) {
  return code >= 19968 && code <= 40959 || code >= 13312 && code <= 19903 || code >= 131072 && code <= 173791 || code >= 63744 && code <= 64255 || code >= 12352 && code <= 12447 || code >= 12448 && code <= 12543 || code >= 12784 && code <= 12799 || code >= 44032 && code <= 55215 || code >= 4352 && code <= 4607 || code >= 12592 && code <= 12687 || code >= 12544 && code <= 12591 || code >= 12704 && code <= 12735 || code >= 11904 && code <= 12031 || code >= 12032 && code <= 12255 || code >= 12288 && code <= 12351 || code >= 65280 && code <= 65519 || code >= 12800 && code <= 13055 || code >= 13056 && code <= 13311;
}
function isFullwidthPunctuation(code) {
  return code >= 12289 && code <= 12290 || code >= 12296 && code <= 12305 || code >= 12308 && code <= 12319 || // Middle dot, dashes, curly quotes, ellipsis and bullets are common in
  // Chinese text even though they live outside the CJK blocks.
  code === 183 || code >= 8208 && code <= 8231 || code >= 8240 && code <= 8286 || code === 12291 || code >= 12316 && code <= 12319 || code >= 65281 && code <= 65295 || code >= 65306 && code <= 65312 || code >= 65339 && code <= 65344 || code >= 65371 && code <= 65381;
}
function isAsciiPunctuation(code) {
  return code >= 33 && code <= 47 || code >= 58 && code <= 64 || code >= 91 && code <= 96 || code >= 123 && code <= 126;
}
function isWhitespace(code) {
  return code !== void 0 && /\s/u.test(String.fromCodePoint(code));
}
function isPunctuation(code) {
  if (code === void 0) return false;
  return isAsciiPunctuation(code) || isFullwidthPunctuation(code);
}
function isWhitespaceOrPunctuation(code) {
  return isWhitespace(code) || isPunctuation(code);
}
function hasCJKRelatedContent(text) {
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code !== void 0 && (isCJKCharacter(code) || isFullwidthPunctuation(code))) {
      return true;
    }
  }
  return false;
}

// src/cjk-scanner.ts
var SCAN_PASSES = [
  { expression: /\*\*\*(.+?)\*\*\*/g, delimiterLength: 3, marker: "*", kind: "strong-em" },
  { expression: /\*\*(.+?)\*\*/g, delimiterLength: 2, marker: "*", kind: "strong" },
  { expression: /\*([^*\n]+)\*/g, delimiterLength: 1, marker: "*", kind: "em" },
  { expression: /==(.+?)==/g, delimiterLength: 2, marker: "=", kind: "highlight" },
  { expression: /~~(.+?)~~/g, delimiterLength: 2, marker: "~", kind: "strike" }
];
function overlaps(a, b) {
  return a.from < b.to && b.from < a.to;
}
function isMarkerAt(text, index, marker) {
  return index >= 0 && index < text.length && text[index] === marker;
}
function findBacktickMasks(text) {
  const masks = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] !== "`") {
      i++;
      continue;
    }
    let runEnd = i + 1;
    while (runEnd < text.length && text[runEnd] === "`") runEnd++;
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
function findDisplayMathMasks(text) {
  const masks = [];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf("$$", i);
    if (open === -1) break;
    const close = text.indexOf("$$", open + 2);
    if (close === -1) break;
    masks.push({ from: open, to: close + 2 });
    i = close + 2;
  }
  return masks;
}
function findMasks(text) {
  return [...findBacktickMasks(text), ...findDisplayMathMasks(text)].sort((a, b) => a.from - b.from);
}
function isValidCandidate(text, from, to, contentFrom, contentTo, pass) {
  if (contentFrom >= contentTo) return null;
  const content = text.slice(contentFrom, contentTo);
  if (/^\s/u.test(content) || /\s$/u.test(content)) return null;
  const cjkRelated = hasCJKRelatedContent(content);
  if (!cjkRelated) return null;
  const after = text.codePointAt(to);
  const relaxedClosingBoundary = cjkRelated && !isWhitespaceOrPunctuation(after);
  if (!relaxedClosingBoundary && after !== void 0 && !isWhitespaceOrPunctuation(after)) {
    return null;
  }
  const before = text.codePointAt(contentTo - 1);
  if (before === void 0 || isWhitespace(before)) return null;
  return {
    from,
    to,
    contentFrom,
    contentTo,
    delimiterLength: pass.delimiterLength,
    marker: pass.marker,
    kind: pass.kind,
    cjkRelated
  };
}
function scanWithRegex(text, start, end, pass, consumed) {
  const segment = text.slice(start, end);
  const matches = [];
  const expression = pass.expression;
  expression.lastIndex = 0;
  let match;
  while ((match = expression.exec(segment)) !== null) {
    const from = start + match.index;
    const to = from + match[0].length;
    const range = { from, to };
    if (consumed.some((item) => overlaps(item, range))) continue;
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
function scanLine(text) {
  const masks = findMasks(text);
  const consumed = [];
  const matches = [];
  const segments = [];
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

// src/cjk-extension.ts
function collectParserEmphasis(view) {
  const ranges = [];
  (0, import_language.syntaxTree)(view.state).iterate({
    enter(node) {
      const name = node.name.toLowerCase();
      if (name.includes("formatting")) return;
      const isDelimited = name.includes("strong") || name.includes("em") || name.includes("highlight") || name.includes("strikethrough") || name.includes("strike");
      if (!isDelimited) return;
      if (name.includes("mark")) return;
      ranges.push({ from: node.from, to: node.to });
    }
  });
  return ranges;
}
function classesFor(kind) {
  switch (kind) {
    case "strong-em":
      return ["cm-strong", "cm-em", "cm-pq-strong-em"];
    case "strong":
      return ["cm-strong", "cm-pq-strong"];
    case "highlight":
      return ["cm-highlight", "cm-pq-highlight"];
    case "strike":
      return ["cm-strikethrough", "cm-pq-strike"];
    default:
      return ["cm-em", "cm-pq-emphasis"];
  }
}
function buildDecorations(view) {
  const livePreview = view.state.field(import_obsidian.editorLivePreviewField, false);
  if (livePreview === false) return import_view.Decoration.none;
  const decorations = [];
  const doc = view.state.doc;
  const parserRanges = collectParserEmphasis(view);
  const marks = /* @__PURE__ */ new Map();
  const markFor = (kind) => {
    let mark = marks.get(kind);
    if (!mark) {
      mark = import_view.Decoration.mark({ class: classesFor(kind).join(" ") });
      marks.set(kind, mark);
    }
    return mark;
  };
  const hideMarkerMark = import_view.Decoration.mark({ class: "cm-pq-hide-marker" });
  const plainMark = import_view.Decoration.mark({ class: "cm-pq-plain" });
  const neutralised = /* @__PURE__ */ new Set();
  const resetParserRange = (from, to) => {
    const key = from + ":" + to;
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
        to: line.from + m.contentTo
      }));
      for (const range of parserRanges) {
        const clippedFrom = Math.max(range.from, line.from);
        const clippedTo = Math.min(range.to, line.to);
        if (clippedTo <= clippedFrom) continue;
        const piece = line.text.slice(clippedFrom - line.from, clippedTo - line.from);
        if (!hasCJKRelatedContent(piece)) continue;
        let gaps = [{ from: clippedFrom, to: clippedTo }];
        for (const content of contents) {
          const next = [];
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
        decorations.push(markFor(match.kind).range(cFrom, cTo));
        const delimiter = match.delimiterLength;
        decorations.push(hideMarkerMark.range(mFrom, mFrom + delimiter));
        decorations.push(hideMarkerMark.range(mTo - delimiter, mTo));
      }
    }
  }
  decorations.sort((a, b) => a.from - b.from || a.to - b.to);
  return import_view.Decoration.set(decorations, true);
}
var cjkEmphasisViewPlugin = import_view.ViewPlugin.fromClass(
  class {
    constructor(view) {
      this.decorations = buildDecorations(view);
    }
    update(update) {
      if (update.docChanged || update.viewportChanged || update.selectionSet) {
        this.decorations = buildDecorations(update.view);
      }
    }
  },
  { decorations: (view) => view.decorations }
);
var cjkEmphasisTheme = import_view.EditorView.baseTheme({
  // Roll back the parser's excess emphasis to plain text. Doubled selector outranks
  // single-class theme rules; colours come from Obsidian's own variables.
  ".cm-pq-plain.cm-pq-plain": {
    color: "var(--text-normal) !important",
    fontWeight: "normal !important",
    fontStyle: "normal !important",
    textDecoration: "none !important",
    backgroundColor: "transparent !important",
    textShadow: "none !important",
    borderBottom: "none !important",
    letterSpacing: "normal !important"
  },
  ".cm-pq-hide-marker": {
    fontSize: "0 !important",
    overflow: "hidden !important"
  }
});
function cjkEmphasisExtension() {
  return [import_state.Prec.highest(cjkEmphasisViewPlugin), cjkEmphasisTheme];
}

// src/title-link.ts
function buildTitleWikilink(raw) {
  const text = raw.replace(/\u00a0/g, " ").trim();
  if (!text) return null;
  if (/[\r\n]/.test(text)) return null;
  if (/[\[\]|#^]/.test(text)) return null;
  const insert = "[[" + text + "|" + text + "]]";
  return { insert, cursorOffset: insert.length };
}

// src/main.ts
var COMMAND_ID = "insert-paragraph-quote";
var INSERT_LINK_COMMAND_ID = "editor:insert-link";
var CALLOUT_TYPE = "para-quote";
var JUMP_CLASS = "pq-jump-target";
var JUMP_HIGHLIGHT_MS = 2800;
var JUMP_BTN_CLASS = "pq-jump-btn";
var JUMP_ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="svg-icon lucide-maximize-2" aria-hidden="true"><path d="M15 3h6v6"></path><path d="m21 3-7 7"></path><path d="m3 21 7-7"></path><path d="M9 21H3v-6"></path></svg>';
function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
function makeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== void 0) el.textContent = text;
  return el;
}
function offsetFromPos(doc, pos) {
  const lines = doc.split("\n");
  const line = Math.max(0, Math.min(pos.line, lines.length - 1));
  let offset = 0;
  for (let i = 0; i < line; i++) offset += lines[i].length + 1;
  return offset + Math.min(pos.ch, lines[line].length);
}
function posFromOffset(doc, offset) {
  const clamped = Math.max(0, Math.min(offset, doc.length));
  let line = 0;
  let lineStart = 0;
  for (let i = 0; i < clamped; i++) {
    if (doc.charCodeAt(i) === 10) {
      line++;
      lineStart = i + 1;
    }
  }
  return { line, ch: clamped - lineStart };
}
function insertQuoteIntoEditor(editor, quoteBlock) {
  const doc = editor.getValue();
  const from = editor.getCursor("from");
  const to = editor.getCursor("to");
  const fromOffset = offsetFromPos(doc, from);
  const toOffset = offsetFromPos(doc, to);
  const plan = planQuoteInsertion(doc, fromOffset, toOffset, quoteBlock);
  editor.replaceRange(plan.text, from, to);
  const updated = editor.getValue();
  const cursor = posFromOffset(updated, Math.min(plan.cursorOffset, updated.length));
  editor.setCursor(cursor);
  editor.scrollIntoView({ from: cursor, to: cursor }, true);
}
function appendHighlightedText(el, text, query) {
  const q = query.trim().toLowerCase();
  const index = q ? text.toLowerCase().indexOf(q) : -1;
  if (index < 0) {
    el.textContent = text;
    return;
  }
  if (index > 0) el.appendChild(document.createTextNode(text.slice(0, index)));
  const mark = makeEl("mark", "pq-match", text.slice(index, index + q.length));
  el.appendChild(mark);
  const rest = text.slice(index + q.length);
  if (rest) el.appendChild(document.createTextNode(rest));
}
function quoteTextFromCallout(calloutEl) {
  const content = calloutEl?.querySelector(".callout-content");
  if (!content) return "";
  const parts = [];
  for (const child of Array.from(content.children)) {
    if (child.matches("ul, ol")) {
      for (const li of Array.from(child.querySelectorAll(":scope > li"))) {
        const text = cleanSelectedText(li.textContent ?? "");
        if (text) parts.push(text);
      }
    } else {
      const text = cleanSelectedText(child.textContent ?? "");
      if (text) parts.push(text);
    }
  }
  return parts.length ? parts.join("\n\n") : cleanSelectedText(content.textContent ?? "");
}
var SourcePickerModal = class extends import_obsidian2.Modal {
  constructor(app, options) {
    super(app);
    this.options = options;
    this.allFiles = [];
    this.filtered = [];
    this.rows = [];
    this.activeIndex = 0;
    this.chosen = false;
    this.cancelled = false;
    this.recentPaths = /* @__PURE__ */ new Map();
    this.collator = new Intl.Collator("zh-CN", { numeric: true, sensitivity: "base" });
  }
  onOpen() {
    this.modalEl.classList.add("pq-modal", "pq-picker-modal");
    this.titleEl.setText("\u9009\u62E9\u8981\u5F15\u7528\u7684\u6587\u7AE0");
    const content = this.contentEl;
    content.replaceChildren();
    const layout = makeEl("div", "pq-picker-layout");
    layout.appendChild(makeEl("div", "pq-modal-subtitle", "\u4ECE\u77E5\u8BC6\u5E93\u4E2D\u9009\u4E00\u7BC7\u7B14\u8BB0\u4F5C\u4E3A\u5F15\u7528\u6765\u6E90"));
    const search = makeEl("input", "pq-search-input");
    search.type = "search";
    search.placeholder = "\u6309\u6807\u9898\u641C\u7D22\u6587\u7AE0\u2026";
    search.autocomplete = "off";
    search.spellcheck = false;
    search.setAttribute("aria-label", "\u6309\u6807\u9898\u641C\u7D22\u6587\u7AE0");
    search.setAttribute("enterkeyhint", "go");
    search.setAttribute("autocapitalize", "off");
    this.searchEl = search;
    const list = makeEl("div", "pq-picker-list");
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", "\u6587\u7AE0\u5217\u8868");
    this.listEl = list;
    this.emptyEl = makeEl("div", "pq-empty", "\u6CA1\u6709\u5339\u914D\u7684\u6587\u7AE0");
    layout.appendChild(search);
    layout.appendChild(list);
    layout.appendChild(
      makeEl(
        "div",
        "pq-picker-hint",
        import_obsidian2.Platform.isMobile ? "\u8F93\u5165\u6807\u9898\u53EF\u8FC7\u6EE4\uFF0C\u70B9\u4E00\u4E0B\u6587\u7AE0\u5373\u53EF\u7EE7\u7EED" : "\u2191\u2193 \u9009\u62E9 \xB7 Enter \u786E\u8BA4 \xB7 Esc \u53D6\u6D88"
      )
    );
    content.appendChild(layout);
    this.loadFiles();
    this.renderList("");
    search.addEventListener("input", () => this.renderList(search.value));
    search.addEventListener("keydown", (evt) => {
      if (evt.isComposing) return;
      if (evt.key === "ArrowDown") {
        evt.preventDefault();
        if (this.filtered.length) this.setActive((this.activeIndex + 1) % this.filtered.length);
      } else if (evt.key === "ArrowUp") {
        evt.preventDefault();
        if (this.filtered.length) this.setActive((this.activeIndex - 1 + this.filtered.length) % this.filtered.length);
      } else if (evt.key === "Enter") {
        evt.preventDefault();
        const file = this.filtered[this.activeIndex];
        if (file) this.choose(file);
      } else if (evt.key === "Escape") {
        evt.preventDefault();
        evt.stopPropagation();
        this.cancel();
      }
    });
    if (!import_obsidian2.Platform.isMobile) {
      window.setTimeout(() => {
        if (!this.chosen && !this.cancelled && this.searchEl.isConnected) {
          this.searchEl.focus({ preventScroll: true });
        }
      }, 30);
    }
  }
  loadFiles() {
    const recent = this.app.workspace.getLastOpenFiles?.() ?? [];
    recent.forEach((path, index) => {
      const normalized = path.replace(/^\/+/, "");
      if (!this.recentPaths.has(normalized)) this.recentPaths.set(normalized, index);
    });
    const exclude = this.options.activePath;
    this.allFiles = this.app.vault.getMarkdownFiles().filter((file) => file.path !== exclude).sort((a, b) => {
      const ra = this.recentPaths.get(a.path);
      const rb = this.recentPaths.get(b.path);
      if (ra !== void 0 && rb !== void 0) return ra - rb;
      if (ra !== void 0) return -1;
      if (rb !== void 0) return 1;
      return this.collator.compare(a.basename, b.basename) || this.collator.compare(a.path, b.path);
    });
  }
  renderList(query) {
    const q = query.trim().toLowerCase();
    this.filtered = q ? this.allFiles.filter(
      (file) => file.basename.toLowerCase().includes(q) || file.path.toLowerCase().includes(q)
    ) : this.allFiles.slice();
    this.rows = [];
    this.activeIndex = 0;
    if (!this.filtered.length) {
      this.listEl.replaceChildren(this.emptyEl);
      return;
    }
    const fragment = document.createDocumentFragment();
    this.filtered.forEach((file, index) => {
      const row = makeEl("button", "pq-picker-item");
      row.type = "button";
      row.setAttribute("role", "option");
      row.dataset.pqIndex = String(index);
      const titleRow = makeEl("span", "pq-picker-title-row");
      const title = makeEl("span", "pq-picker-title");
      appendHighlightedText(title, file.basename, query);
      titleRow.appendChild(title);
      if (this.recentPaths.has(file.path)) {
        titleRow.appendChild(makeEl("span", "pq-recent-badge", "\u6700\u8FD1"));
      }
      const folder = file.parent && file.parent.path && file.parent.path !== "/" ? file.parent.path : "\u6839\u76EE\u5F55";
      const pathEl = makeEl("span", "pq-picker-path");
      appendHighlightedText(pathEl, folder, query);
      row.appendChild(titleRow);
      row.appendChild(pathEl);
      row.addEventListener("click", () => this.choose(file));
      row.addEventListener("mousemove", () => {
        const idx = Number(row.dataset.pqIndex);
        if (Number.isInteger(idx) && idx !== this.activeIndex) this.setActive(idx, false);
      });
      this.rows.push(row);
      fragment.appendChild(row);
    });
    this.listEl.replaceChildren(fragment);
    this.setActive(0, false);
  }
  setActive(index, scroll = true) {
    if (index < 0 || index >= this.rows.length) return;
    const previous = this.rows[this.activeIndex];
    if (previous) {
      previous.classList.remove("is-active");
      previous.setAttribute("aria-selected", "false");
    }
    this.activeIndex = index;
    const current = this.rows[index];
    current.classList.add("is-active");
    current.setAttribute("aria-selected", "true");
    if (scroll) current.scrollIntoView({ block: "nearest" });
  }
  choose(file) {
    if (this.chosen) return;
    this.chosen = true;
    this.close();
    window.setTimeout(() => this.options.onPick(file), 0);
  }
  cancel() {
    if (this.chosen || this.cancelled) return;
    this.cancelled = true;
    this.close();
  }
  onClose() {
    this.contentEl.replaceChildren();
    this.rows = [];
    if (!this.chosen && !this.cancelled) {
      this.cancelled = true;
      this.options.onCancel();
    }
  }
};
var QuotePreviewModal = class extends import_obsidian2.Modal {
  constructor(app, sourceFile, options) {
    super(app);
    this.sourceFile = sourceFile;
    this.options = options;
    this.blocks = [];
    this.blockEls = [];
    this.components = [];
    this.selection = null;
    this.picked = false;
    this.closed = false;
    this.abort = null;
  }
  onOpen() {
    this.modalEl.classList.add("pq-modal", "pq-preview-modal");
    this.titleEl.setText("\u9009\u62E9\u8981\u5F15\u7528\u7684\u6BB5\u843D");
    const content = this.contentEl;
    content.replaceChildren();
    const layout = makeEl("div", "pq-preview-layout");
    const meta = makeEl("div", "pq-preview-meta");
    const fileLine = makeEl("div", "pq-preview-file", "\u300A" + this.sourceFile.basename + "\u300B");
    const folder = this.sourceFile.parent && this.sourceFile.parent.path && this.sourceFile.parent.path !== "/" ? this.sourceFile.parent.path : "";
    if (folder) fileLine.appendChild(makeEl("span", "pq-preview-path", folder));
    meta.appendChild(fileLine);
    meta.appendChild(
      makeEl(
        "div",
        "pq-preview-hint",
        import_obsidian2.Platform.isMobile ? "\u957F\u6309\u6587\u5B57\u5E76\u62D6\u52A8\u624B\u67C4\u9009\u62E9\uFF0C\u9009\u597D\u540E\u70B9\u300C\u5F15\u7528\u6240\u9009\u300D" : "\u6309\u4F4F\u9F20\u6807\u62D6\u52A8\u9009\u62E9\u6587\u5B57\uFF0C\u9009\u597D\u540E\u70B9\u300C\u5F15\u7528\u6240\u9009\u300D"
      )
    );
    const scroll = makeEl("div", "pq-preview-scroll");
    scroll.setAttribute("aria-label", "\u6587\u7AE0\u5185\u5BB9\u9884\u89C8");
    const body = makeEl("div", "markdown-rendered pq-preview-body");
    body.appendChild(makeEl("div", "pq-preview-state", "\u6B63\u5728\u52A0\u8F7D\u6587\u7AE0\u2026"));
    scroll.appendChild(body);
    this.scrollEl = scroll;
    this.bodyEl = body;
    const footer = makeEl("div", "pq-modal-footer");
    const status = makeEl(
      "div",
      "pq-selected-status",
      import_obsidian2.Platform.isMobile ? "\u957F\u6309\u6587\u5B57\u9009\u62E9\u8981\u5F15\u7528\u7684\u5185\u5BB9" : "\u62D6\u52A8\u9F20\u6807\u9009\u62E9\u8981\u5F15\u7528\u7684\u5185\u5BB9"
    );
    this.statusEl = status;
    const actions = makeEl("div", "pq-modal-actions");
    const cancelBtn = makeEl("button", "pq-btn pq-cancel-btn", "\u53D6\u6D88");
    cancelBtn.type = "button";
    const insertBtn = makeEl("button", "pq-btn mod-cta pq-insert-btn", "\u5F15\u7528\u6240\u9009");
    insertBtn.type = "button";
    insertBtn.disabled = true;
    this.insertBtn = insertBtn;
    actions.appendChild(cancelBtn);
    actions.appendChild(insertBtn);
    footer.appendChild(status);
    footer.appendChild(actions);
    layout.appendChild(meta);
    layout.appendChild(scroll);
    layout.appendChild(footer);
    content.appendChild(layout);
    const abort = new AbortController();
    this.abort = abort;
    const signal = abort.signal;
    cancelBtn.addEventListener("click", () => this.close(), { signal });
    insertBtn.addEventListener("click", () => this.commit(), { signal });
    document.addEventListener("selectionchange", () => this.syncSelection(), { signal });
    scroll.addEventListener("pointerup", () => {
      window.setTimeout(() => this.syncSelection(), 0);
      window.setTimeout(() => this.syncSelection(), 120);
    }, { signal });
    scroll.addEventListener("touchend", () => {
      window.setTimeout(() => this.syncSelection(), 30);
      window.setTimeout(() => this.syncSelection(), 200);
    }, { signal });
    scroll.addEventListener("mouseup", () => {
      window.setTimeout(() => this.syncSelection(), 0);
      window.setTimeout(() => this.syncSelection(), 100);
    }, { signal });
    scroll.addEventListener("keyup", () => {
      window.setTimeout(() => this.syncSelection(), 0);
    }, { signal });
    body.addEventListener("click", (evt) => {
      const target = evt.target;
      if (target instanceof Element && target.closest("a, button, input")) evt.preventDefault();
    }, { signal });
    void this.loadContent();
  }
  async loadContent() {
    let content;
    try {
      content = await this.app.vault.cachedRead(this.sourceFile);
    } catch (err) {
      console.error("[paragraph-quote] failed to read source note", err);
      if (!this.closed) this.bodyEl.replaceChildren(makeEl("div", "pq-preview-state", "\u8BFB\u53D6\u6587\u7AE0\u5931\u8D25\uFF0C\u8BF7\u5173\u95ED\u540E\u91CD\u8BD5\u3002"));
      return;
    }
    if (this.closed) return;
    const blocks = parseSourceBlocks(content);
    this.blocks = blocks;
    this.blockEls = [];
    const comp = new import_obsidian2.Component();
    comp.load();
    this.components.push(comp);
    this.bodyEl.replaceChildren();
    if (!blocks.length) {
      this.bodyEl.appendChild(makeEl("div", "pq-preview-state", "\u8FD9\u7BC7\u6587\u7AE0\u6CA1\u6709\u53EF\u9009\u62E9\u7684\u6B63\u6587\u6BB5\u843D\u3002"));
      return;
    }
    const wrappers = blocks.map((block) => {
      const wrapper = makeEl("div", "pq-preview-block");
      wrapper.dataset.pqBlock = String(block.index);
      wrapper.dataset.pqKind = block.kind;
      wrapper.dataset.pqStartLine = String(block.startLine);
      this.bodyEl.appendChild(wrapper);
      this.blockEls.push({ block, el: wrapper });
      return wrapper;
    });
    const BATCH = 12;
    for (let start = 0; start < blocks.length; start += BATCH) {
      if (this.closed) return;
      const batch = blocks.slice(start, start + BATCH);
      await Promise.all(
        batch.map(async (block) => {
          const wrapper = wrappers[block.index];
          try {
            await import_obsidian2.MarkdownRenderer.render(this.app, block.raw, wrapper, this.sourceFile.path, comp);
          } catch (err) {
            console.error("[paragraph-quote] failed to render block", block.index, err);
            wrapper.textContent = block.raw;
          }
        })
      );
    }
  }
  liveSelection() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    if (!range.intersectsNode(this.scrollEl)) return null;
    const picked = [];
    for (const item of this.blockEls) {
      if (!range.intersectsNode(item.el)) continue;
      const blockRange = document.createRange();
      blockRange.selectNodeContents(item.el);
      const r = range.cloneRange();
      if (r.compareBoundaryPoints(Range.START_TO_START, blockRange) < 0) r.setStart(item.el, 0);
      if (r.compareBoundaryPoints(Range.END_TO_END, blockRange) > 0) {
        r.setEnd(item.el, item.el.childNodes.length);
      }
      const text = cleanSelectedText(r.toString());
      if (text) picked.push({ block: item.block, text });
    }
    if (!picked.length) return null;
    return { text: picked.map((p) => p.text).join("\n\n"), block: picked[0].block };
  }
  syncSelection() {
    if (this.closed) return;
    const live = this.liveSelection();
    if (live) {
      const prev = this.selection;
      if (!prev || prev.text !== live.text || prev.block.index !== live.block.index) {
        this.selection = live;
        this.updateFooter();
      }
      return;
    }
    const sel = window.getSelection();
    const anchor = sel?.anchorNode ?? null;
    const anchorEl = anchor ? anchor.nodeType === Node.ELEMENT_NODE ? anchor : anchor.parentElement : null;
    if (anchorEl && this.scrollEl.contains(anchorEl) && this.selection) {
      this.selection = null;
      this.updateFooter();
    }
  }
  updateFooter() {
    const count = this.selection ? this.selection.text.replace(/\s+/g, "").length : 0;
    if (this.selection && count > 0) {
      this.statusEl.textContent = "\u5DF2\u9009 " + count + " \u5B57\uFF0C\u70B9\u300C\u5F15\u7528\u6240\u9009\u300D\u63D2\u5165";
      this.statusEl.classList.add("is-ready");
      this.statusEl.title = this.selection.text.replace(/\s+/g, " ").slice(0, 80);
      this.insertBtn.disabled = false;
    } else {
      this.statusEl.textContent = import_obsidian2.Platform.isMobile ? "\u957F\u6309\u6587\u5B57\u5E76\u62D6\u52A8\u624B\u67C4\u9009\u62E9" : "\u62D6\u52A8\u9F20\u6807\u9009\u62E9\u8981\u5F15\u7528\u7684\u5185\u5BB9";
      this.statusEl.classList.remove("is-ready");
      this.statusEl.removeAttribute("title");
      this.insertBtn.disabled = true;
    }
  }
  commit() {
    if (this.picked || this.closed) return;
    const live = this.liveSelection();
    if (live) this.selection = live;
    if (!this.selection) return;
    const selection = this.selection;
    this.picked = true;
    this.close();
    window.setTimeout(() => this.options.onPick(selection), 0);
  }
  onClose() {
    this.closed = true;
    if (this.abort) {
      this.abort.abort();
      this.abort = null;
    }
    for (const comp of this.components) {
      try {
        comp.unload();
      } catch (err) {
        console.error("[paragraph-quote] unload render component failed", err);
      }
    }
    this.components = [];
    this.blockEls = [];
    this.blocks = [];
    this.contentEl.replaceChildren();
    if (!this.picked) this.options.onCancel();
  }
};
var ParagraphQuotePlugin = class extends import_obsidian2.Plugin {
  constructor() {
    super(...arguments);
    this.flowOpen = false;
  }
  async onload() {
    this.registerEditorExtension(cjkEmphasisExtension());
    this.patchInsertLinkCommand();
    this.registerMarkdownPostProcessor((el, ctx) => {
      el.querySelectorAll('.callout[data-callout="' + CALLOUT_TYPE + '"]').forEach((callout) => {
        callout.classList.add("pq-quote");
        if (ctx.sourcePath && !callout.dataset.pqSourcePath) callout.dataset.pqSourcePath = ctx.sourcePath;
        this.ensureJumpButton(callout);
      });
    });
    this.registerDomEvent(document, "click", (evt) => this.handleDocumentClick(evt), true);
    this.addCommand({
      id: COMMAND_ID,
      name: "\u63D2\u5165\u6BB5\u843D\u5F15\u7528",
      hotkeys: [{ modifiers: ["Mod", "Shift"], key: "Q" }],
      editorCallback: (editor, view) => {
        if (!view.file) return;
        this.openSourcePicker(editor, view);
      }
    });
    this.addRibbonIcon("quote-glyph", "\u63D2\u5165\u6BB5\u843D\u5F15\u7528", () => {
      const view = this.app.workspace.getActiveViewOfType(import_obsidian2.MarkdownView);
      if (!view || !view.file || !view.editor || view.getMode() !== "source") {
        new import_obsidian2.Notice("\u8BF7\u5148\u6253\u5F00\u4E00\u7BC7\u7B14\u8BB0\u5E76\u8FDB\u5165\u7F16\u8F91\u6A21\u5F0F\uFF0C\u518D\u63D2\u5165\u6BB5\u843D\u5F15\u7528");
        return;
      }
      this.openSourcePicker(view.editor, view);
    });
  }
  titleLinkPlanFor(editor) {
    if (!editor || !editor.somethingSelected()) return null;
    return buildTitleWikilink(editor.getSelection());
  }
  patchInsertLinkCommand() {
    const registry = this.app.commands?.commands;
    const command = registry?.[INSERT_LINK_COMMAND_ID];
    if (!command || typeof command.editorCallback !== "function") return;
    const original = command.editorCallback;
    if (original.__pqTitleLinkWrapped) return;
    const wrapped = (editor, view) => {
      const plan = this.titleLinkPlanFor(editor);
      if (plan) {
        editor.replaceSelection(plan.insert);
        editor.focus();
        return void 0;
      }
      return original.call(command, editor, view);
    };
    wrapped.__pqTitleLinkWrapped = true;
    command.editorCallback = wrapped;
    this.originalInsertLink = original;
    this.wrappedInsertLink = wrapped;
  }
  onunload() {
    const registry = this.app.commands?.commands;
    const command = registry?.[INSERT_LINK_COMMAND_ID];
    if (command && this.wrappedInsertLink && command.editorCallback === this.wrappedInsertLink) {
      command.editorCallback = this.originalInsertLink;
    }
  }
  ensureJumpButton(callout) {
    const anchor = callout.querySelector(".callout-title-inner a.internal-link");
    if (!anchor) return;
    anchor.removeAttribute("aria-label");
    anchor.removeAttribute("data-tooltip-position");
    if (callout.querySelector(":scope > ." + JUMP_BTN_CLASS)) return;
    const button = makeEl("button", JUMP_BTN_CLASS);
    button.type = "button";
    button.setAttribute("aria-label", "\u8DF3\u8F6C\u5230\u539F\u6587\u6BB5\u843D");
    button.setAttribute("data-tooltip-position", "top");
    button.innerHTML = JUMP_ICON_SVG;
    const content = callout.querySelector(":scope > .callout-content");
    if (content) callout.insertBefore(button, content);
    else callout.appendChild(button);
  }
  openSourcePicker(editor, view) {
    if (this.flowOpen) return;
    this.flowOpen = true;
    const activePath = view.file ? view.file.path : null;
    const picker = new SourcePickerModal(this.app, {
      activePath,
      onPick: (file) => this.openPreview(editor, file),
      onCancel: () => {
        this.flowOpen = false;
      }
    });
    picker.open();
  }
  openPreview(editor, sourceFile) {
    const preview = new QuotePreviewModal(this.app, sourceFile, {
      onPick: (selection) => {
        void this.completeQuote(editor, sourceFile, selection);
      },
      onCancel: () => {
        this.flowOpen = false;
      }
    });
    preview.open();
  }
  async completeQuote(editor, sourceFile, selection) {
    try {
      const ensured = await this.ensureBlockId(sourceFile, selection.block, selection.text).catch((err) => {
        console.error("[paragraph-quote] ensureBlockId failed", err);
        return { id: null, reason: "error" };
      });
      const linkPath = sourceFile.path.replace(/\.md$/i, "");
      const quoteBlock = formatQuoteCallout({
        linkPath,
        title: sourceFile.basename,
        id: ensured.id,
        text: selection.text
      });
      if (!quoteBlock) {
        new import_obsidian2.Notice("\u6240\u9009\u5185\u5BB9\u4E3A\u7A7A\uFF0C\u672A\u63D2\u5165\u5F15\u7528");
        return;
      }
      insertQuoteIntoEditor(editor, quoteBlock);
      if (ensured.id) {
        new import_obsidian2.Notice("\u5DF2\u63D2\u5165\u6BB5\u843D\u5F15\u7528\uFF08\u6765\u81EA\u300C" + sourceFile.basename + "\u300D\uFF09");
      } else if (ensured.reason === "write-failed") {
        new import_obsidian2.Notice("\u5F15\u7528\u5DF2\u63D2\u5165\uFF0C\u4F46\u6E90\u7B14\u8BB0\u65E0\u6CD5\u5199\u5165\uFF0C\u70B9\u51FB\u53EA\u80FD\u6253\u5F00\u6E90\u7B14\u8BB0");
      } else {
        new import_obsidian2.Notice("\u5F15\u7528\u5DF2\u63D2\u5165\uFF0C\u4F46\u6E90\u6BB5\u843D\u5DF2\u53D8\u5316\uFF0C\u672A\u80FD\u6DFB\u52A0\u7CBE\u51C6\u5B9A\u4F4D");
      }
    } catch (err) {
      console.error("[paragraph-quote] insert failed", err);
      new import_obsidian2.Notice("\u63D2\u5165\u6BB5\u843D\u5F15\u7528\u5931\u8D25\uFF1A" + (err instanceof Error ? err.message : String(err)));
    } finally {
      this.flowOpen = false;
    }
  }
  async ensureBlockId(file, captured, quoteText) {
    const initial = await this.app.vault.read(file);
    const initialTarget = findAnchorBlock(parseSourceBlocks(initial), captured, quoteText);
    if (initialTarget?.existingId) return { id: initialTarget.existingId };
    if (!initialTarget) return { id: null, reason: "no-block" };
    if (!initialTarget.anchor) return { id: null, reason: "no-anchor" };
    let finalId = null;
    try {
      await this.app.vault.process(file, (data) => {
        const blocks = parseSourceBlocks(data);
        const target = findAnchorBlock(blocks, captured, quoteText);
        if (!target) return data;
        if (target.existingId) {
          finalId = target.existingId;
          return data;
        }
        if (!target.anchor) return data;
        const id = generateBlockId(data);
        const updated = addBlockId(data, target, id);
        if (updated === data) return data;
        finalId = id;
        return updated;
      });
    } catch (err) {
      console.error("[paragraph-quote] failed to write block id", err);
      return { id: null, reason: "write-failed" };
    }
    return finalId ? { id: finalId } : { id: null, reason: "no-anchor" };
  }
  handleDocumentClick(evt) {
    if (evt.defaultPrevented) return;
    const target = evt.target;
    if (!(target instanceof Element)) return;
    if (target.closest(".pq-modal")) return;
    const jumpButton = target.closest("." + JUMP_BTN_CLASS);
    if (jumpButton) {
      const callout2 = jumpButton.closest('.callout[data-callout="' + CALLOUT_TYPE + '"]');
      const anchor2 = callout2?.querySelector(".callout-title-inner a.internal-link");
      const href2 = anchor2?.getAttribute("data-href") || anchor2?.getAttribute("href") || "";
      if (!callout2 || !href2) return;
      evt.preventDefault();
      evt.stopPropagation();
      const sourcePath2 = callout2.dataset.pqSourcePath || this.app.workspace.getActiveFile()?.path || "";
      void this.navigateQuote(href2, sourcePath2, callout2);
      return;
    }
    if (target.closest("a, .internal-link, .edit-block-button, .callout-fold, .callout-icon, button, input, textarea, select")) {
      return;
    }
    const callout = target.closest('.callout[data-callout="' + CALLOUT_TYPE + '"]');
    if (!callout) return;
    const anchor = callout.querySelector(".callout-title-inner a.internal-link");
    const href = anchor?.getAttribute("data-href") || anchor?.getAttribute("href") || "";
    if (!href) return;
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed && selection.toString().trim().length > 0) return;
    evt.preventDefault();
    evt.stopPropagation();
    const sourcePath = callout.dataset.pqSourcePath || this.app.workspace.getActiveFile()?.path || "";
    void this.navigateQuote(href, sourcePath, callout);
  }
  async navigateQuote(href, sourcePath, calloutEl) {
    try {
      const parsed = parseQuoteHref(href);
      if (!parsed.linkPath) return;
      const file = this.app.metadataCache.getFirstLinkpathDest(parsed.linkPath, sourcePath);
      if (!file) {
        new import_obsidian2.Notice("\u627E\u4E0D\u5230\u6E90\u7B14\u8BB0\uFF1A" + parsed.linkPath);
        return;
      }
      if (!parsed.subpath) {
        await this.app.workspace.openLinkText(file.path, sourcePath, false);
        void this.flashNativeTarget();
        return;
      }
      if (!parsed.blockId) {
        await this.app.workspace.openLinkText(href, sourcePath, false);
        void this.flashNativeTarget();
        return;
      }
      let content = "";
      try {
        content = await this.app.vault.read(file);
      } catch (err) {
        console.error("[paragraph-quote] failed to read target note", err);
      }
      const blocks = parseSourceBlocks(content);
      const target = blocks.find((block) => block.existingId === parsed.blockId);
      if (target) {
        const link = parsed.linkPath + "#^" + parsed.blockId;
        await this.app.workspace.openLinkText(link, sourcePath, false);
        void this.flashNativeTarget();
        return;
      }
      const quoteText = quoteTextFromCallout(calloutEl);
      const fallback = findBlockForQuote(blocks, quoteText);
      if (fallback) {
        await this.locateFallback(file, fallback, sourcePath);
        new import_obsidian2.Notice("\u539F\u6BB5\u843D\u5B9A\u4F4D\u5DF2\u53D8\u5316\uFF0C\u5DF2\u6309\u5F15\u7528\u6587\u5B57\u5B9A\u4F4D\u5230\u539F\u6BB5\u843D");
        return;
      }
      await this.app.workspace.openLinkText(file.path, sourcePath, false);
      new import_obsidian2.Notice("\u672A\u627E\u5230\u539F\u6BB5\u843D\uFF1A\u6E90\u7B14\u8BB0\u4E2D\u7684 block id \u548C\u5F15\u7528\u6587\u5B57\u90FD\u5DF2\u53D8\u5316\uFF0C\u5DF2\u6253\u5F00\u6E90\u7B14\u8BB0");
    } catch (err) {
      console.error("[paragraph-quote] navigation failed", err);
      new import_obsidian2.Notice("\u8DF3\u8F6C\u5230\u6E90\u6BB5\u843D\u5931\u8D25\uFF1A" + (err instanceof Error ? err.message : String(err)));
    }
  }
  highlightElement(el) {
    el.classList.add(JUMP_CLASS);
    window.setTimeout(() => el.classList.remove(JUMP_CLASS), JUMP_HIGHLIGHT_MS + 900);
  }
  async flashNativeTarget() {
    for (let attempt = 0; attempt < 22; attempt++) {
      await sleep(attempt === 0 ? 40 : 80);
      const view = this.app.workspace.getActiveViewOfType(import_obsidian2.MarkdownView);
      if (!view) continue;
      const flashes = Array.from(view.containerEl.querySelectorAll(".is-flashing"));
      if (flashes.length) {
        for (const el of flashes) this.highlightElement(el);
        return;
      }
    }
  }
  async locateFallback(file, block, sourcePath) {
    await this.app.workspace.openLinkText(file.path, sourcePath, false);
    await sleep(60);
    const view = this.app.workspace.getActiveViewOfType(import_obsidian2.MarkdownView);
    if (!view) return;
    if (view.getMode() !== "preview" && view.editor) {
      const lastLine = block.raw.split("\n").pop() ?? "";
      const from = { line: block.startLine, ch: 0 };
      const to = { line: block.endLine, ch: lastLine.length };
      view.editor.setSelection(from, to);
      view.editor.scrollIntoView({ from, to }, true);
      if (!import_obsidian2.Platform.isMobile) view.editor.focus();
      return;
    }
    const plain = normalizeLoose(markdownToPlainText(block.raw)).replace(/\^[a-z0-9][a-z0-9-]*$/, "");
    if (!plain) return;
    const selector = [
      ".markdown-preview-view .el-p",
      ".markdown-preview-view .el-h1",
      ".markdown-preview-view .el-h2",
      ".markdown-preview-view .el-h3",
      ".markdown-preview-view .el-h4",
      ".markdown-preview-view .el-h5",
      ".markdown-preview-view .el-h6",
      ".markdown-preview-view .el-blockquote",
      ".markdown-preview-view .el-pre",
      ".markdown-preview-view .el-table",
      ".markdown-preview-view li",
      ".markdown-preview-view p",
      ".markdown-preview-view h1",
      ".markdown-preview-view h2",
      ".markdown-preview-view h3",
      ".markdown-preview-view h4",
      ".markdown-preview-view h5",
      ".markdown-preview-view h6",
      ".markdown-preview-view blockquote",
      ".markdown-preview-view pre"
    ].join(", ");
    for (let attempt = 0; attempt < 20; attempt++) {
      await sleep(attempt === 0 ? 80 : 90);
      const root = this.app.workspace.getActiveViewOfType(import_obsidian2.MarkdownView)?.containerEl;
      if (!root) continue;
      let best = null;
      let bestLength = Infinity;
      for (const el of Array.from(root.querySelectorAll(selector))) {
        const text = normalizeLoose(el.textContent ?? "");
        if (!text) continue;
        if (text.includes(plain) || plain.includes(text) && text.length >= Math.max(4, plain.length * 0.5)) {
          if (text.length < bestLength) {
            best = el;
            bestLength = text.length;
          }
        }
      }
      if (best) {
        best.scrollIntoView({ block: "center" });
        this.highlightElement(best);
        return;
      }
    }
  }
};
