import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useSession } from '@/features/auth/SessionProvider';
import { theme } from '@/theme/theme';
import { messagesApi, type ChatMessage } from '../api';
import { ChatScreen } from './ChatScreen';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ conversationId: 'chat-a' }),
}));
jest.mock('@/features/auth/SessionProvider', () => ({ useSession: jest.fn() }));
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

async function openChat() {
  jest.mocked(useSession).mockReturnValue({
    session: { userId: 'user-a', accessToken: 'token-a' } as ReturnType<typeof useSession>['session'],
    signIn: jest.fn(), signInDevelopment: jest.fn(), signOut: jest.fn(),
  });
  jest.spyOn(messagesApi, 'markRead').mockResolvedValue({ lastReadSequence: 2, unreadCount: 0 });
  client = new QueryClient({ defaultOptions: {
    queries: { retry: false, gcTime: Infinity },
    mutations: { retry: false, gcTime: Infinity },
  } });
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

it('clears the thread through the displayed sequence only after confirmation', async () => {
  const history = jest.spyOn(messagesApi, 'history').mockResolvedValue(mockHistory([own, received]));
  const remove = jest.spyOn(messagesApi, 'deleteConversation').mockImplementation(async () => {
    history.mockResolvedValue(mockHistory([]));
  });
  const confirm = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await openChat();
  await fireEvent.press(await screen.findByLabelText('Xóa đoạn chat'));
  expect(remove).not.toHaveBeenCalled();
  await act(async () => confirm.mock.calls[0][2]!.find(button => button.text === 'Xóa đoạn chat')!.onPress!());
  expect(remove).toHaveBeenCalledWith('token-a', 'chat-a', received.sequence);
  await waitFor(() => expect(router.back).toHaveBeenCalled());
});
