import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import {
  Button,
  Card,
  Chip,
  HelperText,
  Icon,
  Snackbar,
  Switch,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';

import { Screen } from '@/components/Screen';
import { useSession } from '@/features/auth/SessionProvider';
import { ApiError } from '@/lib/http';
import { spacing } from '@/theme/theme';
import { useAccount } from '../AccountProvider';
import { accountImageSource, pickAccountImage } from '../images';
import type { OwnerPaymentQr } from '../types';

const BANKS = [
  { name: 'Vietcombank', code: 'VCB' },
  { name: 'Techcombank', code: 'TCB' },
  { name: 'MB Bank', code: 'MB' },
  { name: 'BIDV', code: 'BIDV' },
  { name: 'ACB', code: 'ACB' },
];

function buildVietQrUrl(bankName: string, accountNumber: string): string | null {
  const bank = BANKS.find((b) => b.name.toLowerCase() === bankName.toLowerCase())?.code;
  if (!bank) return null;
  const cleanAcc = accountNumber.replace(/\s+/g, '');
  return `https://img.vietqr.io/image/${bank}-${cleanAcc}-compact.png`;
}

type QrDraft = Pick<OwnerPaymentQr, 'bankName' | 'accountNumber' | 'accountHolder' | 'qrImageUrl' | 'isDefault'>;

export function OwnerQrScreen() {
  const { session } = useSession();
  return <OwnerQrForm key={session?.userId} />;
}

function OwnerQrForm() {
  const theme = useTheme();
  const { session } = useSession();
  const { ownerQr, saveOwnerQr, t } = useAccount();

  const [draft, setDraft] = useState<Partial<QrDraft>>({});
  const bankName = draft.bankName ?? ownerQr?.bankName ?? '';
  const accountNumber = draft.accountNumber ?? ownerQr?.accountNumber ?? '';
  const accountHolder = draft.accountHolder ?? ownerQr?.accountHolder ?? '';
  const qrImageUrl = draft.qrImageUrl === undefined ? ownerQr?.qrImageUrl ?? null : draft.qrImageUrl;
  const isDefault = draft.isDefault ?? ownerQr?.isDefault ?? true;
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const busy = saving || uploading;
  const [toast, setToast] = useState('');

  function setField<K extends keyof QrDraft>(field: K, value: QrDraft[K]) {
    setDraft((previous) => ({
      ...previous,
      ...((field === 'accountNumber' || field === 'bankName') && { qrImageUrl: null }),
      [field]: value,
    }));
  }

  function handleGenerateQr() {
    const cleanAcc = accountNumber.replace(/\s+/g, '');
    const url = buildVietQrUrl(bankName.trim(), cleanAcc);
    if (!url || !/^\d{6,25}$/.test(cleanAcc)) {
      setError(t('qr.invalidError'));
      return;
    }
    setError('');
    setField('qrImageUrl', url);
  }

  async function handleUploadQr() {
    setError('');
    setToast('');
    setUploading(true);
    try {
      const url = await pickAccountImage(session?.accessToken ?? '');
      if (url) setField('qrImageUrl', url);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setUploading(false);
    }
  }

  async function handleSave() {
    setToast('');
    const cleanAcc = accountNumber.replace(/\s+/g, '');
    if (!bankName.trim() || !/^\d{6,25}$/.test(cleanAcc) || accountHolder.trim().length < 2) {
      setError(t('qr.invalidError'));
      return;
    }
    if (!qrImageUrl) {
      setError('');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await saveOwnerQr({
        id: ownerQr?.id,
        bankName: bankName.trim(),
        accountNumber: cleanAcc,
        accountHolder: accountHolder.trim().toUpperCase(),
        qrImageUrl,
        isDefault,
      });
      setDraft({});
      setToast(t('qr.savedToast'));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError(t('qr.signInRequired'));
      } else if (err instanceof ApiError && err.problem && (err.status ?? 500) < 500) {
        setError(err.message);
      } else {
        setError(t('qr.saveError'));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
        {t('qr.bankLabel')}
      </Text>
      <View style={styles.bankChips}>
        {BANKS.map((bank) => (
          <Chip
            key={bank.code}
            disabled={busy}
            selected={bankName === bank.name}
            onPress={() => setField('bankName', bank.name)}
            mode={bankName === bank.name ? 'flat' : 'outlined'}
          >
            {bank.name}
          </Chip>
        ))}
      </View>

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
            label={t('qr.bankLabel')}
            editable={!busy}
            value={bankName}
            onChangeText={(value) => setField('bankName', value)}
          />
          <TextInput
            mode="flat"
            underlineColor="transparent"
            activeUnderlineColor="transparent"
            style={[styles.softInput, { backgroundColor: theme.colors.surfaceVariant }]}
            label={t('qr.accountNumber')}
            editable={!busy}
            placeholder="Nhập số tài khoản"
            value={accountNumber}
            onChangeText={(value) => setField('accountNumber', value)}
            keyboardType="number-pad"
          />
          <TextInput
            mode="flat"
            underlineColor="transparent"
            activeUnderlineColor="transparent"
            style={[styles.softInput, { backgroundColor: theme.colors.surfaceVariant }]}
            label={t('qr.accountHolder')}
            editable={!busy}
            value={accountHolder}
            onChangeText={(value) => setField('accountHolder', value.toUpperCase())}
            autoCapitalize="characters"
            placeholder="Nhập tên chủ tài khoản"
          />
        </Card.Content>
      </Card>

      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        <Card.Content style={styles.qrSection}>
          <View style={styles.qrHeader}>
            <Text variant="titleSmall" style={styles.bold}>
              {t('qr.previewTitle')}
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {t('qr.previewHint')}
            </Text>
          </View>

          {qrImageUrl ? (
            <View style={[styles.qrFrame, { borderColor: theme.colors.outlineVariant }]}>
              <Image
                source={accountImageSource(qrImageUrl, session?.accessToken)}
                style={styles.qrImage}
                resizeMode="contain"
                accessibilityLabel={t('qr.previewTitle')}
              />
            </View>
          ) : (
            <View style={[styles.qrEmpty, { backgroundColor: theme.colors.surfaceVariant }]}>
              <Icon source="qrcode-scan" size={40} color={theme.colors.onSurfaceVariant} />
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, textAlign: 'center' }}>
                {t('qr.emptyWarning')}
              </Text>
            </View>
          )}

          <View style={styles.qrActions}>
            <Button mode="outlined" icon="refresh" disabled={busy} onPress={handleGenerateQr} style={styles.flexOne}>
              {t('qr.generateAuto')}
            </Button>
            <Button mode="contained" icon="image-plus" buttonColor="#087F62" textColor="#FFFFFF"
              loading={uploading} disabled={busy} onPress={handleUploadQr} style={styles.flexOne}>
              {t('qr.uploadImage')}
            </Button>
          </View>
        </Card.Content>
      </Card>

      <Card
        mode="outlined"
        style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}
      >
        <Card.Content style={styles.switchRow}>
          <Text variant="titleSmall" style={styles.bold}>
            {t('qr.setDefault')}
          </Text>
          <Switch value={isDefault} onValueChange={(value) => setField('isDefault', value)} />
        </Card.Content>
      </Card>

      <View style={[styles.noteBox, { backgroundColor: theme.colors.primaryContainer }]}>
        <Text variant="bodySmall" style={{ color: theme.colors.onPrimaryContainer }}>
          {t('qr.setDefaultHint')}
        </Text>
      </View>

      {error ? <HelperText type="error">{error}</HelperText> : null}

      <Button
        mode="contained"
        icon="check"
        loading={saving}
        disabled={busy}
        onPress={handleSave}
        style={styles.cta}
      >
        {t('qr.saveButton')}
      </Button>

      <Snackbar visible={Boolean(toast)} onDismiss={() => setToast('')} duration={2400}>
        {toast}
      </Snackbar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bankChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  card: { borderRadius: 16 },
  bold: { fontWeight: '700' },
  formGap: { gap: spacing.sm },
  softInput: { borderRadius: 12, borderTopLeftRadius: 12, borderTopRightRadius: 12, overflow: 'hidden' },
  qrSection: { alignItems: 'center', gap: spacing.md },
  qrHeader: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'space-between', alignItems: 'center' },
  qrFrame: {
    width: '100%',
    maxWidth: 180,
    aspectRatio: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: spacing.sm,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrImage: { width: '100%', height: '100%' },
  qrEmpty: {
    width: '100%',
    padding: spacing.lg,
    borderRadius: 12,
    alignItems: 'center',
    gap: spacing.sm,
  },
  qrActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, width: '100%' },
  flexOne: { flexGrow: 1, flexShrink: 1, flexBasis: 140 },
  switchRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  noteBox: { padding: spacing.md, borderRadius: 12 },
  cta: { borderRadius: 12, paddingVertical: 4 },
});
