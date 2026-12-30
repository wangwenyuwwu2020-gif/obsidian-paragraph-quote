import {
  App,
  Component,
  Editor,
  MarkdownRenderer,
  MarkdownView,
  Modal,
  Notice,
  Platform,
  Plugin,
  TFile,
} from 'obsidian';
import {
  SourceBlock,
  addBlockId,
  cleanSelectedText,
  findAnchorBlock,
  findBlockForQuote,
  formatQuoteCallout,
  generateBlockId,
  markdownToPlainText,
  normalizeLoose,
  parseQuoteHref,
  parseSourceBlocks,
  planQuoteInsertion,
} from './locator';
import { cjkEmphasisExtension } from './cjk-extension';
import { buildTitleWikilink, TitleLinkPlan } from './title-link';

const COMMAND_ID = 'insert-paragraph-quote';
const INSERT_LINK_COMMAND_ID = 'editor:insert-link';
const CALLOUT_TYPE = 'para-quote';
const JUMP_CLASS = 'pq-jump-target';
const JUMP_HIGHLIGHT_MS = 2800;
const JUMP_BTN_CLASS = 'pq-jump-btn';
interface EditorLinkCommand {
  editorCallback?: (editor: Editor, view?: MarkdownView) => unknown;
  [key: string]: unknown;
}

const JUMP_ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="svg-icon lucide-maximize-2" aria-hidden="true"><path d="M15 3h6v6"></path><path d="m21 3-7 7"></path><path d="m3 21 7-7"></path><path d="M9 21H3v-6"></path></svg>';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function makeEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function offsetFromPos(doc: string, pos: { line: number; ch: number }): number {
  const lines = doc.split('\n');
  const line = Math.max(0, Math.min(pos.line, lines.length - 1));
  let offset = 0;
  for (let i = 0; i < line; i++) offset += lines[i].length + 1;
  return offset + Math.min(pos.ch, lines[line].length);
}

