import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const outfile = path.join(here, '.tmp-locator.mjs');

await esbuild.build({
  entryPoints: [path.join(root, 'src', 'locator.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile,
  logLevel: 'silent',
});

const loc = await import(pathToFileURL(outfile).href + '?t=' + Date.now());

const cjkOutfile = path.join(here, '.tmp-cjk-scanner.mjs');
await esbuild.build({
  entryPoints: [path.join(root, 'src', 'cjk-scanner.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: cjkOutfile,
  logLevel: 'silent',
});
const cjk = await import(pathToFileURL(cjkOutfile).href + '?t=' + Date.now());

const titleOutfile = path.join(here, '.tmp-title-link.mjs');
await esbuild.build({
  entryPoints: [path.join(root, 'src', 'title-link.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: titleOutfile,
  logLevel: 'silent',
});
const titleLink = await import(pathToFileURL(titleOutfile).href + '?t=' + Date.now());
let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok - ' + name);
  } catch (err) {
    console.error('FAIL - ' + name);
    throw err;
  }
}

const SAMPLE = [
  '---',
  'tags: [test]',
  '---',
  '# 标题一 ^headid',
  '',
  '第一段普通文字，带 **加粗** 和 [[链接笔记|别名]]。',
  '',
  '第二段续行一',
  '第二段续行二',
  '',
  '- 列表项一',
  '  - 子项 A',
  '  - 子项 B',
  '- [ ] 列表项二 ^taskid',
  '',
  '> 引用一行',
  '> 引用二行',
  '> ^bqid',
  '',
  '> [!note] 提示框',
  '> 正文',
  '',
  '```js',
  'const a = 1;',
  '```',
  '^codeid',
  '',
  '| A | B |',
  '| --- | --- |',
  '| 1 | 2 |',
  '^tableid',
  '',
  '$$x=1$$',
  '^mathid',
  '',
  '最后一段。',
  '',
].join('\n');

test('parseSourceBlocks: frontmatter skipped and block kinds / line numbers are correct', () => {
  const blocks = loc.parseSourceBlocks(SAMPLE);
  const kinds = blocks.map((b) => b.kind);
  assert.deepEqual(kinds, [
    'heading',
    'paragraph',
    'paragraph',
    'list-item',
    'list-item',
    'blockquote',
    'blockquote',
    'code',
    'table',
    'math',
    'paragraph',
  ]);
  assert.equal(blocks[0].existingId, 'headid');
  assert.equal(blocks[0].startLine, 3);
  assert.equal(blocks[1].existingId, null);
  assert.equal(blocks[1].raw, '第一段普通文字，带 **加粗** 和 [[链接笔记|别名]]。');
  assert.deepEqual(blocks[1].anchor, { type: 'append-line', line: 5 });
  assert.equal(blocks[2].raw, '第二段续行一\n第二段续行二');
  assert.deepEqual(blocks[2].anchor, { type: 'append-line', line: 8 });
  assert.equal(blocks[3].raw, '- 列表项一\n  - 子项 A\n  - 子项 B');
  assert.deepEqual(blocks[3].anchor, { type: 'append-line', line: 10 });
  assert.equal(blocks[4].existingId, 'taskid');
  assert.equal(blocks[5].existingId, 'bqid');
  assert.equal(blocks[5].anchor, null);
  assert.equal(blocks[6].existingId, null);
  assert.deepEqual(blocks[6].anchor, { type: 'append-quote-line', line: 20 });
  assert.equal(blocks[7].existingId, 'codeid');
  assert.equal(blocks[8].existingId, 'tableid');
  assert.equal(blocks[9].existingId, 'mathid');
  assert.equal(blocks[10].existingId, null);
  assert.deepEqual(blocks[10].anchor, { type: 'append-line', line: 35 });
});

test('trailingBlockId matches Obsidian: caret follows whitespace/punctuation, not a letter or digit', () => {
  assert.equal(loc.trailingBlockId('文字 ^abc-1'), 'abc-1');
  assert.equal(loc.trailingBlockId('**粗体**^pq-9lz969'), 'pq-9lz969');
  assert.equal(loc.trailingBlockId('`code`^code-1'), 'code-1');
  assert.equal(loc.trailingBlockId('文字^abc'), null);
  assert.equal(loc.trailingBlockId('中文^abc'), null);
  assert.equal(loc.trailingBlockId('x^2'), null);
  assert.equal(loc.trailingBlockId('^standalone'), 'standalone');
  assert.equal(loc.trailingBlockId('文字 ^'), null);
});

test('addBlockId round-trips for paragraph, heading, list, blockquote, code, table, math', () => {
  const ROUNDTRIP_SAMPLES = {
    heading: '# 没有 ID 的标题\n',
    paragraph: SAMPLE,
    'list-item': SAMPLE,
    blockquote: '> 没有 ID 的引用\n',
    code: '```js\nconst x = 1;\n```\n',
    table: '| A | B |\n| --- | --- |\n| 1 | 2 |\n',
    math: '$$x=1$$\n',
  };
  for (const kind of Object.keys(ROUNDTRIP_SAMPLES)) {
    const content = ROUNDTRIP_SAMPLES[kind];
    const before = loc.parseSourceBlocks(content);
    const block = before.find((b) => b.kind === kind && !b.existingId && b.anchor);
    assert.ok(block, 'needs anchorable block of kind ' + kind);
    const id = 'pq-test01';
    const updated = loc.addBlockId(content, block, id);
    const after = loc.parseSourceBlocks(updated);
    const target = after.find((b) => b.existingId === id);
    assert.ok(target, 'id should be parsed back for ' + kind + '\n' + updated);
    assert.equal(target.kind, kind);
    const actualRaw = kind === 'blockquote'
      ? target.raw.replace(/\n> \^pq-test01$/, '')
      : target.raw.replace(' ^pq-test01', '');
    assert.equal(actualRaw, block.raw);
    // Only one line was modified / inserted.
    const oldLines = content.split('\n').length;
    const newLines = updated.split('\n').length;
    assert.ok(Math.abs(newLines - oldLines) <= 1, 'must not add more than one line for ' + kind);
  }
});

test('addBlockId keeps CRLF, untouched lines, and adds canonical syntax', () => {
  const crlf = '第一段\r\n\r\n第二段\r\n';
  const blocks = loc.parseSourceBlocks(crlf);
  const updated = loc.addBlockId(crlf, blocks[1], 'pq-abc123');
  assert.equal(updated, '第一段\r\n\r\n第二段 ^pq-abc123\r\n');
  assert.ok(!/[^\r]\n/.test(updated));
  const bq = loc.addBlockId('> 引用\n', loc.parseSourceBlocks('> 引用\n')[0], 'pq-bq1');
  assert.equal(bq, '> 引用\n> ^pq-bq1\n');
  const code = loc.addBlockId('```\nx\n```\n', loc.parseSourceBlocks('```\nx\n```\n')[0], 'pq-c1');
  assert.equal(code, '```\nx\n```\n^pq-c1\n');
  const noEol = loc.addBlockId('段落', loc.parseSourceBlocks('段落')[0], 'pq-e1');
  assert.equal(noEol, '段落 ^pq-e1');
});

test('addBlockId preserves spacing and does not touch other content', () => {
  const content = '# 标题\n\n第一段\n\n第二段\n';
  const blocks = loc.parseSourceBlocks(content);
  const updated = loc.addBlockId(content, blocks[1], 'pq-x1');
  assert.equal(updated, '# 标题\n\n第一段 ^pq-x1\n\n第二段\n');
  assert.equal(loc.addBlockId(updated, { ...blocks[0], anchor: null }, 'zzz'), updated);
});

test('parseQuoteHref handles paths, block ids, headings, aliases', () => {
  assert.deepEqual(loc.parseQuoteHref('参考资料/深度工作#^pq-abc123'), {
    linkPath: '参考资料/深度工作',
    subpath: '^pq-abc123',
    blockId: 'pq-abc123',
  });
  assert.deepEqual(loc.parseQuoteHref('笔记.md#^pq-abc123|别名'), {
    linkPath: '笔记',
    subpath: '^pq-abc123',
    blockId: 'pq-abc123',
  });
  assert.deepEqual(loc.parseQuoteHref('笔记#第二节#小节'), {
    linkPath: '笔记',
    subpath: '第二节#小节',
    blockId: null,
  });
  assert.deepEqual(loc.parseQuoteHref('[[笔记]]'), { linkPath: '笔记', subpath: '', blockId: null });
  assert.equal(loc.parseQuoteHref('笔记#^bad id').blockId, null);
});

test('formatQuoteCallout produces canonical callout and round-trips link', () => {
  const text = '第一段选中文字。\n\n第二段选中文字。';
  const block = loc.formatQuoteCallout({
    linkPath: '参考资料/深度工作',
    title: '深度工作',
    id: 'pq-abc123',
    text,
  });
  assert.equal(
    block,
    '> [!para-quote] 引自 [[参考资料/深度工作#^pq-abc123|深度工作]]\n> 第一段选中文字。\n>\n> 第二段选中文字。',
  );
  const link = block.split('\n')[0].match(/\[\[([^\]]+)\]\]/)[1];
  assert.deepEqual(loc.parseQuoteHref(link), {
    linkPath: '参考资料/深度工作',
    subpath: '^pq-abc123',
    blockId: 'pq-abc123',
  });
  const withoutId = loc.formatQuoteCallout({ linkPath: '笔记', title: '笔|记', id: null, text: '内容' });
  assert.equal(withoutId, '> [!para-quote] 引自 [[笔记|笔 记]]\n> 内容');
  assert.equal(loc.formatQuoteCallout({ linkPath: '笔记', title: '笔记', id: 'pq-1', text: '  \n ' }), '');
});

test('cleanSelectedText normalizes whitespace and keeps paragraph breaks', () => {
  assert.equal(loc.cleanSelectedText('  第一行  \n\n\n  第二行  \n'), '第一行\n\n第二行');
  assert.equal(loc.cleanSelectedText('a\u00a0\tb'), 'a b');
});

test('markdownToPlainText + findBlockForQuote matches formatted paragraphs and mid-paragraph selections', () => {
  const blocks = loc.parseSourceBlocks(
    '# 标题\n\n普通段落，带 **重点** 和 [[某笔记|别名显示]] 以及 `代码`。\n\n- 列表里的 **一项** 内容\n',
  );
  assert.equal(loc.markdownToPlainText(blocks[1].raw), '普通段落，带 重点 和 别名显示 以及 代码。');
  assert.equal(loc.findBlockForQuote(blocks, '带 重点 和 别名显示')?.kind, 'paragraph');
  assert.equal(loc.findBlockForQuote(blocks, '列表里的一项内容')?.kind, 'list-item');
  assert.equal(loc.findBlockForQuote(blocks, '完全不存在的内容'), null);
});

test('generateBlockId produces pq-xxxxxx and avoids collisions', () => {
  const id = loc.generateBlockId('没有 id 的内容', () => 0.1234567);
  assert.match(id, /^pq-[a-z0-9]{6}$/);
  let calls = 0;
  const fixed = () => (calls++ === 0 ? 0 : 0.5);
  const collided = loc.generateBlockId('已有 ^pq-000000 的内容', fixed);
  assert.notEqual(collided, 'pq-000000');
  // With fixed random()=0 the first candidate always collides, so the second must differ.
  assert.match(collided, /^pq-[a-z0-9]{6}$/);
});

test('findAnchorBlock prefers existing id and locates text after earlier lines shift', () => {
  const original = '前文\n\n要引用的目标段落。\n\n后文\n';
  const captured = loc.parseSourceBlocks(original).find((b) => b.kind === 'paragraph' && b.startLine === 2);
  assert.ok(captured);
  const shifted = '新增的一段。\n\n前文\n\n要引用的目标段落。\n\n后文\n';
  const found = loc.findAnchorBlock(loc.parseSourceBlocks(shifted), captured, '要引用的目标段落。');
  assert.equal(found?.startLine, 4);
  const modified = '前文\n\n要引用的目标段落。 ^existing9\n\n后文\n';
  const capturedWithId = { ...captured, existingId: 'existing9' };
  assert.equal(loc.findAnchorBlock(loc.parseSourceBlocks(modified), capturedWithId, '要引用的目标段落。')?.existingId, 'existing9');
});


test('planQuoteInsertion keeps blank lines around quote and leaves a safe cursor line', () => {
  const quote = '> [!para-quote] 引自 [[笔记#^pq-1|笔记]]\n> 引用文字';
  const cases = [
    ['空文档', '', 0, 0],
    ['段尾无换行', '前文', 2, 2],
    ['空行开头', '前文\n\n后文\n', 4, 4],
    ['行中', '前文后文', 2, 2],
    ['行首换行', '前文\n后文', 3, 3],
  ];
  const quoteLineCount = quote.split('\n').length;
  for (const [name, doc, from, to] of cases) {
    const plan = loc.planQuoteInsertion(doc, from, to, quote);
    const result = doc.slice(0, from) + plan.text + doc.slice(to);
    const lines = result.split('\n');
    const cursor = (() => { let line = 0, start = 0; for (let i = 0; i < plan.cursorOffset; i++) if (result[i] === '\n') { line++; start = i + 1; } return { line, ch: plan.cursorOffset - start }; })();
    // The quote is isolated by a blank line before it (unless at doc start).
    const quoteLine = lines.findIndex((l) => l.startsWith('> [!para-quote]'));
    assert.ok(quoteLine >= 0, name + ': quote inserted');
    if (quoteLine > 0) assert.equal(lines[quoteLine - 1], '', name + ': blank line before quote');
    // The cursor sits on an empty line, with at least one blank line between it and the quote.
    assert.equal(cursor.line, quoteLine + quoteLineCount + 1, name + ': cursor line');
    assert.equal(cursor.ch, 0, name + ': cursor at line start');
    assert.equal(lines[cursor.line] ?? '', '', name + ': cursor line empty');
    assert.equal(lines[cursor.line - 1], '', name + ': blank line before cursor line');
    // If there is following text, at least one blank line separates it from the cursor line.
    const following = lines[cursor.line + 1];
    if (following !== undefined && following.trim() !== '') {
      assert.equal(following, '', name + ': blank line after cursor line');
    }
    // Simulate typing on the cursor line and check that the callout is still its own block.
    const typed = result.slice(0, plan.cursorOffset) + '新段落' + result.slice(plan.cursorOffset);
    const typedLines = typed.split('\n');
    const ql = typedLines.findIndex((l) => l.startsWith('> [!para-quote]'));
    let qEnd = ql;
    while (qEnd + 1 < typedLines.length && typedLines[qEnd + 1].startsWith('>')) qEnd++;
    assert.equal(typedLines[qEnd + 1], '', name + ': blank line survives typing');
  }
});

test('planQuoteInsertion replaces an existing selection and preserves surrounding text', () => {
  const plan = loc.planQuoteInsertion('前文旧内容后文', 2, 5, '> [!para-quote] 引自 [[笔记|笔记]]\n> 新引用');
  const result = '前文' + plan.text + '后文';
  assert.ok(!result.includes('旧内容'));
  assert.ok(result.includes('前文\n\n> [!para-quote]'));
  assert.ok(result.endsWith('\n\n后文'));
});

test('markdownToPlainText ignores dedicated blockquote id lines', () => {
  const blocks = loc.parseSourceBlocks('> 引用正文\n> ^pq-bq9\n');
  assert.equal(loc.markdownToPlainText(blocks[0].raw), '引用正文');
  assert.equal(loc.findBlockForQuote(blocks, '引用正文')?.kind, 'blockquote');
});

// ---- CJK emphasis live-preview scanner (commonmark-spec#650) ----
const kinds = (text) => cjk.scanLine(text).matches.map((m) => m.kind);
test('CJK boundary emphasis is recognised by the live preview scanner', () => {
  assert.deepEqual(kinds('**文字。**x'), ['strong']);
  assert.deepEqual(kinds('*文字。*接着'), ['em']);
  assert.deepEqual(kinds('***文字。***继续'), ['strong-em']);
  assert.deepEqual(kinds('==文字。==继续'), ['highlight']);
  assert.deepEqual(kinds('~~文字。~~继续'), ['strike']);
  assert.deepEqual(kinds('前面**“引用”**后面'), ['strong']);
});
test('CJK scanner leaves well-formed, non-CJK and masked text alone', () => {
  assert.deepEqual(kinds('**文字。**，'), ['strong']);
  assert.deepEqual(kinds('**文字。 **'), []);
  assert.deepEqual(kinds('** 文字。**'), []);
  assert.deepEqual(kinds('**hello.**x'), []);
  assert.deepEqual(kinds('==hello.==x'), []);
  assert.deepEqual(kinds('`**文字。**x`'), []);
  assert.deepEqual(kinds('$$**文字。**x$$'), []);
});
test('CJK scanner handles bold followed by existing bold (user case)', () => {
  const text = '前面：**这个功能到底是不是伪需求？**需不要将这个功能开发出来？**实践**是必不可少的';
  const m = cjk.scanLine(text).matches;
  assert.deepEqual(m.map((x) => x.kind), ['strong', 'strong']);
  assert.equal(text.slice(m[0].contentFrom, m[0].contentTo), '这个功能到底是不是伪需求？');
  assert.equal(text.slice(m[1].contentFrom, m[1].contentTo), '实践');
});

// ---- selected-text title link (Mod+K / alias independence) ----
test('title link defaults target and alias to the selected text', () => {
  const plan = titleLink.buildTitleWikilink('首先，我想要做到到事情是');
  assert.ok(plan);
  assert.equal(plan.insert, '[[首先，我想要做到到事情是|首先，我想要做到到事情是]]');
  assert.equal(plan.cursorOffset, plan.insert.length);
  // The cursor lands right after ]], so pressing Enter adds a new line instead of breaking the link.
  assert.ok(plan.insert.endsWith(']]'));
});
test('title link trims whitespace and rejects empty, multiline or wikilink-syntax selections', () => {
  assert.equal(titleLink.buildTitleWikilink('  选中文字  ').insert, '[[选中文字|选中文字]]');
  assert.equal(titleLink.buildTitleWikilink('a\u00a0b').insert, '[[a b|a b]]');
  assert.equal(titleLink.buildTitleWikilink(''), null);
  assert.equal(titleLink.buildTitleWikilink('   \n\t'), null);
  assert.equal(titleLink.buildTitleWikilink('第一行\n第二行'), null);
  assert.equal(titleLink.buildTitleWikilink('a|b'), null);
  assert.equal(titleLink.buildTitleWikilink('a[b]'), null);
  assert.equal(titleLink.buildTitleWikilink('标题#小节'), null);
  assert.equal(titleLink.buildTitleWikilink('文字^块'), null);
});
test('title link keeps quote source alias and alias parsing unchanged', () => {
  const withId = loc.formatQuoteCallout({ linkPath: '参考资料/深度工作', title: '深度工作', id: 'pq-abc123', text: '选中文字' });
  assert.ok(withId.includes('[[参考资料/深度工作#^pq-abc123|深度工作]]'));
  assert.deepEqual(loc.parseQuoteHref('参考资料/深度工作#^pq-abc123|深度工作'), {
    linkPath: '参考资料/深度工作', subpath: '^pq-abc123', blockId: 'pq-abc123',
  });
  assert.equal(loc.markdownToPlainText('[[目标|显示名]] 和 [链接文字](链接地址)'), '显示名 和 链接文字');
});

console.log('\n' + passed + ' tests passed.');
