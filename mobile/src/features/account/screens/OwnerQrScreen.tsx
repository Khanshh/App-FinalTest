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
import { spacing } from '@/theme/theme';
import { useAccount } from '../AccountProvider';

const BANKS = [
  { name: 'Vietcombank', code: 'VCB' },
  { name: 'Techcombank', code: 'TCB' },
  { name: 'MB Bank', code: 'MB' },
  { name: 'BIDV', code: 'BIDV' },
  { name: 'ACB', code: 'ACB' },
];

function buildVietQrUrl(bankName: string, accountNumber: string): string {
  const bank = BANKS.find((b) => b.name.toLowerCase() === bankName.toLowerCase())?.code ?? 'VCB';
  const cleanAcc = accountNumber.replace(/\s+/g, '');
  return `https://img.vietqr.io/image/${bank}-${cleanAcc || '1901234578901'}-compact.png`;
}

export function OwnerQrScreen() {
  const theme = useTheme();
  const { ownerQr, saveOwnerQr, t } = useAccount();

  const [bankName, setBankName] = useState(ownerQr?.bankName ?? 'Vietcombank');
  const [accountNumber, setAccountNumber] = useState(ownerQr?.accountNumber ?? '');
  const [accountHolder, setAccountHolder] = useState(ownerQr?.accountHolder ?? '');
  const [qrImageUrl, setQrImageUrl] = useState<string | null>(ownerQr?.qrImageUrl ?? null);
  const [isDefault, setIsDefault] = useState(ownerQr?.isDefault ?? true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  function handleGenerateQr() {
    const cleanAcc = accountNumber.replace(/\s+/g, '');
    if (!bankName.trim() || cleanAcc.length < 6) {
      setError(t('qr.invalidError'));
      return;
    }
    setError('');
    setQrImageUrl(buildVietQrUrl(bankName, cleanAcc));
  }

  function handleUploadSampleQr() {
    setError('');
    const nextUrl = buildVietQrUrl(bankName, accountNumber || '1901234578901');
    setQrImageUrl(`${nextUrl}?v=${Date.now()}`);
  }

  async function handleSave() {
    const cleanAcc = accountNumber.replace(/\s+/g, '');
    if (!bankName.trim() || !/^\d{6,25}$/.test(cleanAcc) || accountHolder.trim().length < 2) {
      setError(t('qr.invalidError'));
      return;
    }
    if (!qrImageUrl) {
      setError(t('qr.emptyWarning'));
      return;
    }
    setError('');
    setSaving(true);
    try {
      await saveOwnerQr({
        id: ownerQr?.id,
        bankName: bankName.trim(),
        accountNumber: accountNumber.trim(),
        accountHolder: accountHolder.trim().toUpperCase(),
        qrImageUrl,
        isDefault,
      });
      setToast(t('qr.savedToast'));
    } catch {
      setError(t('common.error'));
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
            selected={bankName === bank.name}
            onPress={() => setBankName(bank.name)}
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
            value={bankName}
            onChangeText={setBankName}
          />
          <TextInput
            mode="flat"
            underlineColor="transparent"
            activeUnderlineColor="transparent"
            style={[styles.softInput, { backgroundColor: theme.colors.surfaceVariant }]}
            label={t('qr.accountNumber')}
            value={accountNumber}
            onChangeText={setAccountNumber}
            keyboardType="number-pad"
            placeholder="1901 2345 789 01"
          />
          <TextInput
            mode="flat"
            underlineColor="transparent"
            activeUnderlineColor="transparent"
            style={[styles.softInput, { backgroundColor: theme.colors.surfaceVariant }]}
            label={t('qr.accountHolder')}
            value={accountHolder}
            onChangeText={(value) => setAccountHolder(value.toUpperCase())}
            autoCapitalize="characters"
            placeholder="NGUYEN MINH CHU"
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
                source={{ uri: qrImageUrl }}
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
            <Button mode="outlined" icon="image-plus" onPress={handleUploadSampleQr} style={styles.flexOne}>
              {t('qr.uploadImage')}
            </Button>
            <Button mode="outlined" icon="refresh" onPress={handleGenerateQr} style={styles.flexOne}>
              {t('qr.generateAuto')}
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
          <Switch value={isDefault} onValueChange={setIsDefault} />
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
        disabled={saving}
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
