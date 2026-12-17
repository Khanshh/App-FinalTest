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
import { readJsonStorage, writeJsonStorage } from '@/features/account/storage';
import { useSession } from '@/features/auth/SessionProvider';
import {
  autoApproveOwnerApplication,
  createOwnerCourt,
  fetchMyOwnerApplications,
  fetchOwnerBookingDetail,
  fetchOwnerVenues,
  fetchOwnerVenueSchedule,
  submitOwnerApplication,
  updateOwnerApplication,
} from './api';
import type {
  OwnerApplication,
  OwnerApplicationPayload,
  OwnerBookingDetail,
  OwnerCourt,
  OwnerCourtCreatePayload,
  OwnerScheduleSlot,
  OwnerVenueSchedule,
  OwnerVenueSummary,
} from './types';

const DEFAULT_VENUES: OwnerVenueSummary[] = [
  {
    id: 'venue-tan-binh-arena',
    name: 'Tân Bình Arena',
    address: '145 Trường Chinh, P. Tân Hưng Thuận, Q.12',
    district: 'Q.12',
    contactPhone: '0912 345 678',
    courtCount: 6,
    activeCourtCount: 6,
    isActive: true,
    openingHour: 6,
    closingHour: 23,
  },
  {
    id: 'venue-phu-nhuan-sport',
    name: 'Phú Nhuận Sport',
    address: '82 Phan Xích Long, Q. Phú Nhuận',
    district: 'Q. Phú Nhuận',
    contactPhone: '0912 345 678',
    courtCount: 4,
    activeCourtCount: 4,
    isActive: true,
    openingHour: 6,
    closingHour: 22,
  },
];

function buildDefaultCourts(): OwnerCourt[] {
  const now = new Date().toISOString();
  const tanBinh: OwnerCourt[] = Array.from({ length: 6 }, (_, idx) => ({
    id: `court-tb-${idx + 1}`,
    venueId: 'venue-tan-binh-arena',
    name: `Sân ${idx + 1}`,
    courtCategory: idx % 2 === 0 ? 'Thảm tiêu chuẩn' : 'Sân đôi',
    description: null,
    hourlyPriceVnd: '120000',
    openingHour: 6,
    closingHour: 23,
    isActive: true,
    imageUrls: [],
    updatedAt: now,
  }));
  const phuNhuan: OwnerCourt[] = Array.from({ length: 4 }, (_, idx) => ({
    id: `court-pn-${idx + 1}`,
    venueId: 'venue-phu-nhuan-sport',
    name: `Sân ${idx + 1}`,
    courtCategory: 'Thảm tiêu chuẩn',
    description: null,
    hourlyPriceVnd: '110000',
    openingHour: 6,
    closingHour: 22,
    isActive: true,
    imageUrls: [],
    updatedAt: now,
  }));
  return [...tanBinh, ...phuNhuan];
}

