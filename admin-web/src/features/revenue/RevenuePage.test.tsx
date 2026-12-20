import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { useSession } from '../auth/SessionProvider';
import { getRevenue, type RevenuePageData } from './api';
import { RevenuePage } from './RevenuePage';

vi.mock('../auth/SessionProvider');
vi.mock('./api');

const receipt = {
  reference: 'SHTABC0000000000123', bookingCode: 'SHT-123', venueName: 'Minh Đức',
  courtName: 'Sân 1', amountVnd: '120000', paidAt: '2026-07-31T17:01:00Z',
};
const report: RevenuePageData = {
  venues: [{ id: 'v1', name: 'Minh Đức' }],
  totalVnd: '9007199254740993', todayVnd: '120000', monthVnd: '450000',
  daily: [{ day: '2026-08-01', amountVnd: '120000' }],
  page: 0, size: 20, totalElements: 21, items: [receipt],
};

function openReport() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(<QueryClientProvider client={client}><RevenuePage /></QueryClientProvider>);
}

beforeEach(() => {
  vi.mocked(useSession, { partial: true }).mockReturnValue({
    admin: { userId: 'admin-id', email: 'admin@example.com', roles: ['ADMIN'] },
    getAccessToken: vi.fn().mockResolvedValue('admin-token'),
  });
  vi.mocked(getRevenue).mockResolvedValue(report);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('renders exact VND, dates in Vietnam, and resets pagination on filtering', async () => {
  openReport();
  expect(await screen.findByText('9.007.199.254.740.993 ₫')).toBeTruthy();
  expect(screen.getByText('01/08/2026')).toBeTruthy();
  expect(screen.getByText(/00:01/)).toBeTruthy();
  expect(screen.getByText(receipt.reference)).toBeTruthy();
  vi.mocked(getRevenue).mockResolvedValueOnce({ ...report, page: 1 });
  fireEvent.click(screen.getByText('Trang sau'));
  await screen.findByText('Trang 2 / 2');
  fireEvent.change(screen.getByLabelText('Cơ sở'), { target: { value: 'v1' } });
  fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-08-01' } });
  fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-07-31' } });
  expect(screen.getByRole('alert')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-08-01' } });
  fireEvent.click(screen.getByText('Áp dụng'));
  await waitFor(() => expect(getRevenue).toHaveBeenLastCalledWith('admin-token', {
    venueId: 'v1', fromDate: '2026-08-01', toDate: '2026-08-01', page: 0, size: 20,
  }, expect.anything()));
});

it('retries an error and distinguishes an empty period from a failed request', async () => {
  vi.mocked(getRevenue).mockRejectedValueOnce(new Error('Không thể tải dữ liệu'))
    .mockResolvedValueOnce({ ...report, totalVnd: '0', totalElements: 0, items: [], daily: [] });
  openReport();
  fireEvent.click(await screen.findByText('Thử lại'));
  expect(await screen.findByText('Chưa có giao dịch trong khoảng đã chọn.')).toBeTruthy();
  expect(screen.queryByRole('table')).toBeNull();
});
