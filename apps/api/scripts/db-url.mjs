// Building the Supabase database URLs (D-386, D-392 ops). The project ref and the pooler host
// aren't secret, so the URLs are built here and the founder types only the password. A password
// may contain characters that break a URL (@ : / ? # % and others), so it is always
// percent-encoded here. Nothing here prints or stores the result.

/** Our Supabase project: the pooler address and logins (not secrets). */
export const SUPABASE = Object.freeze({
  ref: 'tlchybqnkmvesftadhhx',
  host: 'aws-1-eu-central-1.pooler.supabase.com',
  database: 'postgres',
});
/**
 * The owner (session pooler: migrations, roles, seed, accounts, backups) and the app (transaction
 * pooler: Render's DATABASE_URL) logins of a project. Another project (a restore target, R3) is
 * named with --ref, and --host when its pooler is in another region.
 */
export function loginsFor(ref = SUPABASE.ref, host = SUPABASE.host) {
  if (!/^[a-z0-9]{20}$/.test(ref))
    throw new Error('a Supabase project ref is 20 letters or digits');
  if (!/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host)) {
    throw new Error('the pooler host ends in .pooler.supabase.com');
  }
  return {
    owner: Object.freeze({ user: `postgres.${ref}`, port: 5432, host }),
    app: Object.freeze({ user: `app_user.${ref}`, port: 6543, host }),
  };
}
const ours = loginsFor();
export const OWNER_LOGIN = ours.owner;
export const APP_LOGIN = ours.app;

const PLACEHOLDER = '[YOUR-PASSWORD]';

// Checks for what was pasted at each prompt (D-389). Each returns null when fine, or a message
// that never repeats the input, so a password pasted into the wrong prompt is never shown.
const looksLikeConnection = (s) =>
  /:\/\//.test(s) || /pooler\.supabase\.com/i.test(s) || s.includes(PLACEHOLDER);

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
 * How each reader checks SSL (D-400). Node's pg: verify-full, with our Supabase CA through
 * NODE_EXTRA_CA_CERTS (said explicitly; pg v9 will make "require" weaker). Prisma's migration
 * engine and pg_dump: require, because Prisma's engine doesn't know verify-full and falls back
 * to "prefer" (weaker), and pg_dump in the backup has no CA file yet.
 */
export const SSL = Object.freeze({ node: 'verify-full', prisma: 'require', libpq: 'require' });

/**
 * A pooler URL for one of the logins above, with the password percent-encoded and the given
 * sslmode (pgbouncer=true on the transaction pooler). Throws, without the password in the
 * message, when the password doesn't survive the encoding.
 */
export function poolerUrl(login, password, sslmode = SSL.node) {
  if (!password) throw new Error('the password is empty');
  const url = new URL(`postgresql://${login.host}`);
  url.username = encodeURIComponent(login.user);
  // encodeURIComponent leaves ! ' ( ) * alone; encode them too, so nothing is ambiguous.
  url.password = encodeURIComponent(password).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  url.port = String(login.port);
  url.pathname = `/${SUPABASE.database}`;
  url.searchParams.set('sslmode', sslmode);
  if (login.port === 6543) url.searchParams.set('pgbouncer', 'true');
  if (decodeURIComponent(url.password) !== password) {
    throw new Error('the password did not survive encoding');
  }
  return url.toString();
}

/** What the founder confirms before typing a password: host, port, user and database. */
export const describeLogin = (login) => [
  `  host      ${login.host}:${login.port}`,
  `  user      ${login.user}`,
  `  database  ${SUPABASE.database}`,
];

/** Any full connection string with its password in it (Render's, or the app_user one). */
export function checkConnectionString(value) {
  return /^postgres(ql)?:\/\/\S+$/i.test(value.trim())
    ? null
    : "That isn't a postgresql:// connection string (if it was a password, it was not shown or saved).";
}
