import type { ProjectVisibility } from '@ayoungvest/shared';

// Publishing (PP1.6-S02, PRJ-01, PRJ-06, PRJ-07, D-c, D-d). A project needs its required fields
// and a chosen level. The IP notice: none for Private; shown for information for Invited (plus an
// NDA tip when inviting outsiders, P1.7); a required, recorded acceptance for Members and Public
// summary. A new notice version asks again only at the next visibility change (D-295).

export const REQUIRED_FIELDS = ['title', 'summary', 'type', 'stage', 'primarySector'] as const;

export type PublishCheck =
  | { ok: true }
  | { ok: false; code: 'PROJECT_INCOMPLETE'; missing: string[] }
  | { ok: false; code: 'VISIBILITY_REQUIRED' };

export function checkPublish(
  fields: Partial<Record<(typeof REQUIRED_FIELDS)[number], string | null>>,
  visibility: ProjectVisibility | null | undefined,
): PublishCheck {
  const missing = REQUIRED_FIELDS.filter((name) => !fields[name]?.trim());
  if (missing.length > 0) return { ok: false, code: 'PROJECT_INCOMPLETE', missing };
  if (!visibility) return { ok: false, code: 'VISIBILITY_REQUIRED' };
  return { ok: true };
}

export type IpNotice = 'none' | 'info' | 'ack_required';

export function ipNoticeRule(level: ProjectVisibility): IpNotice {
  if (level === 'private') return 'none';
  if (level === 'invited') return 'info';
  return 'ack_required';
}

export type IpAck = { visibility: ProjectVisibility; noticeVersion: string };

/**
 * Whether this change needs a new acceptance. An earlier acceptance counts only for the same
 * notice version and a level that needed one; the caller asks only when the level changes, so a
 * new notice version never applies retroactively.
 */
export function needsAck(level: ProjectVisibility, acks: readonly IpAck[], noticeVersion: string) {
  if (ipNoticeRule(level) !== 'ack_required') return false;
  return !acks.some(
    (ack) => ack.noticeVersion === noticeVersion && ipNoticeRule(ack.visibility) === 'ack_required',
  );
}