function posFromOffset(doc: string, offset: number): { line: number; ch: number } {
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

/**
 * Inserts a quote callout at the cursor (replacing any selection), keeps blank lines around it,
 * and leaves the cursor on an empty line below the quote so the user can keep writing.
 */
export function insertQuoteIntoEditor(editor: Editor, quoteBlock: string): void {
  const doc = editor.getValue();
  const from = editor.getCursor('from');
  const to = editor.getCursor('to');
  const fromOffset = offsetFromPos(doc, from);
  const toOffset = offsetFromPos(doc, to);
  const plan = planQuoteInsertion(doc, fromOffset, toOffset, quoteBlock);
  editor.replaceRange(plan.text, from, to);
  const updated = editor.getValue();
  const cursor = posFromOffset(updated, Math.min(plan.cursorOffset, updated.length));
  editor.setCursor(cursor);
  editor.scrollIntoView({ from: cursor, to: cursor }, true);
}

function appendHighlightedText(el: HTMLElement, text: string, query: string): void {
  const q = query.trim().toLowerCase();
  const index = q ? text.toLowerCase().indexOf(q) : -1;
  if (index < 0) {
    el.textContent = text;
    return;
  }
  if (index > 0) el.appendChild(document.createTextNode(text.slice(0, index)));
  const mark = makeEl('mark', 'pq-match', text.slice(index, index + q.length));
  el.appendChild(mark);
  const rest = text.slice(index + q.length);
  if (rest) el.appendChild(document.createTextNode(rest));
}

function quoteTextFromCallout(calloutEl: HTMLElement | null): string {
  const content = calloutEl?.querySelector<HTMLElement>('.callout-content');
  if (!content) return '';
  const parts: string[] = [];
  for (const child of Array.from(content.children)) {
    if (child.matches('ul, ol')) {
      for (const li of Array.from(child.querySelectorAll(':scope > li'))) {
        const text = cleanSelectedText(li.textContent ?? '');
        if (text) parts.push(text);
      }
    } else {
      const text = cleanSelectedText(child.textContent ?? '');
      if (text) parts.push(text);
    }
  }
  return parts.length ? parts.join('\n\n') : cleanSelectedText(content.textContent ?? '');
}

interface SourcePickerOptions {
  activePath: string | null;
  onPick: (file: TFile) => void;
  onCancel: () => void;
}

class SourcePickerModal extends Modal {
  private allFiles: TFile[] = [];
  private filtered: TFile[] = [];
  private rows: HTMLButtonElement[] = [];
  private activeIndex = 0;
  private chosen = false;
  private cancelled = false;
  private recentPaths = new Map<string, number>();
  private collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });
  private searchEl!: HTMLInputElement;
  private listEl!: HTMLElement;
  private emptyEl!: HTMLElement;

  constructor(
    app: App,
    private readonly options: SourcePickerOptions,
  ) {
    super(app);
  }

  onOpen(): void {
    this.modalEl.classList.add('pq-modal', 'pq-picker-modal');
    this.titleEl.setText('选择要引用的文章');
    const content = this.contentEl;
    content.replaceChildren();

    const layout = makeEl('div', 'pq-picker-layout');
    layout.appendChild(makeEl('div', 'pq-modal-subtitle', '从知识库中选一篇笔记作为引用来源'));

    const search = makeEl('input', 'pq-search-input');
    search.type = 'search';
    search.placeholder = '按标题搜索文章…';
    search.autocomplete = 'off';
    search.spellcheck = false;
    search.setAttribute('aria-label', '按标题搜索文章');
    search.setAttribute('enterkeyhint', 'go');
    search.setAttribute('autocapitalize', 'off');
    this.searchEl = search;

    const list = makeEl('div', 'pq-picker-list');
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', '文章列表');
    this.listEl = list;
    this.emptyEl = makeEl('div', 'pq-empty', '没有匹配的文章');

    layout.appendChild(search);
    layout.appendChild(list);
    layout.appendChild(
      makeEl(
        'div',
        'pq-picker-hint',
        Platform.isMobile ? '输入标题可过滤，点一下文章即可继续' : '↑↓ 选择 · Enter 确认 · Esc 取消',
      ),
    );
    content.appendChild(layout);

    this.loadFiles();
    this.renderList('');

    search.addEventListener('input', () => this.renderList(search.value));
    search.addEventListener('keydown', (evt) => {
      if (evt.isComposing) return;
      if (evt.key === 'ArrowDown') {
        evt.preventDefault();
        if (this.filtered.length) this.setActive((this.activeIndex + 1) % this.filtered.length);
      } else if (evt.key === 'ArrowUp') {
        evt.preventDefault();
        if (this.filtered.length) this.setActive((this.activeIndex - 1 + this.filtered.length) % this.filtered.length);
      } else if (evt.key === 'Enter') {
        evt.preventDefault();
        const file = this.filtered[this.activeIndex];
        if (file) this.choose(file);
      } else if (evt.key === 'Escape') {
        evt.preventDefault();
        evt.stopPropagation();
        this.cancel();
      }
    });

    if (!Platform.isMobile) {
      window.setTimeout(() => {
        if (!this.chosen && !this.cancelled && this.searchEl.isConnected) {
          this.searchEl.focus({ preventScroll: true });
        }
      }, 30);
    }
  }

  private loadFiles(): void {
    const recent = this.app.workspace.getLastOpenFiles?.() ?? [];
    recent.forEach((path, index) => {
      const normalized = path.replace(/^\/+/, '');
      if (!this.recentPaths.has(normalized)) this.recentPaths.set(normalized, index);
    });
    const exclude = this.options.activePath;
    this.allFiles = this.app.vault
      .getMarkdownFiles()
      .filter((file) => file.path !== exclude)
      .sort((a, b) => {
        const ra = this.recentPaths.get(a.path);
        const rb = this.recentPaths.get(b.path);
        if (ra !== undefined && rb !== undefined) return ra - rb;
        if (ra !== undefined) return -1;
        if (rb !== undefined) return 1;
        return this.collator.compare(a.basename, b.basename) || this.collator.compare(a.path, b.path);
      });
  }

  private renderList(query: string): void {
    const q = query.trim().toLowerCase();
    this.filtered = q
      ? this.allFiles.filter(
          (file) => file.basename.toLowerCase().includes(q) || file.path.toLowerCase().includes(q),
        )
      : this.allFiles.slice();
    this.rows = [];
    this.activeIndex = 0;

    if (!this.filtered.length) {
      this.listEl.replaceChildren(this.emptyEl);
      return;
    }

    const fragment = document.createDocumentFragment();
    this.filtered.forEach((file, index) => {
      const row = makeEl('button', 'pq-picker-item');
      row.type = 'button';
      row.setAttribute('role', 'option');
      row.dataset.pqIndex = String(index);

      const titleRow = makeEl('span', 'pq-picker-title-row');
      const title = makeEl('span', 'pq-picker-title');
      appendHighlightedText(title, file.basename, query);
      titleRow.appendChild(title);
      if (this.recentPaths.has(file.path)) {
        titleRow.appendChild(makeEl('span', 'pq-recent-badge', '最近'));
      }

      const folder = file.parent && file.parent.path && file.parent.path !== '/' ? file.parent.path : '根目录';
      const pathEl = makeEl('span', 'pq-picker-path');
      appendHighlightedText(pathEl, folder, query);

      row.appendChild(titleRow);
      row.appendChild(pathEl);
      row.addEventListener('click', () => this.choose(file));
      row.addEventListener('mousemove', () => {
        const idx = Number(row.dataset.pqIndex);
        if (Number.isInteger(idx) && idx !== this.activeIndex) this.setActive(idx, false);
      });
      this.rows.push(row);
      fragment.appendChild(row);
    });
    this.listEl.replaceChildren(fragment);
    this.setActive(0, false);
  }

  private setActive(index: number, scroll = true): void {
    if (index < 0 || index >= this.rows.length) return;
    const previous = this.rows[this.activeIndex];
    if (previous) {
      previous.classList.remove('is-active');
      previous.setAttribute('aria-selected', 'false');
    }
    this.activeIndex = index;
    const current = this.rows[index];
    current.classList.add('is-active');
    current.setAttribute('aria-selected', 'true');
    if (scroll) current.scrollIntoView({ block: 'nearest' });
  }

  private choose(file: TFile): void {
    if (this.chosen) return;
    this.chosen = true;
    this.close();
    window.setTimeout(() => this.options.onPick(file), 0);
  }

  private cancel(): void {
    if (this.chosen || this.cancelled) return;
    this.cancelled = true;
    this.close();
  }

  onClose(): void {
    this.contentEl.replaceChildren();
    this.rows = [];
    if (!this.chosen && !this.cancelled) {
      this.cancelled = true;
      this.options.onCancel();
    }
  }
}

