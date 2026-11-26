import { describe, expect, it } from 'vitest';

import {
  AUTO_HIDE_TARGET_TYPES,
  REASON_GROUPS,
  REASON_GROUP_OF,
  REPORTABLE_NOW,
  REPORT_REASONS,
  REPORT_TARGET_TYPES,
} from '../vocab/moderation.js';

import { caseActionSchema, createAppealSchema, createReportSchema } from './moderation.js';

// Moderation vocabularies and contracts (PP1.11-S01a; TRS-01, TRS-04; D-446, D-447).

const issues = (
  schema: { safeParse(v: unknown): { success: boolean; error?: unknown } },
  v: unknown,
) => {
  const result = schema.safeParse(v) as {
    success: boolean;
    error?: { issues: { path: PropertyKey[]; message: string }[] };
  };
  return result.success ? [] : result.error!.issues.map((i) => `${i.path.join('.')}:${i.message}`);
};

describe('moderation vocabularies', () => {
  it('has the seven reasons, each in one of the five display groups (D-447 answer 1)', () => {
    expect(REPORT_REASONS).toHaveLength(7);
    expect(REASON_GROUPS).toEqual(['spam_scams', 'abuse', 'rights', 'misinformation', 'other']);
    for (const reason of REPORT_REASONS) expect(REASON_GROUPS).toContain(REASON_GROUP_OF[reason]);
    expect(new Set(Object.values(REASON_GROUP_OF))).toEqual(new Set(REASON_GROUPS));
    expect(REASON_GROUP_OF.scam_fraud).toBe('spam_scams');
    expect(REASON_GROUP_OF.impersonation).toBe('abuse');
  });

  it('can report the nine R1 items now; messages and organizations wait for P2.3 and P2.8', () => {
    expect(REPORT_TARGET_TYPES).toHaveLength(11);
    expect(REPORTABLE_NOW).toHaveLength(9);
    expect(REPORTABLE_NOW).not.toContain('message');
    expect(REPORTABLE_NOW).not.toContain('organization');
    expect(REPORTABLE_NOW).toContain('join_request_decline_note');
  });

  it('auto-hide settings never cover opportunities (their P1.10 rules, D-447 answer 4)', () => {
    expect(AUTO_HIDE_TARGET_TYPES).not.toContain('opportunity');
    expect(AUTO_HIDE_TARGET_TYPES).toHaveLength(8);
  });
});

describe('createReportSchema', () => {
  const report = { targetType: 'post', targetId: 'p1', reason: 'scam_fraud' };

  it('accepts a report without details and stores empty details as null', () => {
    expect(createReportSchema.parse(report).details).toBeNull();
    expect(createReportSchema.parse({ ...report, details: '   ' }).details).toBeNull();
  });

  it('refuses unknown reasons and types, and details over 1,000 characters', () => {
    expect(issues(createReportSchema, { ...report, reason: 'rude' })).toHaveLength(1);
    expect(issues(createReportSchema, { ...report, targetType: 'event' })).toHaveLength(1);
    expect(issues(createReportSchema, { ...report, details: 'x'.repeat(1_001) })).toEqual([
      'details:TOO_LONG',
    ]);
  });
});

describe('caseActionSchema', () => {
  const base = { reason: 'Repeated scam links', reasonCode: 'scam_fraud' };

  it('needs a written reason for every action, and the exact reason code except to dismiss', () => {
    expect(issues(caseActionSchema, { action: 'dismiss', reason: 'Not a violation' })).toEqual([]);
    expect(issues(caseActionSchema, { action: 'hide_content', reason: 'Spam link' })).toEqual([
      'reasonCode:REQUIRED',
    ]);
    expect(
      issues(caseActionSchema, { action: 'warn_user', reasonCode: 'spam', reason: 'no' }),
    ).toEqual(['reason:TOO_SHORT']);
  });

  it('a suspension needs its end; other actions refuse one', () => {
    expect(issues(caseActionSchema, { ...base, action: 'suspend_user' })).toEqual([
      'until:REQUIRED',
    ]);
    const until = '2027-01-01T00:00:00+03:00';
    expect(issues(caseActionSchema, { ...base, action: 'suspend_user', until })).toEqual([]);
    expect(issues(caseActionSchema, { ...base, action: 'ban_user', until })).toEqual([
      'until:NOT_ALLOWED',
    ]);
  });

  it('also-warn only with hide or remove; abusive reports only on a dismissal; no listing codes', () => {
    expect(issues(caseActionSchema, { ...base, action: 'remove_content', alsoWarn: true })).toEqual(
      [],
    );
    expect(issues(caseActionSchema, { ...base, action: 'warn_user', alsoWarn: true })).toEqual([
      'alsoWarn:NOT_ALLOWED',
    ]);
    const dismiss = { action: 'dismiss', reason: 'Not a violation', abusiveReportIds: ['r1'] };
    expect(issues(caseActionSchema, dismiss)).toEqual([]);
    expect(issues(caseActionSchema, { ...dismiss, action: 'restore_content', ...base })).toEqual([
      'abusiveReportIds:NOT_ALLOWED',
    ]);
    expect(issues(caseActionSchema, { ...base, action: 'close_listing' })).toHaveLength(1);
  });

  it('a suggestion override reason belongs to actions on the owner only (D-476)', () => {
    const override = { suggestionOverrideReason: 'First serious case' };
    expect(issues(caseActionSchema, { ...base, action: 'warn_user', ...override })).toEqual([]);
    expect(issues(caseActionSchema, { ...base, action: 'hide_content', ...override })).toEqual([]);
    expect(issues(caseActionSchema, { ...base, action: 'restore_content', ...override })).toEqual([
      'suggestionOverrideReason:NOT_ALLOWED',
    ]);
  });
});

describe('createAppealSchema', () => {
  const action = { actionId: 'a1' };
  it('needs a message of 10 to 2,000 characters', () => {
    expect(issues(createAppealSchema, { ...action, message: 'Please review this again.' })).toEqual(
      [],
    );
    expect(issues(createAppealSchema, { ...action, message: 'unfair' })).toEqual([
      'message:TOO_SHORT',
    ]);
    expect(issues(createAppealSchema, { ...action, message: 'x'.repeat(2_001) })).toEqual([
      'message:TOO_LONG',
    ]);
  });

  it('takes the action id or the link token, exactly one (S06a)', () => {
    const message = 'Please review this again.';
    expect(issues(createAppealSchema, { message, token: 'x'.repeat(43) })).toEqual([]);
    expect(issues(createAppealSchema, { message })).toEqual(['actionId:REQUIRED']);
    expect(issues(createAppealSchema, { message, ...action, token: 'x'.repeat(43) })).toEqual([
      'actionId:REQUIRED',
    ]);
  });
});
