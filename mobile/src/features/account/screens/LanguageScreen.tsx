import { Pressable, StyleSheet, View } from 'react-native';
import { Card, Divider, RadioButton, Text, useTheme } from 'react-native-paper';

import { Screen } from '@/components/Screen';
import { spacing } from '@/theme/theme';
import { useAccount } from '../AccountProvider';
import { LANGUAGE_OPTIONS } from '../i18n';

export function LanguageScreen() {
  const theme = useTheme();
  const { preferences, setLanguage, t } = useAccount();

  return (
    <Screen>
      <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
        {t('lang.description')}
      </Text>

      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        {LANGUAGE_OPTIONS.map((option, index) => {
          const selected = preferences.language === option.code;
          return (
            <View key={option.code}>
              <Pressable
                style={styles.langRow}
                onPress={() => void setLanguage(option.code)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
              >
                <View>
                  <Text variant="titleSmall" style={[styles.bold, { color: theme.colors.onSurface }]}>
                    {option.nativeName}
                  </Text>
                  <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                    {option.subLabel}
                  </Text>
                </View>
                <RadioButton
                  value={option.code}
                  status={selected ? 'checked' : 'unchecked'}
                  onPress={() => void setLanguage(option.code)}
                />
              </Pressable>
              {index < LANGUAGE_OPTIONS.length - 1 ? <Divider /> : null}
            </View>
          );
        })}
      </Card>

      <Text variant="labelMedium" style={[styles.sectionLabel, { color: theme.colors.onSurfaceVariant }]}>
        {t('lang.regionalSection')}
      </Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        <View style={styles.metaRow}>
          <Text variant="bodyMedium">{t('lang.currency')}</Text>
          <Text variant="bodyMedium" style={styles.bold}>
            {preferences.currency}
          </Text>
        </View>
        <Divider />
        <View style={styles.metaRow}>
          <Text variant="bodyMedium">{t('lang.timezone')}</Text>
          <Text variant="bodyMedium" style={styles.bold}>
            {preferences.timezone}
          </Text>
        </View>
        <Divider />
        <View style={styles.metaRow}>
          <Text variant="bodyMedium">{t('lang.dateFormat')}</Text>
          <Text variant="bodyMedium" style={styles.bold}>
            {preferences.dateFormat}
          </Text>
        </View>
      </Card>

      <View style={[styles.noteBox, { backgroundColor: theme.colors.surfaceVariant }]}>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {t('lang.regionalNote')}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, overflow: 'hidden' },
  bold: { fontWeight: '700' },
  langRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
  },
  sectionLabel: { marginTop: spacing.xs, letterSpacing: 0.6 },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
  },
  noteBox: { padding: spacing.md, borderRadius: 12 },
});