export interface PreviewSelection {
  text: string;
  block: SourceBlock;
}

interface PreviewPickerOptions {
  onPick: (selection: PreviewSelection) => void;
  onCancel: () => void;
}

class QuotePreviewModal extends Modal {
  private blocks: SourceBlock[] = [];
  private blockEls: Array<{ block: SourceBlock; el: HTMLElement }> = [];
  private components: Component[] = [];
  private scrollEl!: HTMLElement;
  private bodyEl!: HTMLElement;
  private statusEl!: HTMLElement;
  private insertBtn!: HTMLButtonElement;
  private selection: PreviewSelection | null = null;
  private picked = false;
  private closed = false;
  private abort: AbortController | null = null;

  constructor(
    app: App,
    private readonly sourceFile: TFile,
    private readonly options: PreviewPickerOptions,
  ) {
    super(app);
  }

  onOpen(): void {
    this.modalEl.classList.add('pq-modal', 'pq-preview-modal');
    this.titleEl.setText('选择要引用的段落');
    const content = this.contentEl;
    content.replaceChildren();

    const layout = makeEl('div', 'pq-preview-layout');

    const meta = makeEl('div', 'pq-preview-meta');
    const fileLine = makeEl('div', 'pq-preview-file', '《' + this.sourceFile.basename + '》');
    const folder = this.sourceFile.parent && this.sourceFile.parent.path && this.sourceFile.parent.path !== '/'
      ? this.sourceFile.parent.path
      : '';
    if (folder) fileLine.appendChild(makeEl('span', 'pq-preview-path', folder));
    meta.appendChild(fileLine);
    meta.appendChild(
      makeEl(
        'div',
        'pq-preview-hint',
        Platform.isMobile
          ? '长按文字并拖动手柄选择，选好后点「引用所选」'
          : '按住鼠标拖动选择文字，选好后点「引用所选」',
      ),
    );

    const scroll = makeEl('div', 'pq-preview-scroll');
    scroll.setAttribute('aria-label', '文章内容预览');
    const body = makeEl('div', 'markdown-rendered pq-preview-body');
    body.appendChild(makeEl('div', 'pq-preview-state', '正在加载文章…'));
    scroll.appendChild(body);
    this.scrollEl = scroll;
    this.bodyEl = body;

    const footer = makeEl('div', 'pq-modal-footer');
    const status = makeEl(
      'div',
      'pq-selected-status',
      Platform.isMobile ? '长按文字选择要引用的内容' : '拖动鼠标选择要引用的内容',
    );
    this.statusEl = status;

    const actions = makeEl('div', 'pq-modal-actions');
    const cancelBtn = makeEl('button', 'pq-btn pq-cancel-btn', '取消');
    cancelBtn.type = 'button';
    const insertBtn = makeEl('button', 'pq-btn mod-cta pq-insert-btn', '引用所选');
    insertBtn.type = 'button';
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
    cancelBtn.addEventListener('click', () => this.close(), { signal });
    insertBtn.addEventListener('click', () => this.commit(), { signal });
    document.addEventListener('selectionchange', () => this.syncSelection(), { signal });
    scroll.addEventListener('pointerup', () => {
      window.setTimeout(() => this.syncSelection(), 0);
      window.setTimeout(() => this.syncSelection(), 120);
    }, { signal });
    scroll.addEventListener('touchend', () => {
      window.setTimeout(() => this.syncSelection(), 30);
      window.setTimeout(() => this.syncSelection(), 200);
    }, { signal });
    scroll.addEventListener('mouseup', () => {
      window.setTimeout(() => this.syncSelection(), 0);
      window.setTimeout(() => this.syncSelection(), 100);
    }, { signal });
    scroll.addEventListener('keyup', () => {
      window.setTimeout(() => this.syncSelection(), 0);
    }, { signal });
    body.addEventListener('click', (evt) => {
      const target = evt.target;
      if (target instanceof Element && target.closest('a, button, input')) evt.preventDefault();
    }, { signal });

    void this.loadContent();
  }

