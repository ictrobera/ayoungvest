import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { renderApp, setupAppTest } from '../../../../test/render-app';

import { BreakdownTable, sortRows } from './BreakdownTable';

type Props = Parameters<typeof BreakdownTable>[0];
const draw = (props: Props) => renderApp(<BreakdownTable {...props} />);

// PP1.13-S04b (D-559 A-4, D-568, D-578 answer 6): range totals per value, largest first, "<5" for
// small cells and "Not set" last, with readable names.

beforeAll(setupAppTest);
afterEach(cleanup);

const cells = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map((r) => r.textContent);

describe('sortRows', () => {
  it('numbers largest first, then "<5", then "Not set"', () => {
    expect(
      sortRows([
        { value: 'not_set', total: 40 },
        { value: 'b', total: '<5' },
        { value: 'c', total: 7 },
        { value: 'd', total: 30 },
      ]).map((r) => r.value),
    ).toEqual(['d', 'c', 'b', 'not_set']);
  });
});

describe('BreakdownTable', () => {
  it('sectors by name, with the privacy and several-sectors notes', () => {
    draw({
      metric: 'signups',
      breakdown: 'sector',
      rows: [
        { value: 'fintech', total: '<5' },
        { value: 'agritech', total: 12 },
        { value: 'not_set', total: 6 },
      ],
    });
    expect(screen.getByRole('columnheader', { name: 'Sector' })).toBeTruthy();
    expect(cells()).toEqual(['Agriculture and food12', 'Finance<5', 'Not set6']);
    expect(screen.getByText('Numbers under 5 show as “<5” to protect privacy.')).toBeTruthy();
    expect(screen.getByText(/can add up to more than the total/)).toBeTruthy();
  });

  it('countries by name; no several-sectors note outside sectors', () => {
    draw({ metric: 'signups', breakdown: 'country', rows: [{ value: 'ET', total: 9 }] });
    expect(cells()).toEqual(['Ethiopia9']);
    expect(screen.queryByText(/can add up to more than the total/)).toBeNull();
  });

  it('types named per metric: moderation actions, deletion stages, request kinds', () => {
    draw({
      metric: 'moderation_actions',
      breakdown: 'type',
      rows: [{ value: 'hide_content', total: 5 }],
    });
    expect(cells()).toEqual(['Hidden5']);
    cleanup();
    draw({
      metric: 'account_deletions',
      breakdown: 'type',
      rows: [{ value: 'purged', total: 5 }],
    });
    expect(cells()).toEqual(['Account removed5']);
    cleanup();
    draw({
      metric: 'data_requests_created',
      breakdown: 'type',
      rows: [{ value: 'access', total: 5 }],
    });
    expect(cells()).toEqual(['A copy of my data5']);
  });

  it('activating actions by name', () => {
    draw({
      metric: 'activated_users',
      breakdown: 'action',
      rows: [{ value: 'team_joined', total: 8 }],
    });
    expect(cells()).toEqual(['Joined a project team8']);
  });
});
