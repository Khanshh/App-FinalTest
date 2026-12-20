import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Button,
  Card,
  Chip,
  HelperText,
  SegmentedButtons,
  Snackbar,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';

import * as ImagePicker from 'expo-image-picker';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { useSession } from '@/features/auth/SessionProvider';
import { uploadImage } from '@/lib/media';
import { Screen } from '@/components/Screen';
import { spacing } from '@/theme/theme';
import { useAccount } from '../AccountProvider';
import { parseBirthday } from '../birthday';
import type { Gender } from '../types';

export function PersonalInfoScreen() {
  const theme = useTheme();
  const { profile, saveProfile, t } = useAccount();

  const { session } = useSession();
  const [uploading, setUploading] = useState(false);
  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone);
  const [dateOfBirth, setDateOfBirth] = useState(profile.dateOfBirth);
  const [area, setArea] = useState(profile.area);
  const [gender, setGender] = useState<Gender | null>(profile.gender);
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

  return (
    <Screen>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        <Card.Content style={styles.avatarRow}>
          <ProfileAvatar name={fullName} url={profile.avatarUrl} token={session?.accessToken} />
          <View style={styles.avatarMeta}>
            <Text variant="titleMedium" style={styles.bold}>
              {t('profile.avatarTitle')}
            </Text>
            <View style={styles.inlineRow}>
              <Button compact icon="camera-outline" loading={uploading} disabled={saving || uploading}
                onPress={() => void changePhoto()}>{t('profile.changePhoto')}</Button>
              {profile.avatarUrl && <Button compact disabled={saving || uploading}
                onPress={() => void changePhoto(true)}>{t('profile.removePhoto')}</Button>}
            </View>
          </View>
        </Card.Content>
      </Card>

      <Text variant="labelMedium" style={[styles.sectionLabel, { color: theme.colors.onSurfaceVariant }]}>
        {t('profile.sectionInfo')}
      </Text>
      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        <Card.Content style={styles.formGap}>
          <TextInput
            mode="flat"
            underlineColor="transparent"
            activeUnderlineColor="transparent"
            style={[styles.softInput, { backgroundColor: theme.colors.surfaceVariant }]}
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
              style={[styles.flexOne, styles.softInput, { backgroundColor: theme.colors.surfaceVariant }]}
            />
            {profile.phoneVerified ? (
              <Chip compact style={{ backgroundColor: theme.colors.primaryContainer }}>
                {t('profile.verified')}
              </Chip>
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
              style={[styles.flexOne, styles.softInput, { backgroundColor: theme.colors.surfaceVariant }]}
            />
            <Chip compact>{t('profile.fixed')}</Chip>
          </View>
          <TextInput
            mode="flat"
            underlineColor="transparent"
            activeUnderlineColor="transparent"
            style={[styles.softInput, { backgroundColor: theme.colors.surfaceVariant }]}
            label={t('profile.dob')}
            value={dateOfBirth}
            onChangeText={setDateOfBirth}
            placeholder="dd/mm/yyyy"
          />
          <TextInput
            mode="flat"
            underlineColor="transparent"
            activeUnderlineColor="transparent"
            style={[styles.softInput, { backgroundColor: theme.colors.surfaceVariant }]}
            label={t('profile.area')}
            value={area}
            onChangeText={setArea}
          />
        </Card.Content>
      </Card>

      <Text variant="labelMedium" style={[styles.sectionLabel, { color: theme.colors.onSurfaceVariant }]}>
        {t('profile.genderSection')}
      </Text>
      <SegmentedButtons
        value={gender ?? ''}
        onValueChange={(value) => setGender(value as Gender)}
        buttons={[
          { value: 'MALE', label: t('profile.genderMale') },
          { value: 'FEMALE', label: t('profile.genderFemale') },
          { value: 'OTHER', label: t('profile.genderOther') },
        ]}
      />

      <View style={[styles.noteBox, { backgroundColor: theme.colors.primaryContainer }]}>
        <Text variant="bodySmall" style={{ color: theme.colors.onPrimaryContainer }}>
          {t('profile.securityNote')}
        </Text>
      </View>

      {error ? <HelperText type="error">{error}</HelperText> : null}

      <Button mode="contained" loading={saving} disabled={saving || uploading} onPress={handleSave} style={styles.cta}>
        {t('profile.saveButton')}
      </Button>

      <Snackbar visible={Boolean(toast)} onDismiss={() => setToast('')} duration={2400}>
        {toast}
      </Snackbar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16 },
  bold: { fontWeight: '700' },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatarMeta: { flex: 1, minWidth: 0, gap: 2 },
  sectionLabel: { marginTop: spacing.xs, letterSpacing: 0.6 },
  formGap: { gap: spacing.sm },
  softInput: { borderRadius: 12, borderTopLeftRadius: 12, borderTopRightRadius: 12, overflow: 'hidden' },
  inlineRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  flexOne: { flexGrow: 1, flexShrink: 1, flexBasis: 135 },
  noteBox: { padding: spacing.md, borderRadius: 12 },
  cta: { borderRadius: 12, paddingVertical: 4 },
});
