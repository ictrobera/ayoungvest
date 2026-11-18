import {
  normalizeSearchText,
  SEARCH_PAGE_SIZE,
  SEARCH_RESULT_CAP,
  type PeopleSearchQuery,
} from '@ayoungvest/shared';

import type { Actor } from '../../../shared/domain/actor.js';

// People search (PP1.9-S03, NET-09; your decisions D-b, D-d; A-5): for signed-in members only. It
// finds active, verified members by keyword and filters, never the searcher or anyone in a block
// with them (both directions), never by email. 20 a page, at most 500 results; a total above
// 500 reads "500+". With a keyword the best matches come first; without one, the signals you
// chose (S04, D-g), with a daily shuffle among equal scores. Connections are labelled, never hidden.

export type PeopleFilters = {
  q: string | null;
  skills: string[];
  sectors: string[];
  interests: string[];
  roles: string[];
  canHelpWith: string[];
  lookingFor: string[];
  languages: string[];
  languageMinLevel: string | null;
  country: string | null;
  city: string | null;
  /** "Open to co-found" (FD-5c): co_founder in looking for, or co_founding in can help with. */
  openToCofound: boolean;
  /** Count at most this many (one more than the cap shows "500+"). */
  countCap: number;
};

export interface PeopleSearchStore {
  search(
    filters: PeopleFilters,
    signals: OrderSignals,
    exclude: readonly string[],
    limit: number,
    offset: number,
  ): Promise<{ ids: string[]; total: number }>;
}

/** What the order without a keyword may use (D-g): nothing else about either person. */
export type OrderSignals = {
  searcherId: string;
  /** The searcher's sector and interest codes. */
  codes: string[];
  /** The searcher's connections (for mutual connections and the "Connected" label). */
  connections: string[];
  /** Today (UTC), for the daily shuffle among equal scores. */
  day: string;
};

export type PersonCard = {
  userId: string;
  displayName: string;
  headline: string | null;
  avatarKey: string | null;
  countryCode: string | null;
  city: string | null;
  languages: { code: string; proficiency: string | null }[];
  skills: { name: string; key: string }[];
};

export interface PersonCards {
  /** The cards for these people, in any order. */
  cards(userIds: readonly string[]): Promise<PersonCard[]>;
}

export type PersonResult = Omit<PersonCard, 'skills'> & {
  matchedSkills: string[];
  /** Labelled "Connected" in results; connections are never left out (D-g). */
  connected: boolean;
};

export class PeopleSearchService {
  constructor(
    private readonly deps: {
      store: PeopleSearchStore;
      cards: PersonCards;
      blockedIdsFor: (userId: string) => Promise<ReadonlySet<string>>;
      /** The P1.3 skill key, so "Figma" finds "figma". */
      skillKey: (name: string) => string;
      /** The searcher's sector and interest codes. */
      codesOf: (userId: string) => Promise<string[]>;
      connectedIds: (userId: string) => Promise<string[]>;
      clock: { now(): Date };
    },
  ) {}

  async search(reader: Actor, query: PeopleSearchQuery) {
    const me = reader.userId!;
    const q = query.q ? normalizeSearchText(query.q) : '';
    const skills = (query.skills ?? []).map(this.deps.skillKey);
    const filters: PeopleFilters = {
      q: q || null,
      skills,
      sectors: query.sectors ?? [],
      interests: query.interests ?? [],
      roles: query.roles ?? [],
      canHelpWith: query.canHelpWith ?? [],
      lookingFor: query.lookingFor ?? [],
      languages: query.languages ?? [],
      languageMinLevel: query.languageMinLevel ?? null,
      country: query.country ?? null,
      city: query.city ? query.city.toLowerCase() : null,
      openToCofound: query.openToCofound === 'true',
      countCap: SEARCH_RESULT_CAP + 1,
    };
    const [blocked, codes, connections] = await Promise.all([
      this.deps.blockedIdsFor(me),
      this.deps.codesOf(me),
      this.deps.connectedIds(me),
    ]);
    const signals: OrderSignals = {
      searcherId: me,
      codes,
      connections,
      day: this.deps.clock.now().toISOString().slice(0, 10),
    };
    const offset = (query.page - 1) * SEARCH_PAGE_SIZE;
    const { ids, total } = await this.deps.store.search(
      filters,
      signals,
      [me, ...blocked],
      SEARCH_PAGE_SIZE,
      offset,
    );
    const connected = new Set(connections);
    const byId = new Map((await this.deps.cards.cards(ids)).map((c) => [c.userId, c]));
    const wanted = new Set(skills);
    const data: PersonResult[] = ids.flatMap((id) => {
      const card = byId.get(id);
      if (!card) return [];
      const { skills: own, ...rest } = card;
      return [
        {
          ...rest,
          matchedSkills: own.filter((s) => wanted.has(s.key)).map((s) => s.name),
          connected: connected.has(id),
        },
      ];
    });
    return {
      data,
      total: total > SEARCH_RESULT_CAP ? ('500+' as const) : total,
      page: query.page,
    };
  }
}
