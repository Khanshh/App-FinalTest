import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';

import { fetchOwnerPromotions } from './api';
import type { OwnerPromotion } from './types';
import { useOwnerPromotions } from './useOwnerPromotions';

let mockSession = { userId: 'owner-a', accessToken: 'token-a' };
jest.mock('@/features/auth/SessionProvider', () => ({
  useSession: () => ({ session: mockSession }),
}));
jest.mock('./api', () => ({ fetchOwnerPromotions: jest.fn() }));

it('does not show a previous owner’s promotions when switching to an owner with an empty list', async () => {
  const promo: OwnerPromotion = {
    id: 'promo-a',
    title: 'Ưu đãi của chủ A',
    description: '',
    discountType: 'PERCENT',
    discountValue: '10',
    minOrderVnd: '0',
    venueName: 'Cơ sở A',
    courtScope: 'Tất cả',
    timeWindow: '10:00–12:00',
    totalQuantity: 10,
    usedCount: 0,
    perCustomerLimit: 1,
    startDate: '2026-12-18',
    endDate: '2026-12-19',
    status: 'ACTIVE',
    updatedAt: '2026-12-18T00:00:00Z',
  };
  const ownerA = { items: [promo], totalUsed: 0, activeCount: 1, totalDiscountVnd: '0' };
  const ownerB = { items: [], totalUsed: 0, activeCount: 0, totalDiscountVnd: '0' };
  jest.mocked(fetchOwnerPromotions).mockResolvedValueOnce(ownerA).mockResolvedValueOnce(ownerB);
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }

  const { result, rerender } = await renderHook(useOwnerPromotions, { wrapper: Wrapper });
  await waitFor(() => expect(result.current.data).toEqual(ownerA));
  mockSession = { userId: 'owner-b', accessToken: 'token-b' };
  await rerender(undefined);
  expect(result.current.data).not.toEqual(ownerA);
  await waitFor(() => expect(result.current.data).toEqual(ownerB));
  expect(fetchOwnerPromotions).toHaveBeenLastCalledWith('token-b', undefined, expect.anything());
});
