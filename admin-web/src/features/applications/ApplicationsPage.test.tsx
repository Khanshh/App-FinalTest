import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';

import { ApplicationApprovedPage } from './ApplicationApprovedPage';
import { ApplicationDetailPage } from './ApplicationDetailPage';
import { ApplicationDocumentsPage } from './ApplicationDocumentsPage';
import { ApplicationRejectPage } from './ApplicationRejectPage';
import { ApplicationsPage } from './ApplicationsPage';

afterEach(cleanup);

it('renders pending and processed owner applications and navigates through detail and documents', () => {
  render(
    <MemoryRouter initialEntries={['/admin/applications']}>
      <Routes>
        <Route path="/admin/applications" element={<ApplicationsPage />} />
        <Route path="/admin/applications/:id" element={<ApplicationDetailPage />} />
        <Route path="/admin/applications/:id/documents" element={<ApplicationDocumentsPage />} />
        <Route path="/admin/applications/:id/reject" element={<ApplicationRejectPage />} />
        <Route path="/admin/applications/:id/approved" element={<ApplicationApprovedPage />} />
      </Routes>
    </MemoryRouter>,
  );

  expect(screen.getByRole('heading', { level: 1, name: 'Xét duyệt hồ sơ' })).toBeTruthy();
  expect(screen.getByText('3 hồ sơ đang chờ duyệt')).toBeTruthy();
  expect(screen.getByText('Phạm Anh')).toBeTruthy();
  expect(screen.getByText('Vũ Khánh')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: /Nguyễn Minh/ }));

  expect(screen.getByRole('heading', { level: 1, name: 'Nguyễn Minh' })).toBeTruthy();
  expect(screen.getByText('Hồ sơ #HS-0087 · Gửi 12/05 09:12')).toBeTruthy();
  expect(screen.getByText('0912 345 678')).toBeTruthy();
  expect(screen.getByText('minh.nguyen@mail.com')).toBeTruthy();
  expect(screen.getByText('Tân Bình Arena')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Xem 3 tệp đã gửi' }));

  expect(screen.getByRole('heading', { level: 1, name: 'Giấy tờ xác minh' })).toBeTruthy();
  expect(screen.getByText('Nguyễn Minh · Hồ sơ #HS-0087')).toBeTruthy();
  expect(screen.getByText('Chưa xem')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: /Giấy phép kinh doanh PDF/ }));
  expect(screen.queryByText('Chưa xem')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }));
  expect(screen.getByRole('heading', { level: 1, name: 'Từ chối hồ sơ' })).toBeTruthy();
  expect(screen.getByText('Nguyễn Minh · Tân Bình Arena')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Thiếu thông tin cơ sở' }));
  expect((screen.getByLabelText('Lý do từ chối *') as HTMLTextAreaElement).value).toBe('Thiếu thông tin cơ sở');

  fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
  fireEvent.click(screen.getByRole('button', { name: 'Chấp thuận' }));
  expect(screen.getByRole('heading', { level: 1, name: 'Đã duyệt hồ sơ' })).toBeTruthy();
  expect(screen.getByText('Cấp quyền chủ sân cho Nguyễn Minh')).toBeTruthy();
  expect(screen.getByText('Chưa hiển thị')).toBeTruthy();
});
