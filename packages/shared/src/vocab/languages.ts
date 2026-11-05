// Profile languages (PP1.3-S01, D-256 A-1): what people speak, separate from the interface language.
// BCP 47 language subtags, stored lowercase. The full list is ISO 639-1 plus the ISO 639-3 codes
// confirmed so far; codes for further Ethiopian languages are added once someone who knows them
// confirms the right code (Gurage is a cluster with several codes).

const ISO_639_1 =
  'aa ab ae af ak am an ar as av ay az ba be bg bi bm bn bo br bs ca ce ch co cr cs cu cv cy da ' +
  'de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy ' +
  'hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg ' +
  'li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or ' +
  'os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta ' +
  'te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu';

/** ISO 639-3 codes for Ethiopian languages without a 639-1 code: Sidamo, Wolaytta. */
const ISO_639_3 = ['sid', 'wal'] as const;

export const ALL_LANGUAGES: readonly string[] = Object.freeze([
  ...ISO_639_1.split(' '),
  ...ISO_639_3,
]);

/** Shown first in pickers, in this order: Ethiopian languages, then major regional ones. */
export const COMMON_LANGUAGES: readonly string[] = Object.freeze([
  'am',
  'om',
  'ti',
  'so',
  'aa',
  'sid',
  'wal',
  'en',
  'ar',
  'fr',
  'sw',
]);
