// Mailpit's API for full-stack browser tests (PP1.1-S10): the worker sends real emails to Mailpit
// (local Docker or the CI service); tests read them here. Test code only.

const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';

type Summary = { ID: string; Created: string; To: { Address: string }[]; Subject: string };

/**
 * The newest email to `address`, waiting up to `timeoutMs` for one newer than `since` (and, if given,
 * with exactly `subject`: two emails to one address can arrive seconds apart, PR #63).
 */
export async function latestEmailTo(
  address: string,
  options: { since?: Date; subject?: string; timeoutMs?: number } = {},
): Promise<{ subject: string; text: string }> {
  const deadline = Date.now() + (options.timeoutMs ?? 15_000);
  const since = options.since?.getTime() ?? 0;
  while (Date.now() < deadline) {
    const res = await fetch(
      `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`,
    );
    const { messages } = (await res.json()) as { messages: Summary[] };
    const fresh = messages.find(
      (m) =>
        new Date(m.Created).getTime() >= since &&
        (options.subject === undefined || m.Subject === options.subject),
    );
    if (fresh) {
      const full = (await (await fetch(`${MAILPIT}/api/v1/message/${fresh.ID}`)).json()) as {
        Subject: string;
        Text: string;
      };
      return { subject: full.Subject, text: full.Text };
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`no email to ${address} within the timeout`);
}

/** The first link in `email` whose path starts with `path`, e.g. "/verify-email". */
export function extractLink(email: { text: string }, path: string): string {
  const match = new RegExp(`https?://[^\\s]+${path.replace(/[/?]/g, '\\$&')}[^\\s]*`).exec(
    email.text,
  );
  if (!match) throw new Error(`no ${path} link in the email`);
  return match[0];
}
