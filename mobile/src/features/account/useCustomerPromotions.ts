import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/features/auth/SessionProvider';
import { fetchCustomerPromotions } from './api';

export const customerPromotionsKey = (userId?: string) => ['customer-promotions', userId];

export function useCustomerPromotions() {
  const { session } = useSession();
  return useQuery({
    queryKey: customerPromotionsKey(session?.userId),
    queryFn: ({ signal }) => fetchCustomerPromotions(session!.accessToken, signal),
    enabled: Boolean(session?.accessToken),
  });
}
