import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useSession } from '../auth/SessionProvider';
import { DashboardPage } from './DashboardPage';
import * as api from './api';

vi.mock('../auth/SessionProvider');
vi.mock('./api');
vi.mock('./AdminAvatar', () => ({ AdminAvatar: () => <div>Ảnh đại diện</div> }));

beforeEach(() => {
  vi.mocked(useSession, { partial: true }).mockReturnValue({
    admin: { userId: 'u-1', email: 'admin@shuttle.vn', roles: ['ADMIN'] },
    signOut: vi.fn(),
    getAccessToken: vi.fn().mockResolvedValue('tok-1'),
  });
  vi.mocked(api.getAdminSummary).mockResolvedValue({
    pendingApplicationsCount: 3,
    approvedApplicationsCount: 12,
    ownersCount: 6,
    usersCount: 18,
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('renders admin account overview with summary from API', async () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  expect(screen.getByRole('heading', { level: 1, name: 'Tài khoản' })).toBeTruthy();
  expect(screen.getByText('admin@shuttle.vn')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('12')).toBeTruthy());
  expect(screen.getByText('18')).toBeTruthy();
  expect(screen.getByText('3')).toBeTruthy();
});
