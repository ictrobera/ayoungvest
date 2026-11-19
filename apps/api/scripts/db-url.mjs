// Building database URLs from Supabase's connection strings (D-386). Supabase shows them with
// a "[YOUR-PASSWORD]" placeholder; a real password may contain characters that break a URL
// (@ : / ? # % and others), so it is always percent-encoded here, never pasted into the URL by
// hand. Nothing here prints or stores the result.

const PLACEHOLDER = '[YOUR-PASSWORD]';

// Checks for what was pasted at each prompt (D-389). Each returns null when fine, or a message
// that never repeats the input, so a password pasted into the wrong prompt is never shown.
const looksLikeConnection = (s) =>
  /:\/\//.test(s) || /pooler\.supabase\.com/i.test(s) || s.includes(PLACEHOLDER);

/** The Supabase pooler string, with [YOUR-PASSWORD] still in it. */
export function checkPoolerTemplate(value, { port = '5432' } = {}) {
  const s = value.trim();
  if (!/^postgres(ql)?:\/\//i.test(s)) {
    return looksLikeConnection(s)
      ? "That isn't a postgresql:// connection string. Copy it again from Supabase → Connect."
      : 'That looks like a password, not the connection string. It was not shown or saved. ' +
          'Paste the connection string here; the password comes next.';
  }
  if (!s.includes(PLACEHOLDER)) {
    return (
      'That connection string already has a password in it, so it was not used or saved. ' +
      'Copy the one that still shows [YOUR-PASSWORD] (Supabase → Connect → Session pooler).'
    );
  }
  let url;
  try {
    url = new URL(s.replace(PLACEHOLDER, 'x'));
  } catch {
    return "That connection string couldn't be read. Copy it again from Supabase → Connect.";
  }
  if (!/\.pooler\.supabase\.com$/i.test(url.hostname)) {
    return (
      'That is not a Supabase pooler address (…pooler.supabase.com). In Supabase → Connect, ' +
      'choose "Session pooler".'
    );
  }
  if (url.port !== port) {
    return (
      `That is not the Session pooler (port ${port}). In Supabase → Connect, choose ` +
      '"Session pooler".'
    );
  }
  if (!/^postgres\.[a-z0-9]+$/i.test(decodeURIComponent(url.username))) {
    return 'The login should look like postgres.<project-ref>. Copy the Session pooler string again.';
  }
  return null;
}

/** The database password on its own. */
export function checkPassword(value) {
  const s = value.trim();
  if (!s) return 'The password is empty.';
  if (looksLikeConnection(s) || /^postgres(ql)?:/i.test(s)) {
    return (
      'That looks like the connection string, not the password. It was not saved. ' +
      'Paste the password itself.'
    );
  }
  return null;
}

/** A passphrase for encrypting backups. */
export function checkPassphrase(value) {
  const s = value.trim();
  if (looksLikeConnection(s) || /^postgres(ql)?:/i.test(s)) {
    return 'That looks like a connection string, not a passphrase. It was not saved.';
  }
  if (s.length < 16) return 'Use a passphrase of at least 16 characters (generate a long one).';
  return null;
}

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

/** Any full connection string with its password in it (Render's, or the app_user one). */
export function checkConnectionString(value) {
  return /^postgres(ql)?:\/\/\S+$/i.test(value.trim())
    ? null
    : "That isn't a postgresql:// connection string (if it was a password, it was not shown or saved).";
}
