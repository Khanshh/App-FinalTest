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

function demoInbox(): InboxNotification[] {
  const now = new Date();
  const examples = [
    ['booking', 'Nhắc lịch chơi', 'Sân 3 · Tân Bình Arena bắt đầu sau 2 giờ'],
    ['payment', 'Thanh toán thành công', 'Đã thanh toán 248.500đ cho lượt đặt SHT-2849'],
    ['promotion', 'Ưu đãi giờ sáng', 'Giảm 20% khung 06:00 – 10:00'],
    ['favorite', 'Sân yêu thích còn trống', 'Phú Nhuận Sport vừa mở khung 19:00 tối nay'],
    ['review', 'Đánh giá sau trận', 'Chia sẻ cảm nhận về sân Phú Nhuận Sport'],
    ['system', 'Cập nhật ứng dụng', 'Phiên bản 2.4 · Đặt sân nhanh hơn, giao diện mới'],
  ];
  return examples.map(([type, title, body], index) => {
    const time = new Date(now);
    if (index < 2) {
      time.setHours(Math.max(0, now.getHours() - index * 2), index === 0 ? now.getMinutes() : 0, 0, 0);
    } else {
      time.setDate(now.getDate() - Math.max(1, index - 2));
      time.setHours(12 - index, 0, 0, 0);
    }
    const createdAt = time.toISOString();
    return {
      id: `00000000-0000-4000-8000-00000000000${examples.length - index}`,
      type, title, body, targetKind: null, targetId: null, createdAt,
      readAt: index < 2 ? null : createdAt,
    };
  });
}

const demo = __DEV__ ? demoInbox() : [];
const path = '/notifications';
export const inboxKey = ['notifications', __DEV__ ? 'demo' : 'session'] as const;

export const notificationsApi = {
  async list(page: number, size = 20, signal?: AbortSignal): Promise<Page<InboxNotification>> {
    if (__DEV__) {
      return { items: demo.slice(page * size, (page + 1) * size), page, size, totalElements: demo.length };
    }
    return (await http.get<Page<InboxNotification>>(path, { params: { page, size }, signal })).data;
  },
  async unreadCount(signal?: AbortSignal): Promise<{ unreadCount: number }> {
    if (__DEV__) return { unreadCount: demo.filter(item => item.readAt === null).length };
    return (await http.get<{ unreadCount: number }>(`${path}/unread-count`, { signal })).data;
  },
  async read(id: string): Promise<InboxNotification> {
    if (__DEV__) {
      const index = demo.findIndex(item => item.id === id);
      if (index < 0) throw new Error('Không tìm thấy thông báo.');
      if (!demo[index].readAt) demo[index] = { ...demo[index], readAt: new Date().toISOString() };
      return demo[index];
    }
    return (await http.patch<InboxNotification>(`${path}/${id}/read`)).data;
  },
  async readAll(): Promise<{ updatedCount: number }> {
    if (__DEV__) {
      const readAt = new Date().toISOString();
      let updatedCount = 0;
      demo.forEach((item, index) => {
        if (item.readAt === null) {
          demo[index] = { ...item, readAt };
          updatedCount++;
        }
      });
      return { updatedCount };
    }
    return (await http.patch<{ updatedCount: number }>(`${path}/read-all`)).data;
  },
};

export const unreadQuery = queryOptions({
  queryKey: [...inboxKey, 'unread-count'],
  queryFn: ({ signal }) => notificationsApi.unreadCount(signal),
});
