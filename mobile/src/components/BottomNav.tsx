import { useRef } from 'react';
import { router, usePathname } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';

import { MotionPressable } from '@/components/Motion';
import { useOptionalTranslation } from '@/features/account/PreferencesProvider';
import { Icon as OutlineIcon, type IconName } from '@/features/messages/presentation';
import { fontFamily } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';

export type MainTab = 'home' | 'venues' | 'bookings' | 'messages' | 'account';

const TABS: { key: MainTab; icon: string; labelKey: string; route: '/home' | '/venues' | '/messages' | '/account' | '/bookings' }[] = [
  { key: 'home', icon: 'home-outline', labelKey: 'nav.home', route: '/home' },
  { key: 'venues', icon: 'magnify', labelKey: 'nav.venues', route: '/venues' },
  { key: 'bookings', icon: 'calendar-check-outline', labelKey: 'nav.bookings', route: '/bookings' },
  { key: 'messages', icon: 'chat-outline', labelKey: 'nav.messages', route: '/messages' },
  { key: 'account', icon: 'account-outline', labelKey: 'nav.account', route: '/account' },
];

const outlineIcons: Record<MainTab, IconName> = { home: 'house', venues: 'search', bookings: 'calendar-check', messages: 'message-circle', account: 'user-round' };

export function mainTabForPath(pathname: string): MainTab | undefined {
  if (pathname === '/') return 'home';
  const section = pathname.split('/')[1];
  if (section === 'booking') return 'bookings';
  if (section === 'owner') return 'account';
  return TABS.find(tab => tab.key === section)?.key;
}

export function BottomNav({ owner = false, isGuest = false, compact = false, outline = false }: {
  owner?: boolean;
  isGuest?: boolean;
  compact?: boolean;
  outline?: boolean;
}) {
  const active = mainTabForPath(usePathname());
  const openingInbox = useRef(false);
  const theme = useTheme();
  const { column } = usePageLayout({ inset: 12 });
  const { t } = useOptionalTranslation();

  function handlePress(tab: (typeof TABS)[number]) {
    if (tab.key === active) {
      return;
    }
    // A second tap can arrive before Expo Router commits the first replace.
    if (tab.key === 'messages') {
      if (openingInbox.current) return;
      openingInbox.current = true;
      setTimeout(() => { openingInbox.current = false; }, 650);
    }
    if (tab.key === 'home' && isGuest) {
      router.replace({ pathname: '/', params: { screen: 'guest' } });
      return;
    }
    if (isGuest && (tab.key === 'bookings' || tab.key === 'messages')) {
      router.replace({ pathname: '/', params: { screen: 'login' } });
      return;
    }
    router.replace(owner && tab.key === 'messages' ? '/messages/owner' : tab.route);
  }

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: theme.colors.background,
          borderTopColor: theme.colors.outlineVariant,
        },
      ]}
    >
      <View style={[column, styles.row, compact && { paddingTop: 11, paddingBottom: 4 }]}>
        {TABS.map((tab) => {
          const isActive = tab.key === active;
          const label = t(tab.labelKey);
          return (
            <MotionPressable
              key={tab.key}
              style={[styles.item, compact && { minHeight: 39 }]}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: isActive }}
              onPress={() => handlePress(tab)}
            >
              {compact || outline ? <OutlineIcon source={outlineIcons[tab.key]} size={21}
                color={isActive ? theme.colors.primary : theme.colors.onSurfaceVariant} /> : <Icon
                source={tab.icon}
                size={22}
                color={isActive ? theme.colors.primary : theme.colors.onSurfaceVariant}
              />}
              <Text
                style={[
                  styles.label,
                  { color: isActive ? theme.colors.primary : theme.colors.onSurfaceVariant },
                  isActive && styles.activeLabel,
                  compact && { fontSize: 9.5, lineHeight: 13, includeFontPadding: false, letterSpacing: 0 },
                ]}
              >
                {label}
              </Text>
            </MotionPressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { borderTopWidth: 1 },
  row: { flexDirection: 'row', paddingTop: 10, paddingBottom: 6 },
  item: { flex: 1, minWidth: 0, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 5 },
  label: { fontFamily: fontFamily.medium, fontSize: 10, textAlign: 'center' },
  activeLabel: { fontFamily: fontFamily.semibold },
});
