import { useState, type ReactNode } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Keyboard, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { ActivityIndicator, Icon, IconButton, Text, useTheme } from 'react-native-paper';
import { DatePickerModal, en, registerTranslation } from 'react-native-paper-dates';
import { SafeAreaView } from 'react-native-safe-area-context';
import { updateAccountProfile } from '@/features/account/api';
import { parseBirthday } from '@/features/account/birthday';
import type { Gender } from '@/features/account/types';
import type { LoginSession } from './api';
import { Wordmark } from '@/components/CourtPrint';
import { designColors, fontFamily } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';

registerTranslation('vi', {
  ...en,
  save: 'Chọn', selectSingle: 'Chọn ngày sinh', previous: 'Trước', next: 'Sau',
  close: 'Đóng', typeInDate: 'Nhập ngày', pickDateFromCalendar: 'Chọn ngày trên lịch',
});

function useProfileStyles() {
  return useTheme().dark ? darkStyles : lightStyles;
}
const genders = { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' } as const;

function Field({ label, note, children }: { label: string; note: string; children: ReactNode }) {
  const styles = useProfileStyles();
  return <View style={styles.field}>
    <View style={styles.labels}><Text style={styles.label}>{label}</Text><Text style={styles.note}>{note}</Text></View>
    {children}
  </View>;
}

export function RegistrationProfile({ session, onComplete, onSignOut }: {
  session: LoginSession; onComplete: () => Promise<void>; onSignOut?: () => Promise<void>;
}) {
  const theme = useTheme();
  const colors = designColors[theme.dark ? 'dark' : 'light'];
  const styles = theme.dark ? darkStyles : lightStyles;
  const [calendarOpen, setCalendarOpen] = useState(false);
  const { column, gap, gutter } = usePageLayout({ inset: 24 });
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [birthday, setBirthday] = useState('');
  const [gender, setGender] = useState<Gender>();
  const [focused, setFocused] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const isoBirthday = parseBirthday(birthday);
  const selectedDate = isoBirthday ? new Date(isoBirthday + 'T12:00:00') : undefined;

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
    <StatusBar style={theme.dark ? 'light' : 'dark'} />
    <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      contentContainerStyle={[column, styles.body, { gap, paddingBottom: gutter }]}>
      <Wordmark width={92} />
      <View style={styles.field}>
        <Text accessibilityRole="header" style={styles.title}>Hoàn thiện hồ sơ</Text>
        <Text style={styles.sub}>Chủ sân dùng thông tin này để xác nhận lượt đặt và gọi cho bạn khi cần.</Text>
      </View>
      <Field label="Họ và tên" note="Bắt buộc">
        <TextInput accessibilityLabel="Họ và tên" placeholder="Họ và tên của bạn" placeholderTextColor={colors.muted}
          value={name} onChangeText={setName} autoComplete="name" maxLength={100}
          onFocus={() => setFocused('name')} onBlur={() => setFocused('')}
          style={[styles.box, focused === 'name' && styles.focus]} />
      </Field>
      <Field label="Số điện thoại" note="Bắt buộc">
        <TextInput accessibilityLabel="Số điện thoại" placeholder="09xx xxx xxx" placeholderTextColor={colors.muted}
          value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel"
          onFocus={() => setFocused('phone')} onBlur={() => setFocused('')}
          style={[styles.box, focused === 'phone' && styles.focus]} />
      </Field>
      <Field label="Email" note="Từ tài khoản đăng ký">
        <View style={[styles.box, styles.row, styles.emailRow]}><Text style={styles.email}>{session.email}</Text>
          <Text style={styles.badge}>Đã xác thực</Text></View>
      </Field>
      <Field label="Ngày sinh" note="Không bắt buộc">
        <View style={[styles.box, styles.row, focused === 'birthday' && styles.focus]}>
          <TextInput accessibilityLabel="Ngày sinh" placeholder="dd/mm/yyyy" placeholderTextColor={colors.muted}
            value={birthday} onChangeText={setBirthday} maxLength={10} style={styles.date}
            onFocus={() => setFocused('birthday')} onBlur={() => setFocused('')} />
          <IconButton icon="calendar-outline" iconColor={colors.muted} accessibilityLabel="Chọn ngày sinh"
            onPress={() => { Keyboard.dismiss(); setCalendarOpen(true); }} />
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
      <View style={styles.hint}><Icon source="information-outline" size={18} color={colors.muted} />
        <Text style={styles.hintText}>Bạn có thể thêm ảnh đại diện và địa chỉ sau, trong mục Tài khoản.</Text></View>
      <View style={styles.footer}>
        {error ? <Text accessibilityRole="alert" style={{ color: theme.colors.error }}>{error}</Text> : null}
        <Pressable accessibilityRole="button" disabled={busy} onPress={save} style={styles.button}>
          <Text style={styles.buttonText}>Lưu và tiếp tục</Text>
          {busy ? <ActivityIndicator size={18} color={colors.onAccent} /> : <Icon source="chevron-right" size={18} color={colors.onAccent} />}
        </Pressable>
        {onSignOut && <Pressable accessibilityRole="button" disabled={busy} onPress={() => void onSignOut()} style={styles.signOut}>
          <Text style={styles.note}>Đăng xuất tài khoản khác</Text>
        </Pressable>}
      </View>
    </ScrollView>
    {calendarOpen && <DatePickerModal locale="vi" mode="single" visible date={selectedDate}
      inputEnabled={false} onDismiss={() => setCalendarOpen(false)}
      onConfirm={({ date }) => {
        if (date) {
          const day = String(date.getDate()).padStart(2, '0');
          const month = String(date.getMonth() + 1).padStart(2, '0');
          setBirthday(`${day}/${month}/${String(date.getFullYear()).padStart(4, '0')}`);
        }
        setCalendarOpen(false);
      }} />}
  </SafeAreaView>;
}

const makeStyles = (colors: typeof designColors.light) => StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  body: { flexGrow: 1, paddingTop: 10 },
  title: { fontSize: 30, lineHeight: 40, fontFamily: fontFamily.editorial, letterSpacing: -0.9, color: colors.ink },
  sub: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  field: { gap: 8 },
  labels: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignItems: 'center', justifyContent: 'space-between' },
  label: { color: colors.ink, fontFamily: fontFamily.semibold },
  note: { fontSize: 12, color: colors.muted },
  box: { minHeight: 56, borderRadius: 14, backgroundColor: colors.surface, paddingHorizontal: 14,
    borderWidth: 1.5, borderColor: colors.line, color: colors.ink, fontFamily: fontFamily.regular, fontSize: 16 },
  focus: { borderColor: colors.accent },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  emailRow: { flexWrap: 'wrap', paddingVertical: 8 },
  email: { flexGrow: 1, flexShrink: 1, flexBasis: 125, color: colors.ink },
  badge: { color: colors.accent, backgroundColor: colors.accentSoft, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, fontSize: 12 },
  date: { flex: 1, minWidth: 0, minHeight: 52, color: colors.ink, fontFamily: fontFamily.regular, fontSize: 16 },
  segments: { flexDirection: 'row', borderRadius: 14, padding: 4, backgroundColor: colors.surface },
  segment: { flex: 1, minWidth: 0, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  selected: { backgroundColor: colors.accent },
  selectedText: { color: colors.onAccent, fontFamily: fontFamily.semibold },
  hint: { flexDirection: 'row', gap: 10, padding: 14, backgroundColor: colors.surface, borderRadius: 14 },
  hintText: { flex: 1, fontSize: 14, lineHeight: 21, color: colors.muted },
  footer: { marginTop: 'auto', gap: 8 },
  button: { minHeight: 52, borderRadius: 14, backgroundColor: colors.accent, flexDirection: 'row',
    gap: 8, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: colors.onAccent, flexShrink: 1, fontFamily: fontFamily.semibold, fontSize: 16 },
  signOut: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});

const lightStyles = makeStyles(designColors.light);
const darkStyles = makeStyles(designColors.dark);