function buildDemoBookings(dateIso: string): OwnerBookingDetail[] {
  const created = new Date(`${dateIso}T09:15:00+07:00`).toISOString();
  const paid = new Date(`${dateIso}T09:17:00+07:00`).toISOString();
  const reminded = new Date(`${dateIso}T16:00:00+07:00`).toISOString();
  return [
    {
      id: 'booking-demo-1800',
      bookingCode: 'SHT-2849',
      status: 'CONFIRMED',
      paymentStatus: 'PAID',
      customerName: 'Nguyễn Minh',
      customerPhone: '+84 912 345 678',
      venueId: 'venue-tan-binh-arena',
      venueName: 'Tân Bình Arena',
      courtId: 'court-tb-3',
      courtName: 'Sân 3',
      courtCategory: 'Thảm tiêu chuẩn',
      bookingDate: dateIso,
      startTime: '18:00',
      endTime: '19:30',
      playerCount: 4,
      totalPriceVnd: '180000',
      customerNote: 'Cho e mượn 2 ống cầu, mang giúp e thêm nước.',
      timeline: [
        { key: 'BOOKED', label: 'Khách đặt sân', timestamp: created },
        { key: 'PAID', label: 'Thanh toán thành công', timestamp: paid },
        { key: 'REMINDED', label: 'Nhắc khách trước 2 giờ', timestamp: reminded },
      ],
    },
    {
      id: 'booking-demo-1630',
      bookingCode: 'SHT-2841',
      status: 'CONFIRMED',
      paymentStatus: 'PAID',
      customerName: 'Trần Lan',
      customerPhone: '+84 908 221 445',
      venueId: 'venue-tan-binh-arena',
      venueName: 'Tân Bình Arena',
      courtId: 'court-tb-3',
      courtName: 'Sân 3',
      courtCategory: 'Thảm tiêu chuẩn',
      bookingDate: dateIso,
      startTime: '16:30',
      endTime: '17:30',
      playerCount: 4,
      totalPriceVnd: '120000',
      customerNote: 'Đến sớm 10 phút để khởi động.',
      timeline: [
        { key: 'BOOKED', label: 'Khách đặt sân', timestamp: created },
        { key: 'PAID', label: 'Thanh toán thành công', timestamp: paid },
        { key: 'REMINDED', label: 'Nhắc khách trước 2 giờ', timestamp: null },
      ],
    },
    {
      id: 'booking-demo-2030',
      bookingCode: 'SHT-2854',
      status: 'CONFIRMED',
      paymentStatus: 'PAID',
      customerName: 'Lê Huy',
      customerPhone: '+84 934 778 901',
      venueId: 'venue-tan-binh-arena',
      venueName: 'Tân Bình Arena',
      courtId: 'court-tb-3',
      courtName: 'Sân 3',
      courtCategory: 'Thảm tiêu chuẩn',
      bookingDate: dateIso,
      startTime: '20:30',
      endTime: '21:30',
      playerCount: 6,
      totalPriceVnd: '120000',
      customerNote: null,
      timeline: [
        { key: 'BOOKED', label: 'Khách đặt sân', timestamp: created },
        { key: 'PAID', label: 'Thanh toán thành công', timestamp: paid },
        { key: 'REMINDED', label: 'Nhắc khách trước 2 giờ', timestamp: null },
      ],
    },
    {
      id: 'booking-demo-2230',
      bookingCode: 'SHT-2860',
      status: 'CONFIRMED',
      paymentStatus: 'PAID',
      customerName: 'Phạm Trí',
      customerPhone: '+84 977 113 552',
      venueId: 'venue-tan-binh-arena',
      venueName: 'Tân Bình Arena',
      courtId: 'court-tb-3',
      courtName: 'Sân 3',
      courtCategory: 'Thảm tiêu chuẩn',
      bookingDate: dateIso,
      startTime: '22:30',
      endTime: '23:00',
      playerCount: 2,
      totalPriceVnd: '60000',
      customerNote: null,
      timeline: [
        { key: 'BOOKED', label: 'Khách đặt sân', timestamp: created },
        { key: 'PAID', label: 'Thanh toán thành công', timestamp: paid },
        { key: 'REMINDED', label: 'Nhắc khách trước 2 giờ', timestamp: null },
      ],
    },
  ];
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function formatMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function shortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : 'Khách';
}

interface OwnerContextValue {
  applications: OwnerApplication[];
  latestApplication: OwnerApplication | null;
  submitApplication: (payload: OwnerApplicationPayload) => Promise<OwnerApplication>;
  editApplication: (
    applicationId: string,
    payload: Partial<OwnerApplicationPayload>,
  ) => Promise<OwnerApplication>;
  autoApproveApplication: (applicationId: string) => Promise<OwnerApplication | null>;

  venues: OwnerVenueSummary[];
  selectedVenueId: string;
  setSelectedVenueId: (venueId: string) => void;
  getVenueSchedule: (venueId: string, dateIso: string, courtId?: string) => Promise<OwnerVenueSchedule>;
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
  const scope = session?.userId ?? 'demo';
  return <OwnerState key={scope} scope={scope}>{children}</OwnerState>;
}

