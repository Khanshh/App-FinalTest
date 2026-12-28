import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';
import { Alert } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useSession } from '@/features/auth/SessionProvider';
import { theme } from '@/theme/theme';
import { messageInboxKey, messagesApi, type ChatMessage, type Conversation } from '../api';
import { ChatScreen } from './ChatScreen';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canGoBack: () => true },
  useIsFocused: () => true,
  useLocalSearchParams: jest.fn(),
}));
jest.mock('@/features/auth/SessionProvider', () => ({ useSession: jest.fn() }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: () => ({
      resize: jest.fn(),
      renderAsync: async () => ({ saveAsync: async () => ({ uri: 'file:///converted.jpg' }) }),
    }),
  },
}));
jest.setTimeout(60_000);

const own: ChatMessage = {
  id: 'own', sequence: 1, type: 'TEXT', text: 'Tin của tôi', attachments: [], action: null,
  sender: { id: 'user-a', displayName: 'An', memberKind: 'CUSTOMER' },
  createdAt: '2026-12-13T10:00:00Z',
};
const received: ChatMessage = {
  ...own, id: 'received', sequence: 2, text: 'Tin của chủ sân',
  sender: { id: 'user-b', displayName: 'Bình', memberKind: 'OWNER' },
};

let client: QueryClient;

const venueChat: Conversation = {
  id: 'chat-a', kind: 'VENUE', venue: { id: 'venue-a', name: 'CLB Hải Lâm' },
  otherParticipant: { id: 'user-b', displayName: 'Bình Nguyễn', memberKind: 'OWNER' },
  lastMessage: null, unreadCount: 0, needsReply: false, supportAssignment: null,
  updatedAt: '2026-12-13T10:00:00Z',
};

function inboxPage(items: Conversation[]) {
  return { items, page: 0, size: 100, totalElements: items.length };
}

beforeEach(() => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ conversationId: 'chat-a' });
  jest.spyOn(messagesApi, 'list').mockResolvedValue(inboxPage([]));
});

async function openChat(userId = 'user-a', cached?: Conversation) {
  jest.mocked(useSession).mockReturnValue({
    session: { userId, accessToken: 'token-a' } as ReturnType<typeof useSession>['session'],
    signIn: jest.fn(), signOut: jest.fn(),
  });
  jest.spyOn(messagesApi, 'markRead').mockResolvedValue({ lastReadSequence: 2, unreadCount: 0 });
  client = new QueryClient({ defaultOptions: {
    queries: { retry: false, gcTime: Infinity },
    mutations: { retry: false, gcTime: Infinity },
  } });
  if (cached) {
    client.setQueryData(messageInboxKey(userId, 'owner'), { pages: [inboxPage([cached])], pageParams: [0] });
  }
  return render(<QueryClientProvider client={client}>
    <SafeAreaProvider><PaperProvider theme={theme} settings={{ icon: () => null }}>
      <ChatScreen />
    </PaperProvider></SafeAreaProvider>
  </QueryClientProvider>);
}

function mockHistory(items: ChatMessage[]) {
  return { items, hasMoreBefore: false, hasMoreAfter: false,
    oldestSequence: items[0]?.sequence ?? null, latestSequence: items.at(-1)?.sequence ?? null };
}

