import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { LoginPage } from './features/auth/LoginPage';
import { AppProviders } from './providers/AppProviders';
import './theme/styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders>
      <LoginPage />
    </AppProviders>
  </StrictMode>,
);
