import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { http } from '../../lib/http';
import { useSession } from '../auth/SessionProvider';
import { ApplicationApprovedPage } from './ApplicationApprovedPage';
import { ApplicationDetailPage } from './ApplicationDetailPage';
import { ApplicationDocumentsPage } from './ApplicationDocumentsPage';
import { ApplicationRejectPage } from './ApplicationRejectPage';
import { ApplicationsPage } from './ApplicationsPage';
import * as api from './api';

vi.mock('../auth/SessionProvider');
vi.mock('./api');

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('loads applications from API and navigates through detail, documents, reject, and approve', async () => {
  const revoke = vi.fn();
  class PreviewURL extends URL {
    static createObjectURL = vi.fn(() => 'blob:attachment-preview');
    static revokeObjectURL = revoke;
  }
  vi.stubGlobal('URL', PreviewURL);
  const getImage = vi.spyOn(http, 'get').mockResolvedValue({ data: new Blob(['image'], { type: 'image/png' }) });
  vi.mocked(api.listApplications).mockResolvedValue({
    pending: [
      {
        id: 'app-1',
        applicantUserId: 'u-1',
        applicantName: 'Nguyễn Minh',
        applicantPhone: '0912 345 678',
        applicantEmail: 'minh.nguyen@mail.com',
        facilityName: 'Tân Bình Arena',
        facilityAddress: '145 Trường Chinh, Q.12',
        status: 'PENDING',
        rejectionReason: null,
        reviewerEmail: null,
        submittedAt: '2026-05-12T02:12:00Z',
        reviewedAt: null,
      },
    ],
    processed: [
      {
        id: 'done-1',
        applicantUserId: 'u-2',
        applicantName: 'Phạm Anh',
        applicantPhone: '0918 550 903',
        applicantEmail: 'anh@mail.com',
        facilityName: 'Thủ Đức Badminton',
        facilityAddress: '48 Võ Văn Ngân',
        status: 'APPROVED',
        rejectionReason: null,
        reviewerEmail: 'admin@shuttle.vn',
        submittedAt: '2026-05-11T02:00:00Z',
        reviewedAt: '2026-05-11T09:20:00Z',
      },
    ],
  });

  vi.mocked(api.getApplicationDetail).mockResolvedValue({
    id: 'app-1',
    applicantUserId: 'u-1',
    applicantName: 'Nguyễn Minh',
    applicantPhone: '0912 345 678',
    applicantEmail: 'minh.nguyen@mail.com',
    reviewerEmail: null,
    facilityName: 'Tân Bình Arena',
    facilityAddress: '145 Trường Chinh, Q.12',
    facilityDescription: 'Sân cầu lông trong nhà, 6 sân thảm Yonex.',
    facilityCourtType: 'INDOOR',
    facilityPhotoCount: 2,
    status: 'PENDING',
    rejectionReason: null,
    approvedVenueId: null,
    submittedAt: '2026-05-12T02:12:00Z',
    reviewedAt: null,
    documents: [
      {
        id: 'doc-1',
        docType: 'CCCD_FRONT',
        title: 'CCCD · Mặt trước',
        fileMeta: 'JPG · 1.2 MB',
        fileUrl: '/api/v1/media/attachment-id',
        viewedByAdmin: true,
      },
      {
        id: 'doc-2',
        docType: 'BUSINESS_LICENSE',
        title: 'Giấy phép kinh doanh',
        fileMeta: 'PDF · 840 KB',
        fileUrl: null,
        viewedByAdmin: false,
      },
    ],
    reviews: [],
  });

  vi.mocked(api.markDocumentViewed).mockResolvedValue({
    id: 'doc-2',
    docType: 'BUSINESS_LICENSE',
    title: 'Giấy phép kinh doanh',
    fileMeta: 'PDF · 840 KB',
    fileUrl: null,
    viewedByAdmin: true,
  });

  vi.mocked(api.approveApplication).mockResolvedValue({
    applicationId: 'app-1',
    status: 'APPROVED',
    applicantUserId: 'u-1',
    applicantName: 'Nguyễn Minh',
    venueId: 'v-1',
    facilityName: 'Tân Bình Arena',
    reviewerEmail: 'admin@shuttle.vn',
    reviewedAt: '2026-05-12T02:20:00Z',
  });

  renderWithQuery(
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

  await waitFor(() => expect(screen.getByText('Nguyễn Minh')).toBeTruthy());
  expect(screen.getByText('1 hồ sơ đang chờ duyệt')).toBeTruthy();
  expect(screen.getByText('Phạm Anh')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: /Nguyễn Minh/ }));
  await waitFor(() => expect(screen.getByText('0912 345 678')).toBeTruthy());
  expect(screen.getByText('Tân Bình Arena')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Xem 2 tệp đã gửi' }));
  await waitFor(() => expect(screen.getByText('Chưa xem')).toBeTruthy());
  expect((await screen.findByAltText('CCCD · Mặt trước')).getAttribute('src')).toBe('blob:attachment-preview');
  expect(getImage).toHaveBeenCalledWith('/admin/applications/app-1/documents/doc-1/image',
    expect.objectContaining({ headers: { Authorization: 'Bearer tok-1' }, responseType: 'blob' }));

  fireEvent.click(screen.getByRole('button', { name: /Giấy phép kinh doanh PDF/ }));
  expect(revoke).toHaveBeenCalledWith('blob:attachment-preview');
  await waitFor(() => expect(api.markDocumentViewed).toHaveBeenCalledWith('tok-1', 'app-1', 'doc-2'));

  fireEvent.click(screen.getByRole('button', { name: 'Chấp thuận' }));
  await waitFor(() =>
    expect(screen.getByRole('heading', { level: 1, name: 'Đã duyệt hồ sơ' })).toBeTruthy(),
  );
  expect(screen.getByText('Cấp quyền chủ sân cho Nguyễn Minh')).toBeTruthy();
});
