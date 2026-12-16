import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useSession } from '../auth/SessionProvider';
import { UserDetailPage } from './UserDetailPage';
import { UsersPage } from './UsersPage';
import * as api from './api';

vi.mock('../auth/SessionProvider');
vi.mock('./api');

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  vi.mocked(useSession, { partial: true }).mockReturnValue({
    getAccessToken: vi.fn().mockResolvedValue('tok-1'),
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('loads users from API and navigates to user detail', async () => {
  vi.mocked(api.listUsers).mockResolvedValue({
    total: 1,
    items: [
      {
        id: 'user-1',
        name: 'Nguyễn Minh',
        email: 'minh.nguyen@mail.com',
        phone: '0912 345 678',
        roles: ['CUSTOMER', 'OWNER'],
        isOwner: true,
        bookingCount: 0,
      },
    ],
  });

  vi.mocked(api.getUserDetail).mockResolvedValue({
    id: 'user-1',
    name: 'Nguyễn Minh',
    email: 'minh.nguyen@mail.com',
    phone: '0912 345 678',
    roles: ['CUSTOMER', 'OWNER'],
    joinedAt: '2026-03-18T00:00:00Z',
    accountStatus: 'Đang hoạt động',
    ownerApplicationStatus: 'APPROVED',
    stats: { bookings: 0, hours: 0, cancellations: 0 },
    recentBookings: [],
  });

  renderWithQuery(
    <MemoryRouter initialEntries={['/admin/users']}>
      <Routes>
        <Route path="/admin/users" element={<UsersPage />} />
        <Route path="/admin/users/:id" element={<UserDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );

  await waitFor(() => expect(screen.getByText('Nguyễn Minh')).toBeTruthy());
  expect(screen.getByText('1 tài khoản')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: /Nguyễn Minh/ }));
  await waitFor(() => expect(screen.getByText('Đang hoạt động')).toBeTruthy());
  expect(screen.getByText('Đã duyệt')).toBeTruthy();
});
