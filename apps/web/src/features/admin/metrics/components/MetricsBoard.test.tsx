import type { AdminMetricsResponse } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { renderApp, setupAppTest } from '../../../../test/render-app';
import type { MetricsView } from '../range';

import { MetricsBoard } from './MetricsBoard';

// "Show as table" survives the chart's remount when a new granularity's data arrives (found by a
// flaky browser test in PP1.14-H2: the click landed while the weekly data was loading).

beforeAll(setupAppTest);
afterEach(cleanup);

const response = (granularity: 'day' | 'week'): AdminMetricsResponse => ({
  from: '2026-11-01',
  to: '2026-11-30',
  granularity,
  breakdown: 'none',
  reportingTz: 'UTC',
  utcOffset: '+00:00',
  metrics: [{ key: 'signups', total: 3, series: [{ period: '2026-11-02', value: 3 }] }],
});
const view: MetricsView = {
  range: '30d',
  from: '2026-11-01',
  to: '2026-11-30',
  granularity: 'week',
  metric: 'signups',
  breakdown: 'none',
};

const ARRIVE = 'weekly data arrives';

function Harness() {
  const [data, setData] = useState(() => response('day'));
  return (
    <>
      <button type="button" onClick={() => setData(response('week'))} aria-label={ARRIVE} />
      <MetricsBoard data={data} view={view} faded={false} onChange={() => {}} />
    </>
  );
}

describe('MetricsBoard', () => {
  it('keeps the table view when the chart remounts with new data', () => {
    renderApp(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Show as table' }));
    fireEvent.click(screen.getByRole('button', { name: ARRIVE }));
    expect(screen.getByRole('columnheader', { name: 'Week of' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show as chart' })).toBeTruthy();
  });
});