function OwnerState({ children, scope }: PropsWithChildren<{ scope: string }>) {
  const { session } = useSession();
  const accessToken = session?.accessToken;
  const appsKey = `shuttle.owner.applications.${scope}`;
  const courtsKey = `shuttle.owner.courts.${scope}`;
  const { refreshProfileAsOwner } = useAccount();
  const [applications, setApplications] = useState<OwnerApplication[]>([]);
  const [venues, setVenues] = useState<OwnerVenueSummary[]>(!session && __DEV__ ? DEFAULT_VENUES : []);
  const [localCourts, setLocalCourts] = useState<OwnerCourt[]>(() => buildDefaultCourts());
  const [selectedVenueId, setSelectedVenueId] = useState<string>(DEFAULT_VENUES[0].id);
  const [cachedBookings, setCachedBookings] = useState<Record<string, OwnerBookingDetail>>({});

  useEffect(() => {
    let active = true;
    void (async () => {
      const [savedApps, savedCourts] = await Promise.all([
        readJsonStorage<OwnerApplication[]>(appsKey),
        readJsonStorage<OwnerCourt[]>(courtsKey),
      ]);
      if (!active) return;
      if (savedApps) setApplications(savedApps);
      if (savedCourts && savedCourts.length > 0) setLocalCourts(savedCourts);
    })();
    return () => {
      active = false;
    };
  }, [appsKey, courtsKey]);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    void (async () => {
      try {
        const remoteApps = await fetchMyOwnerApplications(accessToken);
        if (active && Array.isArray(remoteApps)) {
          setApplications(remoteApps);
          void writeJsonStorage(appsKey, remoteApps);
        }
      } catch {
        // Giữ dữ liệu local nếu backend chưa sẵn sàng
      }
      try {
        const overview = await fetchOwnerVenues(accessToken);
        if (active) {
          setVenues(overview.venues);
          setSelectedVenueId((prev) =>
            overview.venues.some((v) => v.id === prev) ? prev : (overview.venues[0]?.id ?? ''),
          );
        }
      } catch {
        // Giữ dữ liệu mẫu khi tài khoản chưa có cơ sở hoặc offline
      }
    })();
    return () => {
      active = false;
    };
  }, [accessToken, appsKey]);

  const submitApplication = useCallback(
    async (payload: OwnerApplicationPayload): Promise<OwnerApplication> => {
      if (accessToken) {
        const remote = await submitOwnerApplication(accessToken, payload);
        setApplications((prev) => {
          const next = [remote, ...prev];
          void writeJsonStorage(appsKey, next);
          return next;
        });
        return remote;
      }
      if (!__DEV__) throw new Error('Vui lòng đăng nhập để gửi hồ sơ.');
      const now = new Date().toISOString();
      const localApp: OwnerApplication = {
        id: `app-${Date.now()}`,
        applicationCode: `HS-${String(Date.now()).slice(-6)}`,
        applicantName: payload.applicantName.trim(),
        venueName: payload.venueName.trim(),
        hourlyPriceVnd: payload.hourlyPriceVnd.replace(/[^\d]/g, '') || '120000',
        address: payload.address.trim(),
        contactPhone: payload.contactPhone ?? null,
        attachments: payload.attachments,
        status: 'PENDING',
        rejectionReason: null,
        createdVenueId: null,
        createdAt: now,
        updatedAt: now,
        reviewedAt: null,
      };
      setApplications((prev) => {
        const next = [localApp, ...prev];
        void writeJsonStorage(appsKey, next);
        return next;
      });
      return localApp;
    },
    [accessToken, appsKey],
  );

  const editApplication = useCallback(
    async (
      applicationId: string,
      payload: Partial<OwnerApplicationPayload>,
    ): Promise<OwnerApplication> => {
      if (accessToken) {
        const remote = await updateOwnerApplication(accessToken, applicationId, payload);
        setApplications((prev) => {
          const next = prev.map((item) => (item.id === applicationId ? remote : item));
          void writeJsonStorage(appsKey, next);
          return next;
        });
        return remote;
      }
      let updated: OwnerApplication | null = null;
      setApplications((prev) => {
        const next = prev.map((item) => {
          if (item.id !== applicationId) return item;
          updated = {
            ...item,
            ...payload,
            hourlyPriceVnd:
              payload.hourlyPriceVnd !== undefined
                ? payload.hourlyPriceVnd.replace(/[^\d]/g, '') || item.hourlyPriceVnd
                : item.hourlyPriceVnd,
            status: 'PENDING',
            rejectionReason: null,
            updatedAt: new Date().toISOString(),
          };
          return updated;
        });
        void writeJsonStorage(appsKey, next);
        return next;
      });
      if (!updated) {
        throw new Error('Không tìm thấy hồ sơ để cập nhật.');
      }
      return updated;
    },
    [accessToken, appsKey],
  );

  const autoApproveApplication = useCallback(
    async (applicationId: string): Promise<OwnerApplication | null> => {
      if (!__DEV__) return null;
      const target = applications.find((item) => item.id === applicationId);
      if (!target) return null;
      if (target.status === 'APPROVED') return target;

      if (accessToken) {
        try {
          const remote = await autoApproveOwnerApplication(accessToken, applicationId);
          setApplications((prev) => {
            const next = prev.map((item) => (item.id === applicationId ? remote : item));
            void writeJsonStorage(appsKey, next);
            return next;
          });
          await refreshProfileAsOwner();
          try {
            const overview = await fetchOwnerVenues(accessToken);
            if (overview.venues.length > 0) {
              setVenues(overview.venues);
              if (remote.createdVenueId) {
                setSelectedVenueId(remote.createdVenueId);
              } else {
                setSelectedVenueId(overview.venues[0].id);
              }
            }
          } catch {
            // Bỏ qua nếu chưa tải lại được danh sách cơ sở
          }
          return remote;
        } catch {
          return null;
        }
      }

      const now = new Date().toISOString();
      const newVenueId = `venue-${Date.now()}`;
      const approvedLocal: OwnerApplication = {
        ...target,
        status: 'APPROVED',
        reviewedAt: now,
        updatedAt: now,
        createdVenueId: newVenueId,
      };
      setApplications((prev) => {
        const next = prev.map((item) => (item.id === applicationId ? approvedLocal : item));
        void writeJsonStorage(appsKey, next);
        return next;
      });
      const addressParts = target.address.split(',').map((p) => p.trim()).filter(Boolean);
      const district = addressParts.length > 1 ? addressParts[addressParts.length - 1] : target.address;
      const newVenue: OwnerVenueSummary = {
        id: newVenueId,
        name: target.venueName,
        address: target.address,
        district,
        contactPhone: target.contactPhone || '0912 345 678',
        courtCount: 1,
        activeCourtCount: 1,
        isActive: true,
        openingHour: 6,
        closingHour: 22,
      };
      const firstCourt: OwnerCourt = {
        id: `court-${Date.now()}`,
        venueId: newVenueId,
        name: 'Sân 1',
        courtCategory: 'Sân đôi',
        description: null,
        hourlyPriceVnd: target.hourlyPriceVnd,
        openingHour: 6,
        closingHour: 22,
        isActive: true,
        imageUrls: target.attachments,
        updatedAt: now,
      };
      setVenues((prev) => [newVenue, ...prev]);
      setLocalCourts((prev) => {
        const next = [firstCourt, ...prev];
        void writeJsonStorage(courtsKey, next);
        return next;
      });
      setSelectedVenueId(newVenueId);
      await refreshProfileAsOwner();
      return approvedLocal;
    },
    [accessToken, applications, appsKey, courtsKey, refreshProfileAsOwner],
  );

  const getVenueSchedule = useCallback(
    async (venueId: string, dateIso: string, courtId?: string): Promise<OwnerVenueSchedule> => {
      if (accessToken) {
        return fetchOwnerVenueSchedule(accessToken, venueId, { date: dateIso, courtId });
      }

      const venue = venues.find((v) => v.id === venueId) ?? venues[0];
      if (!venue) throw new Error('Không tìm thấy cơ sở.');
      const courts = localCourts.filter((c) => c.venueId === venue.id);
      const selectedCourt =
        (courtId ? courts.find((c) => c.id === courtId) : undefined) ??
        courts[2] ??
        courts[0] ??
        null;

      const demoBookings = buildDemoBookings(dateIso);
      setCachedBookings((prev) => {
        const next = { ...prev };
        for (const booking of demoBookings) {
          next[booking.id] = booking;
        }
        return next;
      });

      const slots: OwnerScheduleSlot[] = [];
      if (selectedCourt) {
        const startMin = Math.max(selectedCourt.openingHour, 16) * 60;
        const endMin = Math.min(selectedCourt.closingHour, 23) * 60;
        const courtBookings = demoBookings.filter((b) => b.courtId === selectedCourt.id);
        for (let cur = startMin; cur < endMin; cur += 30) {
          const slotStart = formatMinutes(cur);
          const slotEnd = formatMinutes(cur + 30);
          const match = courtBookings.find(
            (b) => toMinutes(b.startTime) <= cur && cur < toMinutes(b.endTime),
          );
          if (match) {
            slots.push({
              time: slotStart,
              endTime: slotEnd,
              status: 'BOOKED',
              priceVnd: selectedCourt.hourlyPriceVnd,
              bookingId: match.id,
              bookingCode: match.bookingCode,
              customerShortName: shortName(match.customerName),
              customerName: match.customerName,
            });
          } else {
            slots.push({
              time: slotStart,
              endTime: slotEnd,
              status: 'AVAILABLE',
              priceVnd: selectedCourt.hourlyPriceVnd,
              bookingId: null,
              bookingCode: null,
              customerShortName: null,
              customerName: null,
            });
          }
        }
      }

      const bookedCount = slots.filter((s) => s.status === 'BOOKED').length;
      const occupancy = slots.length > 0 ? Math.round((bookedCount / slots.length) * 100) : 0;

      return {
        venue: {
          ...venue,
          courtCount: courts.length,
          activeCourtCount: courts.filter((c) => c.isActive).length,
        },
        date: dateIso,
        selectedCourtId: selectedCourt?.id ?? null,
        courts,
        stats: {
          bookingsCount: 10,
          averageRevenueVnd: '147000',
          occupancyPercent: occupancy || 67,
        },
        slots,
      };
    },
    [accessToken, localCourts, venues],
  );

  const addCourt = useCallback(
    async (venueId: string, payload: OwnerCourtCreatePayload): Promise<OwnerCourt> => {
      if (accessToken) {
        const remote = await createOwnerCourt(accessToken, venueId, payload);
        setLocalCourts((prev) => {
          const next = [...prev, remote];
          void writeJsonStorage(courtsKey, next);
          return next;
        });
        setVenues((prev) =>
          prev.map((v) =>
            v.id === venueId
              ? {
                  ...v,
                  courtCount: v.courtCount + 1,
                  activeCourtCount: v.activeCourtCount + (remote.isActive ? 1 : 0),
                }
              : v,
          ),
        );
        return remote;
      }
      const localCourt: OwnerCourt = {
        id: `court-${Date.now()}`,
        venueId,
        name: payload.name.trim(),
        courtCategory: payload.courtCategory,
        description: payload.description?.trim() || null,
        hourlyPriceVnd: payload.hourlyPriceVnd.replace(/[^\d]/g, '') || '120000',
        openingHour: payload.openingHour,
        closingHour: payload.closingHour,
        isActive: payload.isActive,
        imageUrls: payload.imageUrls,
        updatedAt: new Date().toISOString(),
      };
      setLocalCourts((prev) => {
        const next = [...prev, localCourt];
        void writeJsonStorage(courtsKey, next);
        return next;
      });
      setVenues((prev) =>
        prev.map((v) =>
          v.id === venueId
            ? {
                ...v,
                courtCount: v.courtCount + 1,
                activeCourtCount: v.activeCourtCount + (localCourt.isActive ? 1 : 0),
              }
            : v,
        ),
      );
      return localCourt;
    },
    [accessToken, courtsKey],
  );

  const getBookingDetail = useCallback(
    async (bookingId: string): Promise<OwnerBookingDetail | null> => {
      if (accessToken) {
        try {
          return await fetchOwnerBookingDetail(accessToken, bookingId);
        } catch {
          return null;
        }
      }
      if (cachedBookings[bookingId]) {
        return cachedBookings[bookingId];
      }
      const todayIso = new Date().toISOString().slice(0, 10);
      const demo = buildDemoBookings(todayIso).find((b) => b.id === bookingId);
      return demo ?? buildDemoBookings(todayIso)[0];
    },
    [accessToken, cachedBookings],
  );

  const latestApplication = applications.length > 0 ? applications[0] : null;

  const value = useMemo<OwnerContextValue>(
    () => ({
      applications,
      latestApplication,
      submitApplication,
      editApplication,
      autoApproveApplication,
      venues,
      selectedVenueId,
      setSelectedVenueId,
      getVenueSchedule,
      addCourt,
      getBookingDetail,
    }),
    [
      applications,
      latestApplication,
      submitApplication,
      editApplication,
      autoApproveApplication,
      venues,
      selectedVenueId,
      getVenueSchedule,
      addCourt,
      getBookingDetail,
    ],
  );

  return <OwnerContext.Provider value={value}>{children}</OwnerContext.Provider>;
}
