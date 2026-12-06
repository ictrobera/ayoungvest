import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';

import { useSearchState } from './useSearchState';

// S11 (D-614): two updates before a re-render both reach the URL.

afterEach(cleanup);

const NAMES = ['sector', 'openToCofound', 'page'] as const;

function setup(initial = '/?tab=find&page=3') {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[initial]}>{children}</MemoryRouter>
  );
  return renderHook(
    () => {
      const [values, update] = useSearchState(NAMES);
      return { values, update, search: useLocation().search };
    },
    { wrapper },
  );
}

describe('useSearchState', () => {
  it('keeps both of two updates made in one tick', () => {
    const { result } = setup();
    act(() => {
      result.current.update({ sector: 'agri' });
      result.current.update({ openToCofound: 'true' });
    });
    const params = new URLSearchParams(result.current.search);
    expect(params.get('sector')).toBe('agri');
    expect(params.get('openToCofound')).toBe('true');
    expect(params.get('tab')).toBe('find');
    expect(params.has('page')).toBe(false);
  });

  it('builds on the URL again after a render', () => {
    const { result } = setup();
    act(() => result.current.update({ sector: 'agri' }));
    act(() => result.current.update({ sector: '' }));
    act(() => result.current.update({ page: '2' }));
    expect(result.current.search).toBe('?tab=find&page=2');
    expect(result.current.values).toEqual({ sector: '', openToCofound: '', page: '2' });
  });
});
