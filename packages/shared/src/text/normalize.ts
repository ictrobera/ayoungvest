// Search text normalization (PP1.9-S01, SRS §7.2): the same steps for what is indexed and what is
// searched, so "ＵＸ／UI Design" finds "ux ui design" and Ethiopic matches Ethiopic.
// - NFKC: full-width and compatibility forms become their plain forms; Ethiopic is unchanged.
// - Lowercase (case-fold).
// - Punctuation and symbols become spaces ("UX/UI" → "ux ui", "design," → "design"); a hyphen,
//   apostrophe or period between two letters or digits stays ("co-founder", "node.js").
//   Ethiopic punctuation (። ፣) counts as punctuation.
// - Whitespace collapsed and trimmed.
// Skill names keep their own key (normalizeSkillName, P1.3), which keeps punctuation ("C++").

const WORD = '[\\p{L}\\p{M}\\p{N}]';
/** Any punctuation or symbol, except a joiner (- ' ’ .) with a letter or digit on both sides. */
const SEPARATOR = new RegExp(`(?!(?<=${WORD})[-'’.](?=${WORD}))[\\p{P}\\p{S}]`, 'gu');

export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(SEPARATOR, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
}
