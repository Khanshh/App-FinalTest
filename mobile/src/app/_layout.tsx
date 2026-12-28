import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import '@/config/env';
import { TransitionLayer } from '@/components/rally/Transitions';
import { TabMotionProvider } from '@/components/BottomNav';
import { MotionPage, ReducedMotion, useSystemReducedMotion } from '@/components/Motion';
import { useAccount } from '@/features/account/AccountProvider';
import { useSession } from '@/features/auth/SessionProvider';
import { AppProviders } from '@/providers/AppProviders';
import { fontFamily, getAppTheme } from '@/theme/theme';

export { ErrorBoundary } from 'expo-router';

export default function RootLayout() {
  const reduced = useSystemReducedMotion();
  const [fontsReady, fontError] = useFonts({
    Anton: require('../../assets/fonts/anton.ttf'),
    VietnamRegular: require('../../assets/fonts/BeVietnamPro-Regular.ttf'),
    VietnamMedium: require('../../assets/fonts/BeVietnamPro-Medium.ttf'),
    VietnamBold: require('../../assets/fonts/BeVietnamPro-SemiBold.ttf'),
  });

  if (!fontsReady && !fontError) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ReducedMotion.Provider value={reduced}>
        <AppProviders>
          <TabMotionProvider>
            <Navigation />
          </TabMotionProvider>
        </AppProviders>
      </ReducedMotion.Provider>
    </GestureHandlerRootView>
  );
}

function Navigation() {
  const { preferences, t } = useAccount();
  const { session } = useSession();
  const activeTheme = getAppTheme(preferences.themeMode);
  const navigationTheme = activeTheme.dark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...navigationTheme, colors: {
      ...navigationTheme.colors, background: activeTheme.colors.background, card: activeTheme.colors.surface,
      primary: activeTheme.colors.primary, text: activeTheme.colors.onSurface, border: activeTheme.colors.outlineVariant,
    } }}>
      <TransitionLayer>
        <StatusBar style={preferences.themeMode === 'dark' ? 'light' : 'dark'} />
        <Stack
          screenLayout={({ children }) => <MotionPage>{children}</MotionPage>}
          screenOptions={{
            animation: 'none',
            headerStyle: { backgroundColor: activeTheme.colors.background },
            headerTintColor: activeTheme.colors.primary,
            headerTitleStyle: { fontFamily: fontFamily.editorial, fontSize: 22, color: activeTheme.colors.onBackground },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: activeTheme.colors.background },
          }}
        >
          <Stack.Screen name="(public)/index" options={{ headerShown: false }} />
          <Stack.Screen name="home" options={{ headerShown: false }} />
          <Stack.Screen name="notifications" options={{ headerShown: false }} />
          <Stack.Screen name="account/index" options={{ headerShown: false, title: t('account.title') }} />
          <Stack.Screen name="account/owner" options={{ title: t('account.roleOwner') }} />
          <Stack.Screen name="account/language" options={{ title: t('lang.title') }} />
          <Stack.Screen name="account/settings" options={{ title: t('settings.title') }} />
          <Stack.Screen name="account/help" options={{ title: t('help.title') }} />
          <Stack.Screen name="venues/index" options={{ headerShown: false }} />
          <Stack.Protected guard={Boolean(session)}>
            <Stack.Screen name="account/profile" options={{ title: t('profile.title'), headerBackButtonDisplayMode: 'minimal' }} />
            <Stack.Screen name="owner/apply" options={{ headerShown: false }} />
            <Stack.Screen name="owner/application-status" options={{ headerShown: false }} />
            <Stack.Screen name="owner/venues" options={{ headerShown: false }} />
            <Stack.Screen name="owner/courts/new" options={{ headerShown: false }} />
            <Stack.Screen name="owner/bookings/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="bookings/index" options={{ headerShown: false }} />
            <Stack.Screen name="bookings/detail/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="bookings/cancel/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="bookings/[bookingId]" options={{ headerShown: false }} />
            <Stack.Screen name="booking/[bookingId]" options={{ headerShown: false }} />
          </Stack.Protected>
          <Stack.Screen name="venues/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="venues/[id]/availability" options={{ headerShown: false }} />
          <Stack.Screen name="booking/confirm" options={{ headerShown: false }} />
          <Stack.Screen name="booking/select" options={{ headerShown: false }} />
          <Stack.Protected guard={Boolean(session)}>
            <Stack.Screen name="messages/index" options={{ headerShown: false }} />
            <Stack.Screen name="messages/owner" options={{ headerShown: false }} />
            <Stack.Screen name="messages/[conversationId]" options={{ headerShown: false }} />
          </Stack.Protected>
          <Stack.Screen name="+not-found" options={{ title: 'Không tìm thấy' }} />
        </Stack>
      </TransitionLayer>
    </ThemeProvider>
  );
}
