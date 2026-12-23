import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { fontFamily } from '@/theme/theme';

export function emptyCode(): string[] {
  return Array<string>(6).fill('');
}

export function OtpField({ digits, onChange, registration = false, invalid = false }: {
  digits: string[]; onChange: (digits: string[]) => void;
  registration?: boolean; invalid?: boolean;
}) {
  const inputs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const [focused, setFocused] = useState<number | null>(null);
  const { colors } = useTheme();

  function edit(index: number, text: string) {
    const numbers = text.replace(/\D/g, '').slice(0, 6);
    if (text && !numbers) return;
    const start = numbers.length === 6 ? 0 : index;
    const next = [...digits];
    const count = Math.min(numbers.length, 6 - start);
    if (!count) next[start] = '';
    for (let i = 0; i < count; i++) next[start + i] = numbers[i];
    onChange(next);
    const nextFocus = count ? Math.min(start + count, 5) : Math.max(start - 1, 0);
    inputs.current[nextFocus]?.focus();
  }

  return <View style={styles.field}>
    <Text style={[styles.label, { color: colors.onSurface }]}>Mã OTP gồm 6 chữ số</Text>
    <View style={styles.row}>
      {digits.map((digit, i) => <TextInput key={i}
        ref={ref => { inputs.current[i] = ref; }}
        accessibilityLabel={`Chữ số OTP ${i + 1} trên 6`}
        keyboardType="number-pad" autoComplete={i === 0 ? 'one-time-code' : 'off'}
        selectTextOnFocus value={digit} onChangeText={text => edit(i, text)}
        onFocus={() => setFocused(i)} onBlur={() => setFocused(null)}
        onKeyPress={({ nativeEvent }) => {
          if (nativeEvent.key === 'Backspace' && !digit && i > 0) {
            const next = [...digits];
            next[i - 1] = '';
            onChange(next);
            inputs.current[i - 1]?.focus();
          }
        }}
        underlineColorAndroid={registration ? 'transparent' : undefined}
        style={[styles.cell, i === 3 && styles.break, registration && styles.registrationCell, {
          color: colors.onSurface,
          backgroundColor: focused === i ? colors.primaryContainer : digit ? colors.surface : colors.surfaceVariant,
          borderColor: registration && invalid ? colors.error : focused === i || digit ? colors.primary : colors.outlineVariant,
        }]} />)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  label: { fontFamily: fontFamily.medium, fontSize: 14 },
  row: { flexDirection: 'row', gap: 6 },
  cell: { flex: 1, minWidth: 0, minHeight: 50, paddingHorizontal: 0,
    textAlign: 'center', fontFamily: fontFamily.semibold, fontSize: 22, fontVariant: ['tabular-nums'],
    borderRadius: 10, borderWidth: 1 },
  break: { marginLeft: 5 },
  registrationCell: { minHeight: 58, paddingVertical: 8, fontSize: 23, borderWidth: 1.5 },
});
