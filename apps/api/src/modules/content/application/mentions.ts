import { downgradeMentions, mentionedIds, type MentionsDowngradedDto } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';

import type { MentionStore } from './ports.js';

// Which mentions stay linked (PP1.8-S03, NET-07, TRS-02; D-339). A mention stays a link when the
// person is an active member other than the author and neither blocks the other; the first
// MENTIONS_PER_ITEM per item, and only while the author has some of MENTIONS_PER_DAY left over the
// last 24 hours. People already mentioned in the item (on an edit) keep their link and don't count
// again. Every other token becomes plain "@name"; the counts tell the author why.

const DAY_MS = 86_400_000;

export type MentionDeps = {
  mentions: MentionStore;
  /** Everyone the author blocks or is blocked by. */
  blockedIdsFor: (userId: string) => Promise<ReadonlySet<string>>;
  perItem: number;
  perDay: number;
};

export type ResolvedMentions = {
  body: string;
  /** People to record and notify (new to this item). */
  added: string[];
  downgraded: MentionsDowngradedDto;
};

export async function resolveMentions(
  deps: MentionDeps,
  t: Tx,
  input: { authorId: string; text: string; at: Date; already?: ReadonlySet<string> },
): Promise<ResolvedMentions> {
  const already = input.already ?? new Set<string>();
  const ids = mentionedIds(input.text);
  const downgraded = { overItemCap: 0, overDailyCap: 0, notAllowed: 0 };
  if (ids.length === 0) return { body: input.text, added: [], downgraded };

  const [active, blocked] = await Promise.all([
    deps.mentions.activeMembers(ids),
    deps.blockedIdsFor(input.authorId),
  ]);
  const allowed = ids.filter((id) => {
    const ok = id !== input.authorId && active.has(id) && !blocked.has(id);
    if (!ok) downgraded.notAllowed += 1;
    return ok;
  });
  const withinItem = allowed.slice(0, deps.perItem);
  downgraded.overItemCap = allowed.length - withinItem.length;

  let left =
    deps.perDay -
    (await deps.mentions.countSince(t, input.authorId, new Date(input.at.getTime() - DAY_MS)));
  const keep = withinItem.filter((id) => {
    if (already.has(id)) return true;
    if (left <= 0) {
      downgraded.overDailyCap += 1;
      return false;
    }
    left -= 1;
    return true;
  });
  return {
    body: downgradeMentions(input.text, new Set(keep)),
    added: keep.filter((id) => !already.has(id)),
    downgraded,
  };
}
