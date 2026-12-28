import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Linking } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PreferencesProvider } from '@/features/account/PreferencesProvider';
import { readJsonStorage } from '@/features/account/storage';
import { fetchVenueDetail, fetchVenueReviews } from '../api';
import { DEMO_VENUES } from '../__fixtures__/venues';
import { VenueDetailScreen } from './VenueDetailScreen';

jest.mock('@/features/account/storage', () => ({ readJsonStorage: jest.fn(async () => null) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({ id: 'test-venue' }),
}));
jest.mock('@/features/auth/SessionProvider', () => ({ useSession: () => ({ session: null }) }));
jest.mock('../api', () => ({ ...jest.requireActual('../api'), fetchVenueDetail: jest.fn(), fetchVenueReviews: jest.fn() }));

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

async function renderDetail(venue: (typeof DEMO_VENUES)[number]) {
  jest.mocked(fetchVenueDetail).mockResolvedValue(venue);
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider>
        <PreferencesProvider>
          <PaperProvider settings={{ icon: () => null }}><VenueDetailScreen /></PaperProvider>
        </PreferencesProvider>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

it('opens directions to the public address and lets guests choose a court time', async () => {
  const venue = { ...DEMO_VENUES[0], id: 'test-venue', name: 'Sân Cầu Lông & Bạn' };
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await renderDetail(venue);

  await fireEvent.press(await screen.findByRole('button', { name: 'Chỉ đường Google Maps' }));
  const url = new URL(openURL.mock.calls[0][0]);
  expect(url.origin + url.pathname).toBe('https://www.google.com/maps/dir/');
  expect(url.searchParams.get('api')).toBe('1');
  expect(url.searchParams.get('destination')).toBe(`${venue.name}, ${venue.address}`);
  await fireEvent.press(screen.getByRole('button', { name: 'Chọn khung giờ' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/venues/[id]/availability',
    params: { id: venue.id },
  });
});

it('loads venue review details on demand and shows anonymous comments and tags', async () => {
  jest.mocked(fetchVenueReviews).mockResolvedValue({
    page: 0, size: 5, totalElements: 1,
    items: [{ id: 'r', authorName: null, courtName: 'Sân 3', rating: 5, comment: 'Mặt sân sạch',
      attachments: [{ position: 1, mimeType: 'image/png' }], tags: [{ id: 't', label: 'Đèn sáng tốt' }], createdAt: '2026-12-21T20:00:00Z' }],
  });
  await renderDetail({ ...DEMO_VENUES[0], id: 'test-venue', reviewCount: 1 });
  const expand = await screen.findByText('Xem chi tiết đánh giá');
  expect(fetchVenueReviews).not.toHaveBeenCalled();
  await fireEvent.press(expand);
  expect(await screen.findByText('Người chơi ẩn danh')).toBeTruthy();
  expect(screen.getByText('Mặt sân sạch')).toBeTruthy();
  expect(screen.getByText('Đèn sáng tốt')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Xem ảnh đánh giá 1'));
  expect(screen.getByLabelText('Ảnh toàn màn hình').props.source.uri).toMatch(
    /venues\/test-venue\/reviews\/r\/attachments\/1$/,
  );
  await fireEvent.press(screen.getByLabelText('Đóng ảnh'));
  expect(fetchVenueReviews).toHaveBeenCalledWith('test-venue', 0, expect.anything());
});

it('pages through unique public photos with the cover first and opens the selected photo full screen', async () => {
  const venue = DEMO_VENUES[0];
  const id = '86401d95-72e8-46f1-845b-73b122441fa6';
  const cover = '/api/v1/venues/courts/' + id + '/images/' + id;
  const second = cover.replace(/fa6$/, 'fa7');
  await renderDetail({ ...venue, coverUrl: cover, courts: [
    { ...venue.courts[0], name: 'Số 1', imageUrls: [second, cover, second, '/api/v1/media/' + id] },
  ] });
  const banner = await screen.findByLabelText('Hình ảnh sân');
  expect(banner.props.horizontal).toBe(true);
  expect(banner.props.pagingEnabled).toBe(true);
  expect(screen.getAllByLabelText(/^Xem ảnh sân /)).toHaveLength(2);
  expect(screen.getByText('1 / 2')).toBeTruthy();
  expect(screen.getByText('2 / 2')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Xem ảnh sân ' + venue.name));
  expect(screen.getByLabelText('Ảnh toàn màn hình').props.source.uri).toContain(cover);
  await fireEvent.press(screen.getByLabelText('Đóng ảnh'));
  await fireEvent.press(screen.getByLabelText('Xem ảnh sân Số 1'));
  expect(screen.getByLabelText('Ảnh toàn màn hình').props.source.uri).toContain(second);
  await fireEvent.press(screen.getByLabelText('Đóng ảnh'));
});

it('localizes venue controls, amenities, reviews and media while preserving user text', async () => {
  jest.mocked(readJsonStorage).mockResolvedValueOnce({ language: 'en' });
  jest.mocked(fetchVenueReviews).mockResolvedValue({
    page: 0, size: 5, totalElements: 1,
    items: [{ id: 'r', authorName: null, courtName: 'Sân 1', rating: 4, comment: 'Sân đẹp',
      attachments: [{ position: 1, mimeType: 'image/png' }], tags: [{ id: 't', label: 'Đèn sáng tốt' }],
      createdAt: '2026-12-21T20:00:00Z' }],
  });
  const venue = DEMO_VENUES[0];
  await renderDetail({ ...venue, courts: [venue.courts[0]], reviewCount: 1 });
  expect(await screen.findByText('Indoor')).toBeTruthy();
  expect(screen.getByText('1 court')).toBeTruthy();
  expect(screen.getByText('Parking')).toBeTruthy();
  expect(screen.getByText('No court photos yet')).toBeTruthy();
  expect(screen.getByText('Directions in Google Maps')).toBeTruthy();
  expect(screen.getByText('Choose a time')).toBeTruthy();
  expect(screen.getByText('4.8/5 · 1 review')).toBeTruthy();
  expect(screen.getByText(venue.address)).toBeTruthy();
  await fireEvent.press(screen.getByText('View reviews'));
  expect(await screen.findByText('Anonymous player')).toBeTruthy();
  expect(screen.getByText('Good lighting')).toBeTruthy();
  expect(screen.getByText('Sân đẹp')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('View review photo 1'));
  expect(screen.getByLabelText('Full-screen photo')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Close photo'));
});
