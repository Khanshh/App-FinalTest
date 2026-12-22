import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState, type ComponentProps } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Button,
  Card,
  Chip,
  Dialog,
  Divider,
  Icon,
  Portal,
  Searchbar,
  Switch,
  Text,
  useTheme,
} from 'react-native-paper';

import { BottomNav } from '@/components/BottomNav';
import { MotionPressable } from '@/components/Motion';
import { Screen } from '@/components/Screen';
import { useOptionalTranslation } from '@/features/account/PreferencesProvider';
import { useSession } from '@/features/auth/SessionProvider';
import { pageHeading, fontFamily, spacing } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { CourtPhoto } from '../CourtPhoto';
import { searchVenues } from '../api';
import { countActiveFilters, formatVnd } from '../searchLogic';
import {
  AMENITY_OPTIONS,
  DEFAULT_VENUE_FILTERS,
  type CourtType,
  type PriceRangeKey,
  type VenueSearchFilters,
  type VenueSort,
} from '../types';

const SORT_OPTIONS: { value: VenueSort; labelKey: string }[] = [
  { value: 'relevance', labelKey: 'venues.sortRelevance' },
  { value: 'price_asc', labelKey: 'venues.sortPrice' },
  { value: 'rating_desc', labelKey: 'venues.sortRating' },
  { value: 'distance_asc', labelKey: 'venues.sortDistance' },
];

const DISTANCE_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'Tất cả' },
  { value: 2, label: '≤ 2 km' },
  { value: 5, label: '≤ 5 km' },
  { value: 10, label: '≤ 10 km' },
];

const PRICE_OPTIONS: { value: PriceRangeKey; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'UNDER_100K', label: 'Dưới 100k' },
  { value: '100K_150K', label: '100k – 150k' },
  { value: 'OVER_150K', label: 'Trên 150k' },
];

const RATING_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'Tất cả' },
  { value: 4.0, label: '≥ 4.0★' },
  { value: 4.5, label: '≥ 4.5★' },
];

const COURT_TYPE_OPTIONS: { value: CourtType | null; label: string }[] = [
  { value: null, label: 'Tất cả' },
  { value: 'INDOOR', label: 'Trong nhà' },
  { value: 'OUTDOOR', label: 'Ngoài trời' },
  { value: 'MIXED', label: 'Kết hợp' },
];

function courtTypeLabel(type: CourtType, t: (k: string) => string): string {
  if (type === 'INDOOR') return t('venues.indoor');
  if (type === 'OUTDOOR') return t('venues.outdoor');
  return t('venues.mixed');
}

function ChoiceChip({ selected, ...props }: ComponentProps<typeof Chip>) {
  const { colors } = useTheme();
  return (
    <Chip {...props} selected={selected} mode={selected ? 'flat' : 'outlined'}
      accessibilityState={{ selected }}
      style={[styles.choice, { borderColor: selected ? colors.primaryContainer : colors.outlineVariant }]}
      textStyle={styles.choiceText} />
  );
}

