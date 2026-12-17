import { useEffect, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AccountProvider } from '@/features/account/AccountProvider';
import { PreferencesProvider, usePreferences } from '@/features/account/PreferencesProvider';
import { SessionProvider } from '@/features/auth/SessionProvider';
import { OwnerProvider } from '@/features/owner/OwnerProvider';
import { queryClient } from '@/lib/queryClient';
import { getAppTheme } from '@/theme/theme';

function ThemedShell({ children }: PropsWithChildren) {
  const { preferences } = usePreferences();
  return <PaperProvider theme={getAppTheme(preferences.themeMode)}>{children}</PaperProvider>;
}

export function AppProviders({ children }: PropsWithChildren) {
  useEffect(() => {
    focusManager.setFocused(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', (state) => {
      focusManager.setFocused(state === 'active');
    });
    return () => subscription.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <PreferencesProvider>
          <ThemedShell>
            <SessionProvider>
              <AccountProvider>
                <OwnerProvider>{children}</OwnerProvider>
              </AccountProvider>
            </SessionProvider>
          </ThemedShell>
        </PreferencesProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
