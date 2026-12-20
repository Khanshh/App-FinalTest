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
import type {
  AccountRoleView,
  AppLanguage,
  OwnerPaymentQr,
  PermissionState,
  PersistedPreferences,
  UserProfile,
} from './types';

import { usePreferences } from './PreferencesProvider';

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
  return <AccountState key={session?.userId ?? 'guest'}>{children}</AccountState>;
}

function AccountState({ children }: PropsWithChildren) {
  const { session } = useSession();
  const sessionId = session?.userId;
  const sessionToken = session?.accessToken;
  const sessionEmail = session?.email;
  const { preferences, updatePreferences } = usePreferences();
  const [roleView, setRoleView] = useState<AccountRoleView>('CUSTOMER');
  const [profile, setProfile] = useState<UserProfile>({
    userId: sessionId ?? '', email: sessionEmail ?? '', fullName: '', phone: '',
    phoneVerified: false, avatarUrl: null, dateOfBirth: '', area: '', gender: null,
    roles: [], isOwner: false,
  });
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
    if (!sessionToken || !sessionId) return;
    void (async () => {
      try {
        const remote = await fetchAccountProfile(sessionToken);
        if (!active) return;
        setProfile((prev) => ({ ...prev, ...remote, email: remote.email || sessionEmail || prev.email }));
        if (remote.isOwner) {
          const qrConnection = qrSession.current;
          const qrRevision = qrConnection.revision;
          const qrs = await fetchOwnerPaymentQrs(sessionToken).catch(() => null);
          if (!active) return;
          if (qrs && qrConnection === qrSession.current && qrRevision === qrConnection.revision) {
            setLoadedQr({ ownerId: sessionId, qr: qrs[0] ?? null });
          }
        }
      } catch {
        // Keep only the profile confirmed for this session.
      }
    })();
    return () => {
      active = false;
    };
  }, [sessionToken, sessionId, sessionEmail]);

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
      if (sessionToken) {
        const remote = await updateAccountProfile(sessionToken, {
          ...(patch.fullName !== undefined && { fullName: patch.fullName }),
          ...(patch.phone !== undefined && { phone: patch.phone }),
          ...(patch.avatarUrl !== undefined && { avatarUrl: patch.avatarUrl }),
          ...(patch.dateOfBirth !== undefined && { dateOfBirth: patch.dateOfBirth || null }),
          ...(patch.area !== undefined && { area: patch.area }),
          ...(patch.gender !== undefined && { gender: patch.gender }),
        });
        setProfile(remote);
        return;
      }
      throw new ApiError('Vui lòng đăng nhập để cập nhật hồ sơ.', 'http', 401);
    },
    [sessionToken],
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
