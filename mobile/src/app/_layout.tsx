import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import '@/config/env';
import { useAccount } from '@/features/account/AccountProvider';
import { useSession } from '@/features/auth/SessionProvider';
import { AppProviders } from '@/providers/AppProviders';
import { getAppTheme } from '@/theme/theme';

export { ErrorBoundary } from 'expo-router';

export default function RootLayout() {
  return (
    <AppProviders>
      <Navigation />
    </AppProviders>
  );
}

function Navigation() {
  const { session } = useSession();
  const { preferences, t } = useAccount();
  const activeTheme = getAppTheme(preferences.themeMode);

  return (
    <>
      <StatusBar style={preferences.themeMode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: activeTheme.colors.background },
          headerTintColor: activeTheme.colors.primary,
          headerTitleStyle: { color: activeTheme.colors.onBackground },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: activeTheme.colors.background },
        }}
      >
        <Stack.Protected guard={!session}>
          <Stack.Screen name="(public)/index" options={{ title: 'Sân Cầu' }} />
        </Stack.Protected>
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="home" options={{ title: 'Trang chủ' }} />
        </Stack.Protected>
        <Stack.Screen name="account/index" options={{ title: t('account.title') }} />
        <Stack.Screen name="account/owner" options={{ title: t('account.roleOwner') }} />
        <Stack.Screen name="account/owner-qr" options={{ title: t('qr.title') }} />
        <Stack.Screen name="account/language" options={{ title: t('lang.title') }} />
        <Stack.Screen name="account/profile" options={{ title: t('profile.title') }} />
        <Stack.Screen name="account/create-promotion" options={{ title: t('promo.createTitle') }} />
        <Stack.Screen name="account/owner-promotions" options={{ title: t('promo.listTitle') }} />
        <Stack.Screen name="account/settings" options={{ title: t('settings.title') }} />
        <Stack.Screen name="account/help" options={{ title: t('help.title') }} />
        <Stack.Screen name="venues/index" options={{ title: 'Tìm sân' }} />
        <Stack.Screen name="venues/[id]" options={{ title: 'Chi tiết cơ sở' }} />
        <Stack.Screen name="+not-found" options={{ title: 'Không tìm thấy' }} />
      </Stack>
    </>
  );
}
