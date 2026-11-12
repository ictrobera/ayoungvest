import { describe, expect, it } from 'vitest';

import {
  canDeleteComment,
  canDeletePost,
  canDeleteUpdate,
  canEditComment,
  canEditPost,
  canEditUpdate,
  canPostUpdate,
  canRemoveComment,
  canRemoveUpdate,
  canViewComment,
  canViewPost,
  canViewUpdate,
  collapsedFor,
  replyParent,
  type ContentFacts,
} from './content.policy.js';

// PP1.8-S02 (NET-05, NET-07, PRJ-08, TRS-02, D-339 A-7): the content rules as a matrix.

const ME = { userId: 'me' };
const OTHER = { userId: 'other' };
const mine: ContentFacts = { authorId: 'me', deleted: false, moderation: 'visible' };
const theirs: ContentFacts = { ...mine, authorId: 'other' };

describe('posts', () => {
  it('members-only; never across a block; not deleted, removed or moderated', () => {
    expect(canViewPost(ME, theirs, false)).toBe(true);
    expect(canViewPost(null, theirs, false)).toBe(false); // visitors (A-1)
    expect(canViewPost(ME, theirs, true)).toBe(false);
    expect(canViewPost(ME, { ...theirs, deleted: true }, false)).toBe(false);
    expect(canViewPost(ME, { ...theirs, moderation: 'hidden' }, false)).toBe(false);
  });

  it('only the author edits and deletes, until deleted', () => {
    expect(canEditPost(ME, mine)).toBe(true);
    expect(canEditPost(OTHER, mine)).toBe(false);
    expect(canDeletePost(ME, { ...mine, deleted: true })).toBe(false);
  });
});

describe('project updates', () => {
  it('[A-7] only with the full project: never visitors or the summary', () => {
    expect(canViewUpdate(ME, theirs, 'full', false)).toBe(true);
    expect(canViewUpdate(ME, theirs, 'summary', false)).toBe(false);
    expect(canViewUpdate(null, theirs, 'full', false)).toBe(false);
    expect(canViewUpdate(ME, theirs, 'full', true)).toBe(false);
    expect(canViewUpdate(ME, { ...theirs, removed: true }, 'full', false)).toBe(false);
  });

  it.each([
    ['owner', true, true, true],
    ['admin', true, true, true],
    ['editor', true, false, false],
    ['member', false, false, false],
    [null, false, false, false],
  ] as const)('%s: post %s, edit others %s, remove others %s', (role, post, editOthers, remove) => {
    expect(canPostUpdate(role)).toBe(post);
    expect(canEditUpdate(ME, theirs, role)).toBe(editOthers);
    expect(canRemoveUpdate(ME, theirs, role)).toBe(remove);
  });

  it('authors edit their own while they may post, and delete them even after leaving', () => {
    expect(canEditUpdate(ME, mine, 'editor')).toBe(true);
    expect(canEditUpdate(ME, mine, null)).toBe(false);
    expect(canDeleteUpdate(ME, mine)).toBe(true);
    expect(canRemoveUpdate(ME, mine, 'owner')).toBe(false); // their own: delete instead
  });
});

describe('comments', () => {
  const onMyPost = { type: 'post', authorId: 'me', visible: true } as const;
  const onTheirPost = { type: 'post', authorId: 'other', visible: true } as const;
  const onUpdate = (permission: 'owner' | 'admin' | 'editor' | null) =>
    ({ type: 'project_update', permission, visible: true }) as const;

  it('seen where the target is seen, not across a block', () => {
    expect(canViewComment(ME, theirs, onTheirPost, false)).toBe(true);
    expect(canViewComment(ME, theirs, { ...onTheirPost, visible: false }, false)).toBe(false);
    expect(canViewComment(ME, theirs, onTheirPost, true)).toBe(false);
    expect(canViewComment(null, theirs, onTheirPost, false)).toBe(false);
  });

  it('authors edit and delete; owners tidy their own spaces', () => {
    expect(canEditComment(ME, mine)).toBe(true);
    expect(canDeleteComment(OTHER, mine)).toBe(false);
    expect(canRemoveComment(ME, theirs, onMyPost)).toBe(true);
    expect(canRemoveComment(ME, theirs, onTheirPost)).toBe(false);
    expect(canRemoveComment(ME, theirs, onUpdate('admin'))).toBe(true);
    expect(canRemoveComment(ME, theirs, onUpdate('editor'))).toBe(false);
    expect(canRemoveComment(ME, mine, onMyPost)).toBe(false); // their own: delete instead
  });

  it('one reply level; blocked teammates are folded, not hidden', () => {
    expect(replyParent(null)).toBeNull();
    expect(replyParent({ id: 'top', parentId: null })).toBe('top');
    expect(replyParent({ id: 'reply', parentId: 'top' })).toBe('top');
    expect(collapsedFor(true, true)).toBe(true);
    expect(collapsedFor(true, false)).toBe(false);
    expect(collapsedFor(false, true)).toBe(false);
  });
});