export function VenueSearchScreen() {
  const { height, compact } = usePageLayout();
  const router = useRouter();
  const theme = useTheme();
  const { session } = useSession();
  const { t } = useOptionalTranslation();

  const [filters, setFilters] = useState<VenueSearchFilters>(DEFAULT_VENUE_FILTERS);
  const [draftFilters, setDraftFilters] = useState<VenueSearchFilters>(DEFAULT_VENUE_FILTERS);
  const [filterModalOpen, setFilterModalOpen] = useState(false);

  const search = useQuery({
    queryKey: ['venue-search', filters],
    queryFn: ({ signal }) => searchVenues(filters, undefined, signal),
    placeholderData: keepPreviousData,
  });
  const venues = search.data ?? [];

  const activeFilterCount = countActiveFilters(filters);

  function openFilterModal() {
    setDraftFilters(filters);
    setFilterModalOpen(true);
  }

  function applyDraftFilters() {
    setFilters(draftFilters);
    setFilterModalOpen(false);
  }

  function resetAllFilters() {
    const next = { ...DEFAULT_VENUE_FILTERS, query: '' };
    setFilters(next);
    setDraftFilters(next);
    setFilterModalOpen(false);
  }

  function toggleDraftAmenity(amenity: string) {
    setDraftFilters((prev) => {
      const exists = prev.amenities.includes(amenity);
      return {
        ...prev,
        amenities: exists
          ? prev.amenities.filter((item) => item !== amenity)
          : [...prev.amenities, amenity],
      };
    });
  }

  return (
    <Screen safeTop footer={<BottomNav isGuest={!session} />}>
      <Text style={[styles.heading, { color: theme.colors.onBackground }]}>
        {t('venues.title')}
      </Text>

      <View style={styles.searchRow}>
        <Searchbar
          placeholder={t('venues.searchPlaceholder')}
          value={filters.query}
          onChangeText={(text) => setFilters((prev) => ({ ...prev, query: text }))}
          style={[styles.searchbar, { backgroundColor: theme.colors.surfaceVariant }]}
          inputStyle={styles.searchInput}
        />
        <MotionPressable
          onPress={openFilterModal}
          accessibilityLabel="Mở bộ lọc"
          style={[
            styles.filterBtn,
            {
              backgroundColor: theme.colors.primary,
              borderColor:
                activeFilterCount > 0 ? theme.colors.primary : theme.colors.outlineVariant,
            },
          ]}
        >
          <Icon
            source="tune-variant"
            size={23}
            color={theme.colors.onPrimary}
          />
          {activeFilterCount > 0 ? (
            <View style={[styles.badge, { backgroundColor: theme.colors.primaryContainer }]}>
              <Text style={[styles.badgeText, { color: theme.colors.primary }]}>{activeFilterCount}</Text>
            </View>
          ) : null}
        </MotionPressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {SORT_OPTIONS.map((opt) => (
          <ChoiceChip
            key={opt.value}
            selected={filters.sort === opt.value}
            onPress={() => setFilters((prev) => ({ ...prev, sort: opt.value }))}
          >
            {t(opt.labelKey)}
          </ChoiceChip>
        ))}
        <ChoiceChip
          icon="calendar-check-outline"
          selected={filters.availableOnly}
          onPress={() => setFilters((prev) => ({ ...prev, availableOnly: !prev.availableOnly }))}
        >
          {t('venues.availableToday')}
        </ChoiceChip>
      </ScrollView>

      <View style={styles.summaryRow}>
        <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {search.isFetching ? t('venues.searching') : `${venues.length} ${t('venues.matchedSuffix')}`}
        </Text>
        {activeFilterCount > 0 || filters.query.trim().length > 0 ? (
          <Button mode="text" compact onPress={resetAllFilters}>
            {t('venues.resetFilters')}
          </Button>
        ) : null}
      </View>

      {search.isPending ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" accessibilityLabel={t('venues.loading')} />
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            {t('venues.loading')}
          </Text>
        </View>
      ) : search.isError ? (
        <Card
          mode="outlined"
          style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
        >
          <Card.Content style={styles.centerState}>
            <Icon source="alert-circle-outline" size={36} color={theme.colors.error} />
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurface, textAlign: 'center' }}>
              {t('venues.loadError')}
            </Text>
            <Button mode="contained" style={styles.retry} contentStyle={styles.action} onPress={() => void search.refetch()}>
              {t('home.retry')}
            </Button>
          </Card.Content>
        </Card>
      ) : venues.length === 0 ? (
        <Card
          mode="outlined"
          style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
        >
          <Card.Content style={styles.centerState}>
            <Icon source="magnify-close" size={38} color={theme.colors.onSurfaceVariant} />
            <Text variant="titleMedium" style={styles.bold}>
              {t('venues.emptyTitle')}
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, textAlign: 'center' }}>
              {t('venues.emptySub')}
            </Text>
            <Button mode="outlined" onPress={resetAllFilters}>
              {t('venues.resetFilters')}
            </Button>
          </Card.Content>
        </Card>
      ) : (
        <View style={styles.listGap}>
          {venues.map((venue) => (
            <Card
              key={venue.id}
              mode="outlined"
              style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
              onPress={() => router.push({ pathname: '/venues/[id]', params: { id: venue.id } })}
            >
              <Card.Content style={styles.cardContent}>
                <View style={[styles.venueTopRow, compact && { flexDirection: 'column' }]}>
                  <CourtPhoto name={venue.name} url={venue.coverUrl} size={compact ? 60 : 80} />
                  <View style={compact ? { width: '100%' } : styles.flexOne}>
                    <Text variant="titleMedium" style={[styles.bold, styles.venueName]}>
                      {venue.name}
                    </Text>

                    <View style={styles.metaRow}>
                      <Icon source="map-marker-outline" size={14} color={theme.colors.onSurfaceVariant} />
                      <Text
                        variant="bodySmall"
                        style={[styles.flexOne, { color: theme.colors.onSurfaceVariant }]}
                      >
                        {venue.address}
                      </Text>
                    </View>

                    <Text variant="labelSmall" style={{ color: theme.colors.primary, marginTop: 2 }}>
                      {venue.distanceKm > 0 ? `${venue.distanceKm.toFixed(1)} km · ` : ''}{courtTypeLabel(venue.courtType, t)}
                    </Text>
                  </View>
                </View>

                <View style={styles.tagRow}>
                  {venue.reviewCount > 0 && (
                    <View style={styles.ratingBadge}>
                      <Icon source="star" size={14} color={theme.colors.primary} />
                      <Text variant="labelMedium" style={styles.bold}>
                        {venue.rating.toFixed(1)}
                      </Text>
                      <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                        ({venue.reviewCount})
                      </Text>
                    </View>
                  )}
                  <Text variant="labelMedium"
                    style={{
                      paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8,
                      color: venue.availableSlotsToday > 0 ? theme.colors.primary : theme.colors.onSurfaceVariant,
                      backgroundColor:
                        venue.availableSlotsToday > 0
                          ? theme.colors.primaryContainer
                          : theme.colors.surfaceVariant,
                    }}
                  >
                    {venue.availableSlotsToday > 0
                      ? `Còn ${venue.availableSlotsToday} khung hôm nay`
                      : 'Hết lịch hôm nay'}
                  </Text>
                </View>

                {venue.matchedCourtNames.length > 0 ? (
                  <Text variant="labelSmall" style={{ color: theme.colors.primary }}>
                    Khớp sân: {venue.matchedCourtNames.join(', ')}
                  </Text>
                ) : null}

                {venue.amenities.length > 0 && (
                  <Text
                    variant="bodySmall"
                    numberOfLines={1}
                    style={{ color: theme.colors.onSurfaceVariant }}
                  >
                    {venue.amenities.join(' · ')}
                  </Text>
                )}

                <Divider />

                <View style={styles.rowBetween}>
                  <View style={styles.rate}>
                    <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                      {venue.activeCourtCount} sân · {venue.openingTime} – {venue.closingTime}
                    </Text>
                    <Text variant="titleMedium" style={[styles.bold, { color: theme.colors.primary }]}>
                      Từ {formatVnd(venue.minPriceVnd)}/giờ
                    </Text>
                  </View>
                  <Button
                    mode="contained-tonal"
                    contentStyle={styles.action}
                    compact
                    onPress={() => router.push({ pathname: '/venues/[id]', params: { id: venue.id } })}
                  >
                    Xem sân
                  </Button>
                </View>
              </Card.Content>
            </Card>
          ))}
        </View>
      )}

      <Portal>
        <Dialog style={{ borderRadius: 20, marginHorizontal: 16, backgroundColor: theme.colors.surface }} visible={filterModalOpen} onDismiss={() => setFilterModalOpen(false)}>
          <Dialog.Title>Bộ lọc tìm sân</Dialog.Title>
          <Dialog.ScrollArea style={{ maxHeight: Math.min(530, height * 0.62), flexShrink: 1 }}>
            <ScrollView contentContainerStyle={styles.dialogBody}>
              <Text variant="titleMedium" style={styles.bold}>
                Khoảng cách
              </Text>
              <View style={styles.wrapRow}>
                {DISTANCE_OPTIONS.map((opt) => (
                  <ChoiceChip
                    key={opt.label}
                    selected={draftFilters.maxDistanceKm === opt.value}
                    onPress={() => setDraftFilters((p) => ({ ...p, maxDistanceKm: opt.value }))}
                  >
                    {opt.label}
                  </ChoiceChip>
                ))}
              </View>

              <Text variant="titleMedium" style={styles.bold}>
                Mức giá / giờ
              </Text>
              <View style={styles.wrapRow}>
                {PRICE_OPTIONS.map((opt) => (
                  <ChoiceChip
                    key={opt.value}
                    selected={draftFilters.priceRange === opt.value}
                    onPress={() => setDraftFilters((p) => ({ ...p, priceRange: opt.value }))}
                  >
                    {opt.label}
                  </ChoiceChip>
                ))}
              </View>

              <Text variant="titleMedium" style={styles.bold}>
                Đánh giá
              </Text>
              <View style={styles.wrapRow}>
                {RATING_OPTIONS.map((opt) => (
                  <ChoiceChip
                    key={opt.label}
                    selected={draftFilters.minRating === opt.value}
                    onPress={() => setDraftFilters((p) => ({ ...p, minRating: opt.value }))}
                  >
                    {opt.label}
                  </ChoiceChip>
                ))}
              </View>

              <Text variant="titleMedium" style={styles.bold}>
                Loại sân
              </Text>
              <View style={styles.wrapRow}>
                {COURT_TYPE_OPTIONS.map((opt) => (
                  <ChoiceChip
                    key={opt.label}
                    selected={draftFilters.courtType === opt.value}
                    onPress={() => setDraftFilters((p) => ({ ...p, courtType: opt.value }))}
                  >
                    {opt.label}
                  </ChoiceChip>
                ))}
              </View>

              <Text variant="titleMedium" style={styles.bold}>
                Tiện ích
              </Text>
              <View style={styles.wrapRow}>
                {AMENITY_OPTIONS.map((amenity) => (
                  <ChoiceChip
                    key={amenity}
                    selected={draftFilters.amenities.includes(amenity)}
                    onPress={() => toggleDraftAmenity(amenity)}
                  >
                    {amenity}
                  </ChoiceChip>
                ))}
              </View>

              <View style={styles.switchRow}>
                <Text variant="titleMedium" style={[styles.bold, styles.flexOne]}>
                  Chỉ hiện sân còn trống hôm nay
                </Text>
                <Switch
                  value={draftFilters.availableOnly}
                  onValueChange={(value) =>
                    setDraftFilters((prev) => ({ ...prev, availableOnly: value }))
                  }
                />
              </View>
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button contentStyle={styles.action} onPress={resetAllFilters}>Đặt lại</Button>
            <Button mode="contained" contentStyle={styles.action} onPress={applyDraftFilters}>
              Áp dụng
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { ...pageHeading, flexShrink: 1 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  searchbar: { flex: 1, minWidth: 0, borderRadius: 14, elevation: 0 },
  searchInput: { minHeight: 54, fontSize: 16 },
  filterBtn: {
    width: 54,
    height: 54,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -5,
    minWidth: 22,
    minHeight: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { fontSize: 12, fontFamily: fontFamily.semibold },
  choice: { borderRadius: 12 },
  choiceText: { marginVertical: 14 },
  chipRow: { flexDirection: 'row', gap: spacing.sm, paddingVertical: 2 },
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  centerState: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xl, gap: spacing.sm },
  listGap: { gap: spacing.md },
  card: { borderRadius: 10 },
  cardContent: { gap: 9 },
  venueTopRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  rowBetween: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ratingBadge: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  flexOne: { flex: 1, minWidth: 0 },
  rate: { flexGrow: 1, flexShrink: 1, flexBasis: 155, gap: 4 },
  venueName: { fontSize: 17, lineHeight: 23, marginBottom: 5 },
  bold: { fontFamily: fontFamily.semibold },
  retry: { borderRadius: 12, marginTop: 6 },
  action: { minHeight: 48, paddingHorizontal: 8 },
  dialogBody: { gap: 14, paddingVertical: spacing.sm },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
});