  private async loadContent(): Promise<void> {
    let content: string;
    try {
      content = await this.app.vault.cachedRead(this.sourceFile);
    } catch (err) {
      console.error('[paragraph-quote] failed to read source note', err);
      if (!this.closed) this.bodyEl.replaceChildren(makeEl('div', 'pq-preview-state', '读取文章失败，请关闭后重试。'));
      return;
    }
    if (this.closed) return;

    const blocks = parseSourceBlocks(content);
    this.blocks = blocks;
    this.blockEls = [];
    const comp = new Component();
    comp.load();
    this.components.push(comp);
    this.bodyEl.replaceChildren();

    if (!blocks.length) {
      this.bodyEl.appendChild(makeEl('div', 'pq-preview-state', '这篇文章没有可选择的正文段落。'));
      return;
    }

    const wrappers: HTMLElement[] = blocks.map((block) => {
      const wrapper = makeEl('div', 'pq-preview-block');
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
            await MarkdownRenderer.render(this.app, block.raw, wrapper, this.sourceFile.path, comp);
          } catch (err) {
            console.error('[paragraph-quote] failed to render block', block.index, err);
            wrapper.textContent = block.raw;
          }
        }),
      );
    }
  }

  private liveSelection(): PreviewSelection | null {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    if (!range.intersectsNode(this.scrollEl)) return null;

    const picked: Array<{ block: SourceBlock; text: string }> = [];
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
    return { text: picked.map((p) => p.text).join('\n\n'), block: picked[0].block };
  }

  private syncSelection(): void {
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
    const anchorEl = anchor
      ? (anchor.nodeType === Node.ELEMENT_NODE ? (anchor as Element) : anchor.parentElement)
      : null;
    // Taps on the footer button may collapse the DOM selection outside the preview.
    // Only clear the stored selection when the collapsed caret is inside the preview itself.
    if (anchorEl && this.scrollEl.contains(anchorEl) && this.selection) {
      this.selection = null;
      this.updateFooter();
    }
  }

  private updateFooter(): void {
    const count = this.selection ? this.selection.text.replace(/\s+/g, '').length : 0;
    if (this.selection && count > 0) {
      this.statusEl.textContent = '已选 ' + count + ' 字，点「引用所选」插入';
      this.statusEl.classList.add('is-ready');
      this.statusEl.title = this.selection.text.replace(/\s+/g, ' ').slice(0, 80);
      this.insertBtn.disabled = false;
    } else {
      this.statusEl.textContent = Platform.isMobile ? '长按文字并拖动手柄选择' : '拖动鼠标选择要引用的内容';
      this.statusEl.classList.remove('is-ready');
      this.statusEl.removeAttribute('title');
      this.insertBtn.disabled = true;
    }
  }

  private commit(): void {
    if (this.picked || this.closed) return;
    const live = this.liveSelection();
    if (live) this.selection = live;
    if (!this.selection) return;
    const selection = this.selection;
    this.picked = true;
    this.close();
    window.setTimeout(() => this.options.onPick(selection), 0);
  }

  onClose(): void {
    this.closed = true;
    if (this.abort) {
      this.abort.abort();
      this.abort = null;
    }
    for (const comp of this.components) {
      try {
        comp.unload();
      } catch (err) {
        console.error('[paragraph-quote] unload render component failed', err);
      }
    }
    this.components = [];
    this.blockEls = [];
    this.blocks = [];
    this.contentEl.replaceChildren();
    if (!this.picked) this.options.onCancel();
  }
}

