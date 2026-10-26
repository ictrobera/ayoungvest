import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { beforeAll, describe, expect, it } from 'vitest';

import { setupAppTest } from '../../test/render-app';

import { useFormat } from './useFormat';

// useFormat (PM0.3-S04): bound to the current language; Gregorian until P1.3 adds the chooser (D-204).

beforeAll(setupAppTest);

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    <I18nextProvider i18n={i18next}>{children}</I18nextProvider>
  </QueryClientProvider>
);

describe('useFormat', () => {
  it('formats in English and the Gregorian calendar by default', async () => {
    const { result } = renderHook(() => useFormat(), { wrapper });
    await waitFor(() => expect(result.current.calendar).toBe('gregorian'));
    expect(result.current.formatDate(new Date(2026, 8, 11, 12), 'long')).toBe('September 11, 2026');
    expect(result.current.formatNumber(1_234.5)).toBe('1,234.5');
  });
});
