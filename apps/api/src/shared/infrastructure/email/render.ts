import { createRequire } from 'node:module';

import { htmlLayout, textLayout } from './layout.js';
import type { EmailTemplate } from './templates.js';

// Renders a template from the `email` namespace (PM0.2-S10): looks keys up in the requested
// locale with an `en` fallback, interpolates `{{var}}` (HTML-escaped in the HTML part, as is in
// the text part) and wraps the result in the layout. A missing key or variable throws, so a
// template bug fails in tests instead of sending "Hello {{name}}".

export type Dictionary = { [key: string]: string | Dictionary };
export type RenderedEmail = { subject: string; html: string; text: string };

const require = createRequire(import.meta.url);

/** Loads `packages/shared/locales/<locale>/email.json`; undefined if the locale has none. */
export function loadEmailDictionary(locale: string): Dictionary | undefined {
  if (!/^[a-z]{2,3}$/.test(locale)) return undefined;
  try {
    return require(`@ayoungvest/shared/locales/${locale}/email.json`) as Dictionary;
  } catch {
    return undefined;
  }
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
export const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (c) => ESCAPES[c]!);

function lookup(dictionary: Dictionary | undefined, key: string): string | undefined {
  let node: string | Dictionary | undefined = dictionary;
  for (const part of key.split('.')) {
    if (node === undefined || typeof node === 'string') return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

function interpolate(
  text: string,
  vars: Record<string, string>,
  escape: (value: string) => string,
): string {
  return text.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (_, name: string) => {
    const value = vars[name];
    if (value === undefined) throw new Error(`Email variable "${name}" is missing`);
    return escape(value);
  });
}

export function renderEmail(
  template: EmailTemplate,
  locale: string,
  vars: Record<string, string>,
  dictionaries: { locale?: Dictionary | undefined; en: Dictionary } = {
    locale: loadEmailDictionary(locale),
    en: loadEmailDictionary('en') ?? {},
  },
): RenderedEmail {
  const string = (key: string): string => {
    const value = lookup(dictionaries.locale, key) ?? lookup(dictionaries.en, key);
    if (value === undefined) throw new Error(`Email string "email:${key}" is missing in en`);
    return value;
  };
  const both = (key: string) => ({
    html: interpolate(string(key), vars, escapeHtml),
    text: interpolate(string(key), vars, (v) => v),
  });

  const paragraphs = template.paragraphKeys.map(both);
  const action = template.action && {
    label: both(template.action.labelKey),
    url: vars[template.action.urlVar],
  };
  if (template.action && action?.url === undefined) {
    throw new Error(`Email variable "${template.action.urlVar}" is missing`);
  }
  const common = {
    lang: dictionaries.locale && locale ? locale : 'en',
    signature: string('layout.signature'),
    ignoreNotice: string('layout.ignoreNotice'),
    footer: string('layout.footer'),
  };
  return {
    subject: interpolate(string(template.subjectKey), vars, (v) => v),
    html: htmlLayout({
      ...common,
      signature: escapeHtml(common.signature),
      ignoreNotice: escapeHtml(common.ignoreNotice),
      footer: escapeHtml(common.footer),
      paragraphs: paragraphs.map((p) => p.html),
      ...(action ? { action: { label: action.label.html, url: escapeHtml(action.url!) } } : {}),
    }),
    text: textLayout({
      ...common,
      paragraphs: paragraphs.map((p) => p.text),
      ...(action ? { action: { label: action.label.text, url: action.url! } } : {}),
    }),
  };
}
