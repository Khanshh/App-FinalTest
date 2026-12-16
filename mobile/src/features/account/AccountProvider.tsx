import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState, Linking, PermissionsAndroid, Platform } from 'react-native';

import { useSession } from '@/features/auth/SessionProvider';
import type { ThemeMode } from '@/theme/theme';
import {
  createOwnerPromotion,
  fetchAccountProfile,
  fetchOwnerPaymentQrs,
  fetchOwnerPromotions,
  saveOwnerPaymentQr,
  submitSupportTicket,
  updateAccountProfile,
  updateOwnerPromotion,
} from './api';
import { translate } from './i18n';
import { readJsonStorage, writeJsonStorage } from './storage';
import type {
  AccountRoleView,
  AccountStats,
  AppLanguage,
  OwnerPaymentQr,
  OwnerPromotion,
  PermissionState,
  PersistedPreferences,
  SupportCategory,
  SupportTicket,
  UserProfile,
} from './types';

const PREFS_KEY = 'shuttle.account.preferences';
const PROFILE_KEY = 'shuttle.account.profile';
const QR_KEY = 'shuttle.account.ownerQr';
const PROMOS_KEY = 'shuttle.account.ownerPromotions';

const DEFAULT_PREFS: PersistedPreferences = {
  language: 'vi',
  themeMode: 'light',
  notificationsEnabled: true,
  dateFormat: 'dd/mm/yyyy',
  currency: 'VND',
  timezone: 'GMT+7 (Việt Nam)',
};

const DEFAULT_PROFILE: UserProfile = {
  userId: 'demo-user-001',
  email: 'minh.nguyen@gmail.com',
  fullName: 'Nguyễn Minh',
  phone: '+84 912 345 678',
  phoneVerified: true,
  avatarUrl: null,
  dateOfBirth: '1994-05-12',
  area: 'Tân Bình, TP. HCM',
  gender: 'MALE',
  roles: ['CUSTOMER', 'OWNER'],
  isOwner: true,
};

const DEFAULT_STATS: AccountStats = {
  bookingsCount: 18,
  playHours: 42,
  favoriteVenues: 3,
  ownerBookingsCount: 128,
  ownerRevenueLabel: '14,2tr',
  occupancyPercent: 72,
  ownerVenueSummary: 'Tân Bình Arena · 6 sân đang hoạt động',
};

const DEFAULT_QR: OwnerPaymentQr = {
  id: 'qr-default-001',
  bankName: 'Vietcombank',
  accountNumber: '1901 2345 789 01',
  accountHolder: 'NGUYEN MINH CHU',
  qrImageUrl: 'https://img.vietqr.io/image/VCB-1901234578901-compact.png',
  isDefault: true,
  updatedAt: new Date().toISOString(),
};

const DEFAULT_PROMOTIONS: OwnerPromotion[] = [
  {
    id: 'promo-001',
    title: 'Giảm 20% khung giờ sáng',
    description: 'Áp dụng 06:00 – 10:00 · Đơn từ 150.000đ',
    discountType: 'PERCENT',
    discountValue: '20',
    minOrderVnd: '150000',
    venueName: 'Tân Bình Arena',
    courtScope: 'Tất cả 6 sân',
    timeWindow: '06:00 - 10:00',
    totalQuantity: 100,
    usedCount: 45,
    perCustomerLimit: 1,
    startDate: '2026-05-12',
    endDate: '2026-12-31',
    status: 'ACTIVE',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'promo-002',
    title: 'Giảm 50.000đ lần đặt đầu',
    description: 'Khách mới · Tất cả các sân',
    discountType: 'FIXED',
    discountValue: '50000',
    minOrderVnd: '120000',
    venueName: 'Tân Bình Arena',
    courtScope: 'Tất cả 6 sân',
    timeWindow: '06:00 - 22:00',
    totalQuantity: 50,
    usedCount: 12,
    perCustomerLimit: 1,
    startDate: '2026-05-01',
    endDate: '2026-12-31',
    status: 'ACTIVE',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'promo-003',
    title: 'Ưu đãi giải cầu lông cuối tuần',
    description: 'Dành cho khung giờ tối thứ 7 & CN',
    discountType: 'PERCENT',
    discountValue: '15',
    minOrderVnd: '200000',
    venueName: 'Tân Bình Arena',
    courtScope: 'Sân 1 - Sân 3',
    timeWindow: '18:00 - 22:00',
    totalQuantity: 80,
    usedCount: 0,
    perCustomerLimit: 2,
    startDate: '2026-12-20',
    endDate: '2027-01-15',
    status: 'UPCOMING',
    updatedAt: new Date().toISOString(),
  },
];

