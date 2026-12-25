import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { IconButton } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ShuttlePost, type Delivery } from '@/components/rally/ShuttlePost';
import { PhotoViewer } from '@/components/PhotoViewer';
import { FeedbackState } from '@/components/FeedbackState';
import { MotionPressable, ReducedMotion, Reveal } from '@/components/Motion';
import { useSession } from '@/features/auth/SessionProvider';
import { inboxKey } from '@/features/notifications/api';
import { ApiError } from '@/lib/http';
import { preparePhoto, privateImage } from '@/lib/media';
import type { Page } from '@/lib/apiTypes';
import { fontFamily, useDesignColors } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { messageHistoryKey, messageInboxKey, messagesApi, type ChatMessage, type Conversation, type MessageHistory } from '../api';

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

function MessageImage({ url, token, width }: { url: string; token?: string; width: number }) {
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);
  const source = privateImage(url, token);
  const colors = useDesignColors();
  if (!source || failed) return (
    <Pressable disabled={!source} onPress={() => setFailed(false)} style={{ padding: 12, backgroundColor: colors.surface }}>
      <Text style={{ color: colors.ink }}>{source ? 'Tải lại ảnh' : 'Ảnh không khả dụng'}</Text>
    </Pressable>
  );
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Xem ảnh tin nhắn" onPress={() => setExpanded(true)}>
      <Image source={source} onError={() => setFailed(true)} resizeMode="contain"
        style={{ width, aspectRatio: 22 / 17, borderRadius: 10, backgroundColor: colors.surface }} />
    </Pressable>
    {expanded && <PhotoViewer source={source} onClose={() => setExpanded(false)} />}
  </>;
}

