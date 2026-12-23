import { useContext, useEffect, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { ReducedMotion } from '@/components/Motion';
import { CourtIcon } from '@/components/CourtIcon';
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
  const reduced = useContext(ReducedMotion);
  const theme = getAppTheme(preferences.themeMode);
  return <PaperProvider settings={{ icon: CourtIcon }}
    theme={reduced ? { ...theme, animation: { ...theme.animation, scale: 0 } } : theme}>
    {children}
  </PaperProvider>;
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
