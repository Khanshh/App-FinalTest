import { useEffect, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AccountProvider, useAccount } from '@/features/account/AccountProvider';
import { SessionProvider } from '@/features/auth/SessionProvider';
import { OwnerProvider } from '@/features/owner/OwnerProvider';
import { queryClient } from '@/lib/queryClient';
import { getAppTheme, lightTheme } from '@/theme/theme';

function ThemedShell({ children }: PropsWithChildren) {
  const { preferences } = useAccount();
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
        <PaperProvider theme={lightTheme}>
          <SessionProvider>
            <AccountProvider>
              <OwnerProvider>
                <ThemedShell>{children}</ThemedShell>
              </OwnerProvider>
            </AccountProvider>
          </SessionProvider>
        </PaperProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
