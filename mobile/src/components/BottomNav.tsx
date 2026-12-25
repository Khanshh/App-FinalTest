import { useRef } from 'react';
import { router, usePathname } from 'expo-router';
import { createContext, useContext, useLayoutEffect, type PropsWithChildren } from 'react';
import { Canvas, Path } from '@shopify/react-native-skia';
import { Easing, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { buzz, Shuttle, unit } from './rally/Flight';
import { StyleSheet, View } from 'react-native';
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

// A tab route is replaced on every switch. Keep the live flight above the stack.
function useFlight() {
  const position = useSharedValue(-1);
  const progress = useSharedValue(1);
  const origin = useSharedValue(0);
  const target = useSharedValue(-1);
  return { position, progress, origin, target };
}
const TabFlight = createContext<ReturnType<typeof useFlight> | null>(null);
export function TabMotionProvider({ children }: PropsWithChildren) {
  return <TabFlight.Provider value={useFlight()}>{children}</TabFlight.Provider>;
}

function TabCursor({ index, width }: { index: number; width: number }) {
  const flight = useContext(TabFlight);
  const reduced = useContext(ReducedMotion);
  const { colors } = useTheme();
  const local = useFlight();
  const { position, progress, origin, target } = flight ?? local;
  const cell = width / TABS.length;
  useLayoutEffect(() => {
    const distance = Math.abs(position.value-index);
    if (position.value < 0 || reduced) {
      progress.set(1);
      position.set(index);
      target.set(index);
    } else if (target.value !== index) {
      origin.set(position.value);
      target.set(index);
      const config = { duration: 175+distance*30, easing: Easing.out(Easing.quad) };
      progress.set(0);
      progress.set(withTiming(1, config));
      position.set(withTiming(index, config));
    }
  }, [index, reduced, position, progress, target, origin]);
  const ball = useDerivedValue(() => {
    const dx = target.value-origin.value;
    const height = 6+Math.abs(dx)*2.5;
    const t = progress.value;
    return { x: (position.value+.5)*cell, y: 21-4*height*t*(1-t),
      angle: Math.atan2(4*height*(2*t-1), dx*cell), size: .53*unit((1-t)*9)*unit(t*10) };
  });
  const bar = useDerivedValue(() => {
    const x = (position.value+.5)*cell;
    const w = 16*unit((progress.value-.8)*5);
    return 'M'+(x-w)+' 21H'+(x+w);
  });
  return <Canvas style={{ width, height: 26, marginTop: -19 }}>
    <Shuttle pose={ball} color={colors.primary} />
    <Path path={bar} color={colors.primary} style="stroke" strokeCap="round" strokeWidth={3} />
  </Canvas>;
}

export function BottomNav({ owner = false, isGuest = false, onActivePress }: {
  owner?: boolean;
  onActivePress?: () => void;
  isGuest?: boolean;
  compact?: boolean;
  outline?: boolean;
}) {
  const quiet = useContext(ReducedMotion);
  const active = mainTabForPath(usePathname());
  const openingInbox = useRef(false);
  const theme = useTheme();
  const { column, contentWidth, gutter } = usePageLayout({ inset: 8 });
  const { t } = useOptionalTranslation();

  function handlePress(tab: (typeof TABS)[number]) {
    if (tab.key === active) {
      onActivePress?.();
      return;
    }
    // A second tap can arrive before Expo Router commits the first replace.
    if (tab.key === 'messages') {
      if (openingInbox.current) return;
      openingInbox.current = true;
      setTimeout(() => { openingInbox.current = false; }, 650);
    }
    if (!quiet) buzz();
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
          backgroundColor: theme.colors.surface,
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
  row: { flexDirection: 'row', paddingTop: 10, paddingBottom: 8 },
  item: { flex: 1, minWidth: 0, minHeight: 48, alignItems: 'center', gap: 3 },
  indicator: { width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label: { paddingHorizontal: 2, fontFamily: fontFamily.medium, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  activeLabel: { fontFamily: fontFamily.semibold },
});
