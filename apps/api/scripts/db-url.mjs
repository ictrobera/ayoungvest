// Building database URLs from Supabase's connection strings (D-386). Supabase shows them with
// a "[YOUR-PASSWORD]" placeholder; a real password may contain characters that break a URL
// (@ : / ? # % and others), so it is always percent-encoded here, never pasted into the URL by
// hand. Nothing here prints or stores the result.

const PLACEHOLDER = '[YOUR-PASSWORD]';

/**
 * The template with the password percent-encoded in place of [YOUR-PASSWORD], and
 * sslmode=require added when missing. Throws (without the URL in the message) when the result
 * isn't a postgresql:// URL with a user and password.
 */
export function withPassword(template, password) {
  if (!template.includes(PLACEHOLDER)) {
    throw new Error('paste the connection string with [YOUR-PASSWORD] still in it');
  }
  if (!password) throw new Error('the password is empty');
  // encodeURIComponent leaves ! ' ( ) * alone; encode them too, so nothing is ambiguous.
  const encoded = encodeURIComponent(password).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  let url;
  try {
    url = new URL(template.trim().replace(PLACEHOLDER, encoded));
  } catch {
    throw new Error("that doesn't look like a connection string");
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.username || !url.password) {
    throw new Error("that doesn't look like a postgresql:// connection string");
  }
  if (decodeURIComponent(url.password) !== password) {
    throw new Error('the password did not survive encoding');
  }
  if (!url.searchParams.has('sslmode')) url.searchParams.set('sslmode', 'require');
  return url.toString();
}
