import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Button,
  Card,
  Chip,
  Dialog,
  Divider,
  Icon,
  Portal,
  Snackbar,
  Text,
  useTheme,
} from 'react-native-paper';

import { CourtMark } from '@/components/CourtDetails';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { BottomNav } from '@/components/BottomNav';
import { Screen } from '@/components/Screen';
import { useSession } from '@/features/auth/SessionProvider';
import { useOptionalOwner } from '@/features/owner/OwnerProvider';
import { pageHeading, fontFamily, court, courtMint, spacing } from '@/theme/theme';
import { fetchBookingStats } from '../api';
import { useAccount } from '../AccountProvider';
import type { AccountRoleView } from '../types';

interface MenuRowProps {
  icon: string;
  title: string;
  subtitle?: string;
  onPress: () => void;
}

function MenuRow({ icon, title, subtitle, onPress }: MenuRowProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        pressed && { backgroundColor: theme.colors.surfaceVariant },
      ]}
      accessibilityRole="button"
    >
      <View style={styles.menuLeft}>
        <Icon source={icon} size={22} color={theme.colors.primary} />
        <View style={styles.menuTextGroup}>
          <Text variant="bodyLarge" style={{ color: theme.colors.onSurface }}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      <Icon source="chevron-right" size={20} color={theme.colors.onSurfaceVariant} />
    </Pressable>
  );
}

