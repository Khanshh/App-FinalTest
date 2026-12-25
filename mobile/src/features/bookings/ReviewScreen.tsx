import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Picker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { FeatherBloom } from '@/components/rally/FeatherBloom';
import { useTransitions } from '@/components/rally/Transitions';
import { buzz, useQuiet } from '@/components/rally/Flight';
import { useRef, useState } from 'react';
import { Image, StyleSheet, TextInput, View } from 'react-native';
import { MotionPressable as Pressable, MotionModal as Modal } from '@/components/Motion';
import { ActivityIndicator, Button, Icon, IconButton } from 'react-native-paper';
import { Icon as LineIcon, Text } from '@/features/messages/presentation';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FeedbackState } from '@/components/FeedbackState';
import { Screen } from '@/components/Screen';
import { env } from '@/config/env';
import { useSession } from '@/features/auth/SessionProvider';
import type { MediaUpload } from '@/features/messages/api';
import { ApiError } from '@/lib/http';
import { detailHeading, fontFamily, useDesignColors } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { timeLabel as time, dateLabel } from './time';
import { bookingsApi } from './api';

const labels = ['', 'Chưa hài lòng', 'Tạm được', 'Khá', 'Tốt', 'Tuyệt vời'];
const mediaSource = (id: string, token: string) => ({
  uri: env.apiUrl + '/media/' + encodeURIComponent(id), headers: { Authorization: 'Bearer ' + token },
});
function VideoPreview({ id, token }: { id: string; token: string }) {
  const player = useVideoPlayer(mediaSource(id, token));
  return <VideoView player={player} nativeControls style={styles.preview} />;
}

