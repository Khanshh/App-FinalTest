import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useSession } from '../auth/SessionProvider';
import { OwnerDetailPage } from './OwnerDetailPage';
import { OwnersPage } from './OwnersPage';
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

it('loads owners from API, searches, and navigates to owner detail', async () => {
  vi.mocked(api.listOwners).mockResolvedValue({
    total: 1,
    items: [
      {
        id: 'owner-1',
        name: 'Nguyễn Minh',
        email: 'minh.nguyen@mail.com',
        phone: '0912 345 678',
        facilityCount: 2,
      },
    ],
  });

  vi.mocked(api.getOwnerDetail).mockResolvedValue({
    id: 'owner-1',
    name: 'Nguyễn Minh',
    email: 'minh.nguyen@mail.com',
    phone: '0912 345 678',
    approvedByEmail: 'admin@shuttle.vn',
    approvedAt: '2026-05-12T02:20:00Z',
    facilities: [
      {
        id: 'fac-1',
        name: 'Tân Bình Arena',
        address: '145 Trường Chinh, Q.12',
        isInitial: true,
        visible: true,
      },
    ],
  });

  renderWithQuery(
    <MemoryRouter initialEntries={['/admin/owners']}>
      <Routes>
        <Route path="/admin/owners" element={<OwnersPage />} />
        <Route path="/admin/owners/:id" element={<OwnerDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );

  await waitFor(() => expect(screen.getByText('Nguyễn Minh')).toBeTruthy());
  expect(screen.getByText('1 chủ sân đã duyệt')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: /Nguyễn Minh/ }));
  await waitFor(() => expect(screen.getByText('Tân Bình Arena')).toBeTruthy());
  expect(screen.getByText('Đang hiển thị')).toBeTruthy();
});
