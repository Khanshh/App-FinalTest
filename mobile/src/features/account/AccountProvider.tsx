import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState, Linking, PermissionsAndroid, Platform } from 'react-native';

import { useSession } from '@/features/auth/SessionProvider';
import { ApiError } from '@/lib/http';
import type { ThemeMode } from '@/theme/theme';
import {
  fetchAccountProfile,
  fetchOwnerPaymentQrs,
  saveOwnerPaymentQr,
  updateAccountProfile,
} from './api';
import { translate } from './i18n';
import { readJsonStorage, writeJsonStorage } from './storage';
import type {
  AccountRoleView,
  AccountStats,
  AppLanguage,
  OwnerPaymentQr,
  PermissionState,
  PersistedPreferences,
  UserProfile,
} from './types';

import { usePreferences } from './PreferencesProvider';

const PROFILE_KEY = 'shuttle.account.profile';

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

}

const AccountContext = createContext<AccountContextValue | null>(null);

export function useAccount() {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error('AccountProvider is required');
  return ctx;
}

export function AccountProvider({ children }: PropsWithChildren) {
  const { session } = useSession();
  const sessionToken = session?.accessToken;
  const sessionEmail = session?.email;
  const { preferences, updatePreferences } = usePreferences();
  const [roleView, setRoleView] = useState<AccountRoleView>('CUSTOMER');
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [loadedQr, setLoadedQr] = useState<{ ownerId: string; qr: OwnerPaymentQr | null } | null>(null);
  const qrSession = useRef({ ownerId: session?.userId, revision: 0 });
  const ownerQr = loadedQr && loadedQr.ownerId === session?.userId ? loadedQr.qr : null;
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
    void Promise.resolve().then(refreshPermissions);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshPermissions();
    });
    return () => {
      sub.remove();
    };
  }, [refreshPermissions]);

  useEffect(() => {
    let active = true;
    if (qrSession.current.ownerId !== session?.userId) {
      qrSession.current = { ownerId: session?.userId, revision: 0 };
    }
    if (!session?.accessToken) {
      void readJsonStorage<UserProfile>(PROFILE_KEY).then(saved => {
        if (active) setProfile(saved ? { ...DEFAULT_PROFILE, ...saved } : DEFAULT_PROFILE);
      });
      return () => { active = false; };
    }
    void (async () => {
      try {
        const remote = await fetchAccountProfile(session.accessToken);
        if (!active) return;
        setProfile((prev) => ({ ...prev, ...remote, email: remote.email || session.email }));
        if (remote.isOwner) {
          const qrConnection = qrSession.current;
          const qrRevision = qrConnection.revision;
          const qrs = await fetchOwnerPaymentQrs(session.accessToken).catch(() => null);
          if (!active) return;
          if (qrs && qrConnection === qrSession.current && qrRevision === qrConnection.revision) {
            setLoadedQr({ ownerId: session.userId, qr: qrs[0] ?? null });
          }
        }
      } catch {
        if (active && session.email) {
          setProfile(prev => prev.userId === session.userId ? prev : {
            userId: session.userId, email: session.email, fullName: '', phone: '', phoneVerified: false,
            avatarUrl: null, dateOfBirth: '', area: '', gender: 'MALE', roles: [], isOwner: false,
          });
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [session]);

  const setLanguage = useCallback(async (language: AppLanguage) => {
    await updatePreferences({ language });
  }, [updatePreferences]);

  const setThemeMode = useCallback(async (themeMode: ThemeMode) => {
    await updatePreferences({ themeMode });
  }, [updatePreferences]);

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
    await updatePreferences({ notificationsEnabled: enabled });
  }, [updatePreferences]);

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
      if (sessionToken) {
        const remote = await updateAccountProfile(sessionToken, {
          fullName: merged.fullName,
          phone: merged.phone,
          avatarUrl: merged.avatarUrl,
          dateOfBirth: merged.dateOfBirth || null,
          area: merged.area,
          gender: merged.gender,
        });
        setProfile(remote);
        return;
      }
      setProfile(merged);
      await writeJsonStorage(PROFILE_KEY, merged);
    },
    [profile, sessionToken],
  );

  const saveOwnerQr = useCallback(
    async (next: Omit<OwnerPaymentQr, 'id' | 'updatedAt'> & { id?: string }) => {
      if (!session?.accessToken) {
        throw new ApiError(translate(preferences.language, 'qr.signInRequired'), 'http', 401);
      }
      const current = qrSession.current;
      const qr = await saveOwnerPaymentQr(session.accessToken, {
        id: next.id,
        bankName: next.bankName.trim(),
        accountNumber: next.accountNumber.trim(),
        accountHolder: next.accountHolder.trim().toUpperCase(),
        qrImageUrl: next.qrImageUrl,
        isDefault: next.isDefault,
      });
      if (qrSession.current === current && current.ownerId === session.userId) {
        current.revision += 1;
        setLoadedQr({ ownerId: session.userId, qr });
      }
    },
    [session, preferences.language],
  );

  const refreshProfileAsOwner = useCallback(async () => {
    if (sessionToken) {
      try {
        const remote = await fetchAccountProfile(sessionToken);
        setProfile((prev) => ({
          ...prev,
          ...remote,
          email: remote.email || sessionEmail || prev.email,
        }));
        if (remote.isOwner) setRoleView('OWNER');
      } catch {
        // Keep the last profile confirmed by the server.
      }
      return;
    }
    if (!__DEV__) return;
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
  }, [sessionToken, sessionEmail]);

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
    ],
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}
