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
import { PhotoDestination, useTransitions } from '@/components/rally/Transitions';
import { Reveal } from '@/components/Motion';
import { Screen } from '@/components/Screen';
import { ScreenActionBar } from '@/components/ScreenActionBar';
import { useOptionalTranslation } from '@/features/account/PreferencesProvider';
import { useSession } from '@/features/auth/SessionProvider';
import { messageInboxKey, messagesApi } from '@/features/messages/api';
import { fontFamily, fontSize, iconSize, radius, spacing, touchTarget, useDesignColors } from '@/theme/theme';
import { courtImage } from '@/lib/media';
import { usePageLayout } from '@/theme/usePageLayout';
import { fetchVenueDetail, venueDetailKey } from '../api';
import { VenueReviews } from '../VenueReviews';
import { CourtPhoto } from '../CourtPhoto';
import { formatVnd } from '../searchLogic';

const amenityDetails: Record<string, { icon: string; label: string }> = {
  wifi: { icon: 'wifi', label: 'venues.wifi' },
  'bãi đỗ xe': { icon: 'car-outline', label: 'venues.parking' },
  'phòng tắm': { icon: 'shower', label: 'venues.showers' },
  'nước uống': { icon: 'cup-water', label: 'venues.water' },
  'điều hòa': { icon: 'air-conditioner', label: 'venues.ac' },
  'thuê vợt': { icon: 'badminton', label: 'venues.rackets' },
  'căn tin': { icon: 'food-outline', label: 'venues.cafeteria' },
};

export function VenueDetailScreen() {
  const { id, date } = useLocalSearchParams<{ id: string; date?: string }>();
  const { t } = useOptionalTranslation();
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
      accessibilityLabel={t('common.back')}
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
            {t('venues.detailLoading')}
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
            {t(id ? 'venues.detailError' : 'venues.missing')}
          </Text>
          {id ? <Button mode="contained" onPress={() => void detail.refetch()}>{t('home.retry')}</Button> : null}
        </View>
      </Screen>
    );
  }

  const photos = new Map<string, string>();
  if (venue.coverUrl && courtImage(venue.coverUrl)) photos.set(venue.coverUrl, venue.name);
  for (const court of venue.courts) {
    for (const url of court.imageUrls ?? []) {
      if (!photos.has(url) && courtImage(url)) photos.set(url, court.name);
    }
  }
  const address = venue.address.trim();
  const mapUrl = address
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${venue.name}, ${address}`)}`
    : undefined;
  const tags = [
    t('venues.' + venue.courtType.toLowerCase()),
    `${venue.courts.length} ${t(venue.courts.length === 1 ? 'venues.court' : 'home.courtsUnit')}`,
    `${venue.openingTime} – ${venue.closingTime}`,
  ];

  return (
    <Screen safeTop spacing={16} footer={
      <ScreenActionBar
        label={t('venues.chooseTime')}
        onPress={() => router.push({ pathname: '/venues/[id]/availability', params: { id: venue.id, ...(date && { date }) } })}
        summary={
          <View>
            <Text style={[styles.note, { color: colors.muted }]}>{t('venues.from')}</Text>
            <View style={styles.priceLine}>
              <Text style={[styles.price, { color: colors.accent }]}>{formatVnd(venue.minPriceVnd)}</Text>
              <Text style={[styles.note, { color: colors.muted }]}>{t('home.perHour')}</Text>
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
            accessibilityLabel={t('venues.messageOwner')}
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
            accessibilityLabel={t('venues.share')}
            onPress={() => {
              const message = [venue.name, address, mapUrl].filter(Boolean).join('\n');
              void Share.share({ message }).catch(() => Alert.alert(t('venues.shareError')));
            }}
          />
        </View>
      </View>
      {openChat.error ? <Text accessibilityRole="alert">{t('venues.chatError')}</Text> : null}

      <PhotoDestination ref={hero} id={id}>
        {photos.size ? (
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}
            key={contentWidth} accessibilityLabel={t('venues.photos')}>
            {Array.from(photos, ([url, name], index) => (
              <View key={url} style={{ width: contentWidth }}>
                <CourtPhoto name={name} url={url} wide expandable />
                {photos.size > 1 && (
                  <View pointerEvents="none" style={styles.counter}>
                    <Text style={styles.counterText}>{index + 1} / {photos.size}</Text>
                  </View>
                )}
              </View>
            ))}
          </ScrollView>
        ) : <CourtPhoto name={venue.name} wide />}
      </PhotoDestination>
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
                Alert.alert(t('venues.mapsError'), t('venues.mapsRetry'));
              });
            }}
          >
            <View style={styles.row}>
              <Icon source="directions" size={iconSize.regular} color={colors.accent} />
              <Text style={[styles.contactLabel, { color: colors.accent }]}>{t('venues.directions')}</Text>
            </View>
          </TouchableRipple>
        ) : null}
        {venue.contactPhone ? (
          <TouchableRipple
            accessibilityRole="button"
            style={[styles.contactAction, { backgroundColor: colors.accentSoft }]}
            onPress={() => {
              void Linking.openURL(`tel:${venue.contactPhone.replace(/\s+/g, '')}`)
                .catch(() => Alert.alert(t('venues.callError')));
            }}
          >
            <View style={styles.row}>
              <Icon source="phone-outline" size={iconSize.regular} color={colors.accent} />
              <Text style={[styles.contactLabel, { color: colors.accent }]}>{t('venues.call')}</Text>
            </View>
          </TouchableRipple>
        ) : null}
      </View>
      {venue.description ? <Text style={[styles.addressText, { color: colors.muted }]}>{venue.description}</Text> : null}

      <Divider style={{ backgroundColor: colors.line }} />
      {venue.amenities.length ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>{t('venues.amenities')}</Text>
          <View style={styles.amenities}>
            {venue.amenities.map(amenity => {
              const info = amenityDetails[amenity.toLocaleLowerCase('vi')];
              return (
                <View key={amenity} style={[styles.amenity, compact && styles.amenityCompact]}>
                  <View style={[styles.amenityIcon, { backgroundColor: colors.accentSoft }]}>
                    <Icon source={info?.icon ?? 'check-circle-outline'} size={iconSize.regular} color={colors.ink} />
                  </View>
                  <Text style={[styles.amenityLabel, { color: colors.muted }]}>{info ? t(info.label) : amenity}</Text>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}
      <View style={styles.section}>
        <View style={styles.header}>
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>{t('venues.rates')}</Text>
          <Text style={[styles.note, { color: colors.muted }]}>{t('venues.hourly')}</Text>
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
        <Text style={[styles.sectionTitle, { color: colors.ink }]}>{t('reviews.title')}</Text>
        <Text style={[styles.note, { color: colors.muted }]}>
          {venue.reviewCount > 0 ? `${venue.rating.toFixed(1)}/5 · ${venue.reviewCount} ${t(venue.reviewCount === 1 ? 'reviews.single' : 'reviews.plural')}` : t('reviews.none')}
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
  counter: {
    position: 'absolute', right: spacing.sm, top: spacing.sm, borderRadius: radius.control,
    paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, backgroundColor: 'rgba(0,0,0,0.68)',
  },
  counterText: { fontFamily: fontFamily.semibold, fontSize: fontSize.caption, color: 'white' },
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
