import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { MotionPressable } from '@/components/Motion';
import { useSession } from '@/features/auth/SessionProvider';
import { useDesignColors } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { Icon, Text, type IconName } from './presentation';

export function InboxNavigation({ onSwitchBox }: { onSwitchBox: () => void }) {
  const { session } = useSession();
  const { horizontalInset } = usePageLayout({ inset: 12 });
  const colors = useDesignColors();
  return (
    <View style={[styles.bottomNav, {
      paddingHorizontal: horizontalInset, borderTopColor: colors.line, backgroundColor: colors.background,
    }]}>
      <NavItem icon="house" highlighted label="Trang chủ" onPress={() => router.replace(
        session ? '/home' : { pathname: '/', params: { screen: 'guest' } },
      )} />
      <NavItem icon="search" label="Tìm sân" onPress={() => router.replace('/venues')} />
      <NavItem icon="calendar-check" label="Lịch đặt" onPress={() => router.replace(
        session ? '/bookings' : { pathname: '/', params: { screen: 'login' } },
      )} />
      <NavItem icon="message-circle" label="Tin nhắn" active onPress={onSwitchBox} />
      <NavItem icon="user-round" label="Tài khoản" onPress={() => router.replace(
        session ? '/account' : { pathname: '/', params: { screen: 'login' } },
      )} />
    </View>
  );
}

function NavItem({
  icon,
  label,
  active = false,
  highlighted = active,
  onPress,
}: {
  icon: IconName;
  label: string;
  active?: boolean;
  highlighted?: boolean;
  onPress?: () => void;
}) {
  const colors = useDesignColors();
  const color = highlighted ? colors.accent : colors.muted;
  const content = (
    <>
      <Icon source={icon} size={21} color={color} />
      <Text style={[styles.navLabel, { color }, highlighted && styles.navLabelActive]}>{label}</Text>
    </>
  );
  if (!onPress) return <View style={styles.navItem} accessibilityLabel={`${label}, chưa khả dụng`}>{content}</View>;
  return (
    <MotionPressable accessibilityRole="button" accessibilityLabel={active ? 'Chuyển hộp thư khách hàng hoặc chủ sân' : label}
      onPress={onPress} style={styles.navItem}>
      {content}
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  bottomNav: {
    paddingTop: 10, paddingBottom: 6, borderTopWidth: 1,
    flexDirection: 'row', justifyContent: 'space-between',
  },
  navItem: { flex: 1, minWidth: 0, minHeight: 48, justifyContent: 'center', alignItems: 'center', gap: 5 },
  navLabel: { textAlign: 'center', fontSize: 10, fontWeight: '500' },
  navLabelActive: { fontWeight: '600' },
});
