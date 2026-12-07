import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import '@/config/env';
import { MotionPage, ReducedMotion, useSystemReducedMotion } from '@/components/Motion';
import { AppProviders } from '@/providers/AppProviders';
import { theme } from '@/theme/theme';

export { ErrorBoundary } from 'expo-router';

export default function RootLayout() {
  return (
    <AppProviders>
      <Navigation />
    </AppProviders>
  );
}

function Navigation() {
  const reduced = useSystemReducedMotion();
  return (
    <ReducedMotion.Provider value={reduced}>
      <StatusBar style="dark" />
      <Stack screenLayout={({ children }) => <MotionPage>{children}</MotionPage>} screenOptions={{
        animation: 'none',
        headerStyle: { backgroundColor: theme.colors.background },
        headerTintColor: theme.colors.primary,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: theme.colors.background },
      }}>
        <Stack.Screen name="(public)/index" options={{ headerShown: false }} />
        <Stack.Screen name="home" options={{ headerShown: false }} />
        <Stack.Screen name="notifications" options={{ headerShown: false }} />
        <Stack.Screen name="+not-found" options={{ title: 'Không tìm thấy' }} />
      </Stack>
    </ReducedMotion.Provider>
  );
}
