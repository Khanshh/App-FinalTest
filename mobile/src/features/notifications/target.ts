import type { Href } from 'expo-router';
import type { InboxNotification } from './api';

export function notificationTarget(item: InboxNotification): Href | null {
  if (!item.targetId) return null;
  if (item.targetKind === 'conversation') {
    return { pathname: '/messages/[conversationId]', params: { conversationId: item.targetId } };
  }
  if (item.targetKind === 'owner_booking') {
    return { pathname: '/owner/bookings/[id]', params: { id: item.targetId } };
  }
  if (item.targetKind === 'checkout') {
    return { pathname: '/booking/[bookingId]', params: { bookingId: item.targetId } };
  }
  return null;
}
