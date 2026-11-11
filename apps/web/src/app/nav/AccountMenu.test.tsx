import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { setupAppTest, renderApp } from '../../test/render-app';

import AccountMenu from './AccountMenu';

beforeAll(setupAppTest);
afterEach(cleanup);

describe('AccountMenu (D-318)', () => {
  it('lists My projects before Settings and Sign out', async () => {
    renderApp(<AccountMenu icon={null} openOnMount={false} />);
    const trigger = screen.getByRole('button', { name: 'Account menu' });
    await act(async () => {
      fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
    });
    const items = await screen.findAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'My projects',
      'Invitations',
      'Settings',
      'Sign out',
    ]);
    expect(screen.getByRole('menuitem', { name: 'My projects' }).getAttribute('href')).toBe(
      '/projects/mine',
    );
  });
});
