import type { ChatMessage, Conversation } from './api';

const today = new Date().toISOString();

export const previewConversation: Conversation = {
  id: 'preview',
  kind: 'VENUE',
  venue: { id: 'preview-venue', name: 'Sân Cầu Lông Phú Nhuận' },
  otherParticipant: {
    id: 'preview-owner',
    displayName: 'Minh Anh',
    memberKind: 'OWNER',
  },
  lastMessage: {
    id: 'preview-message-5',
    sequence: 5,
    type: 'TEXT',
    preview: 'Dạ, sân còn khung 19:00 tối nay ạ.',
    createdAt: today,
  },
  unreadCount: 1,
  needsReply: false,
  updatedAt: today,
  supportAssignment: null,
};

export const customerPreviewConversations: Conversation[] = [
  previewConversation,
  {
    ...previewConversation,
    id: 'preview-support',
    kind: 'SUPPORT',
    venue: null,
    otherParticipant: {
      id: 'preview-support-agent',
      displayName: 'Shuttle · Hỗ trợ',
      memberKind: 'SUPPORT',
    },
    lastMessage: {
      id: 'preview-support-message',
      sequence: 2,
      type: 'TEXT',
      preview: 'Chúng tôi có thể giúp gì cho bạn?',
      createdAt: today,
    },
    unreadCount: 0,
    supportAssignment: null,
  },
];

export const ownerPreviewConversations: Conversation[] = [
  {
    ...previewConversation,
    otherParticipant: {
      id: 'preview-customer',
      displayName: 'Ngọc Linh',
      memberKind: 'CUSTOMER',
    },
    needsReply: true,
  },
];

export const previewChatMessages: ChatMessage[] = [
  {
    id: 'preview-message-1', sequence: 1, type: 'TEXT',
    sender: { id: 'preview-customer', displayName: 'Ngọc Linh', memberKind: 'CUSTOMER' },
    text: 'Chào bạn, tối nay sân mình còn giờ trống không ạ?', attachments: [], action: null,
    createdAt: today,
  },
  {
    id: 'preview-message-2', sequence: 2, type: 'TEXT',
    sender: { id: 'preview-owner', displayName: 'Minh Anh', memberKind: 'OWNER' },
    text: 'Chào Linh, mình kiểm tra lịch giúp bạn nhé.', attachments: [], action: null,
    createdAt: today,
  },
  {
    id: 'preview-message-3', sequence: 3, type: 'TEXT',
    sender: { id: 'preview-customer', displayName: 'Ngọc Linh', memberKind: 'CUSTOMER' },
    text: 'Mình muốn đặt sân đôi khoảng 19 giờ.', attachments: [], action: null,
    createdAt: today,
  },
  {
    id: 'preview-message-4', sequence: 4, type: 'TEXT',
    sender: { id: 'preview-owner', displayName: 'Minh Anh', memberKind: 'OWNER' },
    text: 'Dạ, sân còn khung 19:00 tối nay ạ.', attachments: [], action: null,
    createdAt: today,
  },
];
