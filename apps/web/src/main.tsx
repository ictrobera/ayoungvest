import './app/zod-config';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';

import './styles/index.css';

import { Providers } from './app/providers';
import { createAppRouter } from './app/router';
import { initI18n } from './shared/i18n';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

void initI18n();
const router = createAppRouter();

createRoot(root).render(
  <StrictMode>
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  </StrictMode>,
);
