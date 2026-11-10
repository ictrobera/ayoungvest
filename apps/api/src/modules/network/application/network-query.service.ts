import type { Clock } from '../../../shared/domain/clock.js';
import {
  expiresAt,
  expiryStart,
  isLiveForRequester,
  isVisibleToAddressee,
  type ConnectionRules,
} from '../domain/connection.js';

import type { CachedBlockQuery } from './block-query.js';
import type { ConnectionReader, Page, RequestListRow } from './connection-ports.js';

// The read side of requests (PP1.5-S03, NET-01–02, A-4, A-8): incoming and outgoing lists and the
// relationship status that drives the profile buttons. The requester never learns of a decline:
// their own requests read "pending" until they expire, then "expired".

export type RelationshipStatus =
  'none' | 'pending_outgoing' | 'pending_incoming' | 'connected' | 'expired_outgoing';

export type RequestView = {
  id: string;
  other: RequestListRow['other'];
  note: string | null;
  status: 'pending' | 'expired';
  createdAt: Date;
  expiresAt: Date;
};

export class NetworkQueryService {
  constructor(
    private readonly deps: {
      reader: ConnectionReader;
      blocks: CachedBlockQuery;
      clock: Clock;
      rules: ConnectionRules;
    },
  ) {}

  async requests(userId: string, direction: 'incoming' | 'outgoing', page: Page) {
    const { reader, clock, rules } = this.deps;
    const now = clock.now();
    const rows =
      direction === 'incoming'
        ? await reader.incoming(userId, expiryStart(now, rules), page)
        : await reader.outgoing(userId, page);
    return rows.map((row): RequestView => ({
      id: row.id,
      other: row.other,
      // The recipient sees the note; the requester sees their own.
      note: row.note,
      status: isLiveForRequester(row, now, rules) ? 'pending' : 'expired',
      createdAt: row.createdAt,
      expiresAt: expiresAt(row, rules),
    }));
  }

  async status(viewerId: string, otherId: string) {
    const { reader, blocks, clock, rules } = this.deps;
    const none = {
      status: 'none' as RelationshipStatus,
      requestId: null,
      following: false,
      followsYou: false,
    };
    if (viewerId === otherId || (await blocks.blockedEither(viewerId, otherId))) return none;
    const now = clock.now();
    const [row, follows] = [
      await reader.pair(viewerId, otherId),
      await reader.follows(viewerId, otherId),
    ];
    let status: RelationshipStatus = 'none';
    if (row?.status === 'accepted') status = 'connected';
    else if (row && row.requesterId === viewerId && ['pending', 'declined'].includes(row.status)) {
      status = isLiveForRequester(row, now, rules) ? 'pending_outgoing' : 'expired_outgoing';
    } else if (row && row.addresseeId === viewerId && isVisibleToAddressee(row, now, rules)) {
      status = 'pending_incoming'; // a held request never shows
    }
    // The request id, so the buttons can withdraw, accept or decline it (PP1.5-S05).
    const requestId = status.startsWith('pending') && row ? row.id : null;
    return { status, requestId, following: follows.aFollowsB, followsYou: follows.bFollowsA };
  }
}
