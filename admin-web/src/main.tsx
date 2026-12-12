import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { AppProviders } from './providers/AppProviders';
import './theme/styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders>
      <main><h1>Quản trị SHUTTLE</h1></main>
    </AppProviders>
  </StrictMode>,
);
