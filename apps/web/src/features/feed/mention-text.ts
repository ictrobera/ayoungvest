import { formatMention, parseMentions } from '@ayoungvest/shared';

// Mentions while writing (PP1.8-S13, NET-07). The text box shows "@Name"; the people picked from
// the suggestions are kept beside it, and only when sending does each "@Name" become the token
// `@[Name](id)` the server reads. Editing a picked name turns it back into plain text.

export type Picked = { id: string; name: string };

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** "@Name" not followed by another letter or digit (so "@Abe" doesn't match "@Abel"). */
const pattern = (name: string) => new RegExp(`@${escape(name)}(?![\\p{L}\\p{M}\\p{N}])`, 'gu');

/** The picked people still named in the text. */
export function activeMentions(text: string, picked: readonly Picked[]): Picked[] {
  return picked.filter((p) => pattern(p.name).test(text));
}

/** The text to send: each picked "@Name" as a mention token (longest names first). */
export function toBody(text: string, picked: readonly Picked[]): string {
  return [...picked]
    .sort((a, b) => b.name.length - a.name.length)
    .reduce((body, p) => body.replace(pattern(p.name), formatMention(p.name, p.id)), text);
}

/** The "@…" being typed just before the caret, or null. Names may have one space ("@Liya T"). */
export function mentionQuery(text: string, caret: number): { start: number; q: string } | null {
  const match = /(?:^|\s)@([^\s@]{0,40}(?: [^\s@]{0,40})?)$/u.exec(text.slice(0, caret));
  if (!match) return null;
  const q = match[1] ?? '';
  return { start: caret - q.length - 1, q };
}

/** Replaces the "@…" being typed with "@Name ". Returns the new text and caret. */
export function insertMention(text: string, start: number, caret: number, name: string) {
  const inserted = `@${name} `;
  return {
    text: text.slice(0, start) + inserted + text.slice(caret),
    caret: start + inserted.length,
  };
}

/** A saved body back into the text box: "@Name" text and the people it names. */
export function fromBody(body: string): { text: string; picked: Picked[] } {
  const picked = new Map<string, Picked>();
  let text = '';
  let at = 0;
  for (const token of parseMentions(body)) {
    text += `${body.slice(at, token.start)}@${token.name}`;
    picked.set(token.id, { id: token.id, name: token.name });
    at = token.end;
  }
  return { text: text + body.slice(at), picked: [...picked.values()] };
}
