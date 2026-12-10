import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { ActivityIndicator, Icon, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { updateAccountProfile } from '@/features/account/api';
import { parseBirthday } from '@/features/account/birthday';
import type { Gender } from '@/features/account/types';
import type { LoginSession } from './api';
import { usePageLayout } from '@/theme/usePageLayout';

const green = '#0E7A5A';
const muted = '#6D7A75';
const genders = { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' } as const;

function Field({ label, note, children }: { label: string; note: string; children: ReactNode }) {
  return <View style={styles.field}>
    <View style={styles.labels}><Text style={styles.label}>{label}</Text><Text style={styles.note}>{note}</Text></View>
    {children}
  </View>;
}

export function RegistrationProfile({ session, onComplete }: { session: LoginSession; onComplete: () => Promise<void> }) {
  const { column, gap, gutter } = usePageLayout();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [birthday, setBirthday] = useState('');
  const [gender, setGender] = useState<Gender>();
  const [focused, setFocused] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function save() {
    const fullName = name.trim();
    const number = phone.replace(/\s/g, '');
    const dateOfBirth = parseBirthday(birthday.trim());
    if (!fullName) return setError('Vui lòng nhập họ và tên.');
    if (!/^\+?\d{9,15}$/.test(number)) return setError('Số điện thoại phải gồm 9 đến 15 chữ số.');
    if (birthday.trim() && !dateOfBirth) return setError('Nhập ngày sinh hợp lệ theo dạng dd/mm/yyyy.');
    setBusy(true);
    setError('');
    try {
      await updateAccountProfile(session.accessToken, { fullName, phone: number, dateOfBirth, gender });
      await onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa lưu được hồ sơ. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  }

  return <SafeAreaView style={styles.page}>
    <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      contentContainerStyle={[column, styles.body, { gap, paddingBottom: gutter }]}>
      <View style={styles.field}>
        <Text accessibilityRole="header" style={styles.title}>Hoàn thiện hồ sơ</Text>
        <Text style={styles.sub}>Chủ sân dùng thông tin này để xác nhận lượt đặt và gọi cho bạn khi cần.</Text>
      </View>
      <Field label="Họ và tên" note="Bắt buộc">
        <TextInput accessibilityLabel="Họ và tên" placeholder="Họ và tên của bạn" placeholderTextColor={muted}
          value={name} onChangeText={setName} autoComplete="name" maxLength={100}
          onFocus={() => setFocused('name')} onBlur={() => setFocused('')}
          style={[styles.box, focused === 'name' && styles.focus]} />
      </Field>
      <Field label="Số điện thoại" note="Bắt buộc">
        <TextInput accessibilityLabel="Số điện thoại" placeholder="09xx xxx xxx" placeholderTextColor={muted}
          value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel"
          onFocus={() => setFocused('phone')} onBlur={() => setFocused('')}
          style={[styles.box, focused === 'phone' && styles.focus]} />
      </Field>
      <Field label="Email" note="Từ tài khoản đăng ký">
        <View style={[styles.box, styles.row]}><Text style={styles.email}>{session.email}</Text>
          <Text style={styles.badge}>Đã xác thực</Text></View>
      </Field>
      <Field label="Ngày sinh" note="Không bắt buộc">
        <View style={[styles.box, styles.row, focused === 'birthday' && styles.focus]}>
          <TextInput accessibilityLabel="Ngày sinh" placeholder="dd/mm/yyyy" placeholderTextColor={muted}
            value={birthday} onChangeText={setBirthday} maxLength={10} style={styles.date}
            onFocus={() => setFocused('birthday')} onBlur={() => setFocused('')} />
          <Icon source="calendar-outline" size={18} color={muted} />
        </View>
      </Field>
      <Field label="Giới tính" note="Không bắt buộc">
        <View style={styles.segments}>
          {(Object.keys(genders) as Gender[]).map(option => <Pressable key={option} accessibilityRole="button"
            accessibilityState={{ selected: option === gender }} onPress={() => setGender(option === gender ? undefined : option)}
            style={[styles.segment, option === gender && styles.selected]}>
            <Text style={option === gender && styles.selectedText}>{genders[option]}</Text>
          </Pressable>)}
        </View>
      </Field>
      <View style={styles.hint}><Icon source="information-outline" size={18} color={muted} />
        <Text style={styles.hintText}>Bạn có thể thêm ảnh đại diện và địa chỉ sau, trong mục Tài khoản.</Text></View>
      <View style={styles.footer}>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Pressable accessibilityRole="button" disabled={busy} onPress={save} style={styles.button}>
          <Text style={styles.buttonText}>Lưu và tiếp tục</Text>
          {busy ? <ActivityIndicator size={18} color="white" /> : <Icon source="chevron-right" size={18} color="white" />}
        </Pressable>
      </View>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: 'white' },
  body: { flexGrow: 1, paddingTop: 10 },
  title: { fontSize: 30, fontWeight: '600', letterSpacing: -0.9, color: '#0E1613' },
  sub: { color: muted, fontSize: 14, lineHeight: 21 },
  field: { gap: 8 },
  labels: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { color: '#0E1613', fontWeight: '600' },
  note: { fontSize: 12, color: muted },
  box: { minHeight: 56, borderRadius: 14, backgroundColor: '#F5F7F6', paddingHorizontal: 14,
    borderWidth: 1.5, borderColor: 'transparent', color: '#0E1613', fontSize: 15 },
  focus: { borderColor: green },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  email: { flex: 1, color: '#0E1613' },
  badge: { color: green, backgroundColor: '#E4F4ED', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, fontSize: 12 },
  date: { flex: 1, minHeight: 52, color: '#0E1613', fontSize: 15 },
  segments: { flexDirection: 'row', borderRadius: 14, padding: 4, backgroundColor: '#F5F7F6' },
  segment: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  selected: { backgroundColor: 'white' },
  selectedText: { color: green, fontWeight: '600' },
  hint: { flexDirection: 'row', gap: 10, padding: 14, backgroundColor: '#F5F7F6', borderRadius: 14 },
  hintText: { flex: 1, fontSize: 12, lineHeight: 18, color: muted },
  footer: { marginTop: 'auto', gap: 8 },
  error: { color: '#B4462F' },
  button: { minHeight: 52, borderRadius: 14, backgroundColor: green, flexDirection: 'row',
    gap: 8, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: 'white', fontWeight: '600', fontSize: 15 },
});
