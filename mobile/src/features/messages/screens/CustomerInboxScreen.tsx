import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router, useNavigation } from 'expo-router';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { IconButton } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedbackState } from '@/components/FeedbackState';
import { BottomNav } from '@/components/BottomNav';
import { ApiError } from '@/lib/http';
import { useOptionalAccount } from '@/features/account/AccountProvider';
import { useOptionalTranslation } from '@/features/account/PreferencesProvider';
import { useSession } from '@/features/auth/SessionProvider';
import { MotionPressable } from '@/components/Motion';
import { pageHeading, fontFamily, spacing, useDesignColors } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { messageInboxKey, messagesApi, type Conversation } from '../api';

import { Icon, Text } from '../presentation';
import { SwipeableConversation } from '../SwipeableConversation';
import { useInboxDeletion } from '../useInboxDeletion';

type InboxFilter = 'all' | 'unread';
const filters: { key: InboxFilter; labelKey: string }[] = [
  { key: 'all', labelKey: 'messages.filterAll' },
  { key: 'unread', labelKey: 'messages.filterUnread' },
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
  const { horizontalInset: gutter } = usePageLayout({ spacing: 14 });
  const colors = useDesignColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { session } = useSession();
  const { t } = useOptionalTranslation();
  const account = useOptionalAccount();
  const client = useQueryClient();
  const navigation = useNavigation();
  const deletion = useInboxDeletion();
  const openingSupport = useRef(false);
  const currentUserId = useRef(session?.userId);
  useEffect(() => { currentUserId.current = session?.userId; }, [session?.userId]);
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
    mutationFn: ({ accessToken }: { accessToken: string; userId: string }) => messagesApi.openSupport(accessToken),
    onSuccess: (_, { userId }) => {
      void client.invalidateQueries({ queryKey: messageInboxKey(userId, 'customer') });
    },
    onSettled: () => { openingSupport.current = false; },
  });

  const conversations = useMemo(() => {
    const unique = new Map<string, Conversation>();
    for (const page of inbox.data?.pages ?? []) {
      for (const item of page.items) unique.set(item.id, item);
    }
    const term = normalize(search.trim());
    return [...unique.values()].filter(item => {
      if (filter === 'unread' && item.unreadCount === 0) return false;
      if (!term) return true;
      const haystack = normalize(`${conversationName(item)} ${item.lastMessage?.preview ?? ''}`);
      return haystack.includes(term);
    });
  }, [filter, inbox.data?.pages, search]);
  const unreadCount = [...new Map(
      (inbox.data?.pages ?? []).flatMap(page => page.items).map(item => [item.id, item]),
    ).values()].reduce((total, item) => total + item.unreadCount, 0);

  function openConversation(item: Conversation) {
    deletion.closeRow();
    router.push({
      pathname: '/messages/[conversationId]',
      params: { conversationId: item.id, ...(item.kind === 'SUPPORT' ? { kind: item.kind } : {}) },
    });
  }

  function loadMore() {
    if (inbox.hasNextPage && !inbox.isFetchingNextPage) void inbox.fetchNextPage();
  }

  function createSupport() {
    if (!session?.accessToken) {
      router.push({ pathname: '/', params: { screen: 'login' } });
      return;
    }
    if (openingSupport.current || support.isPending) return;
    deletion.closeRow();
    openingSupport.current = true;
    support.mutate({ accessToken: session.accessToken, userId: session.userId }, {
      onSuccess: ({ id, kind }, { userId }) => {
        if (currentUserId.current === userId && navigation.isFocused()) {
          router.navigate({ pathname: '/messages/[conversationId]', params: { conversationId: id, kind } });
        }
      },
    });
  }

  function openOwnerInbox() {
    router.push('/messages/owner');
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
              <Text accessibilityRole="header" style={styles.title}>{t('messages.title')}</Text>
              <IconButton
                icon={({ size, color }) => <Icon source="square-pen" size={size} color={color} />}
                size={17}
                style={styles.composeButton}
                containerColor={colors.surface}
                iconColor={colors.ink}
                accessibilityLabel={t('messages.supportTitle')}
                disabled={support.isPending}
                onPress={createSupport}
              />
            </View>

            {account?.profile.isOwner && <MotionPressable accessibilityRole="button" onPress={openOwnerInbox}
              style={{ minHeight: 48, justifyContent: 'center', marginBottom: 8 }}>
              <Text style={styles.previewUnread}>{t('account.switchToOwner')} →</Text>
            </MotionPressable>}
            <View style={styles.search}>
              <Icon source="search" size={15} color={colors.muted} />
              <TextInput
                accessibilityLabel={t('messages.searchPlaceholder')}
                placeholder={t('messages.searchPlaceholder')}
                value={search}
                onChangeText={setSearch}
                style={styles.searchInput}
                placeholderTextColor={colors.faint}
              />
            </View>

            <View style={styles.filters}>
              {filters.map(option => {
                const selected = filter === option.key;
                const baseLabel = t(option.labelKey);
                const label = option.key === 'unread' ? `${baseLabel}${unreadCount ? ` ${unreadCount}` : ''}` : baseLabel;
                return (
                  <Pressable
                    key={option.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => { deletion.closeRow(); setFilter(option.key); }}
                    style={[styles.filterChip, selected && styles.filterChipSelected]}
                  >
                    <Text style={[styles.filterText, selected && styles.filterTextSelected]}>{label}</Text>
                  </Pressable>
                );
              })}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('messages.support')}
                accessibilityState={{ busy: support.isPending, disabled: support.isPending }}
                disabled={support.isPending}
                onPress={createSupport}
                style={styles.filterChip}
              >
                {support.isPending && <ActivityIndicator size={12} color={colors.accent} />}
                <Text style={styles.filterText}>{t('messages.support')}</Text>
              </Pressable>
            </View>

            {support.isError && support.variables?.userId === session?.userId && (
              <FeedbackState kind="error" message={support.error.message} onRetry={createSupport} />
            )}
          </>
        )}
        renderItem={({ item }) => {
          const row = <ConversationRow styles={styles} tinted={item.unreadCount > 0} item={item} onPress={() => openConversation(item)} />;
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
        ListEmptyComponent={!session ? <FeedbackState kind="empty" icon="forum-outline" message={t('messages.loginRequired')} /> : inbox.isLoading ? (
          <FeedbackState kind="loading" />
        ) : inbox.isError && !inbox.data ? (
          <FeedbackState kind="error" message={errorText(inbox.error)} onRetry={() => void inbox.refetch()} />
        ) : <FeedbackState kind="empty" icon="forum-outline" message={t('messages.empty')} />}
        ListFooterComponent={inbox.isFetchingNextPage ? <FeedbackState kind="loading" /> : undefined}
        ListFooterComponentStyle={styles.footer}
        refreshing={inbox.isRefetching && !inbox.isFetchingNextPage}
        onRefresh={session ? () => void inbox.refetch() : undefined}
      />

      <BottomNav isGuest={!session} onActivePress={() => void openOwnerInbox()} />
    </SafeAreaView>
  );
}

