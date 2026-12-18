import type { PropsWithChildren } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { App, ConfigProvider } from 'antd';
import viVN from 'antd/locale/vi_VN';

import { SessionProvider } from '../features/auth/SessionProvider';
import { queryClient } from '../lib/queryClient';
import { shuttleTheme } from '../theme/theme';

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider locale={viVN} theme={shuttleTheme}>
        <App className="shuttle-app">
          <SessionProvider>{children}</SessionProvider>
        </App>
      </ConfigProvider>
    </QueryClientProvider>
  );
}
