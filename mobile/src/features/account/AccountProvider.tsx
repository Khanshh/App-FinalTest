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
import { AppState, Linking, PermissionsAndroid, Platform } from 'react-native';

import { useSession } from '@/features/auth/SessionProvider';
import { usePushNotifications, type PushStatus } from '@/features/notifications/usePushNotifications';
import { ApiError } from '@/lib/http';
import type { ThemeMode } from '@/theme/theme';
import {
  fetchAccountProfile,
  updateAccountProfile,
} from './api';
import { translate } from './i18n';
import type {
  AccountRoleView,
  AppLanguage,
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
  pushStatus: PushStatus;
  requestLocationPermission: () => Promise<PermissionState>;
  refreshPermissions: () => Promise<void>;
  openDeviceSettings: () => Promise<void>;

  roleView: AccountRoleView;
  setRoleView: (role: AccountRoleView) => void;
  profile: UserProfile;
  saveProfile: (patch: Partial<UserProfile>) => Promise<void>;
  refreshProfileAsOwner: () => Promise<void>;
}

const AccountContext = createContext<AccountContextValue | null>(null);

export function useOptionalAccount() {
  return useContext(AccountContext);
}

export function useAccount() {
  const ctx = useOptionalAccount();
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
  const client = useQueryClient();
  const sessionToken = session?.accessToken;
  const sessionEmail = session?.email;
  const { preferences, updatePreferences } = usePreferences();
  const [roleView, setRoleView] = useState<AccountRoleView>('CUSTOMER');
  const profileKey = useMemo(() => ['account-profile', sessionId], [sessionId]);
  const { data: remoteProfile, refetch: reloadProfile } = useQuery({
    queryKey: profileKey,
    enabled: Boolean(sessionId && sessionToken),
    queryFn: ({ signal }) => fetchAccountProfile(sessionToken!, signal),
  });
  const profile = useMemo<UserProfile>(() => remoteProfile ?? ({
    userId: sessionId ?? '', email: sessionEmail ?? '', fullName: '', phone: '',
    phoneVerified: false, avatarUrl: null, dateOfBirth: '', area: '', gender: null,
    roles: [], isOwner: false,
  }), [remoteProfile, sessionEmail, sessionId]);
  const [locationPermission, setLocationPermission] = useState<PermissionState>('undetermined');
  const pushStatus = usePushNotifications(session, preferences.notificationsEnabled);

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
    await updatePreferences({ notificationsEnabled: enabled });
  }, [updatePreferences]);

  const openDeviceSettings = useCallback(async () => {
    await Linking.openSettings();
  }, []);

  const saveProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (sessionToken) {
        const remote = await updateAccountProfile(sessionToken, {
          fullName: patch.fullName,
          phone: patch.phone,
          avatarUrl: patch.avatarUrl,
          dateOfBirth: patch.dateOfBirth === '' ? null : patch.dateOfBirth,
          area: patch.area,
          gender: patch.gender,
        });
        await client.cancelQueries({ queryKey: profileKey });
        // Do not repopulate a signed-out user's cache after an in-flight upload.
        if (client.getQueryState(profileKey)) client.setQueryData(profileKey, remote);
        return;
      }
      throw new ApiError('Vui lòng đăng nhập để cập nhật hồ sơ.', 'http', 401);
    },
    [sessionToken, client, profileKey],
  );

  const refreshProfileAsOwner = useCallback(async () => {
    if (!sessionToken) return;
    const { data } = await reloadProfile();
    if (data?.isOwner) setRoleView('OWNER');
  }, [sessionToken, reloadProfile]);

  const t = useCallback((key: string) => translate(preferences.language, key), [preferences.language]);

  const value = useMemo<AccountContextValue>(
    () => ({
      preferences,
      t,
      setLanguage,
      setThemeMode,
      toggleNotifications,
      locationPermission,
      pushStatus,
      requestLocationPermission,
      refreshPermissions,
      openDeviceSettings,
      roleView,
      setRoleView,
      profile,
      saveProfile,
      refreshProfileAsOwner,
    }),
    [
      preferences,
      t,
      setLanguage,
      setThemeMode,
      toggleNotifications,
      locationPermission,
      pushStatus,
      requestLocationPermission,
      refreshPermissions,
      openDeviceSettings,
      roleView,
      profile,
      saveProfile,
      refreshProfileAsOwner,
    ],
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}
