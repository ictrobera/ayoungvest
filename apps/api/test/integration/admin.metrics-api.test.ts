import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { addDays, dayRange } from '../../src/shared/domain/reporting-time.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.13-S02b (ADM-02, TRS-06; D-559 A-4, A-8; D-570): GET /admin/metrics and its CSV. Admins only;
// weeks start Monday and add up (WAU takes the week's last day); today is live and partial;
// breakdown cells under 5 read "<5"; the CSV download is audited.
const { app, container, clock } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
const TZ = 'Africa/Addis_Ababa';

// Wednesday 9 December 2026, 12:00 in Addis Ababa.
const NOW = new Date('2026-12-09T09:00:00Z');
const STORED = dayRange('2026-11-30', '2026-12-08'); // Mon 30 Nov … Tue 8 Dec

async function seedStored() {
  const rows = STORED.flatMap((day, i) => [
    { day, metric: 'signups', dimension: 'none', dimensionValue: 'all', value: 1 },
    { day, metric: 'signups', dimension: 'sector', dimensionValue: 'agritech', value: 1 },
    { day, metric: 'wau', dimension: 'none', dimensionValue: 'all', value: 10 + i },
  ]);
  rows.push({
    day: '2026-12-01',
    metric: 'signups',
    dimension: 'sector',
    dimensionValue: 'fintech',
    value: 1,
  });
  await prisma.metricDaily.createMany({ data: rows.map((r) => ({ ...r, reportingTz: TZ })) });
}

beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(NOW);
});
afterAll(() => container.lifecycle.shutdown());

async function asAdmin() {
  const admin = await createVerifiedUser(container, { roles: ['member', 'admin'] });
  return (await signInAs(app, container, admin)).agent;
}

describe('[ADM-02] GET /admin/metrics', () => {
  it('members and moderators get 403; admins get the series', async () => {
    for (const roles of [['member'], ['member', 'moderator']] as const) {
      const user = await createVerifiedUser(container, { roles: [...roles] });
      const { agent } = await signInAs(app, container, user);
      await agent.get('/api/v1/admin/metrics?from=2026-12-01&to=2026-12-02').expect(403);
      await agent.get('/api/v1/admin/metrics/export.csv?from=2026-12-01&to=2026-12-02').expect(403);
    }
    const agent = await asAdmin();
    await agent.get('/api/v1/admin/metrics?from=2026-12-01&to=2026-12-02').expect(200);
  });

  it('weeks start Monday and add up, WAU takes the last day, today is live and partial', async () => {
    await seedStored();
    const agent = await asAdmin();
    // Everyone here signed up today (the test clock's day), so they count live and partial.
    await prisma.user.updateMany({ data: { createdAt: NOW } });
    const users = await prisma.user.count();
    const res = await agent
      .get('/api/v1/admin/metrics?from=2026-11-30&to=2026-12-31&granularity=week&breakdown=sector')
      .expect(200);
    const body = res.body.data;
    expect(body).toMatchObject({
      to: '2026-12-09', // not past today
      granularity: 'week',
      reportingTz: TZ,
      utcOffset: 'UTC+3',
    });
    const signups = body.metrics.find((m: { key: string }) => m.key === 'signups');
    expect(signups.series).toEqual([
      { period: '2026-11-30', value: 7 },
      { period: '2026-12-07', value: 2 + users, partial: true },
    ]);
    expect(signups.total).toBe(9 + users);
    const sectors = Object.fromEntries(
      signups.breakdown.map((b: { value: string; total: unknown }) => [b.value, b.total]),
    );
    expect(sectors.agritech).toBe(9); // 7 + 2: not suppressed
    expect(sectors.fintech).toBe('<5'); // a small cell (A-4)
    const wau = body.metrics.find((m: { key: string }) => m.key === 'wau');
    expect(wau.series[0]).toEqual({ period: '2026-11-30', value: 16 }); // Sunday 6 Dec's value
    expect(wau.breakdown).toBeUndefined(); // no sector breakdown for WAU
    const activated = body.metrics.find((m: { key: string }) => m.key === 'activated_users');
    expect(activated.series.every((p: { provisional?: boolean }) => p.provisional)).toBe(true);
  });

  it('long day ranges switch to weeks; more than 400 days is refused', async () => {
    const agent = await asAdmin();
    const long = await agent
      .get(`/api/v1/admin/metrics?from=${addDays('2026-12-09', -130)}&to=2026-12-09`)
      .expect(200);
    expect(long.body.data.granularity).toBe('week');
    const res = await agent
      .get(`/api/v1/admin/metrics?from=${addDays('2026-12-09', -400)}&to=2026-12-09`)
      .expect(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    await agent.get('/api/v1/admin/metrics?from=2026-12-09&to=2026-12-01').expect(422);
  });
});

describe('[ADM-02] GET /admin/metrics/export.csv', () => {
  it('returns the same aggregates with "<5", and the download is audited', async () => {
    await seedStored();
    const agent = await asAdmin();
    const query = 'from=2026-11-30&to=2026-12-06&granularity=week&breakdown=sector';
    const res = await agent.get(`/api/v1/admin/metrics/export.csv?${query}`).expect(200);
    expect(res.headers['content-type']).toMatch(/^text\/csv/);
    expect(res.headers['content-disposition']).toContain(
      'ayoungvest-metrics-2026-11-30-to-2026-12-06.csv',
    );
    const lines = res.text.trim().split('\n');
    expect(lines[0]).toMatch(/^# All dates in Africa\/Addis_Ababa \(UTC\+3\)/);
    expect(lines[1]).toBe('period,metric,breakdown,value,partial,provisional');
    expect(lines).toContain('2026-11-30,signups,all,7,false,false');
    expect(lines).toContain('2026-11-30,signups,sector:agritech,7,false,false');
    expect(lines).toContain('2026-11-30,signups,sector:fintech,<5,false,false');
    const audit = await prisma.auditEvent.findMany({ where: { action: 'metrics.csv.exported' } });
    expect(audit).toHaveLength(1);
    expect(audit[0]!.metadata).toMatchObject({
      from: '2026-11-30',
      to: '2026-12-06',
      granularity: 'week',
      breakdown: 'sector',
    });
  });
});