afterEach(() => {
  client?.clear();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

it('offers recall only on the sender’s message and replaces it after confirmation', async () => {
  const history = jest.spyOn(messagesApi, 'history').mockResolvedValue(mockHistory([own, received]));
  const recall = jest.spyOn(messagesApi, 'deleteMessage').mockImplementation(async () => {
    history.mockResolvedValue(mockHistory([
      { ...own, text: null, deletedAt: '2026-12-13T10:01:00Z' }, received,
    ]));
  });
  const confirm = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await openChat();
  await fireEvent.press(await screen.findByLabelText('Thu hồi tin nhắn'));
  expect(screen.getAllByLabelText('Thu hồi tin nhắn')).toHaveLength(1);
  expect(recall).not.toHaveBeenCalled();
  await act(async () => confirm.mock.calls[0][2]!.find(button => button.text === 'Thu hồi')!.onPress!());
  expect(recall).toHaveBeenCalledWith('token-a', 'chat-a', own.id);
  expect(await screen.findByText('Tin nhắn đã được thu hồi')).toBeTruthy();
  expect(screen.queryByText(own.text!)).toBeNull();
  expect(screen.getByText(received.text!)).toBeTruthy();
});

it('renders message history without quick replies or a thread delete action', async () => {
  jest.spyOn(messagesApi, 'history').mockResolvedValue(mockHistory([own, { ...received, text: 'Giữ chỗ 10 phút' }]));
  await openChat();
  expect(await screen.findByText('Giữ chỗ 10 phút')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Gửi bảng giá|Gửi lịch trống|Giữ chỗ 10 phút/ })).toBeNull();
  expect(screen.queryByLabelText('Xóa đoạn chat')).toBeNull();
  expect(screen.getByLabelText('Chọn ảnh để gửi')).toBeTruthy();
  expect(screen.getByLabelText('Gửi tin nhắn')).toBeTruthy();
});

it('shows the venue name to the customer even before the first message', async () => {
  jest.mocked(messagesApi.list).mockResolvedValue(inboxPage([venueChat]));
  jest.spyOn(messagesApi, 'history').mockResolvedValue(mockHistory([]));
  await openChat();
  await screen.findByText('Bắt đầu cuộc trò chuyện bằng một tin nhắn.');
  expect(await screen.findByPlaceholderText('Trả lời CLB Hải Lâm…')).toBeTruthy();
  expect(screen.queryByText('Bình Nguyễn')).toBeNull();
  expect(screen.getByText('CH')).toBeTruthy();
  expect(screen.getByText('Chủ sân')).toBeTruthy();
  expect(screen.getAllByText('CLB Hải Lâm')).toHaveLength(1);
});

it('shows the customer to the owner and keeps the venue separate', async () => {
  jest.spyOn(messagesApi, 'history').mockResolvedValue(mockHistory([own, received]));
  await openChat('user-b', { ...venueChat, otherParticipant: own.sender });
  expect(await screen.findByText('An')).toBeTruthy();
  expect(screen.getByText('Khách hàng')).toBeTruthy();
  expect(screen.getByText('CLB Hải Lâm')).toBeTruthy();
});

it('keeps the system support header separate from venue chat', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ conversationId: 'chat-a', kind: 'SUPPORT' });
  jest.spyOn(messagesApi, 'history').mockResolvedValue(mockHistory([]));
  await openChat();
  expect(await screen.findByText('Shuttle · Hỗ trợ')).toBeTruthy();
  expect(screen.getByText('Hỗ trợ hệ thống')).toBeTruthy();
  expect(screen.queryByText('Trao đổi về đặt sân')).toBeNull();
});

it('keeps text sending available from the composer', async () => {
  jest.spyOn(messagesApi, 'history').mockResolvedValue(mockHistory([own]));
  const send = jest.spyOn(messagesApi, 'send').mockResolvedValue({
    ...own, id: 'sent', sequence: 2, text: 'Xin chào',
  });
  await openChat();
  await screen.findByText('Tin của tôi');
  await fireEvent.changeText(screen.getByLabelText('Nhập tin nhắn'), 'Xin chào');
  await fireEvent.press(screen.getByRole('button', { name: 'Gửi tin nhắn' }));
  await waitFor(() => expect(send).toHaveBeenCalledWith('token-a', 'chat-a', {
    type: 'TEXT', text: 'Xin chào', clientMessageId: expect.any(String),
  }));
});

