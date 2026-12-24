import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { renderApp, setupAppTest } from '../../../test/render-app';

import { FilterSheet } from './FilterSheet';

beforeAll(setupAppTest);
afterEach(cleanup);

// Test values (not interface text), kept out of the JSX.
const [FILTERS, ID, FIELD, DESCRIPTION] = ['Filters', 'filters-button', 'Field', 'For tests'];

/** The page under the sheet: a change inside replaces the Filters button, as a re-render can. */
function Page() {
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  return (
    <>
      <button key={version} id={ID} type="button" onClick={() => setOpen(true)}>
        {FILTERS}
      </button>
      <FilterSheet
        returnFocusTo={ID}
        open={open}
        onOpenChange={setOpen}
        description={DESCRIPTION}
        count={0}
        onClear={() => undefined}
      >
        <button type="button" onClick={() => setVersion((v) => v + 1)}>
          {FIELD}
        </button>
      </FilterSheet>
    </>
  );
}

describe('FilterSheet (R4-F3, ACC-A-01)', () => {
  it('returns focus to the Filters button on close, even after the button was replaced', async () => {
    renderApp(<Page />);
    const filters = screen.getByRole('button', { name: FILTERS });
    filters.focus();
    await act(async () => {
      fireEvent.click(filters);
    });
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: FIELD }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Show results' }));
    });
    // Radix moves the focus in a timer after the sheet has gone (FocusScope), so wait for it: on
    // a busy CI runner the timer can still be pending here (D-691).
    await waitFor(() => {
      const replaced = screen.getByRole('button', { name: FILTERS });
      expect(replaced).not.toBe(filters);
      expect(document.activeElement).toBe(replaced);
    });
  });
});
