import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';

import { useSession } from '../auth/SessionProvider';
import { DashboardPage } from './DashboardPage';

vi.mock('../auth/SessionProvider');
afterEach(cleanup);

it('renders admin account overview with stats and quick links', () => {
  vi.mocked(useSession, { partial: true }).mockReturnValue({
    admin: { userId: 'u-1', email: 'admin@shuttle.vn', roles: ['ADMIN'] },
    signOut: vi.fn(),
  });

  render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  );

  expect(screen.getByRole('heading', { level: 1, name: 'Tài khoản' })).toBeTruthy();
  expect(screen.getByText('Quản trị viên 01')).toBeTruthy();
  expect(screen.getByText('admin@shuttle.vn')).toBeTruthy();
  expect(screen.getByText('hồ sơ đã duyệt')).toBeTruthy();
  expect(screen.getByText('Hồ sơ chờ duyệt')).toBeTruthy();
  expect(screen.getByText('Chủ sân & cơ sở')).toBeTruthy();
  expect(screen.getByText('Thông báo')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Đăng xuất' })).toBeTruthy();
});
