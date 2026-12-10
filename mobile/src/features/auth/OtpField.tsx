import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Text } from 'react-native-paper';

export function emptyCode(): string[] {
  return Array<string>(6).fill('');
}

export function OtpField({ digits, onChange, registration = false, invalid = false }: {
  digits: string[]; onChange: (digits: string[]) => void;
  registration?: boolean; invalid?: boolean;
}) {
  const inputs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const [focused, setFocused] = useState<number | null>(null);

  function edit(index: number, text: string) {
    const numbers = text.replace(/\D/g, '').slice(0, 6);
    if (text && !numbers) return;
    const start = numbers.length === 6 ? 0 : index;
    const next = [...digits];
    const count = Math.min(numbers.length, 6 - start);
    if (!count) next[start] = '';
    for (let i = 0; i < count; i++) next[start + i] = numbers[i];
    onChange(next);
    if (count) inputs.current[Math.min(start + count, 5)]?.focus();
  }

  return <View style={styles.field}>
    <Text style={styles.label}>Mã OTP gồm 6 chữ số</Text>
    <View style={[styles.row, registration && styles.registrationRow]}>
      {digits.map((digit, i) => <TextInput key={i}
        ref={ref => { inputs.current[i] = ref; }}
        accessibilityLabel={`Chữ số OTP ${i + 1} trên 6`}
        keyboardType="number-pad" autoComplete={i === 0 ? 'one-time-code' : 'off'}
        selectTextOnFocus value={digit} onChangeText={text => edit(i, text)}
        onFocus={() => setFocused(i)} onBlur={() => setFocused(null)}
        onKeyPress={({ nativeEvent }) => {
          if (nativeEvent.key === 'Backspace' && !digit && i > 0) {
            edit(i - 1, '');
            inputs.current[i - 1]?.focus();
          }
        }}
        underlineColorAndroid={registration ? 'transparent' : undefined}
        style={[styles.cell, focused === i && styles.active, registration && styles.registrationCell,
          registration && invalid && styles.invalidCell]} />)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: 8 },
  label: { color: '#103E30', fontSize: 14, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 6 },
  cell: { flex: 1, minWidth: 0, minHeight: 50, paddingHorizontal: 0,
    textAlign: 'center', fontSize: 22, fontVariant: ['tabular-nums'], color: '#103E30',
    borderRadius: 12, borderWidth: 1, borderColor: '#BACBC0', backgroundColor: 'white' },
  active: { borderColor: '#176B50', backgroundColor: '#F2F9F4' },
  registrationRow: { gap: 8 },
  registrationCell: { height: 58, paddingVertical: 0, fontSize: 20, fontWeight: '600',
    color: '#0E1613', backgroundColor: '#F5F7F6', borderWidth: 1.5 },
  invalidCell: { borderColor: '#B4462F' },
});
