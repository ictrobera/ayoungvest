import { lazy, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './styles/index.css';

import { App } from './App';
import { Providers } from './app/providers';
import { initI18n } from './shared/i18n';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

void initI18n();

// TEMPORARY until S06 (PM0.3-S05): the layout test page, only in dev/test builds. MODE is replaced
// at build time, so a production build contains neither the check nor the page.
const LayoutHarness =
  import.meta.env.MODE !== 'production' && window.location.pathname === '/__layouts'
    ? lazy(() => import('./app/dev/LayoutHarness'))
    : null;

createRoot(root).render(
  <StrictMode>
    <Providers>{LayoutHarness ? <LayoutHarness /> : <App />}</Providers>
  </StrictMode>,
);
