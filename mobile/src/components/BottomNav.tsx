import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';

import { MotionPressable } from '@/components/Motion';
import { fontFamily } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';

export type MainTab = 'home' | 'venues' | 'bookings' | 'messages' | 'account';

const TABS: { key: MainTab; icon: string; label: string; route?: '/home' | '/venues' | '/messages' | '/account' }[] = [
  { key: 'home', icon: 'home-outline', label: 'Trang chủ', route: '/home' },
  { key: 'venues', icon: 'magnify', label: 'Tìm sân', route: '/venues' },
  { key: 'bookings', icon: 'calendar-check-outline', label: 'Lịch đặt' },
  { key: 'messages', icon: 'chat-outline', label: 'Tin nhắn', route: '/messages' },
  { key: 'account', icon: 'account-outline', label: 'Tài khoản', route: '/account' },
];

export function BottomNav({ active, isGuest = false }: { active: MainTab; isGuest?: boolean }) {
  const theme = useTheme();
  const { column } = usePageLayout({ inset: 12 });

  function handlePress(tab: (typeof TABS)[number]) {
    if (tab.key === active || !tab.route) return;
    if (tab.key === 'home' && isGuest) {
      router.replace({ pathname: '/', params: { screen: 'guest' } });
      return;
    }
    if (tab.key === 'messages' && isGuest && !__DEV__) {
      router.replace({ pathname: '/', params: { screen: 'login' } });
      return;
    }
    router.replace(tab.route);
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
      <View style={[column, styles.row]}>
        {TABS.map((tab) => {
          const isActive = tab.key === active;
          const available = Boolean(tab.route);
          return (
            <MotionPressable
              key={tab.key}
              style={styles.item}
              accessibilityRole="button"
              accessibilityLabel={`${tab.label}${available ? '' : ', chưa khả dụng'}`}
              accessibilityState={{ selected: isActive }}
              onPress={() => handlePress(tab)}
            >
              <Icon
                source={tab.icon}
                size={22}
                color={isActive ? theme.colors.primary : theme.colors.onSurfaceVariant}
              />
              <Text
                style={[
                  styles.label,
                  { color: isActive ? theme.colors.primary : theme.colors.onSurfaceVariant },
                  isActive && styles.activeLabel,
                ]}
              >
                {tab.label}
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
