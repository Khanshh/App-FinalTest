import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { Alert } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { messagesApi, type Conversation } from '../api';
import { OwnerInboxScreen } from './OwnerInboxScreen';
import { CustomerInboxScreen } from './CustomerInboxScreen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn() },
  usePathname: () => '/messages',
  useNavigation: () => ({ isFocused: () => true }),
}));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: { accessToken: 'token', userId: 'customer' } }),
}));
jest.mock('../api', () => ({
  ...jest.requireActual('../api'),
  messagesApi: { list: jest.fn(), openSupport: jest.fn(), deleteConversation: jest.fn() },
}));
jest.mock('../SwipeableConversation', () => {
  const { Button } = jest.requireActual('react-native');
  return {
    SwipeableConversation: ({ children, onDelete }: PropsWithChildren<{ onDelete: () => void }>) => (
      <>{children}<Button title="Xóa" onPress={onDelete} /></>
    ),
  };
});

const venueChat: Conversation = {
  id: 'venue-chat', kind: 'VENUE', venue: { id: 'venue', name: 'Sân A' },
  otherParticipant: null, unreadCount: 1, needsReply: false, supportAssignment: null,
  updatedAt: '2026-12-01T10:00:00Z',
  lastMessage: { id: 'message', sequence: 4, type: 'TEXT', preview: 'Lịch sân', createdAt: '2026-12-01T10:00:00Z' },
};

function inboxPage(items: Conversation[]) {
  return { items, page: 0, size: 50, totalElements: items.length };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(messagesApi.list).mockResolvedValue(inboxPage([venueChat]));
});
afterEach(() => jest.restoreAllMocks());

async function openInbox(owner = false) {
  const client = new QueryClient({ defaultOptions: {
    queries: { gcTime: Infinity, retry: false },
    mutations: { gcTime: Infinity, retry: false },
  } });
  await render(<QueryClientProvider client={client}><SafeAreaProvider><PaperProvider settings={{ icon: () => null }}>
    {owner ? <OwnerInboxScreen /> : <CustomerInboxScreen />}
  </PaperProvider></SafeAreaProvider></QueryClientProvider>);
  await screen.findByText(owner ? 'Khách A' : 'Sân A');
}

it('keeps venue chats and uses Hỗ trợ as a single in-flight navigation action', async () => {
  let resolveSupport!: (value: { id: string; kind: 'SUPPORT' }) => void;
  jest.mocked(messagesApi.openSupport).mockImplementation(() => new Promise(resolve => { resolveSupport = resolve; }));
  await openInbox();
  expect(screen.queryByText('Đặt sân')).toBeNull();
  await fireEvent.press(screen.getByText(/Chưa đọc/));
  expect(screen.getByText('Sân A')).toBeTruthy();
  const supportButton = screen.getByRole('button', { name: 'Hỗ trợ' });
  await act(async () => {
    await fireEvent.press(supportButton);
    await fireEvent.press(supportButton);
  });
  expect(messagesApi.openSupport).toHaveBeenCalledTimes(1);
  await act(async () => resolveSupport({ id: 'same-support', kind: 'SUPPORT' }));
  await waitFor(() => expect(router.navigate).toHaveBeenCalledWith({
    pathname: '/messages/[conversationId]', params: { conversationId: 'same-support', kind: 'SUPPORT' },
  }));
});

it('only removes a chat after confirmation and a successful API request', async () => {
  const dialog = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest.mocked(messagesApi.deleteConversation).mockImplementation(async () => {
    jest.mocked(messagesApi.list).mockResolvedValue(inboxPage([]));
  });
  await openInbox();
  await fireEvent.press(screen.getByRole('button', { name: 'Xóa' }));
  expect(dialog).toHaveBeenCalledWith(
    'Xóa cuộc trò chuyện', 'Bạn có chắc chắn muốn xóa cuộc trò chuyện này không?',
    expect.arrayContaining([expect.objectContaining({ text: 'Hủy' }), expect.objectContaining({ text: 'Xóa' })]),
  );
  expect(messagesApi.deleteConversation).not.toHaveBeenCalled();
  expect(screen.getByText('Sân A')).toBeTruthy();
  await act(async () => dialog.mock.calls[0][2]?.find(button => button.text === 'Xóa')?.onPress?.());
  await waitFor(() => expect(screen.queryByText('Sân A')).toBeNull());
  expect(messagesApi.deleteConversation).toHaveBeenCalledWith('token', 'venue-chat', 4);
});

it('shows a support connection error and lets the user retry', async () => {
  jest.mocked(messagesApi.openSupport)
    .mockRejectedValueOnce(new Error('Không thể kết nối hệ thống.'))
    .mockResolvedValueOnce({ id: 'support', kind: 'SUPPORT' });
  await openInbox();
  await fireEvent.press(screen.getByRole('button', { name: 'Hỗ trợ' }));
  await screen.findByText('Không thể kết nối hệ thống.');
  expect(router.navigate).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Thử lại'));
  await waitFor(() => expect(router.navigate).toHaveBeenCalledTimes(1));
});

it.each([true, false])('loads the other participant’s avatar in the inbox (owner=%s)', async owner => {
  const id = '86401d95-72e8-46f1-845b-73b122441fa6';
  const url = '/api/v1/conversations/' + id + '/avatars/' + id;
  jest.mocked(messagesApi.list).mockResolvedValue(inboxPage([{
    ...venueChat, otherParticipant: {
      id: 'peer', displayName: 'Khách A', memberKind: owner ? 'CUSTOMER' : 'OWNER', avatarUrl: url,
    },
  }]));
  await openInbox(owner);
  const image = screen.getByLabelText('Ảnh đại diện');
  expect(image.props.source.uri).toContain(url);
  expect(image.props.source.headers.Authorization).toBe('Bearer token');
  await fireEvent(image, 'error');
  expect(screen.getByText(owner ? 'KA' : 'SA')).toBeTruthy();
});
