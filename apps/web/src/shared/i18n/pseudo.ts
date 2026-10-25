// en-XA pseudo-locale strings (PM0.3-S03, plan M0.3 T2): accented letters and ~40% padding, keeping
// {{placeholders}} intact, for layout checks. Used by scripts/pseudo-locale.ts.

const ACCENTS: Record<string, string> = {
  a: 'á',
  b: 'ƀ',
  c: 'ç',
  d: 'ð',
  e: 'é',
  f: 'ƒ',
  g: 'ĝ',
  h: 'ĥ',
  i: 'î',
  j: 'ĵ',
  k: 'ķ',
  l: 'ļ',
  m: 'ɱ',
  n: 'ñ',
  o: 'ö',
  p: 'þ',
  q: 'ǫ',
  r: 'ŕ',
  s: 'š',
  t: 'ţ',
  u: 'û',
  v: 'ṽ',
  w: 'ŵ',
  x: 'ẋ',
  y: 'ý',
  z: 'ž',
  A: 'Å',
  B: 'Ɓ',
  C: 'Ç',
  D: 'Ð',
  E: 'É',
  F: 'Ƒ',
  G: 'Ĝ',
  H: 'Ĥ',
  I: 'Î',
  J: 'Ĵ',
  K: 'Ķ',
  L: 'Ļ',
  M: 'Ṁ',
  N: 'Ñ',
  O: 'Ö',
  P: 'Þ',
  Q: 'Ǫ',
  R: 'Ŕ',
  S: 'Š',
  T: 'Ţ',
  U: 'Û',
  V: 'Ṽ',
  W: 'Ŵ',
  X: 'Ẋ',
  Y: 'Ý',
  Z: 'Ž',
};

/** Accents letters outside {{placeholders}} and pads to about 1.4× the length. */
export function pseudoString(text: string): string {
  const accented = text
    .split(/(\{\{[^}]+\}\})/g)
    .map((part) => (part.startsWith('{{') ? part : [...part].map((c) => ACCENTS[c] ?? c).join('')))
    .join('');
  const padding = '·'.repeat(Math.max(1, Math.ceil(text.length * 0.4)));
  return `[!! ${accented} ${padding} !!]`;
}

export type LocaleTree = { [key: string]: string | LocaleTree };

export function pseudoTree(tree: LocaleTree): LocaleTree {
  return Object.fromEntries(
    Object.entries(tree).map(([key, value]) => [
      key,
      typeof value === 'string' ? pseudoString(value) : pseudoTree(value),
    ]),
  );
}
