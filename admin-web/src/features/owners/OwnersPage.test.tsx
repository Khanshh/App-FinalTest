import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';

import { OwnerDetailPage } from './OwnerDetailPage';
import { OwnersPage } from './OwnersPage';

afterEach(cleanup);

it('renders approved owners, filters by phone, and navigates to owner detail', () => {
  render(
    <MemoryRouter initialEntries={['/admin/owners']}>
      <Routes>
        <Route path="/admin/owners" element={<OwnersPage />} />
        <Route path="/admin/owners/:id" element={<OwnerDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );

  expect(screen.getByRole('heading', { level: 1, name: 'Chủ sân' })).toBeTruthy();
  expect(screen.getByText('4 chủ sân đã duyệt')).toBeTruthy();
  expect(screen.getByText('Nguyễn Minh')).toBeTruthy();
  expect(screen.getByText('Trần Hà')).toBeTruthy();
  expect(screen.getByText('Lê Dũng')).toBeTruthy();
  expect(screen.getByText('Phạm Anh')).toBeTruthy();

  fireEvent.change(screen.getByLabelText('Tìm chủ sân, số điện thoại'), {
    target: { value: '0938' },
  });

  expect(screen.getByText('Trần Hà')).toBeTruthy();
  expect(screen.queryByText('Nguyễn Minh')).toBeNull();

  fireEvent.change(screen.getByLabelText('Tìm chủ sân, số điện thoại'), {
    target: { value: '' },
  });

  fireEvent.click(screen.getByRole('button', { name: /Nguyễn Minh/ }));

  expect(screen.getByRole('heading', { level: 1, name: 'Nguyễn Minh' })).toBeTruthy();
  expect(screen.getByText('Chủ sân từ 12/05/2025 · 2 cơ sở')).toBeTruthy();
  expect(screen.getByText('Tân Bình Arena')).toBeTruthy();
  expect(screen.getByText('Tân Bình Arena 2')).toBeTruthy();
  expect(screen.getByText('Đang hiển thị')).toBeTruthy();
  expect(screen.getByText('Chưa đủ điều kiện')).toBeTruthy();
});
