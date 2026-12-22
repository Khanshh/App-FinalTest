import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  Button,
  Card,
  HelperText,
  Icon,
  Snackbar,
  Text,
  TextInput,
} from 'react-native-paper';

import * as ImagePicker from 'expo-image-picker';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { useSession } from '@/features/auth/SessionProvider';
import { uploadImage } from '@/lib/media';
import { Screen } from '@/components/Screen';
import { fontFamily, radius, spacing, useDesignColors } from '@/theme/theme';
import { useAccount } from '../AccountProvider';
import { parseBirthday } from '../birthday';
import { CalendarDatePicker, formatViDate } from '../components/CalendarDatePicker';
import type { Gender } from '../types';

export function PersonalInfoScreen() {
  const colors = useDesignColors();
  const { profile, saveProfile, t } = useAccount();

  const { session } = useSession();
  const [uploading, setUploading] = useState(false);
  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone);
  const [dateOfBirth, setDateOfBirth] = useState(profile.dateOfBirth);
  const [area, setArea] = useState(profile.area);
  const [gender, setGender] = useState<Gender | null>(profile.gender);
  const [dobPickerOpen, setDobPickerOpen] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  async function changePhoto(remove = false) {
    if (!session || saving || uploading) return;
    setUploading(true);
    try {
      let avatarUrl = null;
      if (!remove) {
        const result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.85,
        });
        if (result.canceled) return;
        avatarUrl = await uploadImage(session.accessToken, result.assets[0].uri, 'avatar');
      }
      await saveProfile({ avatarUrl });
      setToast(t('profile.savedToast'));
    } catch (err) {
      setToast(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setUploading(false);
    }
  }

  async function handleSave() {
    const cleanedName = fullName.trim();
    const cleanedPhone = phone.replace(/\s+/g, '');
    const digits = cleanedPhone.startsWith('+') ? cleanedPhone.slice(1) : cleanedPhone;
    if (!cleanedName || !/^\d{9,15}$/.test(digits)) {
      setError(t('profile.invalidError'));
      return;
    }
    const birthday = parseBirthday(dateOfBirth);
    if (dateOfBirth.trim() && !birthday) {
      setError(t('profile.invalidBirthday'));
      return;
    }
    setError('');
    setSaving(true);
    try {
      await saveProfile({
        fullName: cleanedName,
        phone: cleanedPhone,
        dateOfBirth: birthday ?? '',
        area: area.trim(),
        gender,
      });
      setToast(t('profile.savedToast'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  }

  const dobIso = parseBirthday(dateOfBirth) ?? undefined;

  return (
    <Screen>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}
      >
        <Card.Content style={styles.avatarRow}>
          <ProfileAvatar name={fullName || profile.email} url={profile.avatarUrl} token={session?.accessToken} />
          <View style={styles.avatarMeta}>
            <Text style={[styles.avatarName, { color: colors.ink }]}>
              {fullName || t('profile.avatarTitle')}
            </Text>
            <Text style={[styles.avatarSub, { color: colors.muted }]}>{profile.email}</Text>
            <View style={styles.inlineRow}>
              <Button compact icon="camera-outline" loading={uploading} disabled={saving || uploading}
                onPress={() => void changePhoto()}>{t('profile.changePhoto')}</Button>
              {profile.avatarUrl && <Button compact disabled={saving || uploading}
                onPress={() => void changePhoto(true)}>{t('profile.removePhoto')}</Button>}
            </View>
          </View>
        </Card.Content>
      </Card>

      <Text style={[styles.sectionLabel, { color: colors.muted }]}>
        {t('profile.sectionInfo').toUpperCase()}
      </Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: colors.raised, borderColor: colors.line }]}
      >
        <Card.Content style={styles.formGap}>
          <TextInput
            mode="flat"
            underlineColor="transparent"
            activeUnderlineColor="transparent"
            style={[styles.softInput, { backgroundColor: colors.surface }]}
            label={t('profile.fullName')}
            value={fullName}
            onChangeText={setFullName}
          />

          <View style={styles.inlineRow}>
            <TextInput
              mode="flat"
              underlineColor="transparent"
              activeUnderlineColor="transparent"
              label={t('profile.phone')}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              style={[styles.flexOne, styles.softInput, { backgroundColor: colors.surface }]}
            />
            {profile.phoneVerified ? (
              <View style={[styles.pillBadge, { backgroundColor: colors.accentSoft }]}>
                <Text style={[styles.pillBadgeText, { color: colors.accent }]}>
                  {t('profile.verified')}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.inlineRow}>
            <TextInput
              mode="flat"
              underlineColor="transparent"
              activeUnderlineColor="transparent"
              label={t('profile.email')}
              value={profile.email}
              editable={false}
              style={[styles.flexOne, styles.softInput, { backgroundColor: colors.surface }]}
            />
            <View style={[styles.pillBadge, { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1 }]}>
              <Text style={[styles.pillBadgeText, { color: colors.muted }]}>{t('profile.fixed')}</Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => setDobPickerOpen(true)}
            style={({ pressed }) => [
              styles.dateRow,
              { backgroundColor: colors.surface, borderColor: colors.line },
              pressed && { opacity: 0.8 },
            ]}
          >
            <View style={styles.dateBody}>
              <Text style={[styles.dateLabel, { color: colors.muted }]}>{t('profile.dob')}</Text>
              <Text style={[styles.dateValue, { color: dateOfBirth ? colors.ink : colors.faint }]}>
                {dobIso ? formatViDate(dobIso) : dateOfBirth || 'dd/mm/yyyy'}
              </Text>
            </View>
            <Icon source="calendar-month-outline" size={20} color={colors.accent} />
          </Pressable>

          <TextInput
            mode="flat"
            underlineColor="transparent"
            activeUnderlineColor="transparent"
            style={[styles.softInput, { backgroundColor: colors.surface }]}
            label={t('profile.area')}
            value={area}
            onChangeText={setArea}
          />
        </Card.Content>
      </Card>

      <Text style={[styles.sectionLabel, { color: colors.muted }]}>
        {t('profile.genderSection').toUpperCase()}
      </Text>
      <View style={styles.genderRow}>
        {([
          { value: 'MALE', label: t('profile.genderMale') },
          { value: 'FEMALE', label: t('profile.genderFemale') },
          { value: 'OTHER', label: t('profile.genderOther') },
        ] as { value: Gender; label: string }[]).map((item) => {
          const active = gender === item.value;
          return (
            <Pressable
              key={item.value}
              accessibilityRole="button"
              onPress={() => setGender(item.value)}
              style={[
                styles.genderPill,
                {
                  backgroundColor: active ? colors.accentSoft : colors.surface,
                  borderColor: active ? colors.accent : colors.line,
                },
              ]}
            >
              <Text
                style={[
                  styles.genderText,
                  { color: active ? colors.accent : colors.muted },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.noteBox, { backgroundColor: colors.accentSoft }]}>
        <Icon source="shield-check-outline" size={18} color={colors.accent} />
        <Text style={[styles.noteText, { color: colors.ink }]}>{t('profile.securityNote')}</Text>
      </View>

      {error ? <HelperText type="error">{error}</HelperText> : null}

      <Button
        mode="contained"
        loading={saving}
        disabled={saving || uploading}
        onPress={handleSave}
        style={[styles.cta, { backgroundColor: colors.accent }]}
        textColor={colors.onAccent}
      >
        {t('profile.saveButton')}
      </Button>

      <CalendarDatePicker
        visible={dobPickerOpen}
        title={t('date.selectDob')}
        value={dobIso}
        onDismiss={() => setDobPickerOpen(false)}
        onSelect={(iso) => setDateOfBirth(formatViDate(iso))}
      />

      <Snackbar visible={Boolean(toast)} onDismiss={() => setToast('')} duration={2400}>
        {toast}
      </Snackbar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.photo },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatarMeta: { flex: 1, minWidth: 0, gap: 3 },
  avatarName: { fontFamily: fontFamily.semibold, fontSize: 19 },
  avatarSub: { fontFamily: fontFamily.regular, fontSize: 14 },
  sectionLabel: {
    fontFamily: fontFamily.semibold,
    fontSize: 12,
    letterSpacing: 0.8,
    marginTop: spacing.xs,
  },
  formGap: { gap: 14 },
  softInput: { borderRadius: 12, borderTopLeftRadius: 12, borderTopRightRadius: 12, overflow: 'hidden' },
  inlineRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  flexOne: { flexGrow: 1, flexShrink: 1, flexBasis: 135 },
  pillBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  pillBadgeText: { fontFamily: fontFamily.semibold, fontSize: 13 },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  dateBody: { flexShrink: 1, gap: 4 },
  dateLabel: { fontFamily: fontFamily.medium, fontSize: 12 },
  dateValue: { fontFamily: fontFamily.semibold, fontSize: 14 },
  genderRow: { flexWrap: 'wrap', flexDirection: 'row', gap: 8 },
  genderPill: {
    flexBasis: 84,
    flexGrow: 1,
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  genderText: { fontFamily: fontFamily.semibold, fontSize: 13 },
  noteBox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.control },
  noteText: { flex: 1, fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 21 },
  cta: { borderRadius: radius.control, paddingVertical: 4 },
});