interface AccountContextValue {
  preferences: PersistedPreferences;
  t: (key: string) => string;
  setLanguage: (lang: AppLanguage) => Promise<void>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  toggleNotifications: (enabled: boolean) => Promise<void>;
  locationPermission: PermissionState;
  notificationPermission: PermissionState;
  requestLocationPermission: () => Promise<PermissionState>;
  refreshPermissions: () => Promise<void>;
  openDeviceSettings: () => Promise<void>;

  roleView: AccountRoleView;
  setRoleView: (role: AccountRoleView) => void;
  profile: UserProfile;
  stats: AccountStats;
  saveProfile: (patch: Partial<UserProfile>) => Promise<void>;
  refreshProfileAsOwner: () => Promise<void>;

  ownerQr: OwnerPaymentQr | null;
  saveOwnerQr: (next: Omit<OwnerPaymentQr, 'id' | 'updatedAt'> & { id?: string }) => Promise<void>;

  promotions: OwnerPromotion[];
  addPromotion: (promo: Omit<OwnerPromotion, 'id' | 'usedCount' | 'updatedAt'>) => Promise<void>;
  editPromotion: (id: string, patch: Partial<OwnerPromotion>) => Promise<void>;

  tickets: SupportTicket[];
  createTicket: (payload: {
    category: SupportCategory;
    subject: string;
    message: string;
    contactPhone?: string;
  }) => Promise<SupportTicket>;
}

const AccountContext = createContext<AccountContextValue | null>(null);

export function useAccount() {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error('AccountProvider is required');
  return ctx;
}

