import type { ModerationNoticeDto, ReportReason } from '@ayoungvest/shared';

import type { Clock } from '../../../shared/domain/clock.js';
import {
  expiresAt,
  expiryStart,
  isLiveForRequester,
  isVisibleToAddressee,
  type ConnectionRules,
} from '../domain/connection.js';

import type { CachedBlockQuery } from './block-query.js';
import type { ConnectionReader, NoteNotices, Page, RequestListRow } from './connection-ports.js';

// The read side of requests (PP1.5-S03, NET-01–02, A-4, A-8): incoming and outgoing lists and the
// relationship status that drives the profile buttons. The requester never learns of a decline:
// their own requests read "pending" until they expire, then "expired".

export type RelationshipStatus =
  'none' | 'pending_outgoing' | 'pending_incoming' | 'connected' | 'expired_outgoing';

export type RequestView = {
  id: string;
  other: RequestListRow['other'];
  note: string | null;
  /** On the writer's outgoing request whose note moderators hid or removed (D-461). */
  noteModeration?: ModerationNoticeDto;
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
      notices?: NoteNotices;
    },
  ) {}

  async requests(userId: string, direction: 'incoming' | 'outgoing', page: Page) {
    const { reader, clock, rules } = this.deps;
    const now = clock.now();
    const rows =
      direction === 'incoming'
        ? await reader.incoming(userId, expiryStart(now, rules), page)
        : await reader.outgoing(userId, page);
    // The recipient sees the note unless moderators hid or removed it; the writer sees their own,
    // with the notice (PP1.11-S02c; D-455, D-461), and a removed one not at all.
    const moderated = rows.filter((r) => r.note && r.noteStatus !== 'visible').map((r) => r.id);
    const notices =
      direction === 'outgoing' && moderated.length > 0 && this.deps.notices
        ? await this.deps.notices.latest('connection_request_note', moderated)
        : new Map<string, { reasonCode: ReportReason | null; actionId: string }>();
    return rows.map((row): RequestView => ({
      id: row.id,
      other: row.other,
      note:
        row.noteStatus === 'visible' || (direction === 'outgoing' && row.noteStatus === 'hidden')
          ? row.note
          : null,
      ...(direction === 'outgoing' && row.note && row.noteStatus !== 'visible'
        ? {
            noteModeration: {
              state: row.noteStatus,
              reasonCode: notices.get(row.id)?.reasonCode ?? null,
              actionId: notices.get(row.id)?.actionId ?? null,
            },
          }
        : {}),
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
