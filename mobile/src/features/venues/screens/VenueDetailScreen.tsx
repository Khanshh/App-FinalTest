import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Linking, ScrollView, Share, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator,
  Button,
  Divider,
  Icon,
  IconButton,
  Text,
  TouchableRipple,
} from 'react-native-paper';

import { useRef } from 'react';
import { useTransitions } from '@/components/rally/Transitions';
import { Reveal } from '@/components/Motion';
import { Screen } from '@/components/Screen';
import { ScreenActionBar } from '@/components/ScreenActionBar';
import { useSession } from '@/features/auth/SessionProvider';
import { messageInboxKey, messagesApi } from '@/features/messages/api';
import { fontFamily, fontSize, iconSize, radius, spacing, touchTarget, useDesignColors } from '@/theme/theme';
import { courtImage } from '@/lib/media';
import { usePageLayout } from '@/theme/usePageLayout';
import { fetchVenueDetail, venueDetailKey } from '../api';
import { VenueReviews } from '../VenueReviews';
import { CourtPhoto } from '../CourtPhoto';
import { formatVnd } from '../searchLogic';

const courtTypeLabels = { INDOOR: 'Trong nhà', OUTDOOR: 'Ngoài trời', MIXED: 'Trong nhà và ngoài trời' };
const amenityIcons: Record<string, string> = {
  wifi: 'wifi',
  'bãi đỗ xe': 'car-outline',
  'phòng tắm': 'shower',
  'nước uống': 'cup-water',
  'điều hòa': 'air-conditioner',
  'thuê vợt': 'badminton',
  'căn tin': 'food-outline',
};

