import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { renderApp, setupAppTest } from '../../../../test/render-app';

import { LineChart, niceStep, type ChartPoint } from './LineChart';

// PP1.13-S04a (ADM-02; D-577): one metric over time, with a keyboard crosshair, a table view and
// the part that can still change dashed.

beforeAll(setupAppTest);
afterEach(cleanup);

const TITLE = 'Sign-ups';
const points: ChartPoint[] = [
  { period: '2026-11-30', value: 4 },
  { period: '2026-12-01', value: 12, provisional: true },
  { period: '2026-12-02', value: 7, partial: true },
];
const draw = (granularity: 'day' | 'week' = 'day', data = points) =>
  renderApp(<LineChart title={TITLE} points={data} granularity={granularity} />);

describe('LineChart', () => {
  it('names the chart, its range and highest value; dashes the changing part', () => {
    draw();
    const chart = screen.getByRole('img', { name: /^Sign-ups from .+ to .+\. Highest: 12\.$/ });
    expect(chart.querySelector('[data-testid="changing"]')).not.toBeNull();
    expect(screen.getByText('The dashed part of the line can still change.')).toBeTruthy();
    expect(screen.getByText(/^Provisional: members who signed up/)).toBeTruthy();
  });

  it('the arrow keys move the crosshair and read the value, date and note', () => {
    draw();
    const chart = screen.getByRole('img');
    fireEvent.keyDown(chart, { key: 'End' });
    expect(screen.getByText(/^7, .+, Today so far$/)).toBeTruthy();
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(screen.getByText(/^12, .+, Provisional$/)).toBeTruthy();
    fireEvent.keyDown(chart, { key: 'Home' });
    expect(screen.getByText(/^4, .+\d$/)).toBeTruthy(); // no note on a final value
  });

  it('shows every value as a table, weeks headed "Week of"', () => {
    draw('week');
    fireEvent.click(screen.getByRole('button', { name: 'Show as table' }));
    const table = screen.getByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Week of' })).toBeTruthy();
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((r) => within(r).getAllByRole('cell')[1]!.textContent)).toEqual([
      '4',
      '12',
      '7',
    ]);
    expect(within(rows[2]!).getByText('Today so far')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show as chart' }));
    expect(screen.getByRole('img')).toBeTruthy();
  });

  it('no dashed part or note when every value is final', () => {
    draw('day', [{ period: '2026-11-30', value: 0 }]);
    expect(screen.getByRole('img').querySelector('[data-testid="changing"]')).toBeNull();
    expect(screen.queryByText('The dashed part of the line can still change.')).toBeNull();
  });
});

describe('niceStep', () => {
  it.each([
    [0, 1],
    [4, 1],
    [7, 2],
    [12, 5],
    [95, 50],
    [1_234, 500],
  ])('max %i → step %i', (max, step) => {
    expect(niceStep(max)).toBe(step);
  });
});
