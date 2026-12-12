import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSession } from '@/features/auth/SessionProvider';
import { colors, Icon, Text, type IconName } from './presentation';

export function InboxNavigation({ gutter, onSwitchBox }: { gutter: number; onSwitchBox: () => void }) {
  const { session } = useSession();
  return (
    <View style={[styles.bottomNav, { paddingHorizontal: Math.max(8, gutter - 8) }]}>
      <NavItem icon="house" highlighted label="Trang chủ" onPress={() => router.replace(
        session ? '/home' : { pathname: '/', params: { screen: 'guest' } },
      )} />
      <NavItem icon="search" label="Tìm sân" onPress={() => router.replace('/venues')} />
      <NavItem icon="calendar-check" label="Lịch đặt" />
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
  const content = (
    <>
      <Icon source={icon} size={21} color={highlighted ? colors.accent : colors.muted} />
      <Text style={[styles.navLabel, highlighted && styles.navLabelActive]}>{label}</Text>
    </>
  );
  if (!onPress) return <View style={styles.navItem} accessibilityLabel={`${label}, chưa khả dụng`}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={active ? "Chuyển hộp thư khách hàng hoặc chủ sân" : label} onPress={onPress} style={styles.navItem}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bottomNav: {
    paddingTop: 11, paddingBottom: 5,
    borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.background,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  navItem: { flex: 1, alignItems: 'center', gap: 5 },
  navLabel: { textAlign: 'center', color: colors.muted, fontSize: 9.5, fontWeight: '500' },
  navLabelActive: { color: colors.accent, fontWeight: '600' },
});
