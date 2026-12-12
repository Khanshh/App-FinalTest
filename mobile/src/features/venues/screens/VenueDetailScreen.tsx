import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator,
  Button,
  Card,
  Chip,
  Divider,
  Icon,
  Text,
  useTheme,
} from 'react-native-paper';

import { Screen } from '@/components/Screen';
import { useSession } from '@/features/auth/SessionProvider';
import { messageInboxKey, messagesApi } from '@/features/messages/api';
import { fontFamily, spacing } from '@/theme/theme';
import { fetchVenueDetail } from '../api';
import { formatVnd } from '../searchLogic';
import { venueImageFor } from '../venueImages';
import type { VenueDetail } from '../types';

export function VenueDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const [venue, setVenue] = useState<VenueDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { session } = useSession();
  const queryClient = useQueryClient();
  const openChat = useMutation({
    mutationFn: ({ accessToken, venueId }: { accessToken: string; venueId: string }) =>
      messagesApi.openVenue(accessToken, venueId),
  });

  const loadDetail = useCallback(async () => {
    if (!id) {
      setError('Không xác định được cơ sở.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await fetchVenueDetail(id);
      setVenue(data);
    } catch {
      setError('Không thể tải thông tin cơ sở. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (loading) {
    return (
      <Screen>
        <View style={styles.centerState}>
          <ActivityIndicator size="large" />
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            Đang tải thông tin cơ sở...
          </Text>
        </View>
      </Screen>
    );
  }

  if (error || !venue) {
    return (
      <Screen>
        <View style={styles.centerState}>
          <Text variant="bodyMedium">{error || 'Không tìm thấy cơ sở.'}</Text>
          <Button mode="contained" onPress={() => void loadDetail()}>
            Thử lại
          </Button>
        </View>
      </Screen>
    );
  }

  return (
    <Screen spacing={11}>
      <Image source={venueImageFor(venue.id)} style={styles.heroImage} resizeMode="cover" />
      <Card
        mode="contained"
        style={[styles.card, { backgroundColor: theme.colors.background }]}
      >
        <Card.Content style={styles.contentGap}>
          <View style={styles.rowBetween}>
            <Text style={[styles.title, styles.flexOne]}>
              {venue.name}
            </Text>
            <View style={styles.ratingRow}>
              <Icon source="star" size={16} color="#D97706" />
              <Text variant="titleSmall" style={styles.bold}>
                {venue.rating.toFixed(1)}
              </Text>
            </View>
          </View>

          <View style={styles.metaRow}>
            <Icon source="map-marker-outline" size={18} color={theme.colors.primary} />
            <Text variant="bodyMedium" style={styles.flexOne}>
              {venue.address} ({venue.distanceKm.toFixed(1)} km)
            </Text>
          </View>

          <View style={styles.metaRow}>
            <Icon source="clock-outline" size={18} color={theme.colors.primary} />
            <Text variant="bodyMedium">
              Giờ mở cửa: {venue.openingTime} – {venue.closingTime}
            </Text>
          </View>

          <View style={styles.metaRow}>
            <Icon source="phone-outline" size={18} color={theme.colors.primary} />
            <Text variant="bodyMedium" style={styles.flexOne}>
              {venue.contactPhone}
            </Text>
            <Button
              mode="outlined"
              compact
              onPress={() => void Linking.openURL(`tel:${venue.contactPhone.replace(/\s+/g, '')}`)}
            >
              Gọi sân
            </Button>
          </View>

          <Button
            mode="outlined"
            icon="chat-outline"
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
          >
            Nhắn tin cho chủ sân
          </Button>
          {openChat.error && <Text accessibilityRole="alert" style={{ color: theme.colors.error }}>
            {openChat.error.message}
          </Text>}

          {venue.description ? (
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              {venue.description}
            </Text>
          ) : null}

          <Text style={styles.sectionTitle}>Tiện ích</Text>
          <View style={styles.wrapRow}>
            {venue.amenities.map((amenity) => (
              <Chip key={amenity} compact>
                {amenity}
              </Chip>
            ))}
          </View>
        </Card.Content>
      </Card>

      <Text variant="titleMedium" style={styles.bold}>
        Danh sách sân ({venue.courts.length})
      </Text>

      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        {venue.courts.map((court, index) => (
          <View key={court.id}>
            <View style={styles.courtRow}>
              <View style={styles.flexOne}>
                <Text variant="titleSmall" style={styles.bold}>
                  {court.name}
                </Text>
                {court.description ? (
                  <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                    {court.description}
                  </Text>
                ) : null}
              </View>
              <Text variant="titleSmall" style={[styles.bold, { color: theme.colors.primary }]}>
                {formatVnd(court.hourlyPriceVnd)}/giờ
              </Text>
            </View>
            {index < venue.courts.length - 1 ? <Divider /> : null}
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centerState: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xl, gap: spacing.sm },
  card: { borderRadius: 16, overflow: 'hidden' },
  heroImage: { width: '100%', aspectRatio: 2, borderRadius: 18 },
  contentGap: { gap: spacing.sm, paddingHorizontal: 0, paddingVertical: spacing.sm },
  rowBetween: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  courtRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    gap: spacing.sm,
  },
  flexOne: { flex: 1, minWidth: 0 },
  title: { fontSize: 23, lineHeight: 30, fontFamily: fontFamily.semibold },
  sectionTitle: { fontSize: 13.5, fontFamily: fontFamily.semibold },
  bold: { fontFamily: fontFamily.semibold },
});
