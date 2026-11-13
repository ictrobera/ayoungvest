import { parseMentions } from '@ayoungvest/shared';
import { describe, expect, it } from 'vitest';

import { activeMentions, fromBody, insertMention, mentionQuery, toBody } from './mention-text';

const liya = { id: '0190a3b4-0000-7000-8000-000000000001', name: 'Liya Tesfaye' };
const abe = { id: '0190a3b4-0000-7000-8000-000000000002', name: 'Abe' };
const amharic = { id: '0190a3b4-0000-7000-8000-000000000003', name: 'ሊያ ተስፋዬ' };

describe('mention text (PP1.8-S13)', () => {
  it('turns picked names into tokens the server reads, longest first', () => {
    const body = toBody('Thanks @Liya Tesfaye and @Abe, also @ሊያ ተስፋዬ.', [abe, liya, amharic]);
    expect(parseMentions(body).map((m) => m.id)).toEqual([liya.id, abe.id, amharic.id]);
  });

  it('a name that was edited is plain text again', () => {
    const text = 'Hello @Abel and @Liya';
    expect(activeMentions(text, [abe, liya])).toEqual([]);
    expect(toBody(text, [abe, liya])).toBe(text);
  });

  it('finds the "@…" before the caret, with one space at most', () => {
    expect(mentionQuery('Hi @Li', 6)).toEqual({ start: 3, q: 'Li' });
    expect(mentionQuery('Hi @Liya T', 10)).toEqual({ start: 3, q: 'Liya T' });
    expect(mentionQuery('@', 1)).toEqual({ start: 0, q: '' });
    expect(mentionQuery('Hi @Liya Tesfaye and', 20)).toBeNull();
    expect(mentionQuery('mail@example', 12)).toBeNull();
    expect(mentionQuery('Hi @ሊ', 5)).toEqual({ start: 3, q: 'ሊ' });
  });

  it('inserts the picked name with a space after it', () => {
    expect(insertMention('Hi @Li!', 3, 6, 'Liya Tesfaye')).toEqual({
      text: 'Hi @Liya Tesfaye !',
      caret: 17,
    });
  });
});

describe('fromBody (PP1.8-S14)', () => {
  it('turns a saved body back into "@Name" text and the people it names', () => {
    const body = toBody('Hi @Liya Tesfaye and @Liya Tesfaye', [liya]);
    expect(fromBody(body)).toEqual({ text: 'Hi @Liya Tesfaye and @Liya Tesfaye', picked: [liya] });
  });
});
