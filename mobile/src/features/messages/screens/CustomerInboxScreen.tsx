import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Icon, IconButton, Text, TextInput } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedbackState } from '@/components/FeedbackState';
import { ApiError } from '@/lib/http';
import { useSession } from '@/features/auth/SessionProvider';
import { spacing } from '@/theme/theme';
import { messageInboxKey, messagesApi, type Conversation } from '../api';
import { customerPreviewConversations } from '../previewData';

const colors = {
  ink: '#0E1613',
  accent: '#0E7A5A',
  accentSoft: '#E9F5F0',
  muted: '#6D7C77',
  faint: '#9BA9A4',
  surface: '#FFFFFF',
  background: '#F5F7F6',
  line: '#E7EBE9',
};

type InboxFilter = 'all' | 'unread' | 'venue' | 'support';
const filters: { key: InboxFilter; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'unread', label: 'Chưa đọc' },
  { key: 'venue', label: 'Đặt sân' },
  { key: 'support', label: 'Hỗ trợ' },
];

function conversationName(item: Conversation) {
  if (item.kind === 'SUPPORT') return 'Shuttle · Hỗ trợ';
  return item.venue?.name || item.otherParticipant?.displayName || 'Cơ sở';
}

function initials(name: string) {
  return name.split(/[\s·]+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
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
  if (error instanceof ApiError && error.status === 403) return 'Tài khoản này chưa có quyền xem hộp thư khách hàng.';
  return error.message;
}

export function CustomerInboxScreen() {
  const { session, signInDevelopment } = useSession();
  const isPreview = __DEV__ && !session?.accessToken;
  const client = useQueryClient();
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [search, setSearch] = useState('');
  const key = messageInboxKey(session?.userId ?? 'signed-out', 'customer');
  const inbox = useInfiniteQuery({
    queryKey: key,
    enabled: Boolean(session?.accessToken),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => messagesApi.list(session!.accessToken, 'customer', pageParam, 50, signal),
    getNextPageParam: last => (last.page + 1) * last.size < last.totalElements ? last.page + 1 : undefined,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });
  const support = useMutation({
    mutationFn: () => messagesApi.openSupport(session!.accessToken),
    onSuccess: async conversation => {
      await client.invalidateQueries({ queryKey: key });
      router.push(`/messages/${conversation.id}`);
    },
  });

  const conversations = useMemo(() => {
    const unique = new Map<string, Conversation>();
    if (isPreview) {
      for (const item of customerPreviewConversations) unique.set(item.id, item);
    } else {
      for (const page of inbox.data?.pages ?? []) {
        for (const item of page.items) unique.set(item.id, item);
      }
    }
    const term = normalize(search.trim());
    return [...unique.values()].filter(item => {
      if (filter === 'unread' && item.unreadCount === 0) return false;
      if (filter === 'venue' && item.kind !== 'VENUE') return false;
      if (filter === 'support' && item.kind !== 'SUPPORT') return false;
      if (!term) return true;
      const haystack = normalize(`${conversationName(item)} ${item.lastMessage?.preview ?? ''}`);
      return haystack.includes(term);
    });
  }, [filter, inbox.data?.pages, isPreview, search]);
  const unreadCount = isPreview
    ? customerPreviewConversations.reduce((total, item) => total + item.unreadCount, 0)
    : [...new Map(
      (inbox.data?.pages ?? []).flatMap(page => page.items).map(item => [item.id, item]),
    ).values()].reduce((total, item) => total + item.unreadCount, 0);

  function openConversation(item: Conversation) {
    router.push(`/messages/${item.id}`);
  }

  function loadMore() {
    if (inbox.hasNextPage && !inbox.isFetchingNextPage) void inbox.fetchNextPage();
  }

  function createSupport() {
    if (!session?.accessToken || support.isPending) return;
    support.mutate();
  }

  async function openOwnerInbox() {
    if (__DEV__) await signInDevelopment('OWNER').catch(() => undefined);
    router.push('/messages/owner');
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>Tin nhắn</Text>
        <IconButton
          icon="square-edit-outline"
          size={19}
          containerColor={colors.surface}
          iconColor={colors.ink}
          accessibilityLabel="Nhắn với bộ phận hỗ trợ"
          disabled={!session || support.isPending}
          onPress={createSupport}
        />
        <IconButton
          icon="account-tie-outline"
          size={19}
          containerColor={colors.surface}
          iconColor={colors.ink}
          accessibilityLabel="Xem hộp thư chủ sân"
          onPress={() => void openOwnerInbox()}
        />
      </View>

      <View style={styles.search}>
        <Icon source="magnify" size={17} color={colors.muted} />
        <TextInput
          accessibilityLabel="Tìm sân hoặc chủ sân"
          placeholder="Tìm sân hoặc chủ sân"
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

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {filters.map(option => {
          const selected = filter === option.key;
          const label = option.key === 'unread' ? `${option.label}${unreadCount ? ` ${unreadCount}` : ''}` : option.label;
          return (
            <Pressable
              key={option.key}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setFilter(option.key)}
              style={[styles.filterChip, selected && styles.filterChipSelected]}
            >
              <Text style={[styles.filterText, selected && styles.filterTextSelected]}>{label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {support.isError && (
        <FeedbackState kind="error" message={errorText(support.error)} onRetry={() => support.mutate()} />
      )}
      {!isPreview && inbox.isLoading ? (
        <FeedbackState kind="loading" />
      ) : !isPreview && inbox.isError && !inbox.data ? (
        <FeedbackState kind="error" message={errorText(inbox.error)} onRetry={() => void inbox.refetch()} />
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => <ConversationRow item={item} onPress={() => openConversation(item)} />}
          ItemSeparatorComponent={() => <View style={styles.divider} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.25}
          ListEmptyComponent={<FeedbackState kind="empty" message="Chưa có hội thoại" />}
          ListFooterComponent={inbox.isFetchingNextPage ? <FeedbackState kind="loading" /> : undefined}
          ListFooterComponentStyle={styles.footer}
          refreshing={inbox.isRefetching && !inbox.isFetchingNextPage}
          onRefresh={() => void inbox.refetch()}
        />
      )}

      <View style={styles.bottomNav}>
        <NavItem icon="home-outline" label="Trang chủ" onPress={() => router.replace('/home')} />
        <NavItem icon="magnify" label="Tìm sân" />
        <NavItem icon="calendar-check-outline" label="Lịch đặt" />
        <NavItem icon="message-outline" label="Tin nhắn" active />
        <NavItem icon="account-outline" label="Tài khoản" />
      </View>
    </SafeAreaView>
  );
}

function ConversationRow({ item, onPress }: { item: Conversation; onPress: () => void }) {
  const name = conversationName(item);
  const unread = item.unreadCount > 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${item.lastMessage?.preview ?? 'Chưa có tin nhắn'}, ${item.unreadCount} tin chưa đọc`}
      onPress={onPress}
      style={styles.row}
    >
      <View style={[styles.avatar, item.kind === 'VENUE' && styles.avatarVenue]}>
        <Text style={styles.avatarText}>{initials(name)}</Text>
      </View>
      <View style={styles.rowCopy}>
        <Text numberOfLines={1} style={styles.rowTitle}>{name}</Text>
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
    </Pressable>
  );
}

function NavItem({
  icon,
  label,
  active = false,
  onPress,
}: {
  icon: string;
  label: string;
  active?: boolean;
  onPress?: () => void;
}) {
  const content = (
    <>
      <Icon source={icon} size={21} color={active ? colors.accent : colors.muted} />
      <Text style={[styles.navLabel, active && styles.navLabelActive]}>{label}</Text>
    </>
  );
  if (!onPress) return <View style={styles.navItem} accessibilityLabel={`${label}, chưa khả dụng`}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.navItem}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 48, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, color: colors.ink, fontSize: 24, fontWeight: '600' },
  search: {
    height: 42, marginHorizontal: 20, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center',
    gap: 9, backgroundColor: colors.surface, borderRadius: 12,
  },
  searchInput: { flex: 1, height: 42, paddingHorizontal: 0, backgroundColor: 'transparent' },
  searchContent: { minHeight: 42, paddingHorizontal: 0, fontSize: 12.5 },
  filters: { paddingHorizontal: 20, gap: 8, paddingBottom: 6 },
  filterChip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 9, backgroundColor: colors.surface },
  filterChipSelected: { backgroundColor: colors.ink },
  filterText: { color: colors.muted, fontSize: 11.5, fontWeight: '600' },
  filterTextSelected: { color: colors.background },
  listContent: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: spacing.md },
  row: { minHeight: 66, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  avatarVenue: { backgroundColor: colors.surface },
  avatarText: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  rowCopy: { flex: 1, gap: 4 },
  rowTitle: { color: colors.ink, fontSize: 13.5, fontWeight: '600' },
  preview: { color: colors.muted, fontSize: 11.5 },
  previewUnread: { color: colors.ink, fontWeight: '500' },
  rowRight: { minWidth: 42, alignItems: 'flex-end', gap: 6 },
  time: { color: colors.faint, fontSize: 10.5 },
  unreadBadge: {
    minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9,
    backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center',
  },
  unreadBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '600' },
  divider: { height: 1, backgroundColor: colors.line, marginLeft: 56 },
  footer: { paddingVertical: spacing.sm },
  bottomNav: {
    minHeight: 58, paddingHorizontal: 12, paddingTop: 11, paddingBottom: 5,
    borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.background,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  navItem: { flex: 1, alignItems: 'center', gap: 5 },
  navLabel: { color: colors.muted, fontSize: 9.5, fontWeight: '500' },
  navLabelActive: { color: colors.accent, fontWeight: '600' },
});
