import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './styles/index.css';

import { App } from './App';
import { Providers } from './app/providers';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

createRoot(root).render(
  <StrictMode>
    <Providers>
      <App />
    </Providers>
  </StrictMode>,
);
