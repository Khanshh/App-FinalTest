import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { http } from '../../lib/http';
import { AdminAvatar } from './AdminAvatar';

vi.mock('../auth/SessionProvider', () => ({
  useSession: () => ({ getAccessToken: async () => 'admin-token' }),
}));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('uploads an admin avatar and persists only its media URL', async () => {
  vi.spyOn(http, 'get').mockResolvedValue({ data: { avatarUrl: null } });
  const url = '/api/v1/media/11111111-1111-4111-8111-111111111111';
  const post = vi.spyOn(http, 'post').mockResolvedValue({ data: { url } });
  const patch = vi.spyOn(http, 'patch').mockResolvedValue({ data: {} });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><AdminAvatar userId="admin" /></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText('Chọn ảnh đại diện'), {
    target: { files: [new File(['image'], 'avatar.png', { type: 'image/png' })] },
  });
  await waitFor(() => expect(patch).toHaveBeenCalledWith('/account/profile', { avatarUrl: url }, {
    headers: { Authorization: 'Bearer admin-token' },
  }));
  expect(post).toHaveBeenCalledWith('/media', expect.any(FormData), expect.objectContaining({
    headers: { Authorization: 'Bearer admin-token' },
  }));
  expect(await screen.findByRole('status')).toBeTruthy();
});

it('does not save the avatar if uploading fails', async () => {
  vi.spyOn(http, 'get').mockResolvedValue({ data: { avatarUrl: null } });
  vi.spyOn(http, 'post').mockRejectedValue(new Error('Upload failed'));
  const patch = vi.spyOn(http, 'patch');
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><AdminAvatar userId="admin" /></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText('Chọn ảnh đại diện'), {
    target: { files: [new File(['image'], 'avatar.png', { type: 'image/png' })] },
  });
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Upload failed');
  expect(patch).not.toHaveBeenCalled();
});
