import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import '@/config/env';
import { AppProviders } from '@/providers/AppProviders';
import { theme } from '@/theme/theme';
import { useSession } from '@/features/auth/SessionProvider';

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
  const [fontsReady, fontError] = useFonts({
    LucideMessages: require('../../assets/fonts/LucideMessages.ttf'),
    BeVietnamRegular: require('../../assets/fonts/BeVietnamPro-Regular.ttf'),
    BeVietnamMedium: require('../../assets/fonts/BeVietnamPro-Medium.ttf'),
    BeVietnamSemiBold: require('../../assets/fonts/BeVietnamPro-SemiBold.ttf'),
  });
  if (!fontsReady && !fontError) return null;
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{
        headerStyle: { backgroundColor: theme.colors.background },
        headerTintColor: theme.colors.primary,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: theme.colors.background },
      }}>
        <Stack.Screen name="(public)/index" options={{ headerShown: false }} />
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="home" options={{ title: 'Trang chủ' }} />
        </Stack.Protected>
        <Stack.Screen name="messages/index" options={{ headerShown: false }} />
        <Stack.Screen name="messages/owner" options={{ headerShown: false }} />
        <Stack.Screen name="messages/[conversationId]" options={{ headerShown: false }} />
        <Stack.Screen name="+not-found" options={{ title: 'Không tìm thấy' }} />
      </Stack>
    </>
  );
}
