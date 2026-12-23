import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedbackState } from '@/components/FeedbackState';
import { BottomNav } from '@/components/BottomNav';
import { ApiError } from '@/lib/http';
import { useSession } from '@/features/auth/SessionProvider';
import { MotionPressable } from '@/components/Motion';
import { pageHeading, spacing, useDesignColors } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { messageInboxKey, messagesApi, type Conversation } from '../api';

import { Icon, Text } from '../presentation';
import { SwipeableConversation } from '../SwipeableConversation';
import { useInboxDeletion } from '../useInboxDeletion';

type OwnerFilter = 'all' | 'pending' | 'replied';
const filters: { key: OwnerFilter; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'pending', label: 'Chưa trả lời' },
  { key: 'replied', label: 'Đã trả lời' },
];

function conversationName(item: Conversation) {
  return item.otherParticipant?.displayName || 'Khách hàng';
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

function timeLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const elapsedMinutes = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 60_000));
  if (elapsedMinutes < 60) return `${Math.max(1, elapsedMinutes)} phút`;
  const elapsedHours = Math.floor(elapsedMinutes / 60);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Hôm qua';
  if (elapsedMinutes < 24 * 60) return `${elapsedHours} giờ`;
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

function errorText(error: Error) {
  if (error instanceof ApiError && error.status === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.';
  if (error instanceof ApiError && error.status === 403) return 'Tài khoản này chưa có quyền xem hộp thư chủ sân.';
  return error.message;
}

export function OwnerInboxScreen() {
  const { horizontalInset: gutter } = usePageLayout({ spacing: 14 });
  const colors = useDesignColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { session } = useSession();
  const deletion = useInboxDeletion();
  const [filter, setFilter] = useState<OwnerFilter>('all');
  const key = messageInboxKey(session?.userId ?? 'signed-out', 'owner');
  const inbox = useInfiniteQuery({
    queryKey: key,
    enabled: Boolean(session?.accessToken),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => messagesApi.list(session!.accessToken, 'owner', pageParam, 100, signal),
    getNextPageParam: last => (last.page + 1) * last.size < last.totalElements ? last.page + 1 : undefined,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });

  const conversations = useMemo(() => {
    const unique = new Map<string, Conversation>();
    for (const page of inbox.data?.pages ?? []) {
      for (const item of page.items) unique.set(item.id, item);
    }
    return [...unique.values()].filter(item => {
      if (filter === 'pending' && !item.needsReply) return false;
      if (filter === 'replied' && item.needsReply) return false;
      return true;
    });
  }, [filter, inbox.data?.pages]);

  const loaded = [...new Map(
      (inbox.data?.pages ?? []).flatMap(page => page.items).map(item => [item.id, item]),
    ).values()];
  const pendingCount = loaded.filter(item => item.needsReply).length;

  function loadMore() {
    if (inbox.hasNextPage && !inbox.isFetchingNextPage) void inbox.fetchNextPage();
  }

  function openCustomerInbox() {
    router.push('/messages');
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      <FlatList
        data={conversations}
        keyExtractor={item => item.id}
        style={styles.list}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.listContent, { paddingHorizontal: gutter }]}
        ListHeaderComponent={(
          <>
            <View style={styles.header}>
              <Text accessibilityRole="header" style={styles.title}>Hộp thư chủ sân</Text>
              <MotionPressable accessibilityRole="button" onPress={openCustomerInbox}
                style={{ minHeight: 48, justifyContent: 'center', maxWidth: '45%' }}>
                <Text style={styles.noticeTitle}>Hộp thư khách →</Text>
              </MotionPressable>
            </View>

            <View style={styles.replyNotice}>
              <Icon source="clock-alert" size={16} color={colors.accent} />
              <Text style={styles.noticeTitle}>
                {!inbox.hasNextPage
                  ? `${pendingCount} khách đang chờ bạn phản hồi`
                  : 'Ưu tiên phản hồi khách hàng'}
              </Text>
            </View>

            <View style={styles.segments}>
              {filters.map(option => {
                const selected = filter === option.key;
                return (
                  <Pressable
                    key={option.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => { deletion.closeRow(); setFilter(option.key); }}
                    style={[styles.segment, selected && styles.segmentSelected]}
                  >
                    <Text style={[styles.filterText, selected && styles.filterTextSelected]}>{option.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
        renderItem={({ item }) => {
          const row = <OwnerConversationRow styles={styles} item={item} onPress={() => {
            deletion.closeRow();
            router.push(`/messages/${item.id}`);
          }} />;
          return session?.accessToken ? (
            <SwipeableConversation disabled={deletion.isPending} onSwipe={deletion.onSwipe} onDelete={() => deletion.confirm(item)}>
              {row}
            </SwipeableConversation>
          ) : row;
        }}
        ItemSeparatorComponent={() => <View style={styles.divider} />}
        onEndReached={loadMore}
        onScrollBeginDrag={deletion.closeRow}
        onEndReachedThreshold={0.25}
        ListEmptyComponent={!session ? <FeedbackState kind="empty" icon="forum-outline" message="Đăng nhập để xem tin nhắn." /> : inbox.isLoading ? (
          <FeedbackState kind="loading" />
        ) : inbox.isError && !inbox.data ? (
          <FeedbackState kind="error" message={errorText(inbox.error)} onRetry={() => void inbox.refetch()} />
        ) : <FeedbackState kind="empty" icon="forum-outline" message="Chưa có hội thoại với khách hàng" />}
        ListFooterComponent={inbox.isFetchingNextPage ? <FeedbackState kind="loading" /> : undefined}
        ListFooterComponentStyle={styles.footer}
        refreshing={inbox.isRefetching && !inbox.isFetchingNextPage}
        onRefresh={session ? () => void inbox.refetch() : undefined}
      />
      <BottomNav isGuest={!session} onActivePress={() => void openCustomerInbox()} />
    </SafeAreaView>
  );
}

function OwnerConversationRow({ item, onPress, styles }: {
  item: Conversation; onPress: () => void; styles: ReturnType<typeof makeStyles>;
}) {
  const name = conversationName(item);
  const unread = item.unreadCount > 0;
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${item.lastMessage?.preview ?? 'Chưa có tin nhắn'}, ${item.needsReply ? 'cần phản hồi' : 'đã phản hồi'}`}
      onPress={onPress}
      style={styles.row}
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initials(name)}</Text>
      </View>
      <View style={styles.rowCopy}>
        <View style={styles.rowHeading}>
          <Text numberOfLines={1} style={styles.rowTitle}>{name}</Text>
        </View>
        <Text numberOfLines={1} style={[styles.preview, unread && styles.previewUnread]}>
          {item.lastMessage?.preview ?? 'Chưa có tin nhắn'}
        </Text>
      </View>
      <View style={styles.rowRight}>
        <Text style={styles.time}>{timeLabel(item.lastMessage?.createdAt ?? item.updatedAt)}</Text>
        {unread && (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadBadgeText}>{item.unreadCount > 99 ? '99+' : item.unreadCount}</Text>
          </View>
        )}
      </View>
    </MotionPressable>
  );
}

const makeStyles = (colors: ReturnType<typeof useDesignColors>) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { ...pageHeading, color: colors.ink, flexShrink: 1 },
  replyNotice: { marginTop: 14, paddingHorizontal: 12, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.accentSoft, borderRadius: 14 },
  noticeTitle: { flex: 1, color: colors.accent, fontSize: 14, fontWeight: '600' },
  segments: { marginTop: 14, marginBottom: 14, flexDirection: 'row', gap: 4, padding: 4, backgroundColor: colors.surface, borderRadius: 14 },
  segment: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderRadius: 10 },
  segmentSelected: { backgroundColor: colors.accent },
  filterText: { textAlign: 'center', color: colors.muted, fontSize: 13, fontWeight: '500' },
  filterTextSelected: { color: colors.onAccent, fontWeight: '600' },
  list: { flex: 1 },
  listContent: { flexGrow: 1, paddingBottom: spacing.md },
  row: { minHeight: 78, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  avatarText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  rowCopy: { flex: 1, minWidth: 0, gap: 3 },
  rowHeading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowTitle: { flexShrink: 1, color: colors.ink, fontSize: 16, fontWeight: '600' },
  preview: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  previewUnread: { fontWeight: '500', color: colors.ink },
  rowRight: { minWidth: 52, alignItems: 'flex-end', gap: 5 },
  time: { color: colors.faint, fontSize: 12 },
  unreadBadge: { minWidth: 22, minHeight: 22, paddingHorizontal: 4, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  unreadBadgeText: { color: colors.onAccent, fontSize: 12, fontWeight: '600' },
  divider: { marginLeft: 62, height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  footer: { paddingVertical: spacing.sm },
});
