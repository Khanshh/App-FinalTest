import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';

import { useAccount } from '@/features/account/AccountProvider';
import { useSession } from '@/features/auth/SessionProvider';
import {
  createOwnerCourt,
  fetchMyOwnerApplications,
  fetchOwnerBookingDetail,
  fetchOwnerVenues,
  fetchOwnerVenueSchedule,
  submitOwnerApplication,
  updateOwnerApplication,
  updateCourtImages,
} from './api';
import type {
  OwnerApplication,
  OwnerApplicationPayload,
  OwnerBookingDetail,
  OwnerCourt,
  OwnerCourtCreatePayload,
  OwnerVenueSchedule,
  OwnerVenueSummary,
  OwnerVenuesOverview,
} from './types';

interface OwnerContextValue {
  applications: OwnerApplication[];
  loadingApplications: boolean;
  applicationsError: boolean;
  reloadApplications: () => void;
  overview?: OwnerVenuesOverview;
  loadingVenues: boolean;
  venuesError: boolean;
  reloadVenues: () => void;
  latestApplication: OwnerApplication | null;
  submitApplication: (payload: OwnerApplicationPayload) => Promise<OwnerApplication>;
  editApplication: (
    applicationId: string,
    payload: Partial<OwnerApplicationPayload>,
  ) => Promise<OwnerApplication>;

  venues: OwnerVenueSummary[];
  selectedVenueId: string;
  setSelectedVenueId: (venueId: string) => void;
  getVenueSchedule: (venueId: string, dateIso: string, courtId?: string) => Promise<OwnerVenueSchedule>;
  saveCourtImages: (venueId: string, courtId: string, urls: string[]) => Promise<void>;
  addCourt: (venueId: string, payload: OwnerCourtCreatePayload) => Promise<OwnerCourt>;
  getBookingDetail: (bookingId: string) => Promise<OwnerBookingDetail | null>;
}

const OwnerContext = createContext<OwnerContextValue | null>(null);

export function useOwner() {
  const ctx = useContext(OwnerContext);
  if (!ctx) throw new Error('OwnerProvider is required');
  return ctx;
}

export function useOptionalOwner() {
  return useContext(OwnerContext);
}

export function OwnerProvider({ children }: PropsWithChildren) {
  const { session } = useSession();
  return <OwnerState key={session?.userId ?? 'guest'}>{children}</OwnerState>;
}

function OwnerState({ children }: PropsWithChildren) {
  const { session } = useSession();
  const { profile, refreshProfileAsOwner } = useAccount();
  const client = useQueryClient();
  const token = session?.accessToken;
  const userId = session?.userId;
  const [selection, setSelectedVenueId] = useState('');
  const applicationsKey = useMemo(() => ['owner-applications', userId], [userId]);
  const venuesKey = useMemo(() => ['owner-venues', userId], [userId]);
  const applications = useQuery({
    queryKey: applicationsKey,
    enabled: Boolean(token),
    queryFn: () => fetchMyOwnerApplications(token!),
    refetchInterval: query => query.state.data?.some(item => item.status === 'PENDING') ? 15000 : false,
  });
  const latestApplication = applications.data?.[0] ?? null;
  const isOwner = profile.userId === userId && profile.isOwner;
  const overview = useQuery({
    queryKey: venuesKey,
    enabled: Boolean(token && isOwner),
    queryFn: () => fetchOwnerVenues(token!),
  });
  const venues = overview.data?.venues ?? [];
  const selectedVenueId = venues.some(item => item.id === selection) ? selection : venues[0]?.id ?? '';

  useEffect(() => {
    if (latestApplication?.status !== 'APPROVED') return;
    if (!isOwner) void refreshProfileAsOwner();
    else void client.invalidateQueries({ queryKey: venuesKey });
  }, [client, isOwner, latestApplication?.id, latestApplication?.status, refreshProfileAsOwner, venuesKey]);

  const requireToken = useCallback(() => {
    if (!token) throw new Error('Vui lòng đăng nhập để tiếp tục.');
    return token;
  }, [token]);

  async function refreshCourts(id: string) {
    await Promise.all([
      client.invalidateQueries({ queryKey: venuesKey }),
      client.invalidateQueries({ queryKey: ['owner-venue-schedule', userId, id] }),
      client.invalidateQueries({ queryKey: ['venue-detail', id] }),
      client.invalidateQueries({ queryKey: ['home-venues'] }),
      client.invalidateQueries({ queryKey: ['venue-search'] }),
      client.invalidateQueries({ queryKey: ['venue', id] }),
    ]);
  }

  function rememberApplication(application: OwnerApplication) {
    client.setQueryData<OwnerApplication[]>(applicationsKey, current => [
      application, ...(current ?? []).filter(item => item.id !== application.id),
    ]);
    return application;
  }

  const getVenueSchedule = useCallback((venueId: string, date: string, courtId?: string) =>
    fetchOwnerVenueSchedule(requireToken(), venueId, { date, courtId }), [requireToken]);
  const getBookingDetail = useCallback((bookingId: string) =>
    fetchOwnerBookingDetail(requireToken(), bookingId), [requireToken]);

  const value: OwnerContextValue = {
    applications: applications.data ?? [],
    latestApplication,
    loadingApplications: applications.isLoading,
    applicationsError: applications.isError,
    reloadApplications: () => void applications.refetch(),
    overview: overview.data,
    loadingVenues: overview.isLoading,
    venuesError: overview.isError,
    reloadVenues: () => void overview.refetch(),
    submitApplication: async payload => {
      const application = await submitOwnerApplication(requireToken(), payload);
      await client.cancelQueries({ queryKey: applicationsKey });
      return rememberApplication(application);
    },
    editApplication: async (id, payload) => {
      const application = await updateOwnerApplication(requireToken(), id, payload);
      await client.cancelQueries({ queryKey: applicationsKey });
      return rememberApplication(application);
    },
    venues, selectedVenueId, setSelectedVenueId, getVenueSchedule, getBookingDetail,
    saveCourtImages: async (id, courtId, urls) => {
      await updateCourtImages(requireToken(), id, courtId, urls);
      await refreshCourts(id);
    },
    addCourt: async (id, payload) => {
      const court = await createOwnerCourt(requireToken(), id, payload);
      await refreshCourts(id);
      return court;
    },
  };
  return <OwnerContext.Provider value={value}>{children}</OwnerContext.Provider>;
}