export function ChatScreen() {
  const sendOrigin = useRef<React.ComponentRef<typeof View>>(null);
  const screen = useRef<React.ComponentRef<typeof View>>(null);
  const destination = useRef<React.ComponentRef<typeof View>>(null);
  const [delivered, setDelivered] = useState<string>();
  const [flight, setFlight] = useState<Delivery>();
  const lastFlight = useRef(0);
  const focused = useIsFocused();
  const [availableHeight, setAvailableHeight] = useState(0);
  const compact = availableHeight > 0 && availableHeight < 440;
  const { contentWidth, horizontalInset: gutter } = usePageLayout({ spacing: 12 });
  const colors = useDesignColors();
  const reduced = useContext(ReducedMotion);
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { conversationId, kind } = useLocalSearchParams<{ conversationId: string; kind?: string }>();
  const id = Array.isArray(conversationId) ? conversationId[0] : conversationId;
  const { session } = useSession();
  const client = useQueryClient();
  const [text, setText] = useState('');
  const [pendingImage, setPendingImage] = useState<{ uri: string; mediaAssetId: string } | null>(null);
  const readThrough = useRef(0);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const historyKey = messageHistoryKey(session?.userId, id);

  const history = useInfiniteQuery({
    queryKey: historyKey,
    enabled: Boolean(focused && id && session?.accessToken),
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

  const cachedConversation = (() => {
    if (!id || !session) return undefined;
    for (const box of ['owner', 'customer'] as const) {
      const cached = client.getQueryData<InfiniteData<Page<Conversation>>>(messageInboxKey(session.userId, box));
      const match = cached?.pages.flatMap(page => page.items).find(item => item.id === id);
      if (match) return match;
    }
    return undefined;
  })();
  const summary = useQuery({
    queryKey: ['messages', session?.userId, 'conversation-summary', id],
    enabled: Boolean(id && session?.accessToken && !cachedConversation && kind !== 'SUPPORT'),
    queryFn: async ({ signal }) => {
      for (let page = 0; ; page++) {
        const result = await messagesApi.list(session!.accessToken, undefined, page, 100, signal);
        const match = result.items.find(item => item.id === id);
        if (match) return match;
        if (!result.items.length || (result.page + 1) * result.size >= result.totalElements) return null;
      }
    },
  });
  const conversation = cachedConversation ?? summary.data;

  const messages = useMemo(() => history.data
    ? mergeMessages(...history.data.pages.map(page => page.items))
    : [], [history.data]);
  const latestVisibleSequence = messages.at(-1)?.sequence;
  const latestHistorySequence = history.data?.pages[0]?.latestSequence;
  const currentUserId = session?.userId;
  const otherSender = session && messages.find(({ sender }) =>
    sender.id !== session.userId && (sender.memberKind === 'OWNER' || sender.memberKind === 'CUSTOMER'),
  )?.sender;
  const participant = conversation?.otherParticipant ?? otherSender;
  const isSupport = (conversation?.kind ?? kind) === 'SUPPORT';
  const isVenueContact = participant?.memberKind === 'OWNER';
  const venueName = conversation?.venue?.name?.trim();
  const title = isSupport ? 'Shuttle · Hỗ trợ'
    : isVenueContact ? venueName || 'Cơ sở sân' : participant?.displayName.trim() || 'Hội thoại';
  const subtitle = isSupport ? 'Hỗ trợ hệ thống'
    : isVenueContact ? 'Chủ sân'
      : participant?.memberKind === 'CUSTOMER' ? 'Khách hàng' : undefined;
  const contextLabel = venueName || 'Trao đổi về đặt sân';

  const invalidateInboxes = (userId: string) => Promise.all([
    client.invalidateQueries({ queryKey: messageInboxKey(userId, 'customer') }),
    client.invalidateQueries({ queryKey: messageInboxKey(userId, 'owner') }),
  ]);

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
      if (!reduced) setDelivered(message.id);
      await client.cancelQueries({ queryKey: historyKey });
      client.setQueryData<InfiniteData<MessageHistory>>(historyKey, previous => previous
        ? { ...previous, pages: previous.pages.map((page, index) => index === 0
          ? { ...page, items: mergeMessages(page.items, [message]) }
          : page) }
        : previous);
      if (message.type === 'TEXT') setText('');
      if (message.type === 'IMAGE') setPendingImage(null);
      await invalidateInboxes(session!.userId);
    },
  });

  const markRead = useMutation({
    mutationFn: (sequence: number) => messagesApi.markRead(session!.accessToken, id!, sequence),
    onSuccess: async () => {
      await Promise.all([
        invalidateInboxes(session!.userId),
        client.invalidateQueries({ queryKey: inboxKey(session!.userId) }),
      ]);
    },
    retry: 2,
  });

  const upload = useMutation({
    mutationFn: async (asset: ImagePicker.ImagePickerAsset) => {
      // Preserve original bytes when the picker returns a format and size the API accepts.
      const mime = asset.mimeType ?? '';
      const original = ['image/jpeg', 'image/png', 'image/webp'].includes(mime)
        && asset.fileSize && asset.fileSize <= 5 * 1024 ** 2 && asset.width * asset.height <= 25_000_000
        && /^(file|content|ph):\/\//.test(asset.uri);
      const image = original
        ? { uri: asset.uri, type: mime, name: 'photo.' + mime.slice(6) }
        : await preparePhoto(asset);
      const media = await messagesApi.uploadImage(session!.accessToken, image);
      return { uri: image.uri, mediaAssetId: media.id };
    },
    onSuccess: image => setPendingImage(image),
  });

  useEffect(() => {
    if (!focused || !latestHistorySequence || latestHistorySequence <= readThrough.current || !session?.accessToken || !id) return;
    readThrough.current = latestHistorySequence;
    markRead.mutate(latestHistorySequence);
  }, [focused, latestHistorySequence, id, markRead, session?.accessToken]);

  useEffect(() => {
    if (latestVisibleSequence === undefined) return;
    const frame = requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: !reduced }));
    return () => cancelAnimationFrame(frame);
  }, [latestVisibleSequence, reduced]);

  useEffect(() => {
    if (!delivered || reduced) return;
    const timer = setTimeout(() => {
      screen.current?.measureInWindow((left, top) => {
        sendOrigin.current?.measureInWindow((sx, sy, w, h) => {
          destination.current?.measureInWindow((ex, ey, ew, eh) => {
            if (!w || !ew) return;
            const now = Date.now();
            const x = sx+w/2-left;
            const y = sy+h/2-top;
            setFlight({ x, y, endX: ex+ew-8-left, endY: Math.max(y-155, Math.min(y-60, ey+eh-top-4)),
              rapid: now-lastFlight.current < 550 });
            lastFlight.current = now;
          });
        });
      });
    }, 80);
    return () => clearTimeout(timer);
  }, [delivered, reduced]);
  useEffect(() => {
    if (!flight) return;
    const timeout = setTimeout(() => setFlight(undefined), 290);
    return () => clearTimeout(timeout);
  }, [flight]);

  function sendText() {
    const value = text.trim();
    if (!value || !id || send.isPending) return;
    if (!session?.accessToken) return;
    upload.reset();
    send.mutate({ type: 'TEXT', text: value, clientMessageId: makeMessageId() });
  }

  async function chooseImage() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (!result.canceled && result.assets[0] && session?.accessToken && !upload.isPending) {
        send.reset();
        upload.mutate(result.assets[0]);
      }
    } catch {
      Alert.alert('Không mở được thư viện ảnh', 'Kiểm tra quyền truy cập ảnh và thử lại.');
    }
  }

  function sendImage() {
    if (!pendingImage || !id || !session?.accessToken || send.isPending) return;
    send.mutate({ type: 'IMAGE', mediaAssetIds: [pendingImage.mediaAssetId], clientMessageId: makeMessageId() });
  }

  function confirmMessageDeletion(messageId: string) {
    if (removeMessage.isPending) return;
    Alert.alert('Thu hồi tin nhắn?', 'Cả hai bên sẽ thấy thông báo tin nhắn đã được thu hồi.', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Thu hồi', style: 'destructive', onPress: () => removeMessage.mutate(messageId) },
    ]);
  }

  const sendDisabled = (!pendingImage && !text.trim()) || send.isPending || upload.isPending || !session;
  const context = !isSupport && !isVenueContact && (
    <View style={[styles.context, { marginHorizontal: compact ? 0 : gutter }]}>
      <Icon source="calendar-check" size={14} color={colors.muted} />
      <Text numberOfLines={2} style={styles.contextText}>{contextLabel}</Text>
    </View>
  );

  return (
    <View ref={screen} collapsable={false} style={styles.screen}>
    <SafeAreaView onLayout={event => setAvailableHeight(event.nativeEvent.layout.height)} style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      <View style={[styles.header, { paddingHorizontal: gutter }]}>
        <IconButton style={styles.backButton} containerColor={colors.surface} icon={({ size, color }) => <Icon source="arrow-left" size={size} color={color} />} size={17} iconColor={colors.ink} accessibilityLabel="Quay lại hộp thư"
          onPress={() => router.canGoBack() ? router.back() : router.replace('/messages')} />
        <View style={styles.avatar}><Text style={styles.avatarText}>{initials(title)}</Text></View>
        <View style={styles.headerCopy}>
          <Text numberOfLines={1} style={styles.headerTitle}>{title}</Text>
          {subtitle && <Text numberOfLines={1} style={styles.headerSubtitle}>{subtitle}</Text>}
        </View>
      </View>

      {!compact && context}

      {history.isLoading ? <FeedbackState kind="loading" /> : history.isError && !history.data ? (
        <FeedbackState kind="error" message={errorText(history.error)} onRetry={() => void history.refetch()} />
      ) : (
        <FlatList
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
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
            </View>
          )}
          ListEmptyComponent={<FeedbackState kind="empty" icon="chat-outline" message="Bắt đầu cuộc trò chuyện bằng một tin nhắn." />}
          renderItem={({ item }) => {
            const own = item.sender.id === currentUserId;
            const canDelete = own && Boolean(session) && !item.deletedAt;
            return (
              <View style={[styles.messageLine, own && styles.messageLineOwn]}>
                <View ref={item.id === delivered ? destination : undefined} collapsable={false} style={[styles.bubble, own ? styles.bubbleOwn : styles.bubbleOther]}>
                  {item.deletedAt && <Text style={[styles.messageText, own && styles.messageTextOwn]}>Tin nhắn đã được thu hồi</Text>}
                  {!item.deletedAt && item.type === 'IMAGE' && item.attachments.map(attachment => (
                    <MessageImage key={attachment.mediaAssetId} url={attachment.url} token={session?.accessToken}
                      width={Math.max(1, Math.min(240, contentWidth - 32))} />
                  ))}
                  {!item.deletedAt && item.type === 'ACTION' ? <Text style={[styles.messageText, own && styles.messageTextOwn]}>Nội dung cuộc trò chuyện được chia sẻ.</Text> : null}
                  {!item.deletedAt && item.text ? <Text style={[styles.messageText, own && styles.messageTextOwn]}>{item.text}</Text> : null}
                </View>
                <View style={styles.messageMeta}>
                  <Text style={styles.messageTime}>{formatTime(item.createdAt)}</Text>
                  {canDelete && <Pressable accessibilityRole="button" accessibilityLabel="Thu hồi tin nhắn"
                    hitSlop={8} disabled={removeMessage.isPending}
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

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.composer, { paddingHorizontal: gutter }]}>
          <View style={styles.inputPill}>
            <IconButton style={styles.attachButton} icon={({ size, color }) => <Icon source="plus" size={size} color={color} />} size={16} iconColor={colors.muted}
              accessibilityLabel="Chọn ảnh để gửi" loading={upload.isPending} disabled={!session || upload.isPending || send.isPending || !!pendingImage}
              onPress={() => void chooseImage()} />
            {pendingImage ? <Reveal style={styles.pendingImageWrap}>
              <Image source={{ uri: pendingImage.uri }} style={styles.pendingImage} />
              <Pressable accessibilityRole="button" accessibilityLabel="Bỏ ảnh đã chọn" disabled={send.isPending} onPress={() => { send.reset(); setPendingImage(null); }} style={styles.removeImage}>
                <Icon source="x" size={13} color={colors.background} />
              </Pressable>
            </Reveal> : null}
            {pendingImage ? null : <TextInput
              accessibilityLabel="Nhập tin nhắn"
              placeholder={`Trả lời ${title}…`}
              value={text}
              editable={!send.isPending}
              onChangeText={value => { if (send.isError) send.reset(); setText(value); }}
              multiline
              maxLength={4000}
              placeholderTextColor={colors.faint}
              style={[styles.input, { maxHeight: compact ? 56 : 100 }]}
            />}
          </View>
          <View ref={sendOrigin} collapsable={false}>
          <MotionPressable accessibilityRole="button" style={[styles.sendButton, sendDisabled && { backgroundColor: colors.surface }]}
            accessibilityLabel={pendingImage ? 'Gửi ảnh' : 'Gửi tin nhắn'}
            disabled={sendDisabled} accessibilityState={{ disabled: sendDisabled, busy: send.isPending }}
            onPress={send.isError ? () => send.mutate(send.variables) : pendingImage ? sendImage : sendText}>
            <Icon source="send" size={22} color={sendDisabled ? colors.muted : colors.onAccent} />
          </MotionPressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
    {flight && !reduced && <ShuttlePost delivery={flight} />}
    </View>
  );
}

const makeStyles = (colors: ReturnType<typeof useDesignColors>) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 10 },
  backButton: { width: 48, height: 48, margin: 0 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  avatarText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  headerCopy: { flex: 1, minWidth: 0, gap: 1 },
  headerTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  headerSubtitle: { color: colors.muted, fontSize: 12 },
  context: { marginVertical: 12, paddingHorizontal: 11, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: colors.surface, borderRadius: 12 },
  contextText: { flex: 1, color: colors.muted, fontSize: 13 },
  messageList: { flexGrow: 1, paddingVertical: 4, justifyContent: 'flex-end', gap: 10 },
  dateLabel: { alignSelf: 'center', color: colors.faint, fontSize: 12 },
  loadOlder: { minHeight: 48, justifyContent: 'center', alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12 },
  loadOlderText: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  messageLine: { width: '100%', alignItems: 'flex-start', gap: 4 },
  messageLineOwn: { alignItems: 'flex-end' },
  bubble: { maxWidth: '88%', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 18 },
  messageMeta: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bubbleOther: { backgroundColor: colors.raised, borderBottomLeftRadius: 4 },
  bubbleOwn: { backgroundColor: colors.accent, borderBottomRightRadius: 4 },
  messageText: { color: colors.ink, fontSize: 16, lineHeight: 23 },
  messageTextOwn: { color: colors.onAccent },
  messageImage: { aspectRatio: 22 / 17, borderRadius: 10, backgroundColor: colors.line },
  messageTime: { color: colors.faint, fontSize: 12 },
  composer: { backgroundColor: colors.raised, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  inputPill: { flex: 1, minHeight: 50, borderRadius: 16, paddingLeft: 4, paddingRight: 12, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: colors.surface },
  attachButton: { width: 48, height: 48, margin: 0 },
  input: { flex: 1, minWidth: 0, padding: 0, fontSize: 16, fontFamily: fontFamily.regular, color: colors.ink },
  sendButton: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  pendingImageWrap: { position: 'relative', width: 43, height: 43, marginHorizontal: 5 },
  pendingImage: { width: 43, height: 43, borderRadius: 8 },
  removeImage: { position: 'absolute', top: -5, right: -5, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
});
