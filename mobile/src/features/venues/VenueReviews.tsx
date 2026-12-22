import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { dateLabel } from '@/features/bookings/time';
import { useDesignColors } from '@/theme/theme';
import { fetchVenueReviews } from './api';

export function VenueReviews({ venueId }: { venueId: string }) {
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
        {!!item.tags.length && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {item.tags.map(tag => <Text key={tag.id} variant="labelMedium"
            style={{ backgroundColor: c.accentSoft, color: c.accent, borderRadius: 8, padding: 6 }}>{tag.label}</Text>)}
        </View>}
      </View>)}
      {reviews.isSuccess && !items.length && <Text>Chưa có đánh giá chi tiết.</Text>}
      {reviews.isError ? <Button onPress={() => void (reviews.isFetchNextPageError ? reviews.fetchNextPage() : reviews.refetch())}>
        Tải lại đánh giá
      </Button> : reviews.hasNextPage && <Button loading={reviews.isFetchingNextPage}
        disabled={reviews.isFetching} onPress={() => void reviews.fetchNextPage()}>Xem thêm đánh giá</Button>}
    </>}
  </>;
}
