/**
 * Selected text -> wikilink whose target and default display text are both the selection.
 *
 * Using an explicit alias matters: Obsidian updates the target when the note is renamed but
 * keeps the alias, so editing the note title inside and editing the link text outside stay
 * independent. Bare [[text]] or [text]() couples them (or creates a note named "()" when empty).
 */
export interface TitleLinkPlan {
  /** Text to insert in place of the selection. */
  insert: string;
  /** Cursor offset after insertion, placed just after the closing ]]. */
  cursorOffset: number;
}

export function buildTitleWikilink(raw: string): TitleLinkPlan | null {
  const text = raw.replace(/\u00a0/g, ' ').trim();
  if (!text) return null;
  if (/[\r\n]/.test(text)) return null;
  // These characters carry structural meaning inside wikilinks; let Obsidian handle those rare cases.
  if (/[\[\]|#^]/.test(text)) return null;
  const insert = '[[' + text + '|' + text + ']]';
  return { insert, cursorOffset: insert.length };
}