export default class ParagraphQuotePlugin extends Plugin {
  private flowOpen = false;
  private originalInsertLink?: EditorLinkCommand['editorCallback'];
  private wrappedInsertLink?: EditorLinkCommand['editorCallback'];

  async onload(): Promise<void> {
    // 实时预览对中文标点旁的 ** / * 等按 CommonMark flanking 规则会错配；阅读视图正常。
    // 这个编辑器扩展只在显示层补样式并压回多染的范围，不改笔记内容。
    this.registerEditorExtension(cjkEmphasisExtension());
    // 选中文字后 Mod+K：Obsidian 会在编辑器 keymap 之前把 Mod+K 交给内置命令 editor:insert-link，
    // 所以包一层该命令：有安全选区时写入目标=显示文字=选中文字的内部链接，其余情况走原生逻辑。
    this.patchInsertLinkCommand();

    this.registerMarkdownPostProcessor((el, ctx) => {
      el.querySelectorAll<HTMLElement>('.callout[data-callout="' + CALLOUT_TYPE + '"]').forEach((callout) => {
        callout.classList.add('pq-quote');
        if (ctx.sourcePath && !callout.dataset.pqSourcePath) callout.dataset.pqSourcePath = ctx.sourcePath;
        this.ensureJumpButton(callout);
      });
    });

    // Capture phase: reading view links live inside the callout; live preview uses a CM widget.
    this.registerDomEvent(document, 'click', (evt) => this.handleDocumentClick(evt), true);

    this.addCommand({
      id: COMMAND_ID,
      name: '插入段落引用',
      hotkeys: [{ modifiers: ['Mod', 'Shift'], key: 'Q' }],
      editorCallback: (editor, view) => {
        if (!view.file) return;
        this.openSourcePicker(editor, view);
      },
    });

    this.addRibbonIcon('quote-glyph', '插入段落引用', () => {
      const view = this.app.workspace.getActiveViewOfType(MarkdownView);
      if (!view || !view.file || !view.editor || view.getMode() !== 'source') {
        new Notice('请先打开一篇笔记并进入编辑模式，再插入段落引用');
        return;
      }
      this.openSourcePicker(view.editor, view);
    });
  }

  private titleLinkPlanFor(editor: Editor): TitleLinkPlan | null {
    if (!editor || !editor.somethingSelected()) return null;
    return buildTitleWikilink(editor.getSelection());
  }

