import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Image, Modal, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PhotoViewer } from '@/components/PhotoViewer';
import { env } from '@/config/env';
import { Button, Icon, IconButton, Text } from 'react-native-paper';

import { dateLabel } from '@/features/bookings/time';
import { useDesignColors } from '@/theme/theme';
import { fetchVenueReviews } from './api';

function VideoPreview({ uri, close }: { uri: string; close: () => void }) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useVideoPlayer, VideoView }: typeof import('expo-video') = require('expo-video');
  const player = useVideoPlayer(uri);
  return <Modal onRequestClose={close}>
    <SafeAreaView style={{ flex: 1, backgroundColor: 'black' }}>
      <IconButton accessibilityLabel="Đóng video" icon="close" iconColor="white" onPress={close} />
      <VideoView player={player} nativeControls style={{ flex: 1 }} />
    </SafeAreaView>
  </Modal>;
}

export function VenueReviews({ venueId }: { venueId: string }) {
  const [preview, setPreview] = useState<{ uri: string; video: boolean } | null>(null);
  const close = () => setPreview(null);
  const [open, setOpen] = useState(false);
  const c = useDesignColors();
  const reviews = useInfiniteQuery({
    queryKey: ['venue-reviews', venueId],
    enabled: open,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => fetchVenueReviews(venueId, pageParam, signal),
    getNextPageParam: page => (page.page + 1) * page.size < page.totalElements ? page.page + 1 : undefined,
  });
  const items = reviews.data?.pages.flatMap(page => page.items) ?? [];
  return <>
    <Button mode="outlined" loading={reviews.isLoading} onPress={() => setOpen(!open)}>
      {open ? 'Thu gọn đánh giá' : 'Xem chi tiết đánh giá'}
    </Button>
    {open && <>
      {items.map(item => <View key={item.id} style={{ backgroundColor: c.surface, borderRadius: 14, padding: 14, gap: 6 }}>
        <Text variant="titleSmall">{item.authorName || 'Người chơi ẩn danh'}</Text>
        <Text style={{ color: c.accent }} accessibilityLabel={item.rating + ' trên 5 sao'}>
          {'★'.repeat(item.rating) + '☆'.repeat(5 - item.rating)}
        </Text>
        <Text variant="bodySmall" style={{ color: c.muted }}>{item.courtName} · {dateLabel(item.createdAt)}</Text>
        {!!item.comment && <Text selectable>{item.comment}</Text>}
        {!!item.attachments?.length && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {item.attachments.map(({ position, mimeType }) => {
            const uri = env.apiUrl + '/venues/' + encodeURIComponent(venueId)
              + '/reviews/' + encodeURIComponent(item.id) + '/attachments/' + position;
            const video = mimeType === 'video/mp4';
            return <Pressable key={position} accessibilityRole="button"
              accessibilityLabel={(video ? 'Xem video đánh giá ' : 'Xem ảnh đánh giá ') + position}
              onPress={() => setPreview({ uri, video })}
              style={{ width: 72, height: 72, borderRadius: 10, overflow: 'hidden', backgroundColor: c.accentSoft,
                alignItems: 'center', justifyContent: 'center' }}>
              {video ? <Icon source="play-circle-outline" size={32} color={c.accent} />
                : <Image source={{ uri }} style={{ width: 72, height: 72 }} />}
            </Pressable>;
          })}
        </View>}
        {!!item.tags.length && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {item.tags.map(tag => <Text key={tag.id} variant="labelMedium"
            style={{ backgroundColor: c.accentSoft, color: c.accent, borderRadius: 8, padding: 6 }}>{tag.label}</Text>)}
        </View>}
      </View>)}
      {preview && (preview.video ? <VideoPreview uri={preview.uri} close={close} />
        : <PhotoViewer source={{ uri: preview.uri }} onClose={close} />)}
      {reviews.isSuccess && !items.length && <Text>Chưa có đánh giá chi tiết.</Text>}
      {reviews.isError ? <Button onPress={() => void (reviews.isFetchNextPageError ? reviews.fetchNextPage() : reviews.refetch())}>
        Tải lại đánh giá
      </Button> : reviews.hasNextPage && <Button loading={reviews.isFetchingNextPage}
        disabled={reviews.isFetching} onPress={() => void reviews.fetchNextPage()}>Xem thêm đánh giá</Button>}
    </>}
  </>;
}
