import type { ChatMessage, Conversation } from './api';

const todayAt0912 = new Date();
todayAt0912.setHours(9, 12, 0, 0);

function daysAgo(days: number) {
  const value = new Date();
  value.setDate(value.getDate() - days);
  value.setHours(12, 0, 0, 0);
  return value.toISOString();
}

function minutesAgo(minutes: number) {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

function pastDate(month: number, day: number) {
  return new Date(new Date().getFullYear(), month - 1, day, 12).toISOString();
}

const today = todayAt0912.toISOString();

function todayAt(hour: number, minute: number) {
  const value = new Date();
  value.setHours(hour, minute, 0, 0);
  return value.toISOString();
}

export const previewConversation: Conversation = {
  id: 'preview',
  kind: 'VENUE',
  venue: { id: 'preview-venue', name: 'Tân Bình Arena' },
  otherParticipant: {
    id: 'preview-customer',
    displayName: 'Nguyễn Minh',
    memberKind: 'CUSTOMER',
  },
  lastMessage: {
    id: 'preview-message-4',
    sequence: 4,
    type: 'TEXT',
    preview: 'Còn 2 khung 19:30 nha bạn 👌',
    createdAt: today,
  },
  unreadCount: 2,
  needsReply: false,
  updatedAt: today,
  supportAssignment: null,
};

export const customerPreviewConversations: Conversation[] = [
  { ...previewConversation, id: 'preview-tan-binh' },
  {
    ...previewConversation,
    id: 'preview-phu-nhuan',
    venue: { id: 'preview-venue-phu-nhuan', name: 'Phú Nhuận Sport' },
    lastMessage: {
      id: 'preview-phu-nhuan-message', sequence: 9, type: 'TEXT',
      preview: 'Cảm ơn bạn đã đặt sân!', createdAt: daysAgo(1),
    },
    unreadCount: 0,
  },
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
      preview: 'Yêu cầu hoàn tiền đã được duyệt',
      createdAt: pastDate(5, 12),
    },
    unreadCount: 0,
    supportAssignment: null,
  },
  {
    ...previewConversation,
    id: 'preview-quan-7',
    venue: { id: 'preview-venue-quan-7', name: 'Quận 7 Pickle Club' },
    lastMessage: {
      id: 'preview-quan-7-message', sequence: 6, type: 'TEXT',
      preview: 'Sân mới mở, giảm 20% tuần này', createdAt: pastDate(5, 10),
    },
    unreadCount: 0,
  },
  {
    ...previewConversation,
    id: 'preview-binh-thanh',
    venue: { id: 'preview-venue-binh-thanh', name: 'Bình Thạnh Arena' },
    lastMessage: {
      id: 'preview-binh-thanh-message', sequence: 4, type: 'TEXT',
      preview: 'Bạn cần thêm vợt không?', createdAt: pastDate(5, 8),
    },
    unreadCount: 0,
  },
  {
    ...previewConversation,
    id: 'preview-hai-ba-trung',
    venue: { id: 'preview-venue-hai-ba-trung', name: 'Hai Bà Trưng Arena' },
    lastMessage: {
      id: 'preview-hai-ba-trung-message', sequence: 3, type: 'TEXT',
      preview: 'Khung 20:00 mai đã có người đặt.', createdAt: pastDate(5, 7),
    },
    unreadCount: 0,
  },
  {
    ...previewConversation,
    id: 'preview-san-chao',
    venue: { id: 'preview-venue-san-chao', name: 'Sân Chảo Pickle' },
    lastMessage: {
      id: 'preview-san-chao-message', sequence: 2, type: 'TEXT',
      preview: 'Cảm ơn bạn, hẹn gặp tối nay!', createdAt: pastDate(5, 5),
    },
    unreadCount: 0,
  },
];

const ownerSamples = [
  { id: 'preview', name: 'Nguyễn Minh', text: 'Sân 3 tối nay 19:30 còn không ạ?', createdAt: minutesAgo(2), needsReply: true },
  { id: 'preview-owner-ha', name: 'Trần Hà', text: 'Mình muốn đặt 2 giờ vào sáng mai', createdAt: minutesAgo(18), needsReply: true },
  { id: 'preview-owner-dung', name: 'Lê Dũng', text: 'Khách quen có giảm giá không anh?', createdAt: minutesAgo(60), needsReply: true },
  { id: 'preview-owner-anh', name: 'Phạm Anh', text: 'Cảm ơn anh, mai mình qua!', createdAt: daysAgo(1), needsReply: false },
  { id: 'preview-owner-khanh', name: 'Vũ Khánh', text: 'Đã chuyển khoản, anh kiểm tra giúp', createdAt: daysAgo(1), needsReply: false },
];

export const ownerPreviewConversations: Conversation[] = ownerSamples.map((sample, index) => ({
  ...previewConversation,
  id: sample.id,
  otherParticipant: {
    id: `preview-customer-${index + 1}`,
    displayName: sample.name,
    memberKind: 'CUSTOMER',
  },
  lastMessage: {
    id: `preview-owner-message-${index + 1}`,
    sequence: 5 - index,
    type: 'TEXT',
    preview: sample.text,
    createdAt: sample.createdAt,
  },
  unreadCount: sample.needsReply ? 1 : 0,
  needsReply: sample.needsReply,
}));

export const previewChatMessages: ChatMessage[] = [
  {
    id: 'preview-message-1', sequence: 1, type: 'TEXT',
    sender: { id: 'preview-customer', displayName: 'Nguyễn Minh', memberKind: 'CUSTOMER' },
    text: 'Chào sân, tối nay 19:30 còn 90 phút không ạ?', attachments: [], action: null,
    createdAt: todayAt(17, 42),
  },
  {
    id: 'preview-message-2', sequence: 2, type: 'TEXT',
    sender: { id: 'preview-owner', displayName: 'Minh Anh', memberKind: 'OWNER' },
    text: 'Dạ còn ạ. Bạn đặt 90 phút nhé?', attachments: [], action: null,
    createdAt: todayAt(17, 43),
  },
  {
    id: 'preview-message-3', sequence: 3, type: 'TEXT',
    sender: { id: 'preview-customer', displayName: 'Nguyễn Minh', memberKind: 'CUSTOMER' },
    text: 'Ok bạn giữ giúp mình, mình chuyển khoản luôn.', attachments: [], action: null,
    createdAt: todayAt(17, 44),
  },
  {
    id: 'preview-message-4', sequence: 4, type: 'TEXT',
    sender: { id: 'preview-owner', displayName: 'Minh Anh', memberKind: 'OWNER' },
    text: 'Mình giữ sân 10 phút. Chuyển xong nhắn mình xác nhận nhé!', attachments: [], action: null,
    createdAt: todayAt(17, 45),
  },
];

export function getPreviewThread(id?: string) {
  if (id === 'preview') return { conversation: previewConversation, messages: previewChatMessages, owner: true };
  const customer = customerPreviewConversations.find(item => item.id === id);
  const conversation = customer ?? ownerPreviewConversations.find(item => item.id === id);
  const last = conversation?.lastMessage;
  if (!conversation || !last) return undefined;
  const displayName = customer ? conversation.venue?.name ?? 'Shuttle · Hỗ trợ' : conversation.otherParticipant!.displayName;
  const message: ChatMessage = {
    ...last, text: last.preview, attachments: [], action: null,
    sender: { id: 'preview-peer', displayName, memberKind: customer ? 'OWNER' : 'CUSTOMER' },
  };
  return { conversation, messages: [message], owner: !customer };
}
