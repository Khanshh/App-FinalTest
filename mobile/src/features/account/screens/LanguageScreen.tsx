import { Pressable, StyleSheet, View } from 'react-native';
import { Card, Divider, Icon, Text } from 'react-native-paper';

import { Screen } from '@/components/Screen';
import { fontFamily, spacing, useDesignColors } from '@/theme/theme';
import { useAccount } from '../AccountProvider';
import { LANGUAGE_OPTIONS } from '../i18n';

export function LanguageScreen() {
  const colors = useDesignColors();
  const { preferences, setLanguage, t } = useAccount();

  return (
    <Screen>
      <Text style={[styles.desc, { color: colors.muted }]}>{t('lang.description')}</Text>

      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}
      >
        {LANGUAGE_OPTIONS.map((option, index) => {
          const selected = preferences.language === option.code;
          return (
            <View key={option.code}>
              <Pressable
                style={({ pressed }) => [
                  styles.langRow,
                  selected && { backgroundColor: colors.accentSoft },
                  pressed && { opacity: 0.8 },
                ]}
                onPress={() => void setLanguage(option.code)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
              >
                <View style={styles.langMeta}>
                  <Text style={[styles.langTitle, { color: selected ? colors.accent : colors.ink }]}>
                    {option.nativeName}
                  </Text>
                  <Text style={[styles.langSub, { color: colors.muted }]}>{option.subLabel}</Text>
                </View>
                <Icon
                  source={selected ? 'check-circle' : 'circle-outline'}
                  size={22}
                  color={selected ? colors.accent : colors.faint}
                />
              </Pressable>
              {index < LANGUAGE_OPTIONS.length - 1 ? <Divider style={{ backgroundColor: colors.line }} /> : null}
            </View>
          );
        })}
      </Card>

      <Text style={[styles.sectionLabel, { color: colors.muted }]}>
        {t('lang.regionalSection').toUpperCase()}
      </Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}
      >
        <View style={styles.metaRow}>
          <Text style={[styles.metaLabel, { color: colors.muted }]}>{t('lang.currency')}</Text>
          <Text style={[styles.metaValue, { color: colors.ink }]}>{preferences.currency}</Text>
        </View>
        <Divider style={{ backgroundColor: colors.line }} />
        <View style={styles.metaRow}>
          <Text style={[styles.metaLabel, { color: colors.muted }]}>{t('lang.timezone')}</Text>
          <Text style={[styles.metaValue, { color: colors.ink }]}>{preferences.timezone}</Text>
        </View>
        <Divider style={{ backgroundColor: colors.line }} />
        <View style={styles.metaRow}>
          <Text style={[styles.metaLabel, { color: colors.muted }]}>{t('lang.dateFormat')}</Text>
          <Text style={[styles.metaValue, { color: colors.ink }]}>{preferences.dateFormat}</Text>
        </View>
      </Card>

      <View style={[styles.noteBox, { backgroundColor: colors.surface }]}>
        <Text style={[styles.noteText, { color: colors.muted }]}>{t('lang.regionalNote')}</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  desc: { fontFamily: fontFamily.regular, fontSize: 13.5, lineHeight: 20 },
  card: { borderRadius: 18, overflow: 'hidden' },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  langMeta: { gap: 2 },
  langTitle: { fontFamily: fontFamily.semibold, fontSize: 14.5 },
  langSub: { fontFamily: fontFamily.regular, fontSize: 12 },
  sectionLabel: {
    fontFamily: fontFamily.semibold,
    fontSize: 11,
    letterSpacing: 0.8,
    marginTop: spacing.xs,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  metaLabel: { fontFamily: fontFamily.regular, fontSize: 13.5 },
  metaValue: { fontFamily: fontFamily.semibold, fontSize: 13.5 },
  noteBox: { padding: 14, borderRadius: 14 },
  noteText: { fontFamily: fontFamily.regular, fontSize: 12.5, lineHeight: 18 },
});
