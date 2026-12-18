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

export interface ChatMessage {
  id: string;
  sequence: number;
  type: 'TEXT' | 'IMAGE' | 'ACTION';
  sender: { id: string; displayName: string; memberKind: string };
  text: string | null;
  attachments: { mediaAssetId: string; position: number; url: string }[];
  action: { kind: string; payload: Record<string, unknown>; validUntil: string | null } | null;
  createdAt: string;
  deletedAt?: string | null;
}

export interface MessageHistory {
  items: ChatMessage[];
  hasMoreBefore: boolean;
  hasMoreAfter: boolean;
  oldestSequence: number | null;
  latestSequence: number | null;
}

export interface MediaUpload {
  id: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
}

export const messageInboxKey = (userId: string, box: 'customer' | 'owner') =>
  ['messages', userId, box] as const;

export const messageHistoryKey = (userId?: string, conversationId?: string) =>
  ['messages', 'history', userId, conversationId] as const;

export const messagesApi = {
  async list(
    accessToken: string,
    box: 'customer' | 'owner' | undefined,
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

  async openVenue(accessToken: string, venueId: string): Promise<{ id: string; kind: 'VENUE' }> {
    return (await http.post<{ id: string; kind: 'VENUE' }>(
      '/conversations',
      { kind: 'VENUE', venueId },
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )).data;
  },

  async history(
    accessToken: string,
    conversationId: string,
    options: { afterSequence?: number; beforeSequence?: number; limit?: number } = {},
    signal?: AbortSignal,
  ): Promise<MessageHistory> {
    return (await http.get<MessageHistory>(`/conversations/${conversationId}/messages`, {
      params: {
        after_sequence: options.afterSequence,
        before_sequence: options.beforeSequence,
        limit: options.limit ?? 50,
      },
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    })).data;
  },

  async send(
    accessToken: string,
    conversationId: string,
    body: { clientMessageId: string; type: 'TEXT' | 'IMAGE'; text?: string; mediaAssetIds?: string[] },
  ): Promise<ChatMessage> {
    return (await http.post<ChatMessage>(`/conversations/${conversationId}/messages`, body, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })).data;
  },

  async markRead(accessToken: string, conversationId: string, lastReadSequence: number) {
    return (await http.patch<{ lastReadSequence: number; unreadCount: number }>(
      `/conversations/${conversationId}/read`,
      { lastReadSequence },
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )).data;
  },

  async deleteConversation(accessToken: string, conversationId: string, throughSequence: number): Promise<void> {
    await http.delete(`/conversations/${conversationId}`, {
      params: { throughSequence },
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },

  async deleteMessage(accessToken: string, conversationId: string, messageId: string): Promise<void> {
    await http.delete(`/conversations/${conversationId}/messages/${messageId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },

  async uploadImage(
    accessToken: string,
    image: { uri: string; name: string; type: string },
  ): Promise<MediaUpload> {
    const data = new FormData();
    data.append('file', image as unknown as Blob);
    return (await http.post<MediaUpload>('/media', data, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })).data;
  },
};