it('retries an image with its original message ID and opens the protected photo', async () => {
  const picker = jest.requireMock('expo-image-picker');
  const photo = { uri: 'file:///selected.heic', width: 4000, height: 3000 };
  picker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [photo] });
  const id = '6cb573e7-f4a8-4361-a9fd-2f9933bbb475';
  const url = '/api/v1/media/' + id;
  const upload = jest.spyOn(messagesApi, 'uploadImage').mockResolvedValue({ id, url, mimeType: 'image/jpeg', sizeBytes: 124 });
  jest.spyOn(messagesApi, 'history').mockResolvedValue(mockHistory([received]));
  const send = jest.spyOn(messagesApi, 'send').mockRejectedValueOnce(new Error('Mất mạng')).mockResolvedValueOnce({
    ...own, id: 'sent-photo', type: 'IMAGE', text: null, sequence: 3,
    attachments: [{ mediaAssetId: id, position: 0, url }],
  });
  await openChat();
  await screen.findByText(received.text!);
  await fireEvent.press(screen.getByLabelText('Chọn ảnh để gửi'));
  await fireEvent.press(await screen.findByLabelText('Gửi ảnh'));
  await screen.findByText('Mất mạng');
  await fireEvent.press(screen.getByText('Thử lại'));
  await fireEvent.press(await screen.findByLabelText('Xem ảnh tin nhắn'));
  expect(upload).toHaveBeenCalledTimes(1);
  expect(upload).toHaveBeenCalledWith('token-a', { uri: 'file:///converted.jpg', type: 'image/jpeg', name: 'photo.jpg' });
  expect(send.mock.calls[1][2]).toEqual(send.mock.calls[0][2]);
  expect(send.mock.calls[1][2].mediaAssetIds).toEqual([id]);
  await fireEvent.press(await screen.findByLabelText('Đóng ảnh'));
});

it('keeps the selected JPEG without resizing or recompressing valid originals', async () => {
  const photo = { uri: 'file:///full.jpg', width: 4000, height: 3000, mimeType: 'image/jpeg', fileSize: 4200000 };
  jest.requireMock('expo-image-picker').launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [photo] });
  jest.spyOn(messagesApi, 'history').mockResolvedValue(mockHistory([received]));
  const upload = jest.spyOn(messagesApi, 'uploadImage').mockResolvedValue({
    id: 'asset', url: 'image', mimeType: 'image/jpeg', sizeBytes: photo.fileSize,
  });
  await openChat();
  await fireEvent.press(await screen.findByLabelText('Chọn ảnh để gửi'));
  await waitFor(() => expect(upload).toHaveBeenCalledWith('token-a', {
    uri: photo.uri, type: 'image/jpeg', name: 'photo.jpeg',
  }));
});

it('uses the latest participant avatar even with an old inbox entry and no new message', async () => {
  const id = '86401d95-72e8-46f1-845b-73b122441fa6';
  const url = '/api/v1/conversations/' + id + '/avatars/' + id;
  const page = (avatarUrl: string | null) => ({
    ...mockHistory([received]), otherParticipant: { ...received.sender, avatarUrl },
  });
  const history = jest.spyOn(messagesApi, 'history').mockResolvedValue(page(url));
  await openChat('user-a', venueChat);
  const avatar = await screen.findByLabelText('Ảnh đại diện');
  expect(avatar.props.source.headers.Authorization).toBe('Bearer token-a');
  expect(avatar.props.source.uri).toContain(url);
  const updated = url.replace(/fa6$/, 'fa7');
  history.mockResolvedValue(page(updated));
  await act(async () => client.invalidateQueries({ queryKey: ['messages', 'history'] }));
  await waitFor(() => expect(screen.getByLabelText('Ảnh đại diện').props.source.uri).toContain(updated));
  history.mockResolvedValue(page(null));
  await act(async () => client.invalidateQueries({ queryKey: ['messages', 'history'] }));
  await waitFor(() => expect(screen.queryByLabelText('Ảnh đại diện')).toBeNull());
  expect(screen.getByText('CH')).toBeTruthy();
});
