import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { App } from './App';

describe('App', () => {
  it('renders the placeholder title and the shared-import marker', () => {
    const html = renderToString(<App />);

    expect(html).toContain('AyoungVest');
    expect(html).toContain('shared package loaded (limits keys: 0)');
  });
});
