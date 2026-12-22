import { router, usePathname } from 'expo-router';
import { createContext, useContext, useLayoutEffect, useRef, useState, type PropsWithChildren, type RefObject } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import { MotionPressable, ReducedMotion } from '@/components/Motion';
import { useOptionalTranslation } from '@/features/account/PreferencesProvider';
import { Icon as OutlineIcon, type IconName } from '@/features/messages/presentation';
import { fontFamily } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';

export type MainTab = 'home' | 'venues' | 'bookings' | 'messages' | 'account';

const TABS: { key: MainTab; labelKey: string; route: '/home' | '/venues' | '/messages' | '/account' | '/bookings' }[] = [
  { key: 'home', labelKey: 'nav.home', route: '/home' },
  { key: 'venues', labelKey: 'nav.venues', route: '/venues' },
  { key: 'bookings', labelKey: 'nav.bookings', route: '/bookings' },
  { key: 'messages', labelKey: 'nav.messages', route: '/messages' },
  { key: 'account', labelKey: 'nav.account', route: '/account' },
];

const outlineIcons: Record<MainTab, IconName> = { home: 'house', venues: 'search', bookings: 'calendar-check', messages: 'message-circle', account: 'user-round' };

export function mainTabForPath(pathname: string): MainTab | undefined {
  if (pathname === '/') return 'home';
  const section = pathname.split('/')[1];
  if (section === 'booking') return 'bookings';
  if (section === 'owner') return 'account';
  return TABS.find(tab => tab.key === section)?.key;
}

// Router replaces each tab screen, so keep only the visual origin above the stack.
const PreviousTab = createContext<RefObject<number | null> | null>(null);

export function TabMotionProvider({ children }: PropsWithChildren) {
  const previousRef = useRef<number | null>(null);
  return <PreviousTab.Provider value={previousRef}>{children}</PreviousTab.Provider>;
}

function TabCursor({ index, width }: { index: number; width: number }) {
  const previousRef = useContext(PreviousTab);
  const reduced = useContext(ReducedMotion);
  const { colors } = useTheme();
  const [position] = useState(() => new Animated.Value(index));
  useLayoutEffect(() => {
    const from = previousRef?.current;
    if (previousRef) previousRef.current = index;
    if (reduced || from == null || from === index) {
      position.setValue(index);
      return;
    }
    position.setValue(from);
    const slide = Animated.timing(position, {
      toValue: index, easing: Easing.out(Easing.cubic), duration: 225,
      useNativeDriver: true, isInteraction: false,
    });
    slide.start();
    return () => slide.stop();
  }, [index, position, previousRef, reduced]);
  const cell = width / TABS.length;
  return <Animated.View pointerEvents="none" style={{
    position: 'absolute', top: -1, left: cell / 2 - 16, width: 32, height: 3,
    borderRadius: 2, backgroundColor: colors.primary,
    transform: [{ translateX: Animated.multiply(position, cell) }],
  }} />;
}

export function BottomNav({ isGuest = false, onActivePress }: {
  isGuest?: boolean;
  compact?: boolean;
  outline?: boolean;
  onActivePress?: () => void;
}) {
  const active = mainTabForPath(usePathname());
  const theme = useTheme();
  const { column, contentWidth, gutter } = usePageLayout({ inset: 8 });
  const { t } = useOptionalTranslation();

  function handlePress(tab: (typeof TABS)[number]) {
    if (tab.key === active) {
      onActivePress?.();
      return;
    }
    if (tab.key === 'home' && isGuest) {
      router.replace({ pathname: '/', params: { screen: 'guest' } });
      return;
    }
    if (isGuest && (tab.key === 'bookings' || tab.key === 'messages')) {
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
        {active && <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: gutter }}>
          <TabCursor index={TABS.findIndex(tab => tab.key === active)} width={contentWidth} />
        </View>}
        {TABS.map((tab) => {
          const isActive = tab.key === active;
          const label = t(tab.labelKey);
          return (
            <MotionPressable
              key={tab.key}
              style={styles.item}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityHint={isActive && onActivePress ? 'Chuyển hộp thư khách hàng hoặc chủ sân' : undefined}
              accessibilityState={{ selected: isActive }}
              onPress={() => handlePress(tab)}
            >
              <View style={styles.indicator}>
                <OutlineIcon source={outlineIcons[tab.key]} size={22}
                  color={isActive ? theme.colors.primary : theme.colors.onSurfaceVariant} />
              </View>
              <Text
                style={[
                  styles.label,
                  { color: isActive ? theme.colors.primary : theme.colors.onSurfaceVariant },
                  isActive && styles.activeLabel,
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
  wrapper: { borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', paddingTop: 7, paddingBottom: 6 },
  item: { flex: 1, minWidth: 0, minHeight: 48, alignItems: 'center', gap: 3 },
  indicator: { width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label: { paddingHorizontal: 2, fontFamily: fontFamily.medium, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  activeLabel: { fontFamily: fontFamily.semibold },
});
