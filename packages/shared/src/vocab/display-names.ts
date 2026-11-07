// Display names for profile languages and countries (PP1.3-S01, D-256): from Intl.DisplayNames in
// the interface language, then English, then the override map, so a raw code is never shown.

/**
 * English names where a browser's Intl has none, or where the app uses a different name (om, as in
 * the interface-language switcher). Chrome ships trimmed language data: these are the codes it
 * couldn't name in PP1.3-S08 (checked in Chrome 156), with the English names from Node's full ICU.
 */
export const LANGUAGE_NAME_OVERRIDES: Readonly<Record<string, string>> = Object.freeze({
  aa: 'Afar',
  ab: 'Abkhazian',
  ae: 'Avestan',
  av: 'Avaric',
  ba: 'Bashkir',
  bi: 'Bislama',
  bo: 'Tibetan',
  ce: 'Chechen',
  ch: 'Chamorro',
  cr: 'Cree',
  cu: 'Church Slavic',
  cv: 'Chuvash',
  dz: 'Dzongkha',
  ff: 'Fula',
  fj: 'Fijian',
  gv: 'Manx',
  ho: 'Hiri Motu',
  hz: 'Herero',
  ie: 'Interlingue',
  ii: 'Sichuan Yi',
  ik: 'Inupiaq',
  io: 'Ido',
  iu: 'Inuktitut',
  kg: 'Kongo',
  ki: 'Kikuyu',
  kj: 'Kuanyama',
  kl: 'Kalaallisut',
  kr: 'Kanuri',
  ks: 'Kashmiri',
  kv: 'Komi',
  kw: 'Cornish',
  li: 'Limburgish',
  lu: 'Luba-Katanga',
  mh: 'Marshallese',
  na: 'Nauru',
  nd: 'North Ndebele',
  ng: 'Ndonga',
  nr: 'South Ndebele',
  nv: 'Navajo',
  oj: 'Ojibwa',
  om: 'Afaan Oromoo',
  os: 'Ossetic',
  pi: 'Pali',
  rn: 'Rundi',
  sc: 'Sardinian',
  se: 'Northern Sami',
  sg: 'Sango',
  sid: 'Sidamo',
  ss: 'Swati',
  ty: 'Tahitian',
  ve: 'Venda',
  vo: 'Volapük',
  wal: 'Wolaytta',
  za: 'Zhuang',
});

type Kind = 'language' | 'region';

function intlName(kind: Kind, code: string, locale: string): string | null {
  try {
    const name = new Intl.DisplayNames([locale], { type: kind, fallback: 'none' }).of(code);
    return name && name.toLowerCase() !== code.toLowerCase() ? name : null;
  } catch {
    return null; // an unknown locale, or no Intl.DisplayNames (old WebViews)
  }
}

/** The language's name in `uiLocale`; in English the override map wins. */
export function languageName(code: string, uiLocale = 'en'): string {
  const override = LANGUAGE_NAME_OVERRIDES[code];
  if (override && uiLocale === 'en') return override;
  return (
    intlName('language', code, uiLocale) ?? override ?? intlName('language', code, 'en') ?? code
  );
}

/** The country's name in `uiLocale`, falling back to English. */
export function countryName(code: string, uiLocale = 'en'): string {
  return intlName('region', code, uiLocale) ?? intlName('region', code, 'en') ?? code;
}
