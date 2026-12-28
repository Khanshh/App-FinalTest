import { useMemo } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Alert, SectionList, StyleSheet, View } from 'react-native';
import { Icon, IconButton, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SectionTitle } from '@/components/CourtDetails';
import { MotionPressable, MotionButton as Button } from '@/components/Motion';
import { FeedbackState } from '@/components/FeedbackState';
import { useOptionalAccount } from '@/features/account/AccountProvider';
import { useOptionalTranslation } from '@/features/account/PreferencesProvider';
import { useSession } from '@/features/auth/SessionProvider';
import { ApiError } from '@/lib/http';
import { usePageLayout } from '@/theme/usePageLayout';
import { detailHeading, fontFamily, spacing, useDesignColors } from '@/theme/theme';
import { inboxKey, notificationsApi, unreadQuery, type InboxNotification } from '../api';
import { notificationTarget } from '../target';

const icons: Record<string, string> = {
  message: 'message-text-outline', booking: 'calendar-check-outline', payment: 'check-circle-outline',
  favorite: 'bell-outline', review: 'star-outline', system: 'creation-outline',
};

function errorText(error: Error) {
  if (error instanceof ApiError && error.status === 401) return 'Vui lòng đăng nhập để xem thông báo.';
  return error.message;
}

function timeLabel(value: string, today: Date) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Hôm qua';
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