export function ReviewScreen() {
  const { session } = useSession();
  const params = useLocalSearchParams<{ bookingId: string; mode?: string; court?: string; venue?: string; start?: string; end?: string }>();
  const client = useQueryClient();
  const token = session?.accessToken ?? '';
  const key = ['bookings', session?.userId];
  const reviewKey = [...key, 'review', params.bookingId];
  const [readOnly, setReadOnly] = useState(params.mode === 'read');
  const plume = useRef<React.ComponentRef<typeof View>>(null);
  const quiet = useQuiet();
  const transitions = useTransitions();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [tagIds, setTags] = useState<string[]>([]);
  const [media, setMedia] = useState<MediaUpload[]>([]);
  const [preview, setPreview] = useState<MediaUpload | null>(null);
  const c = useDesignColors();
  const insets = useSafeAreaInsets();
  const { contentWidth, column } = usePageLayout();
  const tags = useQuery({ queryKey: ['review-tags', session?.userId], enabled: !!session && !readOnly,
    queryFn: ({ signal }) => bookingsApi.tags(token, signal) });
  const review = useQuery({ queryKey: reviewKey, enabled: !!session && readOnly,
    queryFn: ({ signal }) => bookingsApi.read(token, params.bookingId, signal) });
  const pick = useMutation({
    mutationFn: async () => {
      const room = 5 - media.length;
      if (room <= 0) return;
      const result = await Picker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true, selectionLimit: room });
      if (result.canceled) return;
      if (result.assets.length > room) throw new Error('Mỗi đánh giá được đính kèm tối đa 5 tệp.');
      for (const asset of result.assets) {
        const max = asset.type === 'video' ? 30 : 5;
        if (asset.type === 'video' && asset.fileSize && asset.fileSize > max * 1024 ** 2) throw new Error('Tệp vượt giới hạn ' + max + ' MiB.');
        const uploaded = await bookingsApi.upload(token, asset);
        setMedia(previous => [...previous, uploaded]);
      }
    },
  });
  const send = useMutation({
    mutationFn: () => bookingsApi.submit(token, params.bookingId, { rating, comment, isAnonymous: anonymous, tagIds, mediaIds: media.map(m => m.id) }),
    onSuccess: data => {
      transitions?.finish('review', plume.current);
      client.setQueryData(reviewKey, data);
      for (const prefix of ['venue-detail', 'venue-reviews', 'home-venues', 'venue-search']) {
        void client.invalidateQueries({ queryKey: [prefix] });
      }
      void client.invalidateQueries({ queryKey: key });
      if (router.canGoBack()) router.back(); else router.replace('/bookings');
    },
    onError: err => {
      if (err instanceof ApiError && err.problem?.code === 'ALREADY_REVIEWED') {
        setReadOnly(true);
        void client.invalidateQueries({ queryKey: key });
      }
    },
  });
  const saved = readOnly ? review.data : undefined;
  const score = saved?.rating ?? rating;
  const attachments = saved?.media ?? media;
  const locked = readOnly || send.isPending;
  const header = <View style={styles.header}>
    <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" hitSlop={4}
      style={[styles.back, { backgroundColor: c.surface }]} onPress={() => router.canGoBack() ? router.back() : router.replace('/bookings')}>
      <LineIcon source="arrow-left" size={17} color={c.ink} />
    </Pressable>
    <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>Đánh giá sân</Text>
  </View>;
  if (readOnly && !saved) return <Screen safeTop>{header}{review.isError ? <FeedbackState kind="error" message={review.error.message} onRetry={() => void review.refetch()} /> : <FeedbackState kind="loading" />}</Screen>;
  const heading = [styles.heading, { color: c.ink }];
  const hint = [styles.hint, { color: c.faint }];
  const disabled = !score || pick.isPending || send.isPending;
  const footer = !readOnly && <View style={{ borderTopWidth: 1, borderColor: c.line }}>
    <View style={[column, { paddingTop: 12, paddingBottom: Math.max(0, 26 - insets.bottom) }]}>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={() => send.mutate()}
        style={[styles.submit, { backgroundColor: c.accent, opacity: disabled ? 0.6 : 1 }]}>
        <Text style={[styles.submitLabel, { color: c.onAccent }]}>Gửi đánh giá</Text>
        {send.isPending ? <ActivityIndicator size={17} color={c.onAccent} /> : <LineIcon source="send" size={17} color={c.onAccent} />}
      </Pressable>
    </View>
  </View>;
  return <Screen safeTop spacing={12} footer={footer}>
    {header}
    <View style={[styles.summary, { backgroundColor: c.raised }]}>
      <View style={[styles.thumb, { backgroundColor: c.accentSoft }]}><Icon source="storefront-outline" color={c.accent} size={17} /></View>
      <View style={styles.detail}><Text style={[styles.venue, { color: c.ink }]}>{params.venue}</Text>
        <Text style={[styles.hint, { color: c.muted }]}>{params.court}{params.start && params.end ? ' · ' + time(params.start) + ' – ' + time(params.end) + ' · ' + dateLabel(params.start) : ''}</Text></View>
      {score > 0 && <View style={styles.miniStars}><Text style={[styles.score, { color: c.accent }]}>{score.toFixed(1)}</Text>
        {[1, 2, 3, 4, 5].map(i => <Icon key={i} source="star-outline" size={10} color={i <= score ? c.accent : c.faint} />)}</View>}
    </View>
    <View style={[styles.scoreBox, { borderColor: c.line, backgroundColor: c.raised }]}>
      <View ref={plume} collapsable={false}><FeatherBloom score={score} /></View>
      <Text style={[styles.quality, { color: c.muted }]}>Chất lượng sân</Text>
      <View style={styles.stars}>{labels.slice(1).map((label, i) => <Pressable key={label} disabled={locked} accessibilityRole="radio"
        accessibilityLabel={(i + 1) + ' sao'} accessibilityState={{ checked: score === i + 1 }} hitSlop={4}
        style={styles.starTarget} onPress={() => { if (!quiet) buzz(); setRating(i + 1); }}>
        <Icon source={score > i ? "star" : "star-outline"} color={score > i ? c.accent : c.faint} size={Math.min(34, (contentWidth - 76) / 5)} />
      </Pressable>)}</View>
      <View style={styles.word}>{!!score && <Text style={[styles.score, { color: c.ink }]}>{labels[score]}</Text>}
        {!readOnly && <Text style={hint}>Chạm vào ngôi sao để chọn điểm</Text>}</View>
    </View>
    <Text style={heading}>Điều bạn thích nhất</Text>
    {tags.isError && !readOnly && <FeedbackState kind="error" message={tags.error.message} onRetry={() => void tags.refetch()} />}
    <View style={styles.wrap}>{(saved?.tags ?? tags.data ?? []).map(tag => {
      const selected = readOnly || tagIds.includes(tag.id);
      return <Pressable key={tag.id} disabled={locked} accessibilityRole="checkbox" accessibilityState={{ checked: selected }}
        onPress={() => setTags(ids => selected ? ids.filter(id => id !== tag.id) : [...ids, tag.id])}
        style={[styles.chip, { backgroundColor: selected ? c.accentSoft : c.surface, borderColor: selected ? c.accent : c.surface }]}>
        <Text style={{ fontSize: 13, fontFamily: selected ? fontFamily.semibold : fontFamily.medium, color: selected ? c.accent : c.muted }}>{tag.label}</Text>
      </Pressable>;
    })}</View>
    <View style={styles.between}><Text style={heading}>Ảnh &amp; video</Text><Text style={hint}>{attachments.length}/5</Text></View>
    <View style={[styles.wrap, { gap: 8 }]}>{attachments.map((m, i) => <View key={m.id}>
      <Pressable accessibilityRole="button" accessibilityLabel={'Xem tệp ' + (i + 1)} onPress={() => setPreview(m)} style={[styles.tile, { backgroundColor: c.surface }]}>
        {m.mimeType.startsWith('video/') ? <Icon source="play-circle-outline" size={30} color={c.accent} /> :
          <Image source={mediaSource(m.id, token)} style={StyleSheet.absoluteFill} resizeMode="cover" />}
      </Pressable>
      {!locked && <IconButton icon="close" size={18} hitSlop={6} accessibilityLabel={'Bỏ tệp ' + (i + 1)} containerColor={c.raised} style={styles.remove}
        onPress={() => setMedia(items => items.filter(item => item.id !== m.id))} />}
    </View>)}
      {!locked && media.length < 5 && <Pressable accessibilityRole="button" accessibilityLabel="Thêm ảnh hoặc video" disabled={pick.isPending}
        onPress={() => pick.mutate()} style={[styles.tile, { borderWidth: 1, borderColor: c.line }]}>
        {pick.isPending ? <ActivityIndicator /> : <><Icon source="camera-plus-outline" size={15} color={c.muted} /><Text style={{ fontSize: 12, color: c.faint }}>Thêm</Text></>}
      </Pressable>}
    </View>
    {pick.isError && <Text accessibilityRole="alert" style={{ color: c.ink }}>{pick.error.message}</Text>}
    <View style={styles.between}><Text style={heading}>Chia sẻ cảm nhận</Text><Text style={hint}>{(saved?.comment ?? comment).length}/500</Text></View>
    <TextInput accessibilityLabel="Chia sẻ cảm nhận" multiline maxLength={500} editable={!locked} underlineColorAndroid="transparent"
      value={saved?.comment ?? comment} onChangeText={setComment} textAlignVertical="top"
      style={[styles.comment, { color: c.ink, backgroundColor: c.surface }]} />
    <View style={styles.between}><View style={styles.detail}><Text style={heading}>Đánh giá ẩn danh</Text>
      <Text style={hint}>Tên và ảnh đại diện sẽ được ẩn</Text></View>
      <Pressable accessibilityRole="switch" accessibilityLabel="Đánh giá ẩn danh" accessibilityState={{ checked: saved?.isAnonymous ?? anonymous, disabled: locked }}
        hitSlop={8} disabled={locked} onPress={() => setAnonymous(!anonymous)}
        style={[styles.toggle, (saved?.isAnonymous ?? anonymous) ? { backgroundColor: c.accent, alignItems: 'flex-end' } : { backgroundColor: c.line }]}>
        <View style={[styles.knob, { backgroundColor: c.raised }]} />
      </Pressable></View>
    {send.isError && !readOnly && <Text accessibilityRole="alert" style={{ color: c.ink }}>{send.error.message}</Text>}
    {preview && <Modal visible onRequestClose={() => setPreview(null)} animationType="fade">
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}><Button onPress={() => setPreview(null)}>Đóng</Button>
        {preview.mimeType.startsWith('video/') ? <VideoPreview id={preview.id} token={token} /> :
          <Image source={mediaSource(preview.id, token)} style={styles.preview} resizeMode="contain" />}</SafeAreaView>
    </Modal>}
  </Screen>;
}
const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  back: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  title: { ...detailHeading, flex: 1 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, paddingVertical: 11, paddingHorizontal: 12 },
  thumb: { height: 40, width: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  detail: { flex: 1, minWidth: 0, gap: 2 },
  venue: { fontSize: 15, fontFamily: fontFamily.semibold },
  miniStars: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  score: { fontSize: 13, fontFamily: fontFamily.semibold },
  hint: { fontSize: 12 },
  heading: { fontSize: 14, fontFamily: fontFamily.semibold },
  quality: { fontSize: 14, fontFamily: fontFamily.medium },
  scoreBox: { alignItems: 'center', borderWidth: 1, borderRadius: 18, padding: 16, gap: 11 },
  stars: { flexDirection: 'row', width: '100%', maxWidth: 290 },
  starTarget: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  word: { alignItems: 'center', gap: 3 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { borderRadius: 12, borderWidth: 1, minHeight: 48, justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  tile: { height: 70, width: 70, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 2 },
  remove: { position: 'absolute', right: -2, top: -2, width: 36, height: 36, margin: 0 },
  comment: { minHeight: 92, borderRadius: 12, padding: 12, fontSize: 16, fontFamily: fontFamily.regular },
  toggle: { height: 24, width: 40, borderRadius: 12, padding: 2 },
  knob: { height: 20, width: 20, borderRadius: 10 },
  submit: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14 },
  submitLabel: { fontSize: 15, fontFamily: fontFamily.semibold, letterSpacing: -0.1 },
  preview: { flex: 1, width: '100%' },
});
