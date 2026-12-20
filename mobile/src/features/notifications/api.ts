import { queryOptions } from '@tanstack/react-query';

import type { Page } from '@/lib/apiTypes';
import { http } from '@/lib/http';

export interface InboxNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  targetKind: string | null;
  targetId: string | null;
  createdAt: string;
  readAt: string | null;
}

const path = '/notifications';
export const inboxKey = (userId: string | undefined) => ['notifications', userId] as const;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

export const notificationsApi = {
  async register(token: string, deviceToken: string): Promise<boolean> {
    const response = await http.put<{ registered: boolean }>(
      `${path}/device`, { token: deviceToken }, { headers: auth(token) },
    );
    return response.data.registered;
  },
  async unregister(token: string): Promise<void> {
    await http.delete(`${path}/device`, { headers: auth(token) });
  },
  async list(token: string, page: number, size = 20, signal?: AbortSignal): Promise<Page<InboxNotification>> {
    return (await http.get<Page<InboxNotification>>(path, { params: { page, size }, signal, headers: auth(token) })).data;
  },
  async unreadCount(token: string, signal?: AbortSignal): Promise<{ unreadCount: number }> {
    return (await http.get<{ unreadCount: number }>(`${path}/unread-count`, { signal, headers: auth(token) })).data;
  },
  async read(token: string, id: string): Promise<InboxNotification> {
    return (await http.patch<InboxNotification>(`${path}/${id}/read`, undefined, { headers: auth(token) })).data;
  },
  async readAll(token: string): Promise<{ updatedCount: number }> {
    return (await http.patch<{ updatedCount: number }>(`${path}/read-all`, undefined, { headers: auth(token) })).data;
  },
  async delete(token: string, id: string): Promise<void> {
    await http.delete(`${path}/${id}`, { headers: auth(token) });
  },
};

export const unreadQuery = (userId: string | undefined, token: string | undefined) => queryOptions({
  queryKey: [...inboxKey(userId), 'unread-count'],
  enabled: !!userId && !!token,
  refetchInterval: 15_000,
  queryFn: ({ signal }) => notificationsApi.unreadCount(token!, signal),
});
