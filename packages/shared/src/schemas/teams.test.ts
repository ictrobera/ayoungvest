import { describe, expect, it } from 'vitest';

import {
  declineJoinSchema,
  invitationSchema,
  joinRequestSchema,
} from './teams.js';

// PP1.7-S01 (PRJ-10, PRJ-12, A-1, D-321): the team contracts.

describe('team contracts', () => {
  it('[PRJ-10] a join request needs a role; the message is optional', () => {
    expect(joinRequestSchema.parse({ roleTitle: ' Engineer ' })).toEqual({
      roleTitle: 'Engineer',
      message: null,
    });
    expect(joinRequestSchema.safeParse({ roleTitle: ' ' }).success).toBe(false);
    expect(joinRequestSchema.safeParse({ roleTitle: 'x'.repeat(81) }).success).toBe(false);
    expect(joinRequestSchema.parse({ roleTitle: 'E', message: '' }).message).toBeNull();
  });

  it('[A-1] the decline note is optional, up to 200 characters', () => {
    expect(declineJoinSchema.parse({})).toEqual({ note: null });
    expect(declineJoinSchema.parse({ note: 'x'.repeat(200) }).note).toHaveLength(200);
    expect(declineJoinSchema.safeParse({ note: 'x'.repeat(201) }).success).toBe(false);
  });

  it('[PRJ-12] invitations give admin, editor or member, never owner', () => {
    expect(invitationSchema.safeParse({ inviteeId: 'u1', permission: 'editor' }).success).toBe(
      true,
    );
    expect(invitationSchema.safeParse({ inviteeId: 'u1', permission: 'owner' }).success).toBe(
      false,
    );
  });
});
