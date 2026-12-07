import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { Icon, IconButton, Text, TextInput } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FeedbackState } from '@/components/FeedbackState';
import { useSession } from '@/features/auth/SessionProvider';
import { ApiError, http } from '@/lib/http';
import type { Page } from '@/lib/apiTypes';
import { messageInboxKey, messagesApi, type ChatMessage, type Conversation } from '../api';
import { previewChatMessages, previewConversation } from '../previewData';

const colors = {
  ink: '#0E1613', accent: '#0E7A5A', accentSoft: '#E9F5F0', muted: '#6D7C77',
  faint: '#9BA9A4', surface: '#FFFFFF', background: '#F5F7F6', line: '#E7EBE9',
};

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
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const id = Array.isArray(conversationId) ? conversationId[0] : conversationId;
  const { session } = useSession();
  const isPreview = __DEV__ && !session?.accessToken && id === 'preview';
  const client = useQueryClient();
  const [text, setText] = useState('');
  const [pendingImage, setPendingImage] = useState<{ uri: string; mediaAssetId: string } | null>(null);
  const [previewMessages, setPreviewMessages] = useState<ChatMessage[]>(previewChatMessages);
  const [olderMessages, setOlderMessages] = useState<ChatMessage[]>([]);
  const [hasOlderMessages, setHasOlderMessages] = useState(false);
  const readThrough = useRef(0);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const historyKey = ['messages', 'history', session?.userId, id] as const;

  const history = useQuery({
    queryKey: historyKey,
    enabled: Boolean(id && session?.accessToken),
    queryFn: ({ signal }) => messagesApi.history(session!.accessToken, id!, { limit: 50 }, signal),
    refetchInterval: 5_000,
    refetchIntervalInBackground: false,
  });

  useEffect(() => {
    setOlderMessages([]);
    setHasOlderMessages(false);
    setPreviewMessages(previewChatMessages);
    readThrough.current = 0;
  }, [id]);

  useEffect(() => {
    if (history.data && olderMessages.length === 0) setHasOlderMessages(history.data.hasMoreBefore);
  }, [history.data, olderMessages.length]);

  const inboxConversation = useMemo(() => {
    if (isPreview) return previewConversation;
    if (!id || !session) return undefined;
    for (const box of ['owner', 'customer'] as const) {
      const cached = client.getQueryData<InfiniteData<Page<Conversation>>>(messageInboxKey(session.userId, box));
      const match = cached?.pages.flatMap(page => page.items).find(item => item.id === id);
      if (match) return match;
    }
    return undefined;
  }, [client, id, isPreview, session]);

  const loadedMessages = history.data?.items ?? (isPreview ? previewMessages : []);
  const messages = useMemo(() => mergeMessages(olderMessages, loadedMessages), [olderMessages, loadedMessages]);
  const previewUserId = isPreview ? 'preview-owner' : undefined;
  const currentUserId = session?.userId ?? previewUserId;
  const counterpart = messages.find(message => message.sender.id !== currentUserId)?.sender.displayName;
  const title = inboxConversation?.otherParticipant?.displayName || counterpart || 'Hội thoại';
  const memberKind = inboxConversation?.otherParticipant?.memberKind;
  const subtitle = isPreview
    ? 'Khách · 4 lượt đặt tại sân'
    : memberKind === 'CUSTOMER'
      ? 'Khách hàng'
      : memberKind === 'OWNER'
        ? 'Chủ sân'
        : memberKind || 'Khách hàng';
  const contextLabel = isPreview
    ? 'Sân 3 · 19:30 – 21:00 hôm nay'
    : inboxConversation?.venue?.name || 'Trao đổi về đặt sân';
  const imageBase = http.defaults.baseURL ?? '';

  const send = useMutation({
    mutationFn: (body: { clientMessageId: string; type: 'TEXT' | 'IMAGE'; text?: string; mediaAssetIds?: string[] }) =>
      messagesApi.send(session!.accessToken, id!, body),
    onSuccess: async message => {
      client.setQueryData(historyKey, (previous: typeof history.data) => previous
        ? { ...previous, items: mergeMessages(previous.items, [message]) }
        : previous);
      setText('');
      if (message.type === 'IMAGE') setPendingImage(null);
      await Promise.all([
        client.invalidateQueries({ queryKey: messageInboxKey(session!.userId, 'customer') }),
        client.invalidateQueries({ queryKey: messageInboxKey(session!.userId, 'owner') }),
      ]);
    },
  });

  const markRead = useMutation({
    mutationFn: (sequence: number) => messagesApi.markRead(session!.accessToken, id!, sequence),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: messageInboxKey(session!.userId, 'customer') }),
        client.invalidateQueries({ queryKey: messageInboxKey(session!.userId, 'owner') }),
      ]);
    },
  });

  const loadOlder = useMutation({
    mutationFn: () => messagesApi.history(session!.accessToken, id!, {
      beforeSequence: messages[0]?.sequence,
      limit: 50,
    }),
    onSuccess: result => {
      setOlderMessages(current => mergeMessages(result.items, current));
      setHasOlderMessages(result.hasMoreBefore);
    },
  });

  const upload = useMutation({
    mutationFn: (image: { uri: string; name: string; type: string }) => messagesApi.uploadImage(session!.accessToken, image),
    onSuccess: (media, image) => setPendingImage({ uri: image.uri, mediaAssetId: media.id }),
  });

  useEffect(() => {
    const latest = history.data?.latestSequence;
    if (!latest || latest <= readThrough.current || !session?.accessToken || !id) return;
    readThrough.current = latest;
    markRead.mutate(latest);
  }, [history.data?.latestSequence, id, markRead, session?.accessToken]);

  useEffect(() => {
    if (messages.length) requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }, [messages.length]);

  function sendText() {
    const value = text.trim();
    if (!value || !id || send.isPending) return;
    if (isPreview) {
      setPreviewMessages(current => mergeMessages(current, [{
        id: makeMessageId(),
        sequence: current.reduce((latest, message) => Math.max(latest, message.sequence), 0) + 1,
        type: 'TEXT',
        sender: { id: 'preview-owner', displayName: 'Minh Anh', memberKind: 'OWNER' },
        text: value,
        attachments: [],
        action: null,
        createdAt: new Date().toISOString(),
      }]));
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

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <IconButton icon="arrow-left" size={19} iconColor={colors.ink} accessibilityLabel="Quay lại hộp thư"
          onPress={() => router.canGoBack() ? router.back() : router.replace('/messages')} />
        <View style={styles.avatar}><Text style={styles.avatarText}>{initials(title)}</Text></View>
        <View style={styles.headerCopy}>
          <Text numberOfLines={1} style={styles.headerTitle}>{title}</Text>
          <Text numberOfLines={1} style={styles.headerSubtitle}>{subtitle}</Text>
        </View>
        <IconButton icon="dots-horizontal" size={19} iconColor={colors.ink} accessibilityLabel="Tùy chọn hội thoại" />
      </View>

      <View style={styles.context}>
        <Icon source="calendar-blank-outline" size={16} color={colors.accent} />
        <Text numberOfLines={1} style={styles.contextText}>{contextLabel}</Text>
        {isPreview && (
          <View style={styles.orderChip}>
            <Text style={styles.orderChipText}>Xem đơn</Text>
          </View>
        )}
      </View>

      {history.isLoading ? <FeedbackState kind="loading" /> : history.isError && !history.data ? (
        <FeedbackState kind="error" message={errorText(history.error)} onRetry={() => void history.refetch()} />
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.messageList}
          inverted={false}
          ListHeaderComponent={(
            <View>
              {hasOlderMessages && (
                <Pressable accessibilityRole="button" disabled={loadOlder.isPending}
                  onPress={() => loadOlder.mutate()} style={styles.loadOlder}>
                  <Text style={styles.loadOlderText}>{loadOlder.isPending ? 'Đang tải…' : 'Tải tin nhắn trước'}</Text>
                </Pressable>
              )}
              {isPreview && <Text style={styles.dateLabel}>Hôm nay</Text>}
            </View>
          )}
          ListEmptyComponent={<FeedbackState kind="empty" message="Bắt đầu cuộc trò chuyện bằng một tin nhắn." />}
          renderItem={({ item }) => {
            const own = item.sender.id === currentUserId;
            const mediaUrl = (url: string) => new URL(url, imageBase).toString();
            return (
              <View style={[styles.messageLine, own && styles.messageLineOwn]}>
                <View style={[styles.bubble, own ? styles.bubbleOwn : styles.bubbleOther]}>
                  {item.type === 'IMAGE' && item.attachments.map(attachment => (
                    <Image key={attachment.mediaAssetId}
                      source={{ uri: mediaUrl(attachment.url), headers: { Authorization: `Bearer ${session?.accessToken ?? ''}` } }}
                      style={styles.messageImage} resizeMode="cover" />
                  ))}
                  {item.type === 'ACTION' ? <Text style={styles.messageText}>Nội dung cuộc trò chuyện được chia sẻ.</Text> : null}
                  {item.text ? <Text style={[styles.messageText, own && styles.messageTextOwn]}>{item.text}</Text> : null}
                  <Text style={[styles.messageTime, own && styles.messageTimeOwn]}>{formatTime(item.createdAt)}</Text>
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

      <View style={styles.quickReplies}>
        {['Gửi bảng giá', 'Gửi lịch trống', 'Giữ chỗ 10 phút'].map(action => (
          <View key={action} style={styles.quickReply}>
            <Text style={styles.quickReplyText}>{action}</Text>
          </View>
        ))}
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.composer}>
          <IconButton icon="image-outline" size={20} iconColor={colors.accent}
            accessibilityLabel="Chọn ảnh để gửi" disabled={!session || upload.isPending || !!pendingImage}
            onPress={() => void chooseImage()} />
          {pendingImage ? <View style={styles.pendingImageWrap}>
            <Image source={{ uri: pendingImage.uri }} style={styles.pendingImage} />
            <Pressable accessibilityRole="button" accessibilityLabel="Bỏ ảnh đã chọn" onPress={() => setPendingImage(null)} style={styles.removeImage}>
              <Icon source="close" size={13} color="#FFFFFF" />
            </Pressable>
          </View> : null}
          {pendingImage ? null : <TextInput
            accessibilityLabel="Nhập tin nhắn"
            placeholder={isPreview ? 'Trả lời Nguyễn Minh…' : 'Nhập tin nhắn…'}
            value={text}
            onChangeText={setText}
            multiline
            maxLength={4000}
            mode="flat"
            underlineColor="transparent"
            activeUnderlineColor="transparent"
            style={styles.input}
            contentStyle={styles.inputContent}
          />}
          <IconButton icon="send" size={19} iconColor="#FFFFFF" containerColor={colors.accent}
            accessibilityLabel={pendingImage ? 'Gửi ảnh' : 'Gửi tin nhắn'}
            disabled={(!pendingImage && !text.trim()) || send.isPending || (!session && !isPreview)}
            onPress={pendingImage ? sendImage : sendText} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 58, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface },
  avatar: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  avatarText: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  headerCopy: { flex: 1, gap: 2 },
  headerTitle: { color: colors.ink, fontSize: 13.5, fontWeight: '600' },
  headerSubtitle: { color: colors.muted, fontSize: 10.5 },
  context: { minHeight: 36, marginHorizontal: 20, marginTop: 10, marginBottom: 5, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.accentSoft, borderRadius: 10 },
  contextText: { flex: 1, color: colors.muted, fontSize: 11.5, fontWeight: '400' },
  orderChip: { paddingHorizontal: 7, paddingVertical: 4, borderRadius: 7, backgroundColor: colors.surface },
  orderChipText: { color: colors.accent, fontSize: 10.5, fontWeight: '600' },
  messageList: { flexGrow: 1, paddingHorizontal: 20, paddingVertical: 8, justifyContent: 'flex-end', gap: 6 },
  dateLabel: { alignSelf: 'center', color: colors.faint, fontSize: 10, paddingTop: 4, paddingBottom: 8 },
  loadOlder: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12 },
  loadOlderText: { color: colors.accent, fontSize: 11, fontWeight: '600' },
  messageLine: { width: '100%', flexDirection: 'row', justifyContent: 'flex-start', marginVertical: 4 },
  messageLineOwn: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '82%', minWidth: 70, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 15, gap: 4 },
  bubbleOther: { backgroundColor: colors.surface, borderBottomLeftRadius: 5 },
  bubbleOwn: { backgroundColor: colors.accent, borderBottomRightRadius: 5 },
  messageText: { color: colors.ink, fontSize: 12.5, lineHeight: 18 },
  messageTextOwn: { color: '#FFFFFF' },
  messageImage: { width: 220, height: 170, borderRadius: 10, backgroundColor: colors.line },
  messageTime: { alignSelf: 'flex-end', color: colors.faint, fontSize: 9 },
  messageTimeOwn: { color: '#D7ECE4' },
  quickReplies: { flexDirection: 'row', paddingHorizontal: 20, paddingBottom: 8, gap: 6 },
  quickReply: { paddingHorizontal: 9, paddingVertical: 7, borderRadius: 9, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  quickReplyText: { color: colors.muted, fontSize: 9.5, textAlign: 'center' },
  composer: { minHeight: 58, paddingHorizontal: 7, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  input: { flex: 1, maxHeight: 100, paddingHorizontal: 0, backgroundColor: 'transparent' },
  inputContent: { minHeight: 40, paddingVertical: 9, fontSize: 12 },
  pendingImageWrap: { position: 'relative', width: 43, height: 43, marginHorizontal: 5 },
  pendingImage: { width: 43, height: 43, borderRadius: 8 },
  removeImage: { position: 'absolute', top: -5, right: -5, width: 19, height: 19, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
});
