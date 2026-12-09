import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { IconButton } from 'react-native-paper';

import { theme } from '@/theme/theme';
import { useSession } from '@/features/auth/SessionProvider';
import { unreadQuery } from './api';

export function NotificationBell() {
  const { session } = useSession();
  const { data } = useQuery(unreadQuery(session?.userId, session?.accessToken));
  const count = data?.unreadCount ?? 0;
  return (
    <View>
      <IconButton icon="bell-outline" size={20} containerColor="#F3F5F4"
        iconColor={theme.colors.onSurface}
        accessibilityLabel={count > 0 ? `Thông báo, ${count} chưa đọc` : 'Thông báo'}
        onPress={() => router.push('/notifications')} />
      {count > 0 && <View pointerEvents="none" style={styles.dot} />}
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { position: 'absolute', right: 14, top: 12, width: 8, height: 8, borderRadius: 4,
    backgroundColor: theme.colors.primary, borderColor: theme.colors.surface, borderWidth: 1 },
});
