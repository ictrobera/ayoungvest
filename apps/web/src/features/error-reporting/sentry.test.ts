import { createTransport, getClient } from '@sentry/browser';
import type { BrowserOptions } from '@sentry/browser';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { MAX_EVENTS, startSentry } from './sentry';

import { keys } from '@/shared/api/keys';
import { queryClient } from '@/shared/api/query-client';
import { sessionFor } from '@/test/session';

// PP1.14-S09 (D-602): the real Sentry SDK with a transport that keeps what would have been sent.

type SentEvent = Record<string, unknown> & {
  request?: Record<string, unknown>;
  user?: Record<string, unknown>;
  tags?: Record<string, unknown>;
  exception?: { values: { value: string; mechanism: Record<string, unknown> }[] };
  sdk?: { settings?: Record<string, unknown> };
};

function keepingTransport() {
  const events: SentEvent[] = [];
  const transport: NonNullable<BrowserOptions['transport']> = (options) =>
    createTransport(options, async (request) => {
      const body =
        typeof request.body === 'string' ? request.body : new TextDecoder().decode(request.body);
      const lines = body.split('\n');
      for (let i = 1; i + 1 < lines.length; i += 2) {
        const header = JSON.parse(lines[i]!) as { type: string };
        if (header.type === 'event') events.push(JSON.parse(lines[i + 1]!) as SentEvent);
      }
      return { statusCode: 200 };
    });
  return { events, transport };
}

const CONFIG = {
  dsn: 'https://key@o1.ingest.de.sentry.io/2',
  environment: 'preview',
  release: 'abc',
};
const UUID = '0b5e7a3c-1f2d-4c3b-9a8e-7d6c5b4a3f21';

/** An error thrown in one of our scripts (`allowUrls` keeps only those). */
const ourError = (message: string, file = `${window.location.origin}/assets/index-a1.js`) => {
  const error = new Error(message);
  error.stack = `Error: ${message}\n    at render (${file}:1:100)`;
  return error;
};

const flush = () => getClient()!.flush(2_000);

beforeAll(() => {
  queryClient.setQueryData(keys.session(), sessionFor('member'));
  window.history.pushState({}, '', `/projects/${UUID}/edit?token=SECRET#part`);
});
afterEach(async () => {
  await getClient()?.close();
});
afterAll(() => {
  queryClient.clear();
  window.history.pushState({}, '', '/');
});

describe('startSentry', () => {
  it('sends a scrubbed event: clean page, member ID only, no headers or cookies', async () => {
    const { events, transport } = keepingTransport();
    const capture = startSentry(CONFIG, transport);
    capture(ourError('boom for ada@example.com, see https://x.test/r?token=SECRET'), {
      mechanism: 'route',
      handled: true,
      requestId: 'req-9',
    });
    await flush();

    expect(events).toHaveLength(1);
    const [event] = events;
    expect(event!.request).toEqual({ url: `${window.location.origin}/projects/:id/edit` });
    expect(event!.user).toEqual({ id: 'test-member' });
    expect(event!.tags).toEqual({ request_id: 'req-9' });
    expect(event!.environment).toBe('preview');
    expect(event!.release).toBe('abc');
    expect(event!.sdk?.settings).toEqual({ infer_ip: 'never' });
    const [exception] = event!.exception!.values;
    expect(exception!.value).toBe('boom for [email], see https://x.test/r');
    expect(exception!.mechanism).toMatchObject({ type: 'route', handled: true });
    expect(JSON.stringify(event)).not.toMatch(/SECRET|ada@example|member@example/);
  });

  it('drops errors from other scripts, such as browser extensions', async () => {
    const { events, transport } = keepingTransport();
    const capture = startSentry(CONFIG, transport);
    capture(ourError('from an extension', 'chrome-extension://abcdef/content.js'), {
      mechanism: 'onerror',
      handled: false,
    });
    await flush();
    expect(events).toEqual([]);
  });

  it(`sends at most ${MAX_EVENTS} events per page load`, async () => {
    const { events, transport } = keepingTransport();
    const capture = startSentry(CONFIG, transport);
    for (let i = 0; i < MAX_EVENTS + 2; i += 1) {
      capture(ourError(`error ${i}`), { mechanism: 'route', handled: true });
    }
    await flush();
    expect(events).toHaveLength(MAX_EVENTS);
  });
});