export function AccountScreen({ forcedRole }: { forcedRole?: AccountRoleView }) {
  const router = useRouter();
  const theme = useTheme();
  const { session, signOut } = useSession();
  const { profile, roleView, setRoleView, t } = useAccount();
  const statDivider = { borderEndWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.outlineVariant };
  const ownerCtx = useOptionalOwner();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [notice, setNotice] = useState('');

  const activeRole: AccountRoleView = forcedRole ?? roleView;
  const isOwnerView = profile.isOwner && activeRole === 'OWNER';
  const customerStats = useQuery({
    queryKey: ['bookings', session?.userId, 'account-stats'],
    enabled: Boolean(session?.accessToken && !isOwnerView),
    queryFn: ({ signal }) => fetchBookingStats(session!.accessToken, signal),
  });
  const stats = isOwnerView ? ownerCtx?.overview && {
    bookings: ownerCtx.overview.totalBookingsCount,
    value: `${Number(ownerCtx.overview.totalRevenueVnd).toLocaleString('vi-VN')}đ`,
  } : customerStats.data && {
    bookings: customerStats.data.bookingsCount,
    value: customerStats.data.playHours.toLocaleString('vi-VN'),
  };
  const latestApp = ownerCtx?.latestApplication ?? null;
  const primaryVenue = ownerCtx?.venues?.[0];
  const dynamicVenueSummary = primaryVenue
    ? `${primaryVenue.name} · ${primaryVenue.activeCourtCount} ${t('account.activeCourtsSuffix')}`
    : ownerCtx?.loadingVenues ? t('account.loadingVenues')
      : ownerCtx?.venuesError ? t('account.venuesError') : t('account.noVenues');

  async function confirmLogout() {
    setLogoutOpen(false);
    await signOut();
  }

  return (
    <Screen safeTop={!forcedRole} footer={!forcedRole ? <BottomNav isGuest={!session} /> : undefined}>
      <View style={styles.topHeader}>
        <Text variant="headlineSmall" style={[styles.heading, { color: theme.colors.onBackground }]}>
          {t('account.title')}
        </Text>
        <View style={styles.topActions}>
          {profile.isOwner && !forcedRole ? (
            <Chip
              textStyle={{ marginVertical: 14 }}
              compact
              mode="outlined"
              onPress={() => setRoleView(isOwnerView ? 'CUSTOMER' : 'OWNER')}
            >
              {isOwnerView ? t('account.switchToCustomer') : t('account.switchToOwner')}
            </Chip>
          ) : null}
          <Pressable
            onPress={() => router.push('/account/settings')}
            accessibilityLabel={t('account.appSettings')}
            style={styles.iconButton}
          >
            <Icon source="cog-outline" size={24} color={theme.colors.onBackground} />
          </Pressable>
        </View>
      </View>

      <Card
        mode="contained"
        style={styles.profileCard}
        onPress={() => session
          ? router.push('/account/profile')
          : router.push({ pathname: '/', params: { screen: 'login' } })}
      >
        <CourtMark />
        <Card.Content style={styles.profileRow}>
          <ProfileAvatar name={profile.fullName} url={profile.avatarUrl} token={session?.accessToken} />
          <View style={styles.profileInfo}>
            <Text variant="titleLarge" style={[styles.bold, styles.profileName]}>
              {profile.fullName || profile.email || t('common.guest')}
            </Text>
            {(profile.phone || session?.email || profile.email) ? <Text variant="bodySmall" style={{ color: court.line }}>
              {profile.phone || session?.email || profile.email}
            </Text> : null}
            {session && <View style={styles.badgeRow}>
              <View
                style={[styles.roleBadge, { backgroundColor: courtMint }]}
              >
                <Text variant="labelMedium" style={{ color: court.deep }}>
                  {isOwnerView ? t('account.roleOwner') : t('account.roleCustomer')}
                </Text>
              </View>
              <Text variant="labelMedium" style={{ color: court.line }}>
                {t('common.loggedIn')}
              </Text>
            </View>}
          </View>
          <Icon source="chevron-right" size={22} color={court.line} />
        </Card.Content>
      </Card>

      {stats ? (
        <View style={[styles.statsRow, { backgroundColor: theme.colors.surface }]}>
          <View style={[styles.statBox, statDivider]}>
            <Text variant="titleLarge" style={styles.bold}>{stats.bookings}</Text>
            <Text variant="labelMedium">{t(isOwnerView ? 'account.statOwnerBookings' : 'account.statBookings')}</Text>
          </View>
          <View style={styles.statBox}>
            <Text variant="titleLarge" style={styles.bold}>
              {stats.value}
            </Text>
            <Text variant="labelMedium">{t(isOwnerView ? 'account.statOwnerRevenue' : 'account.statHours')}</Text>
          </View>
        </View>
      ) : null}

      <Card
        mode="contained"
        style={[styles.highlightCard, { backgroundColor: theme.colors.primaryContainer }]}
        onPress={() => {
          if (!session) {
            router.push({ pathname: '/', params: { screen: 'login' } });
          } else if (isOwnerView) {
            router.push('/owner/venues');
          } else if (latestApp && latestApp.status !== 'APPROVED') {
            router.push('/owner/application-status');
          } else {
            router.push('/owner/apply');
          }
        }}
      >
        <Card.Content style={styles.highlightRow}>
          <Icon
            source={isOwnerView ? 'storefront-outline' : 'store-plus-outline'}
            size={24}
            color={theme.colors.onPrimaryContainer}
          />
          <View style={styles.menuTextGroup}>
            <Text variant="titleSmall" style={[styles.bold, { color: theme.colors.onPrimaryContainer }]}>
              {isOwnerView
                ? t('account.manageVenueTitle')
                : latestApp && latestApp.status !== 'APPROVED'
                  ? latestApp.status === 'REJECTED' ? t('account.ownerRejected') : t('account.ownerPending')
                  : t('account.registerOwnerTitle')}
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onPrimaryContainer }}>
              {isOwnerView
                ? dynamicVenueSummary
                : latestApp && latestApp.status !== 'APPROVED'
                  ? `${latestApp.venueName} · #${latestApp.applicationCode}`
                  : t('account.registerOwnerSub')}
            </Text>
          </View>
          <Icon source="chevron-right" size={20} color={theme.colors.onPrimaryContainer} />
        </Card.Content>
      </Card>

      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        {isOwnerView ? (
          <MenuRow
            icon="tag-outline"
            title={t('account.ownerPromotions')}
            onPress={() => router.push('/account/owner-promotions')}
          />
        ) : (
          <MenuRow
            icon="ticket-percent-outline"
            title={t('account.myPromotions')}
            onPress={() => router.push('/account/my-promotions')}
          />
        )}
      </Card>

      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        {isOwnerView ? (
          <View>
            <MenuRow
              icon="bell-outline"
              title={t('account.notifications')}
              onPress={() => router.push('/notifications')}
            />
            <Divider />
          </View>
        ) : null}
        <MenuRow
          icon="cog-outline"
          title={t('account.appSettings')}
          onPress={() => router.push('/account/settings')}
        />
        <Divider />
        <MenuRow
          icon="help-circle-outline"
          title={t('account.helpSupport')}
          onPress={() => router.push('/account/help')}
        />
        {!isOwnerView ? (
          <View>
            <Divider />
            <MenuRow
              icon="file-document-outline"
              title={t('account.termsPolicy')}
              onPress={() => setNotice(t('account.termsPolicy'))}
            />
          </View>
        ) : null}
      </Card>

      <Button
        mode={session ? 'outlined' : 'contained'}
        contentStyle={{ minHeight: 52 }}
        textColor={session ? theme.colors.error : theme.colors.onPrimary}
        style={[styles.logoutBtn, { borderColor: theme.colors.outlineVariant }]}
        onPress={() => session ? setLogoutOpen(true) : router.push({ pathname: '/', params: { screen: 'login' } })}
      >
        {session ? t('account.logout') : t('account.loginNow')}
      </Button>

      <Portal>
        <Dialog visible={logoutOpen} onDismiss={() => setLogoutOpen(false)}>
          <Dialog.Title>{t('account.logoutTitle')}</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">{t('account.logoutMessage')}</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setLogoutOpen(false)}>{t('common.cancel')}</Button>
            <Button textColor={theme.colors.error} onPress={confirmLogout}>
              {t('account.logout')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <Snackbar visible={Boolean(notice)} onDismiss={() => setNotice('')} duration={2200}>
        {notice}
      </Snackbar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  topActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  iconButton: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  heading: { ...pageHeading, flexShrink: 1 },
  bold: { fontFamily: fontFamily.semibold },
  card: { borderRadius: 16, overflow: 'hidden' },
  profileName: { fontSize: 21, lineHeight: 29, color: court.white },
  profileCard: { backgroundColor: court.deep, overflow: 'hidden', borderRadius: 20, borderWidth: 0 },
  profileRow: { paddingVertical: 20, flexDirection: 'row', alignItems: 'center', gap: 12 },
  profileInfo: { flex: 1, minWidth: 0, gap: 3 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs, marginTop: 4 },
  roleBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statsRow: { flexDirection: 'row', borderRadius: 16, paddingVertical: 14 },
  statBox: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    gap: 2,
  },
  highlightCard: { borderRadius: 16 },
  highlightRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 18,
    paddingHorizontal: spacing.md,
  },
  menuLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1, minWidth: 0 },
  menuTextGroup: { flex: 1, minWidth: 0, gap: 2 },
  logoutBtn: { borderRadius: 16, marginTop: spacing.xs },
});
