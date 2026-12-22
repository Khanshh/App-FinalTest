import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import {
  Button,
  Card,
  Dialog,
  Divider,
  Icon,
  Portal,
  SegmentedButtons,
  Switch,
  Text,
  useTheme,
} from 'react-native-paper';

import { Screen } from '@/components/Screen';
import { useSession } from '@/features/auth/SessionProvider';
import { fontFamily, radius, spacing, type ThemeMode } from '@/theme/theme';
import { useAccount } from '../AccountProvider';
import { LANGUAGE_OPTIONS } from '../i18n';

export function AppSettingsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { signOut } = useSession();
  const {
    preferences,
    setThemeMode,
    toggleNotifications,
    pushStatus,
    locationPermission,
    requestLocationPermission,
    openDeviceSettings,
    t,
  } = useAccount();

  const [logoutOpen, setLogoutOpen] = useState(false);

  const currentLangLabel =
    LANGUAGE_OPTIONS.find((item) => item.code === preferences.language)?.nativeName ?? 'Tiếng Việt';

  const locationLabel =
    locationPermission === 'granted'
      ? t('settings.locationGranted')
      : locationPermission === 'denied'
        ? t('settings.locationDenied')
        : t('settings.locationOff');

  const appVersion = Constants.expoConfig?.version ?? '2.4.1';

  return (
    <Screen>
      <Text variant="labelMedium" style={[styles.sectionLabel, { color: theme.colors.primary }]}>
        {t('settings.sectionAccount')}
      </Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        <Pressable style={styles.row} onPress={() => router.push('/account/profile')}>
          <View style={styles.rowLeft}>
            <Icon source="account-outline" size={22} color={theme.colors.primary} />
            <Text variant="bodyLarge">{t('profile.title')}</Text>
          </View>
          <Icon source="chevron-right" size={22} color={theme.colors.primary} />
        </Pressable>
      </Card>

      <Text variant="labelMedium" style={[styles.sectionLabel, { color: theme.colors.primary }]}>
        {t('settings.sectionApp')}
      </Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        <Pressable style={styles.row} onPress={() => router.push('/account/language')}>
          <View style={styles.rowLeft}>
            <Icon source="translate" size={22} color={theme.colors.primary} />
            <Text variant="bodyLarge">{t('settings.language')}</Text>
          </View>
          <View style={styles.rowRight}>
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              {currentLangLabel}
            </Text>
            <Icon source="chevron-right" size={22} color={theme.colors.primary} />
          </View>
        </Pressable>

        <Divider />

        <View style={styles.blockRow}>
          <View style={styles.rowLeft}>
            <Icon source="theme-light-dark" size={22} color={theme.colors.primary} />
            <Text variant="bodyLarge">{t('settings.theme')}</Text>
          </View>
          <SegmentedButtons
            style={{ marginVertical: 4 }}
            value={preferences.themeMode}
            onValueChange={(value) => void setThemeMode(value as ThemeMode)}
            buttons={[
              { value: 'light', label: t('settings.themeLight'), icon: 'white-balance-sunny',
                style: [styles.themeOption, preferences.themeMode === 'light' && { backgroundColor: theme.colors.primary }],
                checkedColor: theme.colors.onPrimary },
              { value: 'dark', label: t('settings.themeDark'), icon: 'weather-night',
                style: [styles.themeOption, preferences.themeMode === 'dark' && { backgroundColor: theme.colors.primary }],
                checkedColor: theme.colors.onPrimary },
            ]}
          />
        </View>

        <Divider />

        <View style={styles.row}>
          <View style={styles.rowLeft}>
            <Icon source="bell-outline" size={22} color={theme.colors.primary} />
            <View style={{ flexShrink: 1 }}>
              <Text variant="bodyLarge">{t('settings.notifications')}</Text>
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {t(`settings.push.${pushStatus}`)}
              </Text>
              {pushStatus === 'blocked' && (
                <Button compact mode="text" onPress={() => void openDeviceSettings()}>
                  {t('common.openSettings')}
                </Button>
              )}
            </View>
          </View>
          <Switch
            disabled={['unavailable', 'signedOut', 'syncing', 'server'].includes(pushStatus)}
            value={preferences.notificationsEnabled && !['unavailable', 'blocked', 'signedOut', 'server'].includes(pushStatus)}
            onValueChange={(value) => {
              if (pushStatus === 'blocked') void openDeviceSettings();
              else void toggleNotifications(value);
            }}
            accessibilityLabel={t('settings.notifications')}
          />
        </View>

        <Divider />

        <View style={styles.blockRow}>
          <View style={styles.rowInline}>
            <View style={styles.rowLeft}>
              <Icon source="map-marker-outline" size={22} color={theme.colors.primary} />
              <Text variant="bodyLarge">{t('settings.location')}</Text>
            </View>
            <Text
              variant="labelMedium"
              style={{
                color:
                  locationPermission === 'granted'
                    ? theme.colors.primary
                    : theme.colors.onSurfaceVariant,
              }}
            >
              {locationLabel}
            </Text>
          </View>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {t('settings.locationHint')}
          </Text>
          <View style={styles.permissionActions}>
            {locationPermission !== 'granted' ? (
              <Button mode="outlined" compact onPress={() => void requestLocationPermission()}>
                {t('settings.location')}
              </Button>
            ) : null}
            {locationPermission === 'denied' ? (
              <Button mode="text" compact onPress={() => void openDeviceSettings()}>
                {t('common.openSettings')}
              </Button>
            ) : null}
          </View>
        </View>
      </Card>

      <Text variant="labelMedium" style={[styles.sectionLabel, { color: theme.colors.primary }]}>
        {t('settings.sectionOther')}
      </Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        <View style={styles.row}>
          <View style={styles.rowLeft}>
            <Icon source="information-outline" size={22} color={theme.colors.primary} />
            <Text variant="bodyLarge">{t('settings.version')}</Text>
          </View>
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            {appVersion}
          </Text>
        </View>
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
            <Button
              textColor={theme.colors.error}
              onPress={() => {
                setLogoutOpen(false);
                void signOut();
              }}
            >
              {t('account.logout')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  themeOption: { minHeight: 48, justifyContent: 'center' },
  sectionLabel: { fontFamily: fontFamily.semibold, fontSize: 13, letterSpacing: 0.6, marginTop: spacing.xs },
  card: { borderRadius: radius.photo, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 60,
    gap: spacing.sm,
    paddingVertical: 16,
    paddingHorizontal: spacing.md,
  },
  rowInline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  blockRow: { paddingVertical: 15, paddingHorizontal: spacing.md, gap: spacing.sm },
  rowLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', flexShrink: 1, minWidth: 0, gap: spacing.md },
  rowRight: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: spacing.xs },
  permissionActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  logoutBtn: { borderRadius: radius.control, marginTop: spacing.xs },
});
