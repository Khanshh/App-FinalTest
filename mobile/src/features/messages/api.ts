import type { Page } from '@/lib/apiTypes';
import { http } from '@/lib/http';

export interface Conversation {
  id: string;
  kind: 'VENUE' | 'SUPPORT';
  venue: { id: string; name: string | null } | null;
  otherParticipant: { id: string; displayName: string; memberKind: string } | null;
  lastMessage: {
    id: string;
    sequence: number;
    type: 'TEXT' | 'IMAGE' | 'ACTION';
    preview: string;
    createdAt: string;
  } | null;
  unreadCount: number;
  needsReply: boolean;
  updatedAt: string;
  supportAssignment: 'UNASSIGNED' | 'ASSIGNED_TO_ME' | null;
}

export const messageInboxKey = (userId: string, box: 'customer' | 'owner') =>
  ['messages', userId, box] as const;

export const messagesApi = {
  async list(
    accessToken: string,
    box: 'customer' | 'owner',
    page: number,
    size = 50,
    signal?: AbortSignal,
  ): Promise<Page<Conversation>> {
    return (await http.get<Page<Conversation>>('/conversations', {
      params: { box, page, size },
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    })).data;
  },

  async openSupport(accessToken: string): Promise<{ id: string; kind: 'SUPPORT' }> {
    return (await http.post<{ id: string; kind: 'SUPPORT' }>(
      '/conversations',
      { kind: 'SUPPORT' },
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )).data;
  },
};
