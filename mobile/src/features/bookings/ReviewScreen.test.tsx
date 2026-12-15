import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { bookingsApi } from './api';
import { ReviewScreen } from './ReviewScreen';

jest.mock('expo-video', () => ({}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canGoBack: () => true }, useLocalSearchParams: jest.fn(),
}));
jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: { userId: 'user', accessToken: 'token' } }),
}));
const saved = { rating: 4, comment: 'Sân sạch', tags: [], media: [], isAnonymous: false };
async function open(mode: string) {
  jest.mocked(useLocalSearchParams).mockReturnValue({ bookingId: 'booking', mode });
  const client = new QueryClient({ defaultOptions: {
    queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity },
  } });
  await render(<QueryClientProvider client={client}><SafeAreaProvider>
    <PaperProvider settings={{ icon: () => null }}><ReviewScreen /></PaperProvider>
  </SafeAreaProvider></QueryClientProvider>);
}
afterEach(() => { jest.restoreAllMocks(); });

it('submits the selected rating and comment for the booking', async () => {
  jest.spyOn(bookingsApi, 'tags').mockResolvedValue([]);
  const send = jest.spyOn(bookingsApi, 'submit').mockResolvedValue(saved);
  await open('write');
  await fireEvent.press(screen.getByLabelText('4 sao'));
  await fireEvent.changeText(screen.getByLabelText('Chia sẻ cảm nhận'), saved.comment);
  await fireEvent.press(screen.getByText('Gửi đánh giá'));
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(send).toHaveBeenCalledWith('token', 'booking', {
    rating: 4, comment: saved.comment, isAnonymous: false, tagIds: [], mediaIds: [],
  });
});

it('opens an existing review in read-only mode', async () => {
  jest.spyOn(bookingsApi, 'read').mockResolvedValue(saved);
  await open('read');
  expect(await screen.findByDisplayValue(saved.comment)).toHaveProp('editable', false);
  expect(screen.queryByText('Gửi đánh giá')).toBeNull();
});
