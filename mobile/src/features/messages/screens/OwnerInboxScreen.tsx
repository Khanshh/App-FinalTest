import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Icon, IconButton, Text, TextInput } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedbackState } from '@/components/FeedbackState';
import { ApiError } from '@/lib/http';
import { useSession } from '@/features/auth/SessionProvider';
import { spacing } from '@/theme/theme';
import { messageInboxKey, messagesApi, type Conversation } from '../api';
import { ownerPreviewConversations } from '../previewData';

const colors = {
  ink: '#0E1613',
  accent: '#0E7A5A',
  accentSoft: '#E9F5F0',
  muted: '#6D7C77',
  faint: '#9BA9A4',
  surface: '#FFFFFF',
  background: '#F5F7F6',
  line: '#E7EBE9',
  warning: '#A76316',
  warningSoft: '#FFF5E7',
};

type OwnerFilter = 'all' | 'pending' | 'replied';
const filters: { key: OwnerFilter; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'pending', label: 'Cần trả lời' },
  { key: 'replied', label: 'Đã phản hồi' },
];

function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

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
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Hôm qua';
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

function errorText(error: Error) {
  if (error instanceof ApiError && error.status === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.';
  if (error instanceof ApiError && error.status === 403) return 'Tài khoản này chưa có quyền xem hộp thư chủ sân.';
  return error.message;
}

export function OwnerInboxScreen() {
  const { session } = useSession();
  const isPreview = __DEV__ && !session?.accessToken;
  const [filter, setFilter] = useState<OwnerFilter>('all');
  const [search, setSearch] = useState('');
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
    if (isPreview) {
      for (const item of ownerPreviewConversations) unique.set(item.id, item);
    } else {
      for (const page of inbox.data?.pages ?? []) {
        for (const item of page.items) unique.set(item.id, item);
      }
    }
    const term = normalize(search.trim());
    return [...unique.values()].filter(item => {
      if (filter === 'pending' && !item.needsReply) return false;
      if (filter === 'replied' && item.needsReply) return false;
      if (!term) return true;
      return normalize(`${conversationName(item)} ${item.venue?.name ?? ''} ${item.lastMessage?.preview ?? ''}`).includes(term);
    });
  }, [filter, inbox.data?.pages, isPreview, search]);

  const loaded = isPreview
    ? ownerPreviewConversations
    : [...new Map(
      (inbox.data?.pages ?? []).flatMap(page => page.items).map(item => [item.id, item]),
    ).values()];
  const pendingCount = loaded.filter(item => item.needsReply).length;

  function loadMore() {
    if (inbox.hasNextPage && !inbox.isFetchingNextPage) void inbox.fetchNextPage();
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>KÊNH CHỦ SÂN</Text>
          <Text accessibilityRole="header" style={styles.title}>Tin nhắn</Text>
        </View>
        <View style={styles.headerIcon}><Icon source="message-text-outline" size={19} color={colors.accent} /></View>
        <IconButton
          icon="account-outline"
          size={19}
          iconColor={colors.ink}
          accessibilityLabel="Xem hộp thư khách hàng"
          onPress={() => router.push('/messages')}
        />
      </View>

      <View style={styles.search}>
        <Icon source="magnify" size={17} color={colors.muted} />
        <TextInput
          accessibilityLabel="Tìm khách hàng hoặc cơ sở"
          placeholder="Tìm khách hàng hoặc cơ sở"
          value={search}
          onChangeText={setSearch}
          mode="flat"
          underlineColor="transparent"
          activeUnderlineColor="transparent"
          style={styles.searchInput}
          contentStyle={styles.searchContent}
          placeholderTextColor={colors.faint}
        />
      </View>

      <View style={styles.replyNotice}>
        <View style={styles.noticeIcon}><Icon source="clock-outline" size={18} color={colors.warning} /></View>
        <View style={styles.noticeCopy}>
          <Text style={styles.noticeTitle}>
            {pendingCount > 0 && !inbox.hasNextPage
              ? `${pendingCount} khách đang chờ bạn phản hồi`
              : 'Ưu tiên phản hồi khách hàng'}
          </Text>
          <Text style={styles.noticeBody}>Trả lời sớm để khách kịp sắp xếp lịch đặt sân.</Text>
        </View>
        <Icon source="chevron-right" size={19} color={colors.warning} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {filters.map(option => {
          const selected = filter === option.key;
          return (
            <Pressable
              key={option.key}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setFilter(option.key)}
              style={[styles.filterChip, selected && styles.filterChipSelected]}
            >
              <Text style={[styles.filterText, selected && styles.filterTextSelected]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {!isPreview && inbox.isLoading ? (
        <FeedbackState kind="loading" />
      ) : !isPreview && inbox.isError && !inbox.data ? (
        <FeedbackState kind="error" message={errorText(inbox.error)} onRetry={() => void inbox.refetch()} />
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => <OwnerConversationRow item={item} onPress={() => router.push(`/messages/${item.id}`)} />}
          ItemSeparatorComponent={() => <View style={styles.divider} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.25}
          ListEmptyComponent={<FeedbackState kind="empty" message="Chưa có hội thoại với khách hàng" />}
          ListFooterComponent={inbox.isFetchingNextPage ? <FeedbackState kind="loading" /> : undefined}
          ListFooterComponentStyle={styles.footer}
          refreshing={inbox.isRefetching && !inbox.isFetchingNextPage}
          onRefresh={() => void inbox.refetch()}
        />
      )}
    </SafeAreaView>
  );
}

function OwnerConversationRow({ item, onPress }: { item: Conversation; onPress: () => void }) {
  const name = conversationName(item);
  const unread = item.unreadCount > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${item.lastMessage?.preview ?? 'Chưa có tin nhắn'}, ${item.needsReply ? 'cần phản hồi' : 'đã phản hồi'}`}
      onPress={onPress}
      style={styles.row}
    >
      <View style={[styles.avatar, item.needsReply && styles.avatarWaiting]}>
        <Text style={[styles.avatarText, item.needsReply && styles.avatarTextWaiting]}>{initials(name)}</Text>
      </View>
      <View style={styles.rowCopy}>
        <View style={styles.rowHeading}>
          <Text numberOfLines={1} style={[styles.rowTitle, unread && styles.rowTitleUnread]}>{name}</Text>
          {item.needsReply && <View style={styles.waitingDot} />}
        </View>
        <Text numberOfLines={1} style={[styles.preview, unread && styles.previewUnread]}>
          {item.lastMessage?.preview ?? 'Chưa có tin nhắn'}
        </Text>
        <Text numberOfLines={1} style={styles.venueName}>{item.venue?.name || 'Hội thoại đặt sân'}</Text>
      </View>
      <View style={styles.rowRight}>
        <Text style={styles.time}>{timeLabel(item.lastMessage?.createdAt ?? item.updatedAt)}</Text>
        {unread && (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadBadgeText}>{item.unreadCount > 99 ? '99+' : item.unreadCount}</Text>
          </View>
        )}
        {item.needsReply && <Text style={styles.replyLabel}>Cần trả lời</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 63, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerCopy: { gap: 3 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '700', letterSpacing: 1.15 },
  title: { color: colors.ink, fontSize: 23, fontWeight: '600' },
  headerIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  search: { height: 42, marginHorizontal: 20, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: colors.surface, borderRadius: 12 },
  searchInput: { flex: 1, height: 42, paddingHorizontal: 0, backgroundColor: 'transparent' },
  searchContent: { minHeight: 42, paddingHorizontal: 0, fontSize: 12.5 },
  replyNotice: { minHeight: 66, marginHorizontal: 20, marginTop: 13, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.warningSoft, borderRadius: 13 },
  noticeIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFE9C9' },
  noticeCopy: { flex: 1, gap: 3 },
  noticeTitle: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  noticeBody: { color: colors.muted, fontSize: 10.5 },
  filters: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 8, gap: 8 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 9, backgroundColor: colors.surface },
  filterChipSelected: { backgroundColor: colors.ink },
  filterText: { color: colors.muted, fontSize: 11.5, fontWeight: '600' },
  filterTextSelected: { color: colors.background },
  listContent: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: spacing.md },
  row: { minHeight: 77, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 11 },
  avatar: { width: 43, height: 43, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  avatarWaiting: { backgroundColor: colors.accentSoft },
  avatarText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  avatarTextWaiting: { color: colors.accent },
  rowCopy: { flex: 1, gap: 4 },
  rowHeading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowTitle: { flexShrink: 1, color: colors.ink, fontSize: 13, fontWeight: '500' },
  rowTitleUnread: { fontWeight: '700' },
  waitingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  preview: { color: colors.muted, fontSize: 11 },
  previewUnread: { color: colors.ink, fontWeight: '500' },
  venueName: { color: colors.faint, fontSize: 9.5 },
  rowRight: { minWidth: 52, alignItems: 'flex-end', gap: 5 },
  time: { color: colors.faint, fontSize: 10 },
  unreadBadge: { minWidth: 17, height: 17, paddingHorizontal: 4, borderRadius: 9, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  unreadBadgeText: { color: '#FFFFFF', fontSize: 9, fontWeight: '600' },
  replyLabel: { color: colors.warning, fontSize: 8.5, fontWeight: '600' },
  divider: { height: 1, backgroundColor: colors.line, marginLeft: 54 },
  footer: { paddingVertical: spacing.sm },
});
