import { PROJECT_VISIBILITIES, type ProjectVisibility } from '@ayoungvest/shared';
import { describe, expect, it } from 'vitest';

import { forbiddenKeys } from './dto-allow-list.js';
import { checkMedia, downloadDisposition } from './project-media-rules.js';
import { can, view, visitorSees, type ProjectView, type ViewerContext } from './project.policy.js';
import { checkPublish, ipNoticeRule, needsAck } from './publish-rules.js';

// PP1.6-S02 (PRJ-01, PRJ-04, PRJ-06, PRJ-07, PRJ-14, PRJ-15, D-b, D-d, A-8): the rules.

const viewers: Record<string, ViewerContext> = {
  visitor: { signedIn: false, membership: null, hasInvite: false, blocked: false },
  member: { signedIn: true, membership: null, hasInvite: false, blocked: false },
  invited: { signedIn: true, membership: null, hasInvite: true, blocked: false },
  team: { signedIn: true, membership: 'owner', hasInvite: false, blocked: false },
  blocked: { signedIn: true, membership: null, hasInvite: false, blocked: true },
};
const project = (visibility: ProjectVisibility, over: object = {}) => ({
  status: 'published' as const,
  visibility,
  deleted: false,
  moderation: 'visible' as const,
  ...over,
});

describe('[PRJ-06] who sees what', () => {
  // The plan's table (Q-10): each visibility, for each kind of viewer.
  const table: Record<ProjectVisibility, Record<string, ProjectView>> = {
    public_summary: {
      visitor: 'summary',
      member: 'full',
      invited: 'full',
      team: 'full',
      blocked: 'none',
    },
    members: { visitor: 'none', member: 'full', invited: 'full', team: 'full', blocked: 'none' },
    invited: { visitor: 'none', member: 'private', invited: 'full', team: 'full', blocked: 'none' },
    private: {
      visitor: 'none',
      member: 'private',
      invited: 'private',
      team: 'full',
      blocked: 'none',
    },
  };
  it.each(PROJECT_VISIBILITIES)('published, %s', (visibility) => {
    for (const [who, ctx] of Object.entries(viewers)) {
      expect([who, view(project(visibility), ctx)]).toEqual([who, table[visibility][who]]);
    }
  });

  it('drafts, hidden and deleted projects: the team only (and deleted: nobody here)', () => {
    for (const visibility of PROJECT_VISIBILITIES) {
      for (const [who, ctx] of Object.entries(viewers)) {
        const draft = view(project(visibility, { status: 'draft' }), ctx);
        const hidden = view(project(visibility, { moderation: 'hidden' }), ctx);
        expect([who, draft, hidden]).toEqual(
          who === 'team' ? [who, 'full', 'full'] : [who, 'none', 'none'],
        );
        expect(view(project(visibility, { deleted: true }), ctx)).toBe('none');
      }
    }
  });

  it('archived projects follow their visibility', () => {
    expect(view(project('members', { status: 'archived' }), viewers.member!)).toBe('full');
    expect(view(project('members', { status: 'archived' }), viewers.visitor!)).toBe('none');
  });

  it('visitors get one answer for everything but a public summary (D-b)', () => {
    expect((['none', 'private', 'full'] as const).map(visitorSees)).toEqual([
      'sign_in',
      'sign_in',
      'sign_in',
    ]);
    expect(visitorSees('summary')).toBe('summary');
  });

  it('the team matrix: the owner does everything; admins all but delete and restore', () => {
    expect([can.edit('owner'), can.delete('owner'), can.restore('owner')]).toEqual([
      true,
      true,
      true,
    ]);
    expect([can.publish('admin'), can.archive('admin'), can.delete('admin')]).toEqual([
      true,
      true,
      false,
    ]);
    expect([can.edit('editor'), can.publish('editor'), can.edit('member'), can.edit(null)]).toEqual(
      [true, false, false, false],
    );
  });
});

describe('[PRJ-01, PRJ-07] publishing and the IP notice', () => {
  const fields = {
    title: 'Soil sensors',
    summary: 'Sensors.',
    type: 'startup',
    stage: 'idea',
    primarySector: 'agritech',
  };

  it('needs the required fields, then a chosen level', () => {
    expect(checkPublish({ ...fields, stage: ' ' }, 'members')).toEqual({
      ok: false,
      code: 'PROJECT_INCOMPLETE',
      missing: ['stage'],
    });
    expect(checkPublish(fields, null)).toEqual({ ok: false, code: 'VISIBILITY_REQUIRED' });
    expect(checkPublish(fields, 'private')).toEqual({ ok: true });
  });

  it('none for Private, information for Invited, a recorded acceptance for Members and Public', () => {
    expect(PROJECT_VISIBILITIES.map(ipNoticeRule)).toEqual([
      'ack_required',
      'ack_required',
      'info',
      'none',
    ]);
  });

  it('an acceptance counts for the same notice version only (D-295)', () => {
    const ack = { visibility: 'members' as const, noticeVersion: '0' };
    expect(needsAck('public_summary', [], '0')).toBe(true);
    expect(needsAck('public_summary', [ack], '0')).toBe(false);
    expect(needsAck('public_summary', [ack], '1')).toBe(true);
    expect(needsAck('invited', [], '0')).toBe(false);
    expect(needsAck('members', [{ visibility: 'invited', noticeVersion: '0' }], '0')).toBe(true);
  });
});

describe('[PRJ-04, A-8] files', () => {
  const pdf = { mime: 'application/pdf', filename: 'plan.pdf', sizeBytes: 1_000 };
  it('types, size and counts', () => {
    expect(checkMedia('document', pdf, 0)).toEqual({ ok: true });
    expect(checkMedia('document', pdf, 3)).toEqual({ ok: false, code: 'MEDIA_LIMIT' });
    expect(checkMedia('image', { ...pdf, mime: 'image/png' }, 10)).toEqual({
      ok: false,
      code: 'MEDIA_LIMIT',
    });
    expect(checkMedia('document', { ...pdf, sizeBytes: 10 * 1024 * 1024 + 1 }, 0)).toEqual({
      ok: false,
      code: 'FILE_TOO_LARGE',
    });
    expect(checkMedia('image', pdf, 0)).toEqual({ ok: false, code: 'UNSUPPORTED_TYPE' });
  });

  it('refuses macro-enabled Office files; documents always download', () => {
    const docx = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    expect(
      checkMedia('document', { mime: docx, filename: 'Budget.DOCM', sizeBytes: 10 }, 0),
    ).toEqual({
      ok: false,
      code: 'UNSUPPORTED_TYPE',
    });
    expect(downloadDisposition('Plan "final".pdf')).toMatch(
      /^attachment; filename="Plan _final_.pdf"/,
    );
    expect(downloadDisposition('ዕቅድ.pdf')).toContain("filename*=UTF-8''");
  });
});

describe('[PRJ-14, PRJ-15] no badges, no investment features', () => {
  it('finds forbidden keys anywhere in an answer', () => {
    expect(
      forbiddenKeys({ title: 'x', team: [{ name: 'y' }], supportNeeded: ['investment_interest'] }),
    ).toEqual([]);
    expect(
      forbiddenKeys({ verified: true, owner: { badge: 'gold' }, pricing: { price: 1 } }),
    ).toEqual(['verified', 'owner.badge', 'pricing.price']);
    expect(forbiddenKeys({ investNow: true, valuation: 1 })).toEqual(['investNow', 'valuation']);
  });
});
