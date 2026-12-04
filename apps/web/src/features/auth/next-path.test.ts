import { describe, expect, it } from 'vitest';

import { safeNextPath, signInPath } from './next-path';

describe('next path (PM0.3-S06, open-redirect guard)', () => {
  it.each(['/home', '/home?x=1', '/projects/new#top'])('keeps the same-origin path %s', (path) => {
    expect(safeNextPath(path)).toBe(path);
  });

  it.each([
    '//evil.com',
    '/\\evil.com',
    'https://evil.com',
    'javascript:alert(1)',
    '',
    null,
    // R1-F2 (D-604): browsers drop tabs and newlines and read a backslash as a slash.
    '/\t/evil.com',
    '/\n/evil.com',
    '/\r/evil.com',
    '/home\\..\\/evil.com',
    '/\u0000/evil.com',
  ])('drops %s', (path) => {
    expect(safeNextPath(path)).toBeNull();
  });

  it('builds the sign-in link with an encoded next, or without one', () => {
    expect(signInPath('/home?x=1')).toBe('/sign-in?next=%2Fhome%3Fx%3D1');
    expect(signInPath('//evil.com')).toBe('/sign-in');
  });
});
