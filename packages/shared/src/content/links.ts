// Links in posts (PP1.8-S01, NET-05, TRS-07 groundwork). Only http(s) addresses are kept, in a
// normal form; the host is shown in full and in its readable form (an internationalized name is
// decoded) so look-alikes stand out, and link text that names a different site is flagged.

// The WHATWG URL class exists in browsers and Node; this package has neither type library, so
// only the part used here is declared.
declare const URL: new (input: string) => {
  protocol: string;
  username: string;
  password: string;
  hostname: string;
  toString(): string;
};

export type CheckedLink = {
  url: string;
  /** The host as people read it (Unicode). */
  host: string;
  /** The host in its ASCII form (punycode), to compare for look-alikes. */
  asciiHost: string;
};

export function checkLink(raw: string): CheckedLink | null {
  let url: InstanceType<typeof URL>;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password || !url.hostname.includes('.')) return null;
  const asciiHost = url.hostname.toLowerCase();
  return { url: url.toString(), host: toUnicode(asciiHost), asciiHost };
}

/** Decodes punycode labels (`xn--…`); other labels stay as they are. */
function toUnicode(host: string): string {
  return host
    .split('.')
    .map((label) => (label.startsWith('xn--') ? (decodePunycode(label.slice(4)) ?? label) : label))
    .join('.');
}

/** RFC 3492 decoding, enough to show a label; null when the label is malformed. */
function decodePunycode(input: string): string | null {
  const base = 36;
  const out: number[] = [];
  let n = 128;
  let i = 0;
  let bias = 72;
  const dash = input.lastIndexOf('-');
  for (let j = 0; j < Math.max(dash, 0); j++) out.push(input.charCodeAt(j));
  for (let pos = dash > 0 ? dash + 1 : 0; pos < input.length;) {
    const old = i;
    for (let w = 1, k = base; ; k += base) {
      if (pos >= input.length) return null;
      const c = input.charCodeAt(pos++);
      const digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base;
      if (digit >= base) return null;
      i += digit * w;
      const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias;
      if (digit < t) break;
      w *= base - t;
    }
    const len = out.length + 1;
    let delta = old === 0 ? Math.floor((i - old) / 700) : (i - old) >> 1;
    delta += Math.floor(delta / len);
    let k = 0;
    for (; delta > 455; k += base) delta = Math.floor(delta / 35);
    bias = Math.floor(k + (36 * delta) / (delta + 38));
    n += Math.floor(i / len);
    i %= len;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

/**
 * True when the visible text looks like a web address for another site than the link's own
 * ("paypal.com" pointing to "paypa1.com"); plain words never count.
 */
export function displayTextDiffers(text: string, url: string): boolean {
  const named = text.trim().match(/^(?:https?:\/\/)?([a-z0-9¡-￿.-]+\.[a-z¡-￿]{2,})(?:[/?#].*)?$/i);
  if (!named) return false;
  const link = checkLink(url);
  if (!link) return true;
  const shown = named[1]!.toLowerCase().replace(/^www\./, '');
  return (
    shown !== link.host.replace(/^www\./, '') && shown !== link.asciiHost.replace(/^www\./, '')
  );
}
