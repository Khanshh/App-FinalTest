import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';

import { UserDetailPage } from './UserDetailPage';
import { UsersPage } from './UsersPage';

afterEach(cleanup);

it('renders users list, filters by email, and navigates to user detail', () => {
  render(
    <MemoryRouter initialEntries={['/admin/users']}>
      <Routes>
        <Route path="/admin/users" element={<UsersPage />} />
        <Route path="/admin/users/:id" element={<UserDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );

  expect(screen.getByRole('heading', { level: 1, name: 'Người dùng' })).toBeTruthy();
  expect(screen.getByText('18 tài khoản')).toBeTruthy();
  expect(screen.getByText('Nguyễn Minh')).toBeTruthy();
  expect(screen.getByText('Trần Hà')).toBeTruthy();
  expect(screen.getByText('Lê Dũng')).toBeTruthy();
  expect(screen.getByText('Phạm Anh')).toBeTruthy();

  fireEvent.change(screen.getByLabelText('Tìm theo tên, email, SĐT'), {
    target: { value: 'dung.le@mail.com' },
  });

  expect(screen.getByText('Lê Dũng')).toBeTruthy();
  expect(screen.queryByText('Nguyễn Minh')).toBeNull();

  fireEvent.change(screen.getByLabelText('Tìm theo tên, email, SĐT'), {
    target: { value: '' },
  });

  fireEvent.click(screen.getByRole('button', { name: /Nguyễn Minh/ }));

  expect(screen.getByRole('heading', { level: 1, name: 'Nguyễn Minh' })).toBeTruthy();
  expect(screen.getByText('Khách hàng · Tham gia 18/03/2025')).toBeTruthy();
  expect(screen.getByText('52g')).toBeTruthy();
  expect(screen.getByText('Đang hoạt động')).toBeTruthy();
  expect(screen.getByText('Đã xác nhận')).toBeTruthy();
  expect(screen.getByText('Hoàn thành')).toBeTruthy();
  expect(screen.getByText('Đã hủy')).toBeTruthy();
});
