import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { IconButton } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedbackState } from '@/components/FeedbackState';
import { MotionPressable } from '@/components/Motion';
import { useSession } from '@/features/auth/SessionProvider';
import { ApiError, http } from '@/lib/http';
import type { Page } from '@/lib/apiTypes';
import { fontFamily, useDesignColors } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { messageInboxKey, messagesApi, type ChatMessage, type Conversation, type MessageHistory } from '../api';
import { getPreviewThread } from '../previewData';

import { Icon, Text } from '../presentation';

function makeMessageId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
    const value = Math.floor(Math.random() * 16);
    return (char === 'x' ? value : (value & 0x3) | 0x8).toString(16);
  });
}

function mergeMessages(...groups: ChatMessage[][]) {
  const unique = new Map<string, ChatMessage>();
  for (const message of groups.flat()) unique.set(message.id, message);
  return [...unique.values()].sort((a, b) => a.sequence - b.sequence);
}

function errorText(error: Error) {
  if (error instanceof ApiError && error.status === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.';
  if (error instanceof ApiError && error.status === 404) return 'Không tìm thấy hội thoại hoặc bạn không có quyền truy cập.';
  return error.message;
}

function formatTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function initials(name: string) {
  return name.split(/[\s·]+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

export function ChatScreen() {
  const [availableHeight, setAvailableHeight] = useState(0);
  const compact = availableHeight > 0 && availableHeight < 440;
  const { contentWidth, horizontalInset: gutter } = usePageLayout({ spacing: 12 });
  const colors = useDesignColors();
  const styles = makeStyles(colors);
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const id = Array.isArray(conversationId) ? conversationId[0] : conversationId;
  const { session } = useSession();
  const preview = useMemo(() => __DEV__ && !session?.accessToken ? getPreviewThread(id) : undefined, [id, session?.accessToken]);
  const isPreview = !!preview;
  const client = useQueryClient();
  const [text, setText] = useState('');
  const [pendingImage, setPendingImage] = useState<{ uri: string; mediaAssetId: string } | null>(null);
  const [previewDraft, setPreviewDraft] = useState<{ id: string; messages: ChatMessage[] }>();
  const readThrough = useRef(0);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const historyKey = ['messages', 'history', session?.userId, id] as const;

  const history = useInfiniteQuery({
    queryKey: historyKey,
    enabled: Boolean(id && session?.accessToken),
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam, signal }) => messagesApi.history(session!.accessToken, id!, {
      beforeSequence: pageParam,
      limit: 50,
    }, signal),
    getNextPageParam: page => page.hasMoreBefore ? page.oldestSequence ?? undefined : undefined,
    refetchInterval: 5_000,
    refetchIntervalInBackground: false,
  });

  useEffect(() => {
    readThrough.current = 0;
  }, [id, session?.userId]);

  const inboxConversation = useMemo(() => {
    if (preview) return preview.conversation;
    if (!id || !session) return undefined;
    for (const box of ['owner', 'customer'] as const) {
      const cached = client.getQueryData<InfiniteData<Page<Conversation>>>(messageInboxKey(session.userId, box));
      const match = cached?.pages.flatMap(page => page.items).find(item => item.id === id);
      if (match) return match;
    }
    return undefined;
  }, [client, id, preview, session]);

  const previewMessages = previewDraft?.id === id ? previewDraft?.messages : preview?.messages;
  const messages = useMemo(() => history.data
    ? mergeMessages(...history.data.pages.map(page => page.items))
    : isPreview ? previewMessages ?? [] : [], [history.data, isPreview, previewMessages]);
  const latestVisibleSequence = messages.at(-1)?.sequence;
  const latestHistorySequence = history.data?.pages[0]?.latestSequence;
  const previewUserId = isPreview ? 'preview-owner' : undefined;
  const currentUserId = session?.userId ?? previewUserId;
  const counterpart = messages.find(message => message.sender.id !== currentUserId)?.sender.displayName;
  const title = (preview && !preview.owner ? counterpart : undefined) || inboxConversation?.otherParticipant?.displayName || counterpart || 'Hội thoại';
  const memberKind = inboxConversation?.otherParticipant?.memberKind;
  const subtitle = id === 'preview' && isPreview
    ? 'Khách · 4 lượt đặt tại sân'
    : preview && !preview.owner ? (preview.conversation.kind === 'SUPPORT' ? 'Hỗ trợ' : 'Chủ sân')
    : memberKind === 'CUSTOMER'
      ? 'Khách hàng'
      : memberKind === 'OWNER'
        ? 'Chủ sân'
        : memberKind || 'Khách hàng';
  const contextLabel = id === 'preview' && isPreview
    ? 'Sân 3 · 19:30 – 21:00 hôm nay'
    : inboxConversation?.venue?.name || 'Trao đổi về đặt sân';
  const imageBase = http.defaults.baseURL ?? '';

  const invalidateInboxes = (userId: string) => Promise.all([
    client.invalidateQueries({ queryKey: messageInboxKey(userId, 'customer') }),
    client.invalidateQueries({ queryKey: messageInboxKey(userId, 'owner') }),
  ]);

  const removeConversation = useMutation({
    mutationFn: (throughSequence: number) => messagesApi.deleteConversation(session!.accessToken, id!, throughSequence),
    onSuccess: async () => {
      await client.resetQueries({ queryKey: historyKey });
      await invalidateInboxes(session!.userId);
      if (router.canGoBack()) router.back();
      else router.replace('/messages');
    },
    onError: error => Alert.alert('Không thể xóa đoạn chat', errorText(error)),
  });

  const removeMessage = useMutation({
    mutationFn: (messageId: string) => messagesApi.deleteMessage(session!.accessToken, id!, messageId),
    onSuccess: async (_, messageId) => {
      await client.cancelQueries({ queryKey: historyKey });
      client.setQueryData<InfiniteData<MessageHistory>>(historyKey, previous => previous && ({
        ...previous,
        pages: previous.pages.map(page => ({
          ...page,
          items: page.items.map(message => message.id === messageId
            ? { ...message, text: null, attachments: [], action: null, deletedAt: new Date().toISOString() }
            : message),
        })),
      }));
      await Promise.all([
        client.invalidateQueries({ queryKey: historyKey }),
        invalidateInboxes(session!.userId),
      ]);
    },
    onError: error => Alert.alert('Không thể thu hồi tin nhắn', errorText(error)),
  });

  const send = useMutation({
    mutationFn: (body: { clientMessageId: string; type: 'TEXT' | 'IMAGE'; text?: string; mediaAssetIds?: string[] }) =>
      messagesApi.send(session!.accessToken, id!, body),
    onSuccess: async message => {
      client.setQueryData<InfiniteData<MessageHistory>>(historyKey, previous => previous
        ? { ...previous, pages: previous.pages.map((page, index) => index === 0
          ? { ...page, items: mergeMessages(page.items, [message]) }
          : page) }
        : previous);
      setText('');
      if (message.type === 'IMAGE') setPendingImage(null);
      await invalidateInboxes(session!.userId);
    },
  });

  const markRead = useMutation({
    mutationFn: (sequence: number) => messagesApi.markRead(session!.accessToken, id!, sequence),
    onSuccess: async () => {
      await invalidateInboxes(session!.userId);
    },
  });

  const upload = useMutation({
    mutationFn: (image: { uri: string; name: string; type: string }) => messagesApi.uploadImage(session!.accessToken, image),
    onSuccess: (media, image) => setPendingImage({ uri: image.uri, mediaAssetId: media.id }),
  });

  useEffect(() => {
    if (!latestHistorySequence || latestHistorySequence <= readThrough.current || !session?.accessToken || !id) return;
    readThrough.current = latestHistorySequence;
    markRead.mutate(latestHistorySequence);
  }, [latestHistorySequence, id, markRead, session?.accessToken]);

  useEffect(() => {
    if (latestVisibleSequence === undefined) return;
    const frame = requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    return () => cancelAnimationFrame(frame);
  }, [latestVisibleSequence]);

  function sendText() {
    const value = text.trim();
    if (!value || !id || send.isPending) return;
    if (isPreview) {
      const current = previewMessages ?? [];
      setPreviewDraft({ id, messages: mergeMessages(current, [{
        id: makeMessageId(),
        sequence: current.reduce((latest, message) => Math.max(latest, message.sequence), 0) + 1,
        type: 'TEXT',
        sender: { id: 'preview-owner', displayName: 'Minh Anh', memberKind: 'OWNER' },
        text: value,
        attachments: [],
        action: null,
        createdAt: new Date().toISOString(),
      }]) });
      setText('');
      return;
    }
    if (!session?.accessToken) return;
    send.mutate({ type: 'TEXT', text: value, clientMessageId: makeMessageId() });
  }

  async function chooseImage() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (result.canceled || !result.assets[0] || !session?.accessToken || upload.isPending) return;
    const asset = result.assets[0];
    const type = asset.mimeType ?? 'image/jpeg';
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) {
      Alert.alert('Định dạng chưa hỗ trợ', 'Hãy chọn ảnh JPEG, PNG hoặc WebP.');
      return;
    }
    upload.mutate({ uri: asset.uri, name: asset.fileName || `message.${type.split('/')[1]}`, type });
  }

  function sendImage() {
    if (!pendingImage || !id || !session?.accessToken || send.isPending) return;
    send.mutate({ type: 'IMAGE', mediaAssetIds: [pendingImage.mediaAssetId], clientMessageId: makeMessageId() });
  }

  function confirmConversationDeletion() {
    const latestPage = history.data?.pages[0];
    if (!latestPage || removeConversation.isPending) return;
    Alert.alert('Xóa đoạn chat?', 'Lịch sử đến thời điểm này sẽ biến mất ở phía bạn. Đoạn chat sẽ hiện lại khi có tin nhắn mới.', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Xóa đoạn chat', style: 'destructive', onPress: () => removeConversation.mutate(latestPage.latestSequence ?? 0) },
    ]);
  }

  function confirmMessageDeletion(messageId: string) {
    if (removeMessage.isPending || removeConversation.isPending) return;
    Alert.alert('Thu hồi tin nhắn?', 'Cả hai bên sẽ thấy thông báo tin nhắn đã được thu hồi.', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Thu hồi', style: 'destructive', onPress: () => removeMessage.mutate(messageId) },
    ]);
  }

  const context = (
    <View style={[styles.context, { marginHorizontal: compact ? 0 : gutter }]}>
      <Icon source="calendar-check" size={14} color={colors.muted} />
      <Text numberOfLines={1} style={styles.contextText}>{contextLabel}</Text>
      {isPreview && id === 'preview' && (
        <View style={styles.orderChip}>
          <Text style={styles.orderChipText}>Xem đơn</Text>
        </View>
      )}
    </View>
  );
  const quickReplies = (
    <View style={[styles.quickReplies, { marginHorizontal: compact ? 0 : gutter }]}>
      {['Gửi bảng giá', 'Gửi lịch trống', 'Giữ chỗ 10 phút'].map(action => (
        <Pressable key={action} accessibilityRole="button" onPress={() => setText(action)} style={styles.quickReply}>
          <Text style={styles.quickReplyText}>{action}</Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <SafeAreaView onLayout={event => setAvailableHeight(event.nativeEvent.layout.height)} style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      <View style={[styles.header, { paddingHorizontal: gutter }]}>
        <IconButton style={styles.backButton} containerColor={colors.surface} icon={({ size, color }) => <Icon source="arrow-left" size={size} color={color} />} size={17} iconColor={colors.ink} accessibilityLabel="Quay lại hộp thư"
          onPress={() => router.canGoBack() ? router.back() : router.replace('/messages')} />
        <View style={styles.avatar}><Text style={styles.avatarText}>{initials(title)}</Text></View>
        <View style={styles.headerCopy}>
          <Text numberOfLines={1} style={styles.headerTitle}>{title}</Text>
          <Text numberOfLines={1} style={styles.headerSubtitle}>{subtitle}</Text>
        </View>
        {session && history.data && (
          <IconButton icon="delete-outline" size={20} iconColor={colors.ink}
            accessibilityLabel="Xóa đoạn chat" disabled={removeConversation.isPending || removeMessage.isPending || send.isPending}
            onPress={confirmConversationDeletion} />
        )}
      </View>

      {!compact && context}

      {history.isLoading ? <FeedbackState kind="loading" /> : history.isError && !history.data ? (
        <FeedbackState kind="error" message={errorText(history.error)} onRetry={() => void history.refetch()} />
      ) : (
        <FlatList
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          ListFooterComponent={compact ? quickReplies : undefined}
          ref={listRef}
          data={messages}
          keyExtractor={item => item.id}
          contentContainerStyle={[styles.messageList, { paddingHorizontal: gutter }]}
          inverted={false}
          maintainVisibleContentPosition={{ minIndexForVisible: 1 }}
          ListHeaderComponent={(
            <View>
              {compact && context}
              {history.hasNextPage && (
                <Pressable accessibilityRole="button" disabled={history.isFetching}
                  onPress={() => void history.fetchNextPage()} style={styles.loadOlder}>
                  <Text style={styles.loadOlderText}>{history.isFetchingNextPage ? 'Đang tải…' : 'Tải tin nhắn trước'}</Text>
                </Pressable>
              )}
              {isPreview && <Text style={styles.dateLabel}>Hôm nay</Text>}
            </View>
          )}
          ListEmptyComponent={<FeedbackState kind="empty" message="Bắt đầu cuộc trò chuyện bằng một tin nhắn." />}
          renderItem={({ item }) => {
            const own = item.sender.id === currentUserId;
            const canDelete = own && Boolean(session) && !item.deletedAt;
            const mediaUrl = (url: string) => new URL(url, imageBase).toString();
            return (
              <View style={[styles.messageLine, own && styles.messageLineOwn]}>
                <View style={[styles.bubble, own ? styles.bubbleOwn : styles.bubbleOther]}>
                  {item.deletedAt && <Text style={[styles.messageText, own && styles.messageTextOwn]}>Tin nhắn đã được thu hồi</Text>}
                  {!item.deletedAt && item.type === 'IMAGE' && item.attachments.map(attachment => (
                    <Image key={attachment.mediaAssetId}
                      source={{ uri: mediaUrl(attachment.url), headers: { Authorization: `Bearer ${session?.accessToken ?? ''}` } }}
                      style={[styles.messageImage, { width: Math.max(1, Math.min(220, contentWidth - 32)) }]} resizeMode="cover" />
                  ))}
                  {!item.deletedAt && item.type === 'ACTION' ? <Text style={styles.messageText}>Nội dung cuộc trò chuyện được chia sẻ.</Text> : null}
                  {!item.deletedAt && item.text ? <Text style={[styles.messageText, own && styles.messageTextOwn]}>{item.text}</Text> : null}
                </View>
                <View style={styles.messageMeta}>
                  <Text style={styles.messageTime}>{formatTime(item.createdAt)}</Text>
                  {canDelete && <Pressable accessibilityRole="button" accessibilityLabel="Thu hồi tin nhắn"
                    hitSlop={8} disabled={removeMessage.isPending || removeConversation.isPending}
                    onPress={() => confirmMessageDeletion(item.id)}>
                    <Text style={styles.messageTime}>Thu hồi</Text>
                  </Pressable>}
                </View>
              </View>
            );
          }}
        />
      )}

      {send.isError && <FeedbackState kind="error" message={errorText(send.error)}
        onRetry={() => { if (send.variables) send.mutate(send.variables); }} />}
      {upload.isError && <FeedbackState kind="error" message={errorText(upload.error)}
        onRetry={() => { if (upload.variables) upload.mutate(upload.variables); }} />}

      {!compact && quickReplies}

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.composer, { paddingHorizontal: gutter }]}>
          <View style={styles.inputPill}>
            <IconButton style={styles.attachButton} icon={({ size, color }) => <Icon source="plus" size={size} color={color} />} size={16} iconColor={colors.muted}
              accessibilityLabel="Chọn ảnh để gửi" disabled={!session || upload.isPending || !!pendingImage}
              onPress={() => void chooseImage()} />
            {pendingImage ? <View style={styles.pendingImageWrap}>
              <Image source={{ uri: pendingImage.uri }} style={styles.pendingImage} />
              <Pressable accessibilityRole="button" accessibilityLabel="Bỏ ảnh đã chọn" onPress={() => setPendingImage(null)} style={styles.removeImage}>
                <Icon source="x" size={13} color="#FFFFFF" />
              </Pressable>
            </View> : null}
            {pendingImage ? null : <TextInput
              accessibilityLabel="Nhập tin nhắn"
              placeholder={`Trả lời ${title}…`}
              value={text}
              onChangeText={setText}
              multiline
              maxLength={4000}
              placeholderTextColor={colors.faint}
              style={[styles.input, { maxHeight: compact ? 56 : 100 }]}
            />}
          </View>
          <MotionPressable accessibilityRole="button" style={styles.sendButton}
            accessibilityLabel={pendingImage ? 'Gửi ảnh' : 'Gửi tin nhắn'}
            disabled={(!pendingImage && !text.trim()) || send.isPending || removeConversation.isPending || (!session && !isPreview)}
            onPress={pendingImage ? sendImage : sendText}>
            <Icon source="send" size={18} color={colors.onAccent} />
          </MotionPressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: ReturnType<typeof useDesignColors>) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  backButton: { width: 38, height: 38, margin: 0 },
  avatar: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  avatarText: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  headerCopy: { flex: 1, minWidth: 0, gap: 1 },
  headerTitle: { color: colors.ink, fontSize: 13.5, fontWeight: '600' },
  headerSubtitle: { color: colors.muted, fontSize: 10.5 },
  context: { marginVertical: 12, paddingHorizontal: 11, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: colors.surface, borderRadius: 12 },
  contextText: { flex: 1, color: colors.muted, fontSize: 11.5 },
  orderChip: { paddingHorizontal: 7, paddingVertical: 4, borderRadius: 7, backgroundColor: colors.background },
  orderChipText: { color: colors.accent, fontSize: 10.5, fontWeight: '600' },
  messageList: { flexGrow: 1, paddingVertical: 4, justifyContent: 'flex-end', gap: 10 },
  dateLabel: { alignSelf: 'center', color: colors.faint, fontSize: 10 },
  loadOlder: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12 },
  loadOlderText: { color: colors.accent, fontSize: 11, fontWeight: '600' },
  messageLine: { width: '100%', alignItems: 'flex-start', gap: 4 },
  messageLineOwn: { alignItems: 'flex-end' },
  bubble: { maxWidth: '100%', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 14 },
  messageMeta: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bubbleOther: { backgroundColor: colors.surface, borderBottomLeftRadius: 4 },
  bubbleOwn: { backgroundColor: colors.accent, borderBottomRightRadius: 4 },
  messageText: { color: colors.ink, fontSize: 12.5, lineHeight: 17 },
  messageTextOwn: { color: colors.onAccent },
  messageImage: { aspectRatio: 22 / 17, borderRadius: 10, backgroundColor: colors.line },
  messageTime: { color: colors.faint, fontSize: 9.5 },
  quickReplies: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, gap: 6 },
  quickReply: { paddingHorizontal: 9, paddingVertical: 7, borderRadius: 9, backgroundColor: colors.surface },
  quickReplyText: { color: colors.muted, fontSize: 10.5, fontWeight: '500' },
  composer: { paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  inputPill: { flex: 1, minHeight: 44, borderRadius: 22, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: colors.surface },
  attachButton: { width: 26, height: 40, margin: 0 },
  input: { flex: 1, minWidth: 0, padding: 0, fontSize: 12.5, fontFamily: fontFamily.regular, color: colors.ink },
  sendButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  pendingImageWrap: { position: 'relative', width: 43, height: 43, marginHorizontal: 5 },
  pendingImage: { width: 43, height: 43, borderRadius: 8 },
  removeImage: { position: 'absolute', top: -5, right: -5, width: 19, height: 19, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
});