function ConversationRow({ item, onPress, tinted, styles }: {
  tinted: boolean; item: Conversation; onPress: () => void; styles: ReturnType<typeof makeStyles>;
}) {
  const name = conversationName(item);
  const unread = item.unreadCount > 0;
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${item.lastMessage?.preview ?? 'Chưa có tin nhắn'}, ${item.unreadCount} tin chưa đọc`}
      onPress={onPress}
      style={styles.row}
    >
      <View style={[styles.avatar, !tinted && styles.avatarVenue]}>
        <Text style={styles.avatarText}>{item.kind === 'SUPPORT' ? 'SH' : initials(name)}</Text>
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
    </MotionPressable>
  );
}

const makeStyles = (colors: ReturnType<typeof useDesignColors>) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { marginTop: 8, marginBottom: 14, minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { ...pageHeading, color: colors.ink, flex: 1 },
  composeButton: { margin: 0, width: 48, height: 48 },
  search: {
    minHeight: 52, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center',
    gap: 9, backgroundColor: colors.raised, borderRadius: 14,
  },
  searchInput: { flex: 1, minWidth: 0, minHeight: 52, padding: 0, color: colors.ink, fontFamily: fontFamily.regular, fontSize: 16 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 14 },
  filterChip: {
    minHeight: 48, paddingHorizontal: 12, borderRadius: 9, backgroundColor: colors.surface,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  filterChipSelected: { backgroundColor: colors.accent },
  filterText: { textAlign: 'center', color: colors.muted, fontSize: 13, fontWeight: '600' },
  filterTextSelected: { color: colors.onAccent },
  list: { flex: 1 },
  listContent: { flexGrow: 1, paddingBottom: spacing.md },
  row: { minHeight: 78, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  avatarVenue: { backgroundColor: colors.surface },
  avatarText: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  rowCopy: { flex: 1, minWidth: 0, gap: 3 },
  rowTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  preview: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  previewUnread: { fontWeight: '500', color: colors.ink },
  rowRight: { minWidth: 42, alignItems: 'flex-end', gap: 6 },
  time: { color: colors.faint, fontSize: 12 },
  unreadBadge: {
    minWidth: 22, minHeight: 22, paddingHorizontal: 4, borderRadius: 9,
    backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center',
  },
  unreadBadgeText: { color: colors.onAccent, fontSize: 12, fontWeight: '600' },
  divider: { marginLeft: 62, height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  footer: { paddingVertical: spacing.sm },
});
