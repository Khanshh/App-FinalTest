import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Alert, Pressable, SectionList, StyleSheet, View } from 'react-native';
import { Icon, IconButton, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MotionButton as Button } from '@/components/Motion';
import { FeedbackState } from '@/components/FeedbackState';
import { useSession } from '@/features/auth/SessionProvider';
import { ApiError } from '@/lib/http';
import { usePageLayout } from '@/theme/usePageLayout';
import { spacing, theme } from '@/theme/theme';
import { inboxKey, notificationsApi, unreadQuery, type InboxNotification } from '../api';

const { colors } = theme;
const icons: Record<string, string> = {
  booking: 'calendar-check-outline', payment: 'check-circle-outline', promotion: 'ticket-percent-outline',
  favorite: 'bell-outline', review: 'star-outline', system: 'creation-outline',
};

function errorText(error: Error) {
  if (error instanceof ApiError && error.status === 401) return 'Vui lòng đăng nhập để xem thông báo.';
  return error.message;
}

function timeLabel(value: string, today: Date) {
  const date = new Date(value);
  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Hôm qua';
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

export function NotificationsScreen() {
  const { column, gap } = usePageLayout();
  const client = useQueryClient();
  const { session } = useSession();
  const key = inboxKey(session?.userId);
  const count = useQuery(unreadQuery(session?.userId, session?.accessToken));
  const inbox = useInfiniteQuery({
    queryKey: [...key, 'list'],
    enabled: !!session,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => notificationsApi.list(session!.accessToken, pageParam, 20, signal),
    getNextPageParam: last => (last.page + 1) * last.size < last.totalElements ? last.page + 1 : undefined,
  });
  const mark = useMutation({
    mutationFn: async (id: string | null) => {
      if (!session) throw new Error('Vui lòng đăng nhập để xem thông báo.');
      if (id === null) await notificationsApi.readAll(session.accessToken);
      else await notificationsApi.read(session.accessToken, id);
    },
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => {
      if (!session) throw new Error('Vui lòng đăng nhập để xem thông báo.');
      return notificationsApi.delete(session.accessToken, id);
    },
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });

  function confirmDelete(item: InboxNotification) {
    Alert.alert('Xóa thông báo?', 'Thông báo sẽ không còn hiển thị trong hộp thư của bạn.', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Xóa', style: 'destructive', onPress: () => remove.mutate(item.id) },
    ]);
  }

  const today = new Date();
  const recent: InboxNotification[] = [];
  const earlier: InboxNotification[] = [];
  const seen = new Set<string>();
  for (const page of inbox.data?.pages ?? []) {
    for (const item of page.items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const group = new Date(item.createdAt).toDateString() === today.toDateString() ? recent : earlier;
      group.push(item);
    }
  }
  const sections = [
    { title: 'HÔM NAY', data: recent }, { title: 'TRƯỚC ĐÓ', data: earlier },
  ].filter(section => section.data.length > 0);

  function loadMore() {
    if (inbox.hasNextPage && !inbox.isFetching) void inbox.fetchNextPage();
  }

  function footer() {
    if (inbox.isFetchNextPageError) {
      return <FeedbackState kind="error" message={errorText(inbox.error)} onRetry={loadMore} />;
    }
    if (inbox.isFetchingNextPage) return <FeedbackState kind="loading" />;
    if (inbox.hasNextPage) return <Button onPress={loadMore}>Tải thêm</Button>;
    return sections.length > 0 ? <Text style={styles.end}>Bạn đã xem hết thông báo</Text> : undefined;
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={[column, styles.header]}>
        <IconButton icon="arrow-left" size={18} containerColor={colors.surface} iconColor={colors.onSurface}
          accessibilityLabel="Quay lại" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} />
        <Text variant="titleMedium" accessibilityRole="header" style={styles.title}>Thông báo</Text>
        <Button compact onPress={() => mark.mutate(null)} disabled={mark.isPending || !count.data?.unreadCount}>
          Đọc tất cả
        </Button>
      </View>
      {mark.isError && <FeedbackState kind="error" message={errorText(mark.error)}
        onRetry={() => mark.mutate(mark.variables)} />}
      {remove.isError && <FeedbackState kind="error" message={errorText(remove.error)}
        onRetry={() => remove.mutate(remove.variables)} />}
      {count.isError && inbox.isSuccess && <FeedbackState kind="error" message={errorText(count.error)}
        onRetry={() => void count.refetch()} />}
      {!session ? <FeedbackState kind="empty" message="Vui lòng đăng nhập để xem thông báo." /> :
        inbox.isPending ? <FeedbackState kind="loading" /> :
        inbox.isError && !inbox.isFetchNextPageError ? (
          <FeedbackState kind="error" message={errorText(inbox.error)}
            onRetry={() => { void inbox.refetch(); void count.refetch(); }} />
        ) : (
          <SectionList
            sections={sections} keyExtractor={item => item.id} stickySectionHeadersEnabled={false}
            contentContainerStyle={[column, styles.content]}
            renderSectionHeader={({ section }) => <Text style={styles.group}>{section.title}</Text>}
            renderItem={({ item }) => {
              const unread = item.readAt === null;
              const time = timeLabel(item.createdAt, today);
              return (
                <View style={[styles.row, { padding: gap }, unread && styles.unreadRow]}>
                <Pressable accessibilityRole="button" disabled={!unread || mark.isPending || remove.isPending}
                  accessibilityLabel={`${item.title}, ${unread ? 'chưa đọc' : 'đã đọc'}, ${item.body}, ${time}`}
                  onPress={() => mark.mutate(item.id)} style={styles.notification}>
                  <View style={[styles.tile, unread && styles.unreadTile]}>
                    <Icon source={icons[item.type] ?? 'bell-outline'} size={17}
                      color={unread ? colors.primary : colors.onSurfaceVariant} />
                  </View>
                  <View style={styles.copy}>
                    <Text variant="labelLarge" style={styles.itemTitle}>{item.title}</Text>
                    <Text variant="bodySmall" style={styles.muted}>{item.body}</Text>
                    <View style={styles.meta}>
                      <Text variant="labelSmall" style={styles.muted}>{time}</Text>
                      {unread && <View style={styles.dot} />}
                    </View>
                  </View>
                </Pressable>
                <IconButton icon="delete-outline" size={20} accessibilityLabel={`Xóa ${item.title}`}
                  disabled={mark.isPending || remove.isPending} onPress={() => confirmDelete(item)} />
                </View>
              );
            }}
            onEndReached={() => { if (!inbox.isFetchNextPageError) loadMore(); }}
            onEndReachedThreshold={0.2}
            ListEmptyComponent={<FeedbackState kind="empty" message="Chưa có thông báo" />}
            ListFooterComponent={footer()}
            ListFooterComponentStyle={styles.footer}
          />
        )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 4 },
  title: { flex: 1, color: colors.onSurface, fontSize: 18, fontWeight: '600' },
  content: { flexGrow: 1, paddingBottom: spacing.lg },
  group: { color: '#9BA9A4', fontSize: 11, fontWeight: '600', letterSpacing: 1,
    marginVertical: 10 },
  row: { flexDirection: 'row', gap: 10, marginBottom: 10, borderWidth: 1,
    borderRadius: 14, borderColor: colors.outlineVariant, alignItems: 'center' },
  notification: { flex: 1, flexDirection: 'row', gap: 10 },
  unreadRow: { backgroundColor: '#F3F5F4', borderColor: '#F3F5F4' },
  tile: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#F3F5F4' },
  unreadTile: { backgroundColor: '#E7F4EF' },
  copy: { flex: 1, gap: 3 },
  itemTitle: { fontWeight: '600', color: colors.onSurface },
  muted: { color: colors.onSurfaceVariant },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary },
  footer: { flexGrow: 1, justifyContent: 'flex-end' },
  end: { textAlign: 'center', color: colors.onSurfaceVariant, fontSize: 12, paddingVertical: spacing.md },
});
