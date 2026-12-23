import { describe, expect, it } from 'vitest';

import { cleanPath, cleanReferrer, cleanUrl, pageviewPath } from './paths';

// PP1.14-S07 (D-600 Q-2): what analytics may see of a URL.

const ID = '0b0c4d1e-3d2a-4f6b-9c1d-2e3f4a5b6c7d';

describe('analytics paths', () => {
  it('counts only the public pages, with IDs as :id', () => {
    expect(pageviewPath('/')).toBe('/');
    expect(pageviewPath('/projects')).toBe('/projects');
    expect(pageviewPath(`/projects/${ID}`)).toBe('/projects/:id');
    expect(pageviewPath('/opportunities')).toBe('/opportunities');
    expect(pageviewPath(`/opportunities/${ID}`)).toBe('/opportunities/:id');
    expect(pageviewPath('/u/abebe-k')).toBe('/u/:id');
    expect(pageviewPath(`/u/${ID}/`)).toBe('/u/:id');
  });

  it('never counts member, settings or admin pages', () => {
    for (const path of [
      '/home',
      '/projects/new',
      '/projects/mine',
      `/projects/${ID}/edit`,
      '/opportunities/saved',
      '/settings/privacy',
      '/admin',
      '/admin/users',
      '/verify-email',
      '/profile',
    ]) {
      expect(pageviewPath(path), path).toBeNull();
    }
  });

  it('keeps an absolute URL to its origin and clean path: no query, fragment or ID', () => {
    expect(cleanUrl(`https://ayoungvest.youngvest.net/verify-email?token=secret#x`)).toBe(
      'https://ayoungvest.youngvest.net/verify-email',
    );
    expect(cleanUrl(`https://ayoungvest.youngvest.net/projects/${ID}/edit?step=2`)).toBe(
      'https://ayoungvest.youngvest.net/projects/:id/edit',
    );
    expect(cleanPath(`/account/delete-confirm`)).toBe('/account/delete-confirm');
  });

  it('keeps only another site’s origin as the referrer', () => {
    const origin = 'https://ayoungvest.youngvest.net';
    expect(cleanReferrer('https://www.google.com/search?q=ayoungvest', origin)).toBe(
      'https://www.google.com',
    );
    expect(cleanReferrer(`${origin}/verify-email?token=secret`, origin)).toBeNull();
    expect(cleanReferrer('', origin)).toBeNull();
    expect(cleanReferrer('not a url', origin)).toBeNull();
  });
});