export function VenueDetailScreen() {
  const { id, date } = useLocalSearchParams<{ id: string; date?: string }>();
  const colors = useDesignColors();
  const { compact, contentWidth } = usePageLayout();
  const hero = useRef<React.ComponentRef<typeof View>>(null);
  const transitions = useTransitions();
  const detail = useQuery({
    queryKey: venueDetailKey(id),
    queryFn: ({ signal }) => fetchVenueDetail(id, signal),
    enabled: Boolean(id),
  });
  const { session } = useSession();
  const queryClient = useQueryClient();
  const openChat = useMutation({
    mutationFn: ({ accessToken, venueId }: { accessToken: string; venueId: string }) =>
      messagesApi.openVenue(accessToken, venueId),
  });

  const backButton = (
    <IconButton
      icon="arrow-left"
      size={iconSize.regular}
      accessibilityLabel="Quay lại"
      style={styles.headerIcon}
      iconColor={colors.ink}
      containerColor={colors.surface}
      onPress={() => {
        if (router.canGoBack()) {
          if (hero.current) transitions?.back(id, hero.current);
          router.back();
        }
        else router.replace('/venues');
      }}
    />
  );

  if (id && detail.isPending) {
    return (
      <Screen safeTop>
        {backButton}
        <View style={styles.centerState}>
          <ActivityIndicator size="large" />
          <Text variant="bodyMedium" style={{ color: colors.muted }}>
            Đang tải thông tin cơ sở...
          </Text>
        </View>
      </Screen>
    );
  }

  const venue = detail.data;
  if (detail.isError || !venue) {
    return (
      <Screen safeTop>
        {backButton}
        <View style={styles.centerState}>
          <Text variant="bodyMedium">
            {id ? 'Không thể tải thông tin cơ sở. Vui lòng thử lại.' : 'Không xác định được cơ sở.'}
          </Text>
          {id ? <Button mode="contained" onPress={() => void detail.refetch()}>Thử lại</Button> : null}
        </View>
      </Screen>
    );
  }

  const photos = venue.courts.flatMap(court =>
    (court.imageUrls ?? []).map(url => ({ url, name: court.name })));
  const cover = courtImage(venue.coverUrl) ? venue.coverUrl : photos.find(photo => courtImage(photo.url))?.url;
  const gallery = photos.filter(photo => photo.url !== cover);
  const address = venue.address.trim();
  const mapUrl = address
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${venue.name}, ${address}`)}`
    : undefined;
  const tags = [
    courtTypeLabels[venue.courtType],
    `${venue.courts.length} sân`,
    `${venue.openingTime} – ${venue.closingTime}`,
  ];

  return (
    <Screen safeTop spacing={16} footer={
      <ScreenActionBar
        label="Chọn khung giờ"
        onPress={() => router.push({ pathname: '/venues/[id]/availability', params: { id: venue.id, ...(date && { date }) } })}
        summary={
          <View>
            <Text style={[styles.note, { color: colors.muted }]}>Từ</Text>
            <View style={styles.priceLine}>
              <Text style={[styles.price, { color: colors.accent }]}>{formatVnd(venue.minPriceVnd)}</Text>
              <Text style={[styles.note, { color: colors.muted }]}>/giờ</Text>
            </View>
          </View>
        }
      />
    }>
      <View style={styles.header}>
        {backButton}
        <View style={styles.row}>
          <IconButton
            icon="chat-outline"
            size={iconSize.regular}
            style={styles.headerIcon}
            iconColor={colors.ink}
            containerColor={colors.surface}
            accessibilityLabel="Nhắn tin cho chủ sân"
            loading={openChat.isPending}
            disabled={openChat.isPending}
            onPress={() => {
              if (!session) {
                router.push({ pathname: '/', params: { screen: 'login' } });
                return;
              }
              openChat.mutate({ accessToken: session.accessToken, venueId: venue.id }, {
                onSuccess: ({ id: conversationId }) => {
                  void queryClient.invalidateQueries({ queryKey: messageInboxKey(session.userId, 'customer') });
                  router.push({ pathname: '/messages/[conversationId]', params: { conversationId } });
                },
              });
            }}
          />
          <IconButton
            icon="share-variant-outline"
            size={iconSize.regular}
            style={styles.headerIcon}
            iconColor={colors.ink}
            containerColor={colors.surface}
            accessibilityLabel="Chia sẻ sân"
            onPress={() => {
              const message = [venue.name, address, mapUrl].filter(Boolean).join('\n');
              void Share.share({ message }).catch(() => Alert.alert('Không thể chia sẻ sân'));
            }}
          />
        </View>
      </View>
      {openChat.error ? <Text accessibilityRole="alert">{openChat.error.message}</Text> : null}

      <View ref={hero} collapsable={false} onLayout={() => {
        if (hero.current) transitions?.arrive(id, hero.current);
      }} style={{ borderRadius: radius.photo, overflow: 'hidden', height: Math.round(contentWidth / 1.8) }}>
        <CourtPhoto name={venue.name} url={cover} wide expandable />
      </View>
      {gallery.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {gallery.map(photo => <View key={photo.url} style={{ gap: 4 }}>
            <CourtPhoto {...photo} size={168} expandable />
            <Text variant="labelMedium">{photo.name}</Text>
          </View>)}
        </ScrollView>
      )}
      <Reveal order={1} style={styles.titleBlock}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>{venue.name}</Text>
        <View style={styles.row}>
          <Icon source="map-marker-outline" size={iconSize.small} color={colors.muted} />
          <Text style={[styles.address, { color: colors.muted }]}>{address}</Text>
        </View>
      </Reveal>
      <View style={styles.tags}>
        {tags.map(tag => (
          <View key={tag} style={[styles.tag, { backgroundColor: colors.surface }]}>
            <Text style={[styles.note, { color: colors.ink }]}>{tag}</Text>
          </View>
        ))}
      </View>
      <View style={styles.contact}>
        {mapUrl ? (
          <TouchableRipple
            accessibilityRole="button"
            style={[styles.contactAction, { backgroundColor: colors.accentSoft }]}
            onPress={() => {
              void Linking.openURL(mapUrl).catch(() => {
                Alert.alert('Không thể mở Google Maps', 'Vui lòng thử lại hoặc tìm sân theo địa chỉ.');
              });
            }}
          >
            <View style={styles.row}>
              <Icon source="directions" size={iconSize.regular} color={colors.accent} />
              <Text style={[styles.contactLabel, { color: colors.accent }]}>Chỉ đường Google Maps</Text>
            </View>
          </TouchableRipple>
        ) : null}
        {venue.contactPhone ? (
          <TouchableRipple
            accessibilityRole="button"
            style={[styles.contactAction, { backgroundColor: colors.accentSoft }]}
            onPress={() => {
              void Linking.openURL(`tel:${venue.contactPhone.replace(/\s+/g, '')}`)
                .catch(() => Alert.alert('Không thể gọi sân'));
            }}
          >
            <View style={styles.row}>
              <Icon source="phone-outline" size={iconSize.regular} color={colors.accent} />
              <Text style={[styles.contactLabel, { color: colors.accent }]}>Gọi sân</Text>
            </View>
          </TouchableRipple>
        ) : null}
      </View>
      {venue.description ? <Text style={[styles.addressText, { color: colors.muted }]}>{venue.description}</Text> : null}

      <Divider style={{ backgroundColor: colors.line }} />
      {venue.amenities.length ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>Tiện ích</Text>
          <View style={styles.amenities}>
            {venue.amenities.map(amenity => (
              <View key={amenity} style={[styles.amenity, compact && styles.amenityCompact]}>
                <View style={[styles.amenityIcon, { backgroundColor: colors.accentSoft }]}>
                  <Icon source={amenityIcons[amenity.toLocaleLowerCase('vi')] ?? 'check-circle-outline'} size={iconSize.regular} color={colors.ink} />
                </View>
                <Text style={[styles.amenityLabel, { color: colors.muted }]}>{amenity}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      <View style={styles.section}>
        <View style={styles.header}>
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>Bảng giá</Text>
          <Text style={[styles.note, { color: colors.muted }]}>Theo giờ</Text>
        </View>
        {venue.courts.map(court => (
          <View key={court.id} style={[styles.header, styles.rateRow, { borderColor: colors.line }, compact && styles.priceRowCompact]}>
            <View style={compact ? undefined : styles.flexOne}>
              <Text style={[styles.addressText, { color: colors.muted }]}>{court.name}</Text>
              {court.description ? (
                <Text style={[styles.note, { color: colors.muted }]}>{court.description}</Text>
              ) : null}
            </View>
            <Text style={[styles.priceRow, { color: colors.ink }]}>
              {formatVnd(court.hourlyPriceVnd)}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.header}>
        <Text style={[styles.sectionTitle, { color: colors.ink }]}>Đánh giá</Text>
        <Text style={[styles.note, { color: colors.muted }]}>
          {venue.reviewCount > 0 ? `${venue.rating.toFixed(1)}/5 · ${venue.reviewCount} đánh giá` : 'Chưa có đánh giá'}
        </Text>
      </View>
      <VenueReviews key={venue.id} venueId={venue.id} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  centerState: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xl, gap: spacing.sm },
  header: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'space-between', alignItems: 'center' },
  headerIcon: { width: touchTarget, height: touchTarget, margin: 0 },
  titleBlock: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  tag: { maxWidth: '100%', paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.small },
  contact: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  contactAction: {
    maxWidth: '100%', minHeight: touchTarget, justifyContent: 'center',
    paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.control,
  },
  contactLabel: { flexShrink: 1, fontSize: fontSize.label, fontFamily: fontFamily.medium },
  section: { gap: spacing.sm },
  amenities: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  amenity: { width: '22%', minWidth: touchTarget, alignItems: 'center', gap: spacing.xs },
  amenityCompact: { width: '47%' },
  amenityIcon: {
    width: touchTarget, height: touchTarget, alignItems: 'center',
    justifyContent: 'center', borderRadius: radius.control,
  },
  amenityLabel: { fontSize: fontSize.caption, textAlign: 'center' },
  flexOne: { flex: 1, minWidth: 0 },
  address: { flex: 1, minWidth: 0, fontSize: fontSize.body },
  addressText: { fontSize: fontSize.body },
  note: { flexShrink: 1, fontSize: fontSize.caption },
  title: { letterSpacing: -0.6, fontSize: 26, fontFamily: fontFamily.editorial },
  sectionTitle: { flexShrink: 1, fontSize: fontSize.emphasis, fontFamily: fontFamily.semibold },
  rateRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: spacing.sm },
  priceRow: { flexShrink: 1, fontSize: fontSize.label, fontFamily: fontFamily.semibold },
  priceRowCompact: { flexDirection: 'column', alignItems: 'flex-start', gap: spacing.xs },
  priceLine: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: spacing.xs },
  price: { flexShrink: 1, fontSize: fontSize.emphasis, fontFamily: fontFamily.semibold },
});
