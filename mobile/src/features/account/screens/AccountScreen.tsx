import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Avatar,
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

import { BottomNav } from '@/components/BottomNav';
import { Screen } from '@/components/Screen';
import { useSession } from '@/features/auth/SessionProvider';
import { useOptionalOwner } from '@/features/owner/OwnerProvider';
import { fontFamily, spacing } from '@/theme/theme';
import { useAccount } from '../AccountProvider';
import type { AccountRoleView } from '../types';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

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
        <Icon source={icon} size={20} color={theme.colors.onSurfaceVariant} />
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
  const { profile, stats, roleView, setRoleView, t } = useAccount();
  const statDivider = { borderEndWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.outlineVariant };
  const ownerCtx = useOptionalOwner();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [notice, setNotice] = useState('');

  const activeRole: AccountRoleView = forcedRole ?? roleView;
  const isOwnerView = activeRole === 'OWNER';
  const latestApp = ownerCtx?.latestApplication ?? null;
  const primaryVenue = ownerCtx?.venues?.[0];
  const dynamicVenueSummary = primaryVenue
    ? `${primaryVenue.name} · ${primaryVenue.activeCourtCount} sân đang hoạt động`
    : stats.ownerVenueSummary;

  async function confirmLogout() {
    setLogoutOpen(false);
    await signOut();
  }

  return (
    <Screen safeTop={!forcedRole} footer={!forcedRole ? <BottomNav active="account" isGuest={!session} /> : undefined}>
      <View style={styles.topHeader}>
        <Text variant="headlineSmall" style={[styles.heading, { color: theme.colors.onBackground }]}>
          {t('account.title')}
        </Text>
        <View style={styles.topActions}>
          {profile.isOwner && !forcedRole ? (
            <Chip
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
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
        onPress={() => router.push('/account/profile')}
      >
        <Card.Content style={styles.profileRow}>
          {profile.avatarUrl ? (
            <Avatar.Image size={56} source={{ uri: profile.avatarUrl }} />
          ) : (
            <Avatar.Text
              size={56}
              label={initialsOf(profile.fullName || profile.email)}
              style={{ backgroundColor: theme.colors.primaryContainer }}
              color={theme.colors.onPrimaryContainer}
            />
          )}
          <View style={styles.profileInfo}>
            <Text variant="titleMedium" style={[styles.bold, { color: theme.colors.onSurface }]}>
              {profile.fullName || profile.email}
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {profile.phone || session?.email || profile.email}
            </Text>
            <View style={styles.badgeRow}>
              <View
                style={[styles.roleBadge, { backgroundColor: theme.colors.primaryContainer }]}
              >
                <Text variant="labelSmall" style={{ color: theme.colors.onPrimaryContainer }}>
                  {isOwnerView ? t('account.roleOwner') : t('account.roleCustomer')}
                </Text>
              </View>
              <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                • {session ? t('common.loggedIn') : t('common.guest')}
              </Text>
            </View>
          </View>
          <Icon source="chevron-right" size={22} color={theme.colors.onSurfaceVariant} />
        </Card.Content>
      </Card>

      <View style={[styles.statsRow, { backgroundColor: theme.colors.surfaceVariant }]}>
        {isOwnerView ? (
          <>
            <View style={[styles.statBox, statDivider]}>
              <Text variant="titleLarge" style={[styles.bold, { color: theme.colors.onSurface }]}>
                {stats.ownerBookingsCount}
              </Text>
              <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {t('account.statOwnerBookings')}
              </Text>
            </View>
            <View style={[styles.statBox, statDivider]}>
              <Text variant="titleLarge" style={[styles.bold, { color: theme.colors.primary }]}>
                {stats.ownerRevenueLabel}
              </Text>
              <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {t('account.statOwnerRevenue')}
              </Text>
            </View>
            <View style={styles.statBox}>
              <Text variant="titleLarge" style={[styles.bold, { color: theme.colors.onSurface }]}>
                {stats.occupancyPercent}%
              </Text>
              <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {t('account.statOccupancy')}
              </Text>
            </View>
          </>
        ) : (
          <>
            <View style={[styles.statBox, statDivider]}>
              <Text variant="titleLarge" style={[styles.bold, { color: theme.colors.onSurface }]}>
                {stats.bookingsCount}
              </Text>
              <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {t('account.statBookings')}
              </Text>
            </View>
            <View style={[styles.statBox, statDivider]}>
              <Text variant="titleLarge" style={[styles.bold, { color: theme.colors.primary }]}>
                {stats.playHours}g
              </Text>
              <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {t('account.statHours')}
              </Text>
            </View>
            <View style={styles.statBox}>
              <Text variant="titleLarge" style={[styles.bold, { color: theme.colors.onSurface }]}>
                {stats.favoriteVenues}
              </Text>
              <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {t('account.statFavorites')}
              </Text>
            </View>
          </>
        )}
      </View>

      <Card
        mode="contained"
        style={[styles.highlightCard, { backgroundColor: theme.colors.primaryContainer }]}
        onPress={() => {
          if (!session) {
            router.push({ pathname: '/', params: { screen: 'login' } });
          } else if (isOwnerView) {
            router.push('/owner/venues');
          } else if (latestApp && latestApp.status === 'PENDING') {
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
                : latestApp && latestApp.status === 'PENDING'
                  ? 'Hồ sơ chủ sân đang chờ duyệt'
                  : t('account.registerOwnerTitle')}
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onPrimaryContainer }}>
              {isOwnerView
                ? dynamicVenueSummary
                : latestApp && latestApp.status === 'PENDING'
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
          <>
            <MenuRow
              icon="qrcode"
              title={t('account.ownerQr')}
              onPress={() => router.push('/account/owner-qr')}
            />
            <Divider />
            <MenuRow
              icon="tag-outline"
              title={t('account.ownerPromotions')}
              onPress={() => router.push('/account/owner-promotions')}
            />
          </>
        ) : (
          <MenuRow
            icon="ticket-percent-outline"
            title={t('account.myPromotions')}
            onPress={() => router.push('/account/owner-promotions')}
          />
        )}
      </Card>

      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        {isOwnerView ? (
          <>
            <MenuRow
              icon="bell-outline"
              title="Thông báo"
              onPress={() => router.push('/notifications')}
            />
            <Divider />
          </>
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
          <>
            <Divider />
            <MenuRow
              icon="file-document-outline"
              title={t('account.termsPolicy')}
              onPress={() => setNotice(t('account.termsPolicy'))}
            />
          </>
        ) : null}
      </Card>

      <Button
        mode="outlined"
        textColor={theme.colors.error}
        style={[styles.logoutBtn, { borderColor: theme.colors.outlineVariant }]}
        onPress={() => setLogoutOpen(true)}
      >
        {t('account.logout')}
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
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  heading: { fontFamily: fontFamily.semibold, fontSize: 24, flexShrink: 1 },
  bold: { fontFamily: fontFamily.semibold },
  card: { borderRadius: 16, overflow: 'hidden' },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  profileInfo: { flex: 1, minWidth: 0, gap: 3 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs, marginTop: 4 },
  roleBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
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
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
  },
  menuLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1, minWidth: 0 },
  menuTextGroup: { flex: 1, minWidth: 0, gap: 2 },
  logoutBtn: { borderRadius: 16, marginTop: spacing.xs },
});
