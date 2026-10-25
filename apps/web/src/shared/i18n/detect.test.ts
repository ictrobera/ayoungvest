import { afterEach, describe, expect, it, vi } from 'vitest';

import { detectLanguage, LANGUAGE_STORAGE_KEY, readStoredLanguage, storeLanguage } from './detect';

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('detectLanguage (PM0.3-S03)', () => {
  it('prefers the user setting, then storage, then the browser, then English', () => {
    // Only English is enabled in R1, so every path that resolves does so to "en".
    expect(detectLanguage({ userLocale: 'en', stored: 'am', browser: ['fr'] })).toBe('en');
    expect(detectLanguage({ stored: 'en', browser: ['am-ET'] })).toBe('en');
    expect(detectLanguage({ browser: ['en-GB', 'am'] })).toBe('en');
    expect(detectLanguage({})).toBe('en');
  });

  it('ignores disabled languages: a stored "am" or an "am-ET" browser falls back to English', () => {
    expect(detectLanguage({ stored: 'am' })).toBe('en');
    expect(detectLanguage({ userLocale: 'om' })).toBe('en');
    expect(detectLanguage({ browser: ['am-ET', 'om'] })).toBe('en');
  });

  it('selects the pseudo-locale only when allowed (non-production builds)', () => {
    expect(detectLanguage({ search: '?lng=en-XA', allowPseudo: true })).toBe('en-XA');
    expect(detectLanguage({ search: '?lng=en-XA', allowPseudo: false })).toBe('en');
  });
});

describe('language storage', () => {
  it('stores and reads the choice under av:lang', () => {
    storeLanguage('en');
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
    expect(readStoredLanguage()).toBe('en');
  });

  it('tolerates blocked storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(readStoredLanguage()).toBeNull();
    expect(() => storeLanguage('en')).not.toThrow();
  });
});