  private patchInsertLinkCommand(): void {
    const registry = (this.app as unknown as { commands?: { commands?: Record<string, EditorLinkCommand> } }).commands?.commands;
    const command = registry?.[INSERT_LINK_COMMAND_ID];
    if (!command || typeof command.editorCallback !== 'function') return;
    const original = command.editorCallback;
    if ((original as { __pqTitleLinkWrapped?: boolean }).__pqTitleLinkWrapped) return;
    const wrapped = (editor: Editor, view?: MarkdownView): unknown => {
      const plan = this.titleLinkPlanFor(editor);
      if (plan) {
        editor.replaceSelection(plan.insert);
        editor.focus();
        return undefined;
      }
      return original.call(command, editor, view);
    };
    (wrapped as { __pqTitleLinkWrapped?: boolean }).__pqTitleLinkWrapped = true;
    command.editorCallback = wrapped;
    this.originalInsertLink = original;
    this.wrappedInsertLink = wrapped;
  }

  onunload(): void {
    const registry = (this.app as unknown as { commands?: { commands?: Record<string, EditorLinkCommand> } }).commands?.commands;
    const command = registry?.[INSERT_LINK_COMMAND_ID];
    if (command && this.wrappedInsertLink && command.editorCallback === this.wrappedInsertLink) {
      command.editorCallback = this.originalInsertLink;
    }
  }

  private ensureJumpButton(callout: HTMLElement): void {
    const anchor = callout.querySelector<HTMLAnchorElement>('.callout-title-inner a.internal-link');
    if (!anchor) return;
    // Obsidian 会给带块/标题子路径的内链加 aria-label「笔记 > ^块ID」并在悬停/点击时弹气泡；
    // 来源标签已显示笔记名，去掉这两个属性即不再露出块 ID。
    anchor.removeAttribute('aria-label');
    anchor.removeAttribute('data-tooltip-position');
    if (callout.querySelector<HTMLButtonElement>(':scope > .' + JUMP_BTN_CLASS)) return;
    const button = makeEl('button', JUMP_BTN_CLASS);
    button.type = 'button';
    button.setAttribute('aria-label', '跳转到原文段落');
    button.setAttribute('data-tooltip-position', 'top');
    button.innerHTML = JUMP_ICON_SVG;
    const content = callout.querySelector(':scope > .callout-content');
    if (content) callout.insertBefore(button, content);
    else callout.appendChild(button);
  }

  private openSourcePicker(editor: Editor, view: { file: TFile | null }): void {
    if (this.flowOpen) return;
    this.flowOpen = true;
    const activePath = view.file ? view.file.path : null;
    const picker = new SourcePickerModal(this.app, {
      activePath,
      onPick: (file) => this.openPreview(editor, file),
      onCancel: () => {
        this.flowOpen = false;
      },
    });
    picker.open();
  }

  private openPreview(editor: Editor, sourceFile: TFile): void {
    const preview = new QuotePreviewModal(this.app, sourceFile, {
      onPick: (selection) => {
        void this.completeQuote(editor, sourceFile, selection);
      },
      onCancel: () => {
        this.flowOpen = false;
      },
    });
    preview.open();
  }

  private async completeQuote(editor: Editor, sourceFile: TFile, selection: PreviewSelection): Promise<void> {
    try {
      const ensured = await this.ensureBlockId(sourceFile, selection.block, selection.text).catch((err) => {
        console.error('[paragraph-quote] ensureBlockId failed', err);
        return { id: null as string | null, reason: 'error' as 'no-block' | 'no-anchor' | 'write-failed' | 'error' };
      });
      const linkPath = sourceFile.path.replace(/\.md$/i, '');
      const quoteBlock = formatQuoteCallout({
        linkPath,
        title: sourceFile.basename,
        id: ensured.id,
        text: selection.text,
      });
      if (!quoteBlock) {
        new Notice('所选内容为空，未插入引用');
        return;
      }
      insertQuoteIntoEditor(editor, quoteBlock);
      if (ensured.id) {
        new Notice('已插入段落引用（来自「' + sourceFile.basename + '」）');
      } else if (ensured.reason === 'write-failed') {
        new Notice('引用已插入，但源笔记无法写入，点击只能打开源笔记');
      } else {
        new Notice('引用已插入，但源段落已变化，未能添加精准定位');
      }
    } catch (err) {
      console.error('[paragraph-quote] insert failed', err);
      new Notice('插入段落引用失败：' + (err instanceof Error ? err.message : String(err)));
    } finally {
      this.flowOpen = false;
    }
  }

