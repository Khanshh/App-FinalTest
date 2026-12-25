import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';

import { http } from '../../lib/http';
import { SupportPage } from './SupportPage';

vi.mock('../auth/SessionProvider', () => ({
  useSession: () => ({ admin: { userId: 'admin' }, getAccessToken: async () => 'token' }),
}));

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('requires claiming support, marks read, and preserves the message ID after a lost reply', async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  let claimed = false;
  vi.spyOn(http, 'get').mockImplementation(async path => {
    if (path === '/conversations') return { data: { totalElements: 1, items: [{
      id: 'chat', otherParticipant: { displayName: 'Mai' }, unreadCount: 1,
      supportAssignment: claimed ? 'ASSIGNED_TO_ME' : 'UNASSIGNED',
    }] } };
    return { data: { items: [{ id: 'one', text: 'Cần hỗ trợ', sender: { memberKind: 'SUPPORT_REQUESTER' },
      attachments: [], createdAt: '2026-12-22T10:00:00Z' }], latestSequence: 1 } };
  });
  const read = vi.spyOn(http, 'patch').mockResolvedValue({ data: {} });
  const post = vi.spyOn(http, 'post').mockImplementationOnce(async () => {
    claimed = true;
    return { data: {} };
  }).mockRejectedValueOnce(new Error('Mất kết nối')).mockResolvedValueOnce({ data: {} });
  render(<QueryClientProvider client={client}><SupportPage /></QueryClientProvider>);
  fireEvent.click(await screen.findByText(/Mai/));
  await screen.findByText('Cần hỗ trợ');
  expect(screen.queryByLabelText('Trả lời khách')).toBeNull();
  expect(read).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Nhận hỗ trợ'));
  const box = await screen.findByLabelText('Trả lời khách');
  expect(post.mock.calls[0][0]).toBe('/conversations/chat/claim');
  await waitFor(() => expect(read).toHaveBeenCalledWith('/conversations/chat/read',
    { lastReadSequence: 1 }, { headers: { Authorization: 'Bearer token' } }));
  fireEvent.change(box, { target: { value: 'Xin chào' } });
  fireEvent.click(screen.getByRole('button', { name: 'Gửi' }));
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: 'Gửi lại' }));
  await waitFor(() => expect(post).toHaveBeenCalledTimes(3));
  expect(post.mock.calls[1][1]).toEqual({ type: 'TEXT', text: 'Xin chào', clientMessageId: expect.any(String) });
  expect(post.mock.calls[2][1]).toEqual(post.mock.calls[1][1]);
});
