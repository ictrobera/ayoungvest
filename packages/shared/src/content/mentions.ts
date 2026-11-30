// Mentions in posts and comments (PP1.8-S01, NET-07). In stored text a mention is a token
// `@[name](id)`; the name may hold any letters (Ethiopic too) and spaces, and `\` escapes `]` and
// `\` inside it. The web shows a token as a link; text the server can't resolve, or a person a
// reader may not see, is shown as plain "@name".

export type MentionToken = { name: string; id: string; start: number; end: number };
export type Segment =
  { kind: 'text'; text: string } | { kind: 'mention'; name: string; id: string };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const escapeName = (name: string) => name.replace(/[\\\]]/g, (c) => `\\${c}`);

export function formatMention(name: string, id: string): string {
  return `@[${escapeName(name.trim())}](${id})`;
}

/** Every well-formed token, in order; anything else stays plain text. */
export function parseMentions(text: string): MentionToken[] {
  const tokens: MentionToken[] = [];
  for (let i = text.indexOf('@['); i !== -1; i = text.indexOf('@[', i + 1)) {
    let j = i + 2;
    let name = '';
    while (j < text.length && text[j] !== ']') {
      if (text[j] === '\\' && j + 1 < text.length) j += 1;
      name += text[j];
      j += 1;
    }
    if (text[j] !== ']' || text[j + 1] !== '(') continue;
    const close = text.indexOf(')', j + 2);
    if (close === -1) continue;
    const id = text.slice(j + 2, close);
    if (!ID.test(id) || !name.trim()) continue;
    tokens.push({ name, id: id.toLowerCase(), start: i, end: close + 1 });
    i = close;
  }
  return tokens;
}

/** Text and mention segments; tokens whose id isn't in `shown` become plain "@name" text. */
export function renderSegments(text: string, shown: ReadonlySet<string>): Segment[] {
  const out: Segment[] = [];
  let at = 0;
  const push = (t: string) => {
    if (!t) return;
    const last = out.at(-1);
    if (last?.kind === 'text') last.text += t;
    else out.push({ kind: 'text', text: t });
  };
  for (const token of parseMentions(text)) {
    push(text.slice(at, token.start));
    if (shown.has(token.id)) out.push({ kind: 'mention', name: token.name, id: token.id });
    else push(`@${token.name}`);
    at = token.end;
  }
  push(text.slice(at));
  return out;
}

/** Turns tokens for people outside `keep` into plain "@name" (caps, blocks, unknown people). */
export function downgradeMentions(text: string, keep: ReadonlySet<string>): string {
  let out = '';
  let at = 0;
  for (const token of parseMentions(text)) {
    out += text.slice(at, token.start);
    out += keep.has(token.id) ? text.slice(token.start, token.end) : `@${token.name}`;
    at = token.end;
  }
  return out + text.slice(at);
}

/** The distinct people mentioned, in order of first mention. */
export const mentionedIds = (text: string): string[] => [
  ...new Set(parseMentions(text).map((t) => t.id)),
];

/**
 * A deleted person's mention (PP1.12-S02c1, D-529): the purge rewrites their tokens to this one,
 * so the name leaves the database. The apps show it as "@Former member" in the reader's language
 * (S02c2); anything older still reads "@Former member", the name stored here.
 */
export const FORMER_MEMBER_ID = '00000000-0000-0000-0000-000000000000';
export const FORMER_MEMBER_TOKEN = formatMention('Former member', FORMER_MEMBER_ID);

/** Replaces every mention of `userId` with the former-member token; other text is unchanged. */
export function forgetMention(text: string, userId: string): string {
  let out = '';
  let at = 0;
  for (const token of parseMentions(text)) {
    if (token.id !== userId.toLowerCase()) continue;
    out += text.slice(at, token.start) + FORMER_MEMBER_TOKEN;
    at = token.end;
  }
  return out + text.slice(at);
}
