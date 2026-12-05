/* global __ENV, __VU */ // k6 runtime globals
// The local load test (PP1.14-S08, D-601; plan T3), run by load/run.mjs with the grafana/k6 image.
// 100 virtual members ramp up, each signs in once as a seeded load account and then repeats a
// member's round with 1–3 s of think time: the session, the feed, a people or project search, a
// profile and a project from the results, the Hub and a listing; the admin account also opens the
// metrics. A last short scenario checks that sign-in still answers 429 (the run raises every limit
// but sign-in's per-email one). Thresholds (plan T3): p95 < 500 ms for the API, < 2 s for search.
// They are reported, not gating (D-601 Q-1).
import { check, sleep } from 'k6';
import http from 'k6/http';

import { loadName } from '../names.mjs';

const API = __ENV.API || 'http://localhost:3000/api/v1';
const PASSWORD = __ENV.LOAD_PASSWORD || 'load test password, local only';
const ACCOUNTS = 200;
const VUS = Number(__ENV.VUS || 100);
const COOKIE = 'av_sid';
const NAMES = [
  'POST /auth/sign-in',
  'GET /auth/session',
  'GET /feed',
  'GET /search/people',
  'GET /profiles/:id',
  'GET /search/projects',
  'GET /projects/:id',
  'GET /opportunities',
  'GET /opportunities/:id',
  'GET /admin/metrics',
];

export const options = {
  scenarios: {
    members: {
      executor: 'ramping-vus',
      exec: 'member',
      startVUs: 0,
      stages: [
        { duration: '1m', target: VUS },
        { duration: '4m', target: VUS },
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '30s',
    },
    signInLimit: {
      executor: 'per-vu-iterations',
      exec: 'signInLimit',
      vus: 1,
      iterations: 1,
      startTime: '6m',
    },
  },
  thresholds: {
    // Per request, only so k6 reports each one's p95 (k6 keeps tagged numbers only for thresholds).
    ...Object.fromEntries(
      NAMES.map((name) => [`http_req_duration{name:${name}}`, ['p(95)<60000']]),
    ),
    'http_req_duration{kind:api}': ['p(95)<500'],
    'http_req_duration{kind:search}': ['p(95)<2000'],
    'checks{scenario:members}': ['rate>0.99'],
  },
  summaryTrendStats: ['avg', 'p(50)', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

const account = (n) => `load-${String(n).padStart(4, '0')}@example.com`;
/** The answer's `data` (every API answer is `{ data: … }`). */
const json = (res) => {
  try {
    return res.json().data ?? null;
  } catch {
    return null;
  }
};
const think = () => sleep(1 + Math.random() * 2);

let session = null; // per virtual user: { cookie, admin }

function signIn(email) {
  const res = http.post(`${API}/auth/sign-in`, JSON.stringify({ email, password: PASSWORD }), {
    headers: { 'Content-Type': 'application/json' },
    tags: { name: 'POST /auth/sign-in', kind: 'api' },
  });
  check(res, { 'sign-in 200': (r) => r.status === 200 });
  const cookie = res.cookies[COOKIE] && res.cookies[COOKIE][0];
  return cookie ? `${COOKIE}=${cookie.value}` : null;
}

function get(path, name, kind, cookie) {
  const res = http.get(`${API}${path}`, { headers: { Cookie: cookie }, tags: { name, kind } });
  check(res, { [`${name} 200`]: (r) => r.status === 200 });
  return json(res);
}

export function member() {
  if (!session) {
    const n = ((__VU - 1) % ACCOUNTS) + 1;
    session = { cookie: signIn(account(n)), admin: n === 1 };
    if (!session.cookie) return;
  }
  const c = session.cookie;
  get('/auth/session', 'GET /auth/session', 'api', c);
  get('/feed', 'GET /feed', 'api', c);
  think();

  const n = 1 + Math.floor(Math.random() * 9999);
  const people = get(
    `/search/people?q=${encodeURIComponent(loadName(n))}`,
    'GET /search/people',
    'search',
    c,
  );
  const person = people && people.data && people.data[0];
  if (person) get(`/profiles/${person.id || person.userId}`, 'GET /profiles/:id', 'api', c);
  think();

  const found = get(
    `/search/projects?q=${encodeURIComponent('Load project')}`,
    'GET /search/projects',
    'search',
    c,
  );
  const project = found && found.data && found.data[Math.floor(Math.random() * found.data.length)];
  if (project) get(`/projects/${project.id}`, 'GET /projects/:id', 'api', c);
  think();

  const hub = get('/opportunities?tz=Africa%2FAddis_Ababa', 'GET /opportunities', 'search', c);
  const listing = hub && hub.data && hub.data[Math.floor(Math.random() * hub.data.length)];
  if (listing)
    get(`/opportunities/${listing.id}?tz=Africa%2FAddis_Ababa`, 'GET /opportunities/:id', 'api', c);
  if (session.admin) {
    const to = new Date().toISOString().slice(0, 10);
    const from = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
    get(`/admin/metrics?from=${from}&to=${to}`, 'GET /admin/metrics', 'api', c);
  }
  think();
}

/**
 * Sign-in stays protected during the run: after 5 wrong passwords the account is locked (ACC-04,
 * 429 SIGN_IN_LOCKED), and the per-email rate limit, kept at 10 in 15 minutes, answers the 11th
 * with 429 RATE_LIMITED.
 */
export function signInLimit() {
  // One of the accounts no virtual user signs in with (101–200), so reruns within the 15-minute
  // lockout don't meet a locked account.
  const email = account(101 + Math.floor(Math.random() * 100));
  const answers = [];
  for (let i = 0; i < 11; i += 1) {
    const res = http.post(
      `${API}/auth/sign-in`,
      JSON.stringify({ email, password: 'wrong password' }),
      {
        headers: { 'Content-Type': 'application/json' },
        tags: { name: 'POST /auth/sign-in (limit)', kind: 'limit' },
      },
    );
    let code = '';
    try {
      code = res.json().error.code;
    } catch {
      // no error body
    }
    answers.push({ status: res.status, code });
  }
  check(answers, {
    'sign-in: 5 wrong passwords, then locked, then rate limited': (a) =>
      a.slice(0, 5).every((x) => x.status === 401) &&
      a.slice(5).every((x) => x.status === 429) &&
      a[10].code === 'RATE_LIMITED',
  });
}

export function handleSummary(data) {
  return {
    'load/results/summary.json': JSON.stringify(data, null, 2),
    stdout: textSummary(data),
  };
}

function textSummary(data) {
  const lines = ['', 'Load test (PP1.14-S08): p95 per request, milliseconds', ''];
  const metrics = data.metrics;
  for (const [key, metric] of Object.entries(metrics)) {
    const match = key.match(/^http_req_duration\{name:(.+)\}$/);
    if (!match || !metric.values) continue;
    lines.push(
      `  ${match[1].padEnd(30)} p95 ${metric.values['p(95)'].toFixed(0).padStart(6)}  max ${metric.values.max.toFixed(0)}`,
    );
  }
  for (const [key, metric] of Object.entries(metrics)) {
    if (!metric.thresholds || key.includes('{name:')) continue;
    for (const [rule, result] of Object.entries(metric.thresholds)) {
      lines.push(`  threshold ${key} ${rule}: ${result.ok ? 'met' : 'MISSED'}`);
    }
  }
  const failed = metrics.http_req_failed && metrics.http_req_failed.values.rate;
  lines.push(
    '',
    `  requests: ${metrics.http_reqs.values.count}, failed: ${((failed || 0) * 100).toFixed(2)}%`,
    '',
  );
  return lines.join('\n');
}
