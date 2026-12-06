import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { searchIndexer } from '../../src/modules/search/index.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.9-S04 (NET-09; your decision D-g): the order without a keyword, the "Connected" label and
// the daily shuffle among equal scores.
const clock = new FakeClock(new Date('2026-11-16T09:00:00Z'));
const { app, container } = buildTestApp({ clock, jobScope: `test-${randomUUID()}` });
const { prisma } = container;
const indexer = searchIndexer(container);
type Client = Awaited<ReturnType<typeof signInAs>>;
let me: Client;
const day = new Date('2026-11-15T12:00:00Z');

async function person(name: string, sectors: string[] = []) {
  const user = await createVerifiedUser(container, { displayName: name });
  await prisma.user.update({ where: { id: user.id }, data: { lastActiveAt: day } });
  await prisma.profile.update({
    where: { userId: user.id },
    data: { tags: { create: sectors.map((code) => ({ kind: 'sector' as const, code })) } },
  });
  await indexer.index('profile', user.id);
  return user.id;
}
const connect = (a: string, b: string) =>
  prisma.connection.create({
    data: {
      id: randomUUID(),
      requesterId: a,
      addresseeId: b,
      pairKey: [a, b].sort().join(':'),
      status: 'accepted',
      createdAt: new Date(),
    },
  });
const results = async (query: string) =>
  (await me.agent.get(`/api/v1/search/people?${query}`).expect(200)).body.data.data as {
    displayName: string;
    connected: boolean;
  }[];
const names = async (query: string) => (await results(query)).map((p) => p.displayName);

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  clock.set(new Date('2026-11-16T09:00:00Z'));
  const user = await createVerifiedUser(container, { displayName: 'Me Searcher' });
  await prisma.profile.update({
    where: { userId: user.id },
    data: { tags: { create: [{ kind: 'interest', code: 'healthtech' }] } },
  });
  me = await signInAs(app, container, user);
});
afterAll(() => container.lifecycle.shutdown());

describe('[NET-09] order without a keyword (D-g)', () => {
  it('more matched filter values first, then shared sectors, then mutual connections', async () => {
    await person('One match', ['agritech']);
    await person('Two matches', ['agritech', 'fintech']);
    expect(await names('sectors=agritech,fintech')).toEqual(['Two matches', 'One match']);

    await person('Shares health', ['edtech', 'healthtech']);
    await person('No health', ['edtech']);
    expect(await names('sectors=edtech')).toEqual(['Shares health', 'No health']);

    const friend = await person('My friend', ['cleantech_energy']);
    await connect(me.user.id, friend);
    const mutual = await person('Mutual', ['manufacturing']);
    await connect(friend, mutual);
    await person('Stranger', ['manufacturing']);
    expect(await names('sectors=manufacturing')).toEqual(['Mutual', 'Stranger']);
  });

  it('connections are labelled "Connected", never left out', async () => {
    const friend = await person('My friend', ['cleantech_energy']);
    await connect(friend, me.user.id);
    await person('Someone', ['cleantech_energy']);
    const list = await results('sectors=cleantech_energy');
    expect(list.map((p) => [p.displayName, p.connected]).sort()).toEqual([
      ['My friend', true],
      ['Someone', false],
    ]);
  });

  it('equal scores: the same order all day, a different shuffle the next day', async () => {
    for (let i = 0; i < 12; i++) await person(`Equal ${i}`, ['tourism_hospitality']);
    const today = await names('sectors=tourism_hospitality');
    expect(await names('sectors=tourism_hospitality')).toEqual(today);
    clock.set(new Date('2026-11-17T09:00:00Z'));
    const tomorrow = await names('sectors=tourism_hospitality');
    expect(tomorrow.slice().sort()).toEqual(today.slice().sort());
    expect(tomorrow).not.toEqual(today);
  });
});
