import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/features/auth/SessionProvider';
import { fetchOwnerPromotions } from './api';

export const ownerPromotionsKey = (userId?: string) => ['owner-promotions', userId];

export function useOwnerPromotions() {
  const { session } = useSession();
  return useQuery({
    queryKey: ownerPromotionsKey(session?.userId),
    queryFn: ({ signal }) => fetchOwnerPromotions(session!.accessToken, undefined, signal),
    enabled: Boolean(session),
  });
}