export function NotificationsScreen() {
  const { column, gap } = usePageLayout({ spacing: 12 });
  const colors = useDesignColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const client = useQueryClient();
  const { session } = useSession();
  const { t } = useOptionalTranslation();
  const pushStatus = useOptionalAccount()?.pushStatus;
  const key = inboxKey(session?.userId);
  const count = useQuery(unreadQuery(session?.userId, session?.accessToken));
  const inbox = useInfiniteQuery({
    queryKey: [...key, 'list'],
    enabled: !!session,
    initialPageParam: 0,
    refetchInterval: 15_000,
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
    Alert.alert(t('notifications.deleteTitle'), t('notifications.deleteMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('notifications.deleteBtn'), style: 'destructive', onPress: () => remove.mutate(item.id) },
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
    { title: t('notifications.today'), data: recent }, { title: t('notifications.earlier'), data: earlier },
  ].filter(section => section.data.length > 0);

  function loadMore() {
    if (inbox.hasNextPage && !inbox.isFetching) void inbox.fetchNextPage();
  }

  function footer() {
    if (inbox.isFetchNextPageError) {
      return <FeedbackState kind="error" message={errorText(inbox.error)} onRetry={loadMore} />;
    }
    if (inbox.isFetchingNextPage) return <FeedbackState kind="loading" />;
    if (inbox.hasNextPage) return <Button onPress={loadMore}>{t('notifications.loadMore')}</Button>;
    return sections.length > 0 ? <Text style={styles.end}>{t('notifications.end')}</Text> : undefined;
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={[column, styles.header]}>
        <IconButton icon="arrow-left" size={18} style={styles.back} containerColor={colors.surface} iconColor={colors.ink}
          accessibilityLabel={t('common.back')} onPress={() => router.canGoBack() ? router.back() : router.replace('/')} />
        <Text variant="titleMedium" accessibilityRole="header" style={styles.title}>{t('notifications.title')}</Text>
        <Button compact onPress={() => mark.mutate(null)} disabled={mark.isPending || !count.data?.unreadCount}>
          {t('notifications.readAll')}
        </Button>
      </View>
      {session && pushStatus && !['active', 'syncing', 'signedOut'].includes(pushStatus) && (
        <MotionPressable accessibilityRole="button" onPress={() => router.push('/account/settings')}
          style={[column, styles.row, { backgroundColor: colors.accentSoft, paddingVertical: 12, gap }]}>
          <Icon source="bell-outline" size={20} color={colors.accent} />
          <Text style={[styles.copy, { color: colors.ink }]}>{t('settings.push.' + pushStatus)}</Text>
          <Icon source="chevron-right" size={18} color={colors.accent} />
        </MotionPressable>
      )}
      {mark.isError && <FeedbackState kind="error" message={errorText(mark.error)}
        onRetry={() => mark.mutate(mark.variables)} />}
      {remove.isError && <FeedbackState kind="error" message={errorText(remove.error)}
        onRetry={() => remove.mutate(remove.variables)} />}
      {count.isError && inbox.isSuccess && <FeedbackState kind="error" message={errorText(count.error)}
        onRetry={() => void count.refetch()} />}
      {!session ? <FeedbackState kind="empty" icon="bell-outline" message={t('notifications.loginRequired')} /> :
        inbox.isPending ? <FeedbackState kind="loading" /> :
        inbox.isError && !inbox.isFetchNextPageError ? (
          <FeedbackState kind="error" message={errorText(inbox.error)}
            onRetry={() => { void inbox.refetch(); void count.refetch(); }} />
        ) : (
          <SectionList
            sections={sections} keyExtractor={item => item.id} stickySectionHeadersEnabled={false}
            contentContainerStyle={[column, styles.content]}
            renderSectionHeader={({ section }) => <View style={styles.group}><SectionTitle>{section.title}</SectionTitle></View>}
            renderItem={({ item }) => {
              const unread = item.readAt === null;
              const target = notificationTarget(item);
              const time = timeLabel(item.createdAt, today);
              return (
                <View style={[styles.row, { padding: gap }, unread && styles.unreadRow]}>
                <MotionPressable accessibilityRole="button" disabled={(!unread && !target) || mark.isPending || remove.isPending}
                  accessibilityLabel={`${item.title}, ${unread ? 'chưa đọc' : 'đã đọc'}, ${item.body}, ${time}`}
                  onPress={() => {
                    if (unread) mark.mutate(item.id);
                    if (target) router.push(target);
                  }} style={styles.notification}>
                  <View style={[styles.tile, unread && styles.unreadTile]}>
                    <Icon source={icons[item.type] ?? 'bell-outline'} size={21}
                      color={unread ? colors.accent : colors.muted} />
                  </View>
                  <View style={styles.copy}>
                    <Text variant="labelLarge" style={styles.itemTitle}>{item.title}</Text>
                    <Text variant="bodyMedium" style={styles.muted}>{item.body}</Text>
                    <View style={styles.meta}>
                      <Text variant="labelSmall" style={styles.muted}>{time}</Text>
                      {unread && <View style={styles.dot} />}
                    </View>
                  </View>
                </MotionPressable>
                <IconButton icon="delete-outline" size={20} style={styles.back} iconColor={colors.muted} accessibilityLabel={`Xóa ${item.title}`}
                  disabled={mark.isPending || remove.isPending} onPress={() => confirmDelete(item)} />
                </View>
              );
            }}
            onEndReached={() => { if (!inbox.isFetchNextPageError) loadMore(); }}
            onEndReachedThreshold={0.2}
            ListEmptyComponent={<FeedbackState kind="empty" icon="bell-outline" message="Chưa có thông báo" />}
            ListFooterComponent={footer()}
            ListFooterComponentStyle={styles.footer}
          />
        )}
    </SafeAreaView>
  );
}

const makeStyles = (colors: ReturnType<typeof useDesignColors>) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingTop: 8, paddingBottom: 4 },
  back: { margin: 0, width: 48, height: 48 },
  title: { ...detailHeading, flex: 1, flexBasis: 100, color: colors.ink },
  content: { flexGrow: 1, paddingBottom: spacing.lg },
  group: { marginBottom: 12 },
  row: { flexDirection: 'row', gap: 4, marginBottom: 8, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line, alignItems: 'center' },
  notification: { flex: 1, minWidth: 0, flexDirection: 'row', gap: 10 },
  unreadRow: { backgroundColor: colors.raised, borderLeftWidth: 3, borderLeftColor: colors.accent },
  tile: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface },
  unreadTile: { backgroundColor: colors.accentSoft },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  itemTitle: { fontSize: 16, lineHeight: 22, fontFamily: fontFamily.semibold, color: colors.ink },
  muted: { color: colors.muted },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 3, backgroundColor: colors.accent },
  footer: { flexGrow: 1, justifyContent: 'flex-end' },
  end: { textAlign: 'center', color: colors.muted, fontSize: 12, paddingVertical: spacing.md },
});
