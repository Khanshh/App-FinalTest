import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/features/auth/SessionProvider';
import { bookingsApi } from './api';

export function useBookingDetail(id: string) {
  const { session } = useSession();
  return useQuery({
    queryKey: ['booking-detail', session?.userId, id], enabled: !!session && !!id,
    queryFn: ({ signal }) => bookingsApi.detail(session!.accessToken, id, signal),
  });
}
