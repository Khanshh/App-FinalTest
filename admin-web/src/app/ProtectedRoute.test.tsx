import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';

import { useSession } from '../features/auth/SessionProvider';
import { ProtectedRoute } from './ProtectedRoute';

vi.mock('../features/auth/SessionProvider');
afterEach(cleanup);

function openAdmin(status: ReturnType<typeof useSession>['status']) {
  vi.mocked(useSession, { partial: true }).mockReturnValue({ status });
  render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route path="/login" element={<h1>Đăng nhập</h1>} />
        <Route path="/admin" element={<ProtectedRoute />}>
          <Route index element={<h1>Tài khoản quản trị</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

it.each(['signedOut', 'error'] as const)('redirects %s away from the admin outlet', status => {
  openAdmin(status);
  expect(screen.getByRole('heading').textContent).toBe('Đăng nhập');
  expect(screen.queryByText('Tài khoản quản trị')).toBeNull();
});

it.each(['signingIn', 'verifying'] as const)('withholds the outlet while %s', status => {
  openAdmin(status);
  expect(screen.getByRole('status').textContent).toContain('Đang xác minh');
  expect(screen.queryByRole('heading')).toBeNull();
});

it('renders the nested admin route for a verified session', () => {
  openAdmin('authenticated');
  expect(screen.getByRole('heading').textContent).toBe('Tài khoản quản trị');
});
