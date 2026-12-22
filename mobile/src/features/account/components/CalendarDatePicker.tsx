import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, Icon, Portal, Text } from 'react-native-paper';

import { MotionPressable as Pressable } from '@/components/Motion';
import { fontFamily, useDesignColors } from '@/theme/theme';
import { useOptionalTranslation } from '../PreferencesProvider';

const WEEKDAYS_VI = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const WEEKDAYS_EN = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseIsoDate(iso?: string): Date | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day);
  if (d.getFullYear() !== year || d.getMonth() !== month || d.getDate() !== day) return null;
  return d;
}

export function formatViDate(iso?: string): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso?.trim() || '';
  return `${pad2(parsed.getDate())}/${pad2(parsed.getMonth() + 1)}/${parsed.getFullYear()}`;
}

interface CalendarDatePickerProps {
  visible: boolean;
  title?: string;
  value?: string;
  minDateIso?: string;
  onDismiss: () => void;
  onSelect: (isoDate: string) => void;
}

export function CalendarDatePicker({
  visible,
  title,
  value,
  minDateIso,
  onDismiss,
  onSelect,
}: CalendarDatePickerProps) {
  const colors = useDesignColors();
  const { language, t } = useOptionalTranslation();
  const weekdays = language === 'vi' ? WEEKDAYS_VI : WEEKDAYS_EN;
  const resolvedTitle = title ?? t('date.select');
  const initialDate = parseIsoDate(value) ?? new Date();
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const todayIso = toIsoDate(new Date());

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const list: (number | null)[] = [];
    for (let i = 0; i < startOffset; i += 1) list.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) list.push(d);
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [viewYear, viewMonth]);

  function prevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function pickToday() {
    const now = new Date();
    const iso = toIsoDate(now);
    if (minDateIso && iso < minDateIso) {
      onSelect(minDateIso);
    } else {
      onSelect(iso);
    }
    onDismiss();
  }

  return (
    <Portal>
      <Dialog
        visible={visible}
        onDismiss={onDismiss}
        style={[styles.dialog, { backgroundColor: colors.raised }]}
      >
        <Dialog.Title style={[styles.dialogTitle, { color: colors.ink }]}>{resolvedTitle}</Dialog.Title>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.monthBar}>
            <Pressable
              onPress={prevMonth}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              style={[styles.navBtn, { backgroundColor: colors.surface }]}
            >
              <Icon source="chevron-left" size={20} color={colors.ink} />
            </Pressable>
            <Text style={[styles.monthLabel, { color: colors.ink }]}>
              {t('date.month')} {pad2(viewMonth + 1)} / {viewYear}
            </Text>
            <Pressable
              onPress={nextMonth}
              accessibilityRole="button"
              accessibilityLabel="Next month"
              style={[styles.navBtn, { backgroundColor: colors.surface }]}
            >
              <Icon source="chevron-right" size={20} color={colors.ink} />
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {weekdays.map((day) => (
              <Text key={day} style={[styles.weekLabel, { color: colors.muted }]}>
                {day}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {cells.map((day, idx) => {
              if (!day) {
                return <View key={`empty-${idx}`} style={styles.cell} />;
              }
              const iso = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`;
              const disabled = Boolean(minDateIso && iso < minDateIso);
              const selected = value === iso;
              const isToday = todayIso === iso;
              return (
                <Pressable
                  key={iso}
                  disabled={disabled}
                  accessibilityState={{ disabled, selected }}
                  accessibilityLabel={iso}
                  accessibilityRole="button"
                  onPress={() => {
                    onSelect(iso);
                    onDismiss();
                  }}
                  style={[
                    styles.cell,
                    selected && { backgroundColor: colors.accent },
                    !selected && isToday && { borderWidth: 1.2, borderColor: colors.accent },
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      { color: disabled ? colors.faint : selected ? colors.onAccent : colors.ink },
                      selected && styles.daySelectedText,
                    ]}
                  >
                    {day}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
        <Dialog.Actions style={styles.actions}>
          <Button onPress={pickToday} textColor={colors.accent}>
            {t('date.today')}
          </Button>
          <Button onPress={onDismiss} textColor={colors.muted}>
            {t('common.close')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { borderRadius: 20 },
  dialogTitle: { fontFamily: fontFamily.semibold, fontSize: 17 },
  content: { gap: 10, paddingHorizontal: 16, paddingBottom: 12 },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  navBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: fontFamily.semibold,
    fontSize: 14,
  },
  weekRow: {
    flexDirection: 'row',
  },
  weekLabel: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fontFamily.medium,
    fontSize: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: '14.285%',
    minHeight: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontFamily: fontFamily.regular,
    fontSize: 15,
  },
  daySelectedText: {
    fontFamily: fontFamily.semibold,
  },
  actions: {
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
});
