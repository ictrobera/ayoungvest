import { describe, expect, it } from 'vitest';

import { loadEmailDictionary, renderEmail, type Dictionary } from './render.js';
import { defineEmailTemplate, EmailTemplateRegistry } from './templates.js';

const en: Dictionary = {
  layout: { signature: 'The team', ignoreNotice: 'Ignore if unexpected.', footer: 'Footer' },
  welcome: {
    subject: 'Welcome, {{name}}',
    intro: 'Hello {{name}}, thanks for joining.',
    button: 'Open AyoungVest',
  },
};
const am: Dictionary = { welcome: { subject: 'እንኳን ደህና መጡ {{name}}' } };

const welcome = defineEmailTemplate({
  id: 'test.welcome',
  subjectKey: 'welcome.subject',
  paragraphKeys: ['welcome.intro'],
  action: { labelKey: 'welcome.button', urlVar: 'url' },
  recipient: 'verified',
});

const render = (vars: Record<string, string>, locale = 'en', dicts = { en }) =>
  renderEmail(welcome, locale, vars, dicts);

describe('renderEmail', () => {
  it('resolves subject, paragraphs and the action link into HTML and text', () => {
    const out = render({ name: 'Abebe', url: 'https://app.example.com/x?a=1&b=2' });
    expect(out.subject).toBe('Welcome, Abebe');
    expect(out.html).toContain('Hello Abebe, thanks for joining.');
    expect(out.html).toContain('<a href="https://app.example.com/x?a=1&amp;b=2"');
    expect(out.html).toContain('lang="en"');
    expect(out.html).toContain('The team');
    expect(out.text).toContain('Open AyoungVest: https://app.example.com/x?a=1&b=2');
    expect(out.text).toContain('Footer');
  });

  it('escapes variables in HTML and keeps them literal in text', () => {
    const out = render({ name: '<script>alert(1)</script>', url: 'https://x.example' });
    expect(out.html).not.toContain('<script>');
    expect(out.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(out.text).toContain('Hello <script>alert(1)</script>, thanks');
  });

  it('throws on a missing variable instead of sending "{{name}}"', () => {
    expect(() => render({ url: 'https://x.example' })).toThrow('Email variable "name" is missing');
    expect(() => render({ name: 'A' })).toThrow('Email variable "url" is missing');
  });

  it('falls back to en for a key missing in the locale, and throws when en lacks it too', () => {
    const out = renderEmail(
      welcome,
      'am',
      { name: 'A', url: 'https://x.example' },
      { locale: am, en },
    );
    expect(out.subject).toBe('እንኳን ደህና መጡ A');
    expect(out.html).toContain('Hello A, thanks for joining.');
    expect(out.html).toContain('lang="am"');
    const broken = defineEmailTemplate({ ...welcome, paragraphKeys: ['welcome.nope'] });
    expect(() => renderEmail(broken, 'en', { name: 'A', url: 'u' }, { en })).toThrow(
      'Email string "email:welcome.nope" is missing in en',
    );
  });

  it('loads the shipped en layout strings from the shared package', () => {
    const dictionary = loadEmailDictionary('en');
    expect(dictionary?.layout).toMatchObject({
      signature: expect.any(String),
      footer: expect.any(String),
    });
    expect(loadEmailDictionary('../etc')).toBeUndefined();
  });
});

describe('EmailTemplateRegistry', () => {
  it('rejects a duplicate template id', () => {
    const registry = new EmailTemplateRegistry();
    registry.register(welcome);
    expect(registry.get('test.welcome')).toBe(welcome);
    expect(() => registry.register(welcome)).toThrow('already registered');
  });
});
