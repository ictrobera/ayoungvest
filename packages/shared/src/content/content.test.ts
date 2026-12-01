import { describe, expect, it } from 'vitest';

import {
  commentSchema,
  createPostSchema,
  editPostSchema,
  editProjectUpdateSchema,
} from '../schemas/content.js';

import { checkLink, displayTextDiffers } from './links.js';
import {
  downgradeMentions,
  FORMER_MEMBER_ID,
  FORMER_MEMBER_TOKEN,
  forgetMention,
  formatMention,
  mentionedIds,
  parseMentions,
  renderSegments,
} from './mentions.js';

// PP1.8-S01 (NET-05, NET-07, NET-14, TRS-07 groundwork): mention tokens, the link checker and the
// post and comment rules.

const LIYA = '0190a000-0000-7000-8000-00000000000a';
const ABEL = '0190a000-0000-7000-8000-00000000000b';

describe('mentions', () => {
  it('forgets a deleted person: their tokens become the former-member token (D-529)', () => {
    const text = `Thanks ${formatMention('Abel', ABEL)} and ${formatMention('ሊያ', LIYA)}, ${formatMention('Abel', ABEL.toUpperCase())}!`;
    const out = forgetMention(text, ABEL);
    expect(out).toBe(
      `Thanks ${FORMER_MEMBER_TOKEN} and ${formatMention('ሊያ', LIYA)}, ${FORMER_MEMBER_TOKEN}!`,
    );
    expect(out).not.toContain('Abel');
    expect(parseMentions(FORMER_MEMBER_TOKEN)).toEqual([
      expect.objectContaining({ name: 'Former member', id: FORMER_MEMBER_ID }),
    ]);
    expect(forgetMention('no mentions', ABEL)).toBe('no mentions');
  });
  it('formats and parses names with Ethiopic letters and spaces', () => {
    const text = `ሰላም ${formatMention('ሊያ ተስፋዬ', LIYA)}, and ${formatMention('Abel', ABEL)}!`;
    expect(parseMentions(text).map(({ name, id }) => ({ name, id }))).toEqual([
      { name: 'ሊያ ተስፋዬ', id: LIYA },
      { name: 'Abel', id: ABEL },
    ]);
    expect(mentionedIds(`${text} ${formatMention('Abel', ABEL)}`)).toEqual([LIYA, ABEL]);
  });

  it('escapes "]" and "\\" inside names', () => {
    const token = formatMention('A]b\\c', LIYA);
    expect(token).toBe(`@[A\\]b\\\\c](${LIYA})`);
    expect(parseMentions(`x ${token} y`)[0]).toMatchObject({ name: 'A]b\\c', id: LIYA });
  });

  it('leaves malformed tokens as text', () => {
    for (const text of ['@[Liya](not-an-id)', '@[Liya]', `@[ ](${LIYA})`, `@[Liya](${LIYA}`]) {
      expect(parseMentions(text)).toEqual([]);
    }
  });

  it('renders shown mentions as links and the rest as plain "@name"', () => {
    const text = `Hi ${formatMention('Liya', LIYA)} and ${formatMention('Abel', ABEL)}.`;
    expect(renderSegments(text, new Set([LIYA]))).toEqual([
      { kind: 'text', text: 'Hi ' },
      { kind: 'mention', name: 'Liya', id: LIYA },
      { kind: 'text', text: ' and @Abel.' },
    ]);
  });

  it('downgrades tokens outside the kept set', () => {
    const text = `${formatMention('Liya', LIYA)} ${formatMention('Abel', ABEL)}`;
    expect(downgradeMentions(text, new Set([ABEL]))).toBe(`@Liya ${formatMention('Abel', ABEL)}`);
  });
});

describe('links', () => {
  it('keeps http(s) addresses in a normal form; refuses other schemes and credentials', () => {
    expect(checkLink(' https://Example.com/a?b=1 ')).toEqual({
      url: 'https://example.com/a?b=1',
      host: 'example.com',
      asciiHost: 'example.com',
    });
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,hi',
      'ftp://example.com',
      'https://user:pw@example.com',
      'https://localhost',
      'not a url',
    ]) {
      expect(checkLink(bad)).toBeNull();
    }
  });

  it('shows an internationalized host decoded, with its ASCII form kept', () => {
    expect(checkLink('https://xn--bcher-kva.example/')).toMatchObject({
      host: 'bücher.example',
      asciiHost: 'xn--bcher-kva.example',
    });
  });

  it('flags link text that names another site', () => {
    expect(displayTextDiffers('paypal.com', 'https://paypa1.com/login')).toBe(true);
    expect(displayTextDiffers('www.example.com', 'https://example.com/x')).toBe(false);
    expect(displayTextDiffers('Our prototype', 'https://example.com')).toBe(false);
  });
});

describe('post and comment rules', () => {
  const post = { body: 'First sensors in the field.', category: 'progress' };

  it('needs text and a known category; links are checked; at most 4 images', () => {
    expect(createPostSchema.parse(post)).toEqual({ ...post, links: [], mediaIds: [] });
    const issues = (input: object) =>
      createPostSchema.safeParse(input).error?.issues.map((i) => i.message) ?? [];
    expect(issues({ ...post, body: '   ' })).toEqual(['REQUIRED']);
    expect(issues({ ...post, body: 'x'.repeat(3_001) })).toEqual(['TOO_LONG']);
    expect(issues({ ...post, category: 'news' })).toEqual(['VOCAB_INVALID']);
    expect(issues({ ...post, links: ['javascript:alert(1)'] })).toEqual(['URL_INVALID']);
    expect(issues({ ...post, mediaIds: Array.from({ length: 5 }, () => LIYA) })).toEqual([
      'limit:images:4',
    ]);
  });

  it('edits change only the fields sent (links and images are kept when left out)', () => {
    expect(editPostSchema.parse({ body: 'New text' })).toEqual({ body: 'New text' });
    expect(editProjectUpdateSchema.parse({ body: 'New text' })).toEqual({ body: 'New text' });
  });

  it('comments: up to 2,000 characters, optionally a reply', () => {
    expect(commentSchema.safeParse({ body: 'Nice', parentId: LIYA }).success).toBe(true);
    expect(commentSchema.safeParse({ body: 'x'.repeat(2_001) }).success).toBe(false);
  });
});