  private async ensureBlockId(
    file: TFile,
    captured: SourceBlock,
    quoteText: string,
  ): Promise<{ id: string | null; reason?: 'no-block' | 'no-anchor' | 'write-failed' | 'error' }> {
    const initial = await this.app.vault.read(file);
    const initialTarget = findAnchorBlock(parseSourceBlocks(initial), captured, quoteText);
    if (initialTarget?.existingId) return { id: initialTarget.existingId };
    if (!initialTarget) return { id: null, reason: 'no-block' };
    if (!initialTarget.anchor) return { id: null, reason: 'no-anchor' };

    let finalId: string | null = null;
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
      console.error('[paragraph-quote] failed to write block id', err);
      return { id: null, reason: 'write-failed' };
    }
    return finalId ? { id: finalId } : { id: null, reason: 'no-anchor' };
  }

  private handleDocumentClick(evt: MouseEvent): void {
    if (evt.defaultPrevented) return;
    const target = evt.target;
    if (!(target instanceof Element)) return;
    if (target.closest('.pq-modal')) return;
    const jumpButton = target.closest<HTMLElement>('.' + JUMP_BTN_CLASS);
    if (jumpButton) {
      const callout = jumpButton.closest<HTMLElement>('.callout[data-callout="' + CALLOUT_TYPE + '"]');
      const anchor = callout?.querySelector<HTMLAnchorElement>('.callout-title-inner a.internal-link');
      const href = anchor?.getAttribute('data-href') || anchor?.getAttribute('href') || '';
      if (!callout || !href) return;
      evt.preventDefault();
      evt.stopPropagation();
      const sourcePath = callout.dataset.pqSourcePath || this.app.workspace.getActiveFile()?.path || '';
      void this.navigateQuote(href, sourcePath, callout);
      return;
    }
    // Native internal links, fold buttons and the live-preview "edit block" button keep their own behavior.
    if (target.closest('a, .internal-link, .edit-block-button, .callout-fold, .callout-icon, button, input, textarea, select')) {
      return;
    }
    const callout = target.closest<HTMLElement>('.callout[data-callout="' + CALLOUT_TYPE + '"]');
    if (!callout) return;
    const anchor = callout.querySelector<HTMLAnchorElement>('.callout-title-inner a.internal-link');
    const href = anchor?.getAttribute('data-href') || anchor?.getAttribute('href') || '';
    if (!href) return;

    const selection = window.getSelection();
    if (selection && !selection.isCollapsed && selection.toString().trim().length > 0) return;

    evt.preventDefault();
    evt.stopPropagation();
    const sourcePath = callout.dataset.pqSourcePath || this.app.workspace.getActiveFile()?.path || '';
    void this.navigateQuote(href, sourcePath, callout);
  }

  private async navigateQuote(href: string, sourcePath: string, calloutEl: HTMLElement | null): Promise<void> {
    try {
      const parsed = parseQuoteHref(href);
      if (!parsed.linkPath) return;
      const file = this.app.metadataCache.getFirstLinkpathDest(parsed.linkPath, sourcePath);
      if (!file) {
        new Notice('找不到源笔记：' + parsed.linkPath);
        return;
      }
      if (!parsed.subpath) {
        await this.app.workspace.openLinkText(file.path, sourcePath, false);
        void this.flashNativeTarget();
        return;
      }
      if (!parsed.blockId) {
        // Heading link generated by Obsidian itself.
        await this.app.workspace.openLinkText(href, sourcePath, false);
        void this.flashNativeTarget();
        return;
      }

      let content = '';
      try {
        content = await this.app.vault.read(file);
      } catch (err) {
        console.error('[paragraph-quote] failed to read target note', err);
      }
      const blocks = parseSourceBlocks(content);
      const target = blocks.find((block) => block.existingId === parsed.blockId);
      if (target) {
        const link = parsed.linkPath + '#^' + parsed.blockId;
        await this.app.workspace.openLinkText(link, sourcePath, false);
        void this.flashNativeTarget();
        return;
      }

      // The block id was removed or rewritten: fall back to matching the stored quote text.
      const quoteText = quoteTextFromCallout(calloutEl);
      const fallback = findBlockForQuote(blocks, quoteText);
      if (fallback) {
        await this.locateFallback(file, fallback, sourcePath);
        new Notice('原段落定位已变化，已按引用文字定位到原段落');
        return;
      }

      await this.app.workspace.openLinkText(file.path, sourcePath, false);
      new Notice('未找到原段落：源笔记中的 block id 和引用文字都已变化，已打开源笔记');
    } catch (err) {
      console.error('[paragraph-quote] navigation failed', err);
      new Notice('跳转到源段落失败：' + (err instanceof Error ? err.message : String(err)));
    }
  }

  private highlightElement(el: HTMLElement): void {
    el.classList.add(JUMP_CLASS);
    window.setTimeout(() => el.classList.remove(JUMP_CLASS), JUMP_HIGHLIGHT_MS + 900);
  }

  private async flashNativeTarget(): Promise<void> {
    for (let attempt = 0; attempt < 22; attempt++) {
      await sleep(attempt === 0 ? 40 : 80);
      const view = this.app.workspace.getActiveViewOfType(MarkdownView);
      if (!view) continue;
      const flashes = Array.from(view.containerEl.querySelectorAll<HTMLElement>('.is-flashing'));
      if (flashes.length) {
        for (const el of flashes) this.highlightElement(el);
        return;
      }
    }
  }

  private async locateFallback(file: TFile, block: SourceBlock, sourcePath: string): Promise<void> {
    await this.app.workspace.openLinkText(file.path, sourcePath, false);
    await sleep(60);
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view) return;

    if (view.getMode() !== 'preview' && view.editor) {
      const lastLine = block.raw.split('\n').pop() ?? '';
      const from = { line: block.startLine, ch: 0 };
      const to = { line: block.endLine, ch: lastLine.length };
      view.editor.setSelection(from, to);
      view.editor.scrollIntoView({ from, to }, true);
      if (!Platform.isMobile) view.editor.focus();
      return;
    }

    const plain = normalizeLoose(markdownToPlainText(block.raw)).replace(/\^[a-z0-9][a-z0-9-]*$/, '');
    if (!plain) return;
    const selector = [
      '.markdown-preview-view .el-p',
      '.markdown-preview-view .el-h1',
      '.markdown-preview-view .el-h2',
      '.markdown-preview-view .el-h3',
      '.markdown-preview-view .el-h4',
      '.markdown-preview-view .el-h5',
      '.markdown-preview-view .el-h6',
      '.markdown-preview-view .el-blockquote',
      '.markdown-preview-view .el-pre',
      '.markdown-preview-view .el-table',
      '.markdown-preview-view li',
      '.markdown-preview-view p',
      '.markdown-preview-view h1',
      '.markdown-preview-view h2',
      '.markdown-preview-view h3',
      '.markdown-preview-view h4',
      '.markdown-preview-view h5',
      '.markdown-preview-view h6',
      '.markdown-preview-view blockquote',
      '.markdown-preview-view pre',
    ].join(', ');

    for (let attempt = 0; attempt < 20; attempt++) {
      await sleep(attempt === 0 ? 80 : 90);
      const root = this.app.workspace.getActiveViewOfType(MarkdownView)?.containerEl;
      if (!root) continue;
      let best: HTMLElement | null = null;
      let bestLength = Infinity;
      for (const el of Array.from(root.querySelectorAll<HTMLElement>(selector))) {
        const text = normalizeLoose(el.textContent ?? '');
        if (!text) continue;
        if (text.includes(plain) || (plain.includes(text) && text.length >= Math.max(4, plain.length * 0.5))) {
          if (text.length < bestLength) {
            best = el;
            bestLength = text.length;
          }
        }
      }
      if (best) {
        best.scrollIntoView({ block: 'center' });
        this.highlightElement(best);
        return;
      }
    }
  }
}
