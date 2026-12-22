import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { IconButton } from 'react-native-paper';

import { useDesignColors } from '@/theme/theme';
import { useSession } from '@/features/auth/SessionProvider';
import { unreadQuery } from './api';

export function NotificationBell() {
  const colors = useDesignColors();
  const { session } = useSession();
  const { data } = useQuery(unreadQuery(session?.userId, session?.accessToken));
  const count = data?.unreadCount ?? 0;
  return (
    <View>
      <IconButton icon="bell-outline" size={23} containerColor={colors.surface} style={styles.button}
        iconColor={colors.ink}
        accessibilityLabel={count > 0 ? `Thông báo, ${count} chưa đọc` : 'Thông báo'}
        onPress={() => router.push('/notifications')} />
      {count > 0 && <View pointerEvents="none" style={[styles.dot, { backgroundColor: colors.accent, borderColor: colors.surface }]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { margin: 0, width: 48, height: 48 },
  dot: { position: 'absolute', right: 8, top: 6, width: 10, height: 10, borderRadius: 5, borderWidth: 1 },
});