export function AccountProvider({ children }: PropsWithChildren) {
  const { session } = useSession();
  const [preferences, setPreferences] = useState<PersistedPreferences>(DEFAULT_PREFS);
  const [roleView, setRoleView] = useState<AccountRoleView>('CUSTOMER');
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [ownerQr, setOwnerQr] = useState<OwnerPaymentQr | null>(DEFAULT_QR);
  const [promotions, setPromotions] = useState<OwnerPromotion[]>(DEFAULT_PROMOTIONS);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [locationPermission, setLocationPermission] = useState<PermissionState>('undetermined');
  const [notificationPermission, setNotificationPermission] =
    useState<PermissionState>('undetermined');

  const refreshPermissions = useCallback(async () => {
    if (Platform.OS !== 'android') {
      return;
    }
    try {
      const hasLocation = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      );
      setLocationPermission(hasLocation ? 'granted' : 'undetermined');
    } catch {
      // Bỏ qua nếu môi trường test/thiết bị không hỗ trợ API quyền
    }
    try {
      const postNotif = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
      if (postNotif) {
        const hasNotif = await PermissionsAndroid.check(postNotif);
        setNotificationPermission(hasNotif ? 'granted' : 'undetermined');
      } else {
        setNotificationPermission('granted');
      }
    } catch {
      // Android cũ không cần xin POST_NOTIFICATIONS runtime
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [savedPrefs, savedProfile, savedQr, savedPromos] = await Promise.all([
        readJsonStorage<PersistedPreferences>(PREFS_KEY),
        readJsonStorage<UserProfile>(PROFILE_KEY),
        readJsonStorage<OwnerPaymentQr>(QR_KEY),
        readJsonStorage<OwnerPromotion[]>(PROMOS_KEY),
      ]);
      if (!active) return;
      if (savedPrefs) setPreferences({ ...DEFAULT_PREFS, ...savedPrefs });
      if (savedProfile) setProfile({ ...DEFAULT_PROFILE, ...savedProfile });
      if (savedQr) setOwnerQr(savedQr);
      if (savedPromos && savedPromos.length > 0) setPromotions(savedPromos);
    })();
    void refreshPermissions();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshPermissions();
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [refreshPermissions]);

  useEffect(() => {
    if (!session?.accessToken) return;
    let active = true;
    void (async () => {
      try {
        const remote = await fetchAccountProfile(session.accessToken);
        if (!active) return;
        setProfile((prev) => ({ ...prev, ...remote, email: remote.email || session.email }));
        if (remote.isOwner) {
          const [qrs, promoList] = await Promise.all([
            fetchOwnerPaymentQrs(session.accessToken).catch(() => []),
            fetchOwnerPromotions(session.accessToken).catch(() => null),
          ]);
          if (!active) return;
          if (qrs.length > 0) setOwnerQr(qrs[0]);
          if (promoList && promoList.items.length > 0) setPromotions(promoList.items);
        }
      } catch {
        if (active && session.email) {
          setProfile((prev) => ({ ...prev, email: session.email, userId: session.userId }));
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [session]);

  const setLanguage = useCallback(async (language: AppLanguage) => {
    setPreferences((prev) => {
      const next = { ...prev, language };
      void writeJsonStorage(PREFS_KEY, next);
      return next;
    });
  }, []);

  const setThemeMode = useCallback(async (themeMode: ThemeMode) => {
    setPreferences((prev) => {
      const next = { ...prev, themeMode };
      void writeJsonStorage(PREFS_KEY, next);
      return next;
    });
  }, []);

  const requestLocationPermission = useCallback(async (): Promise<PermissionState> => {
    if (Platform.OS !== 'android') {
      setLocationPermission('granted');
      return 'granted';
    }
    try {
      const result = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      );
      const next: PermissionState =
        result === PermissionsAndroid.RESULTS.GRANTED ? 'granted' : 'denied';
      setLocationPermission(next);
      return next;
    } catch {
      setLocationPermission('denied');
      return 'denied';
    }
  }, []);

  const toggleNotifications = useCallback(async (enabled: boolean) => {
    if (enabled && Platform.OS === 'android' && PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS) {
      try {
        const res = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        );
        const granted = res === PermissionsAndroid.RESULTS.GRANTED;
        setNotificationPermission(granted ? 'granted' : 'denied');
      } catch {
        // Giữ lại lựa chọn của người dùng kể cả khi máy không hiện popup quyền
      }
    }
    setPreferences((prev) => {
      const next = { ...prev, notificationsEnabled: enabled };
      void writeJsonStorage(PREFS_KEY, next);
      return next;
    });
  }, []);

  const openDeviceSettings = useCallback(async () => {
    await Linking.openSettings();
  }, []);

  const saveProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      const merged: UserProfile = {
        ...profile,
        ...patch,
        email: profile.email,
      };
      if (session?.accessToken) {
        try {
          const remote = await updateAccountProfile(session.accessToken, {
            fullName: merged.fullName,
            phone: merged.phone,
            avatarUrl: merged.avatarUrl,
            dateOfBirth: merged.dateOfBirth || undefined,
            area: merged.area,
            gender: merged.gender,
          });
          setProfile(remote);
          await writeJsonStorage(PROFILE_KEY, remote);
          return;
        } catch {
          // Lưu tạm local khi chưa kết nối được backend
        }
      }
      setProfile(merged);
      await writeJsonStorage(PROFILE_KEY, merged);
    },
    [profile, session?.accessToken],
  );

  const saveOwnerQr = useCallback(
    async (next: Omit<OwnerPaymentQr, 'id' | 'updatedAt'> & { id?: string }) => {
      const localRecord: OwnerPaymentQr = {
        id: next.id ?? ownerQr?.id ?? `qr-${Date.now()}`,
        bankName: next.bankName.trim(),
        accountNumber: next.accountNumber.trim(),
        accountHolder: next.accountHolder.trim().toUpperCase(),
        qrImageUrl: next.qrImageUrl,
        isDefault: next.isDefault,
        updatedAt: new Date().toISOString(),
      };
      if (session?.accessToken) {
        try {
          const remote = await saveOwnerPaymentQr(session.accessToken, {
            id: next.id,
            bankName: localRecord.bankName,
            accountNumber: localRecord.accountNumber,
            accountHolder: localRecord.accountHolder,
            qrImageUrl: localRecord.qrImageUrl,
            isDefault: localRecord.isDefault,
          });
          setOwnerQr(remote);
          await writeJsonStorage(QR_KEY, remote);
          return;
        } catch {
          // Lưu local khi offline
        }
      }
      setOwnerQr(localRecord);
      await writeJsonStorage(QR_KEY, localRecord);
    },
    [ownerQr?.id, session?.accessToken],
  );

  const addPromotion = useCallback(
    async (promo: Omit<OwnerPromotion, 'id' | 'usedCount' | 'updatedAt'>) => {
      const localPromo: OwnerPromotion = {
        ...promo,
        id: `promo-${Date.now()}`,
        usedCount: 0,
        updatedAt: new Date().toISOString(),
      };
      if (session?.accessToken) {
        try {
          const remote = await createOwnerPromotion(session.accessToken, promo);
          setPromotions((prev) => {
            const nextList = [remote, ...prev];
            void writeJsonStorage(PROMOS_KEY, nextList);
            return nextList;
          });
          return;
        } catch {
          // Lưu local khi offline
        }
      }
      setPromotions((prev) => {
        const nextList = [localPromo, ...prev];
        void writeJsonStorage(PROMOS_KEY, nextList);
        return nextList;
      });
    },
    [session?.accessToken],
  );

  const editPromotion = useCallback(
    async (id: string, patch: Partial<OwnerPromotion>) => {
      if (session?.accessToken) {
        try {
          const remote = await updateOwnerPromotion(session.accessToken, id, patch);
          setPromotions((prev) => {
            const nextList = prev.map((item) => (item.id === id ? remote : item));
            void writeJsonStorage(PROMOS_KEY, nextList);
            return nextList;
          });
          return;
        } catch {
          // Lưu local khi offline
        }
      }
      setPromotions((prev) => {
        const nextList = prev.map((item) =>
          item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item,
        );
        void writeJsonStorage(PROMOS_KEY, nextList);
        return nextList;
      });
    },
    [session?.accessToken],
  );

  const createTicket = useCallback(
    async (payload: {
      category: SupportCategory;
      subject: string;
      message: string;
      contactPhone?: string;
    }): Promise<SupportTicket> => {
      const localTicket: SupportTicket = {
        id: `ticket-${Date.now()}`,
        category: payload.category,
        subject: payload.subject.trim(),
        message: payload.message.trim(),
        contactPhone: payload.contactPhone ?? profile.phone,
        status: 'RECEIVED',
        createdAt: new Date().toISOString(),
      };
      if (session?.accessToken) {
        try {
          const remote = await submitSupportTicket(payload, session.accessToken);
          setTickets((prev) => [remote, ...prev]);
          return remote;
        } catch {
          // Lưu local khi offline
        }
      }
      setTickets((prev) => [localTicket, ...prev]);
      return localTicket;
    },
    [profile.phone, session?.accessToken],
  );

  const refreshProfileAsOwner = useCallback(async () => {
    if (session?.accessToken) {
      try {
        const remote = await fetchAccountProfile(session.accessToken);
        setProfile((prev) => ({
          ...prev,
          ...remote,
          email: remote.email || session.email,
          isOwner: true,
          roles: remote.roles.includes('OWNER') ? remote.roles : [...remote.roles, 'OWNER'],
        }));
        setRoleView('OWNER');
        return;
      } catch {
        // Fallback local khi offline
      }
    }
    setProfile((prev) => {
      const next: UserProfile = {
        ...prev,
        isOwner: true,
        roles: prev.roles.includes('OWNER') ? prev.roles : [...prev.roles, 'OWNER'],
      };
      void writeJsonStorage(PROFILE_KEY, next);
      return next;
    });
    setRoleView('OWNER');
  }, [session?.accessToken, session?.email]);

  const t = useCallback((key: string) => translate(preferences.language, key), [preferences.language]);

  const value = useMemo<AccountContextValue>(
    () => ({
      preferences,
      t,
      setLanguage,
      setThemeMode,
      toggleNotifications,
      locationPermission,
      notificationPermission,
      requestLocationPermission,
      refreshPermissions,
      openDeviceSettings,
      roleView,
      setRoleView,
      profile,
      stats: DEFAULT_STATS,
      saveProfile,
      refreshProfileAsOwner,
      ownerQr,
      saveOwnerQr,
      promotions,
      addPromotion,
      editPromotion,
      tickets,
      createTicket,
    }),
    [
      preferences,
      t,
      setLanguage,
      setThemeMode,
      toggleNotifications,
      locationPermission,
      notificationPermission,
      requestLocationPermission,
      refreshPermissions,
      openDeviceSettings,
      roleView,
      profile,
      saveProfile,
      refreshProfileAsOwner,
      ownerQr,
      saveOwnerQr,
      promotions,
      addPromotion,
      editPromotion,
      tickets,
      createTicket,
    ],
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}
