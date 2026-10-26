import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { renderApp, setupAppTest } from '../../test/render-app';

import { SkipLink } from './SkipLink';

beforeAll(setupAppTest);
afterEach(cleanup);

describe('SkipLink (PM0.3-S05, ACC-A-01)', () => {
  it('moves focus to main without changing the URL', async () => {
    renderApp(
      <>
        <SkipLink />
        <main id="main" tabIndex={-1} />
      </>,
    );
    const skip = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skip.getAttribute('href')).toBe('#main');
    await act(async () => {
      fireEvent.click(skip);
    });
    expect(document.activeElement).toBe(screen.getByRole('main'));
    expect(window.location.hash).toBe('');
  });
});
