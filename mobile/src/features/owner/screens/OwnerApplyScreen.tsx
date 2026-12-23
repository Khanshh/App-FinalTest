import { SectionTitle } from '@/components/CourtDetails';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Dialog, Icon, Portal, Snackbar, Text, useTheme, type MD3Theme } from 'react-native-paper';
import { detailHeading, fontFamily, radius, touchTarget } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSession } from '@/features/auth/SessionProvider';
import { isUploadedImage, privateImage, uploadSelection } from '@/lib/media';
import { useAccount } from '@/features/account/AccountProvider';
import {
  pickDocumentsFromDevice,
  pickImagesFromLibrary,
  takePhotoWithCamera,
  type PickedAttachment,
} from '../mediaPicker';
import { useOwner } from '../OwnerProvider';
import type { OwnerApplication } from '../types';

const MAX_ATTACHMENTS = 10;

function formatVndInput(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function toPickedList(uris: string[]): PickedAttachment[] {
  return uris.map((uri) => {
    if (isUploadedImage(uri)) return { uri, name: 'Ảnh hồ sơ', kind: 'image' };
    const name = 'Tệp cũ cần chọn lại';
    return {
      uri,
      name,
      kind: 'file',
    };
  });
}

export function OwnerApplyScreen() {
  const { editId, mode } = useLocalSearchParams<{ editId?: string; mode?: string }>();
  const { applications } = useOwner();
  const editingApp = editId ? applications.find((item) => item.id === editId) : undefined;
  if (editId && !editingApp) {
    return <Text>Không tìm thấy hồ sơ để chỉnh sửa.</Text>;
  }
  return <OwnerApplyForm key={editingApp?.id} editingApp={editingApp} isAdditional={mode === 'additional'} />;
}

function OwnerApplyForm({ editingApp, isAdditional }: {
  editingApp?: OwnerApplication;
  isAdditional: boolean;
}) {
  const router = useRouter();
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { horizontalInset } = usePageLayout();
  const insets = useSafeAreaInsets();
  const { profile } = useAccount();
  const { session } = useSession();
  const { submitApplication, editApplication } = useOwner();

  const [applicantName, setApplicantName] = useState(
    editingApp?.applicantName || profile.fullName || '',
  );
  const [phoneDraft, setPhoneDraft] = useState<string>();
  const contactPhone = phoneDraft ?? editingApp?.contactPhone ?? profile.phone ?? '';
  const [venueName, setVenueName] = useState(editingApp?.venueName || '');
  const [hourlyPrice, setHourlyPrice] = useState(
    editingApp ? formatVndInput(editingApp.hourlyPriceVnd) : '',
  );
  const [address, setAddress] = useState(editingApp?.address || '');
  const [attachments, setAttachments] = useState<PickedAttachment[]>(() =>
    toPickedList(editingApp?.attachments ?? []),
  );
  const [pickerModalOpen, setPickerModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  function appendPicked(nextItems: PickedAttachment[]) {
    if (nextItems.length === 0) return;
    setAttachments((prev) => {
      const merged = [...prev];
      for (const item of nextItems) {
        if (merged.length >= MAX_ATTACHMENTS) break;
        if (!merged.some((existing) => existing.uri === item.uri)) {
          merged.push(item);
        }
      }
      return merged;
    });
  }

  async function handlePickFromGallery() {
    setPickerModalOpen(false);
    const remaining = MAX_ATTACHMENTS - attachments.length;
    if (remaining <= 0) {
      setErrorMessage(`Chỉ được đính kèm tối đa ${MAX_ATTACHMENTS} tệp.`);
      return;
    }
    try {
      const { items, denied } = await pickImagesFromLibrary(remaining);
      if (denied) {
        setErrorMessage('Vui lòng cấp quyền truy cập thư viện ảnh để chọn ảnh từ thiết bị.');
        return;
      }
      appendPicked(items);
    } catch {
      setErrorMessage('Không thể mở thư viện ảnh trên thiết bị.');
    }
  }

  async function handleTakePhoto() {
    setPickerModalOpen(false);
    if (attachments.length >= MAX_ATTACHMENTS) {
      setErrorMessage(`Chỉ được đính kèm tối đa ${MAX_ATTACHMENTS} tệp.`);
      return;
    }
    try {
      const { item, denied } = await takePhotoWithCamera();
      if (denied) {
        setErrorMessage('Vui lòng cấp quyền camera để chụp ảnh.');
        return;
      }
      if (item) appendPicked([item]);
    } catch {
      setErrorMessage('Không thể mở camera trên thiết bị.');
    }
  }

  async function handlePickDocument() {
    setPickerModalOpen(false);
    if (attachments.length >= MAX_ATTACHMENTS) {
      setErrorMessage(`Chỉ được đính kèm tối đa ${MAX_ATTACHMENTS} tệp.`);
      return;
    }
    try {
      const items = await pickDocumentsFromDevice();
      appendPicked(items);
    } catch {
      setErrorMessage('Không thể mở trình chọn tệp trên thiết bị.');
    }
  }

  async function handleSubmit() {
    if (!applicantName.trim() || !venueName.trim() || !address.trim()) {
      setErrorMessage('Vui lòng nhập đầy đủ họ tên, tên cơ sở và địa chỉ cơ sở.');
      return;
    }
    const priceDigits = hourlyPrice.replace(/[^\d]/g, '');
    if (!priceDigits || Number(priceDigits) <= 0) {
      setErrorMessage('Giá sân phải lớn hơn 0đ.');
      return;
    }

    if (!session || submitting) return;
    if (attachments.some(item => item.kind !== 'image')) {
      setErrorMessage('Vui lòng chọn lại giấy tờ dưới dạng ảnh JPEG, PNG hoặc WebP.');
      return;
    }
    setSubmitting(true);
    try {
      const attachmentUris = await uploadSelection(session.accessToken, attachments.map(item => item.uri), 'application');
      if (editingApp) {
        await editApplication(editingApp.id, {
          applicantName: applicantName.trim(),
          venueName: venueName.trim(),
          hourlyPriceVnd: priceDigits,
          address: address.trim(),
          contactPhone: contactPhone.trim(),
          attachments: attachmentUris,
        });
      } else {
        await submitApplication({
          applicantName: applicantName.trim(),
          venueName: venueName.trim(),
          hourlyPriceVnd: priceDigits,
          address: address.trim(),
          contactPhone: contactPhone.trim() || undefined,
          attachments: attachmentUris,
        });
      }
      router.replace('/owner/application-status');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Không thể gửi hồ sơ lúc này. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  const imageAttachments = attachments.filter((item) => item.kind === 'image');
  const fileAttachments = attachments.filter((item) => item.kind !== 'image');

  const screenTitle = editingApp
    ? 'Sửa hồ sơ chủ sân'
    : isAdditional
      ? 'Đăng ký thêm cơ sở'
      : 'Đăng ký làm chủ sân';

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingHorizontal: horizontalInset, paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backButton, { backgroundColor: colors.surfaceVariant }]}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Icon source="arrow-left" size={20} color={colors.onSurface} />
        </Pressable>
        <Text variant="titleMedium" style={styles.headerTitle}>
          {screenTitle}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingHorizontal: horizontalInset }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.partnerBanner}>
          <View style={styles.bannerIconWrap}>
            <Icon source="storefront-outline" size={22} color={colors.primary} />
          </View>
          <View style={styles.bannerTextWrap}>
            <Text style={styles.bannerTitle}>Trở thành đối tác của SHUTTLE</Text>
            <Text style={styles.bannerSubtitle}>
              Điền thông tin cơ sở, admin sẽ xét duyệt trong 24 giờ và gửi thông báo khi hoàn tất.
            </Text>
          </View>
        </View>

        <SectionTitle index="01">Liên hệ</SectionTitle>
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Họ tên chủ đăng ký</Text>
          <View style={styles.inputBox}>
            <TextInput accessibilityLabel="Họ tên chủ đăng ký"
              value={applicantName}
              onChangeText={setApplicantName}
              placeholder="Nhập họ tên"
              placeholderTextColor={colors.onSurfaceVariant}
              style={styles.textInput}
            />
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Số điện thoại liên hệ</Text>
          <View style={styles.inputBox}>
            <TextInput accessibilityLabel="Số điện thoại liên hệ"
              value={contactPhone}
              onChangeText={setPhoneDraft}
              keyboardType="phone-pad"
              maxLength={20}
              placeholder="Nhập số điện thoại liên hệ"
              placeholderTextColor={colors.onSurfaceVariant}
              style={styles.textInput}
            />
          </View>
          {!contactPhone.trim() && (
            <Text>Cơ sở cần số liên hệ để hiển thị trong kết quả tìm sân.</Text>
          )}
        </View>

        <SectionTitle index="02">Thông tin cơ sở</SectionTitle>
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Tên cơ sở</Text>
          <View style={styles.inputBox}>
            <TextInput accessibilityLabel="Tên cơ sở"
              value={venueName}
              onChangeText={setVenueName}
              placeholder="Nhập tên cơ sở"
              placeholderTextColor={colors.onSurfaceVariant}
              style={styles.textInput}
            />
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Giá sân</Text>
          <View style={styles.inputBoxRow}>
            <TextInput accessibilityLabel="Giá sân"
              value={hourlyPrice}
              onChangeText={(text) => setHourlyPrice(formatVndInput(text))}
              keyboardType="numeric"
              placeholder="120.000"
              placeholderTextColor={colors.onSurfaceVariant}
              style={[styles.textInput, { flex: 1 }]}
            />
            <Text style={styles.unitSuffix}>đ / giờ</Text>
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Địa chỉ cơ sở</Text>
          <View style={styles.inputBox}>
            <TextInput accessibilityLabel="Địa chỉ cơ sở"
              value={address}
              onChangeText={setAddress}
              placeholder="Nhập địa chỉ cơ sở"
              placeholderTextColor={colors.onSurfaceVariant}
              style={styles.textInput}
              multiline
            />
          </View>
        </View>

        <SectionTitle index="03">Ảnh và giấy tờ</SectionTitle>
        <Pressable
          onPress={() => setPickerModalOpen(true)}
          style={styles.attachmentCard}
          accessibilityRole="button"
        >
          <Icon source="paperclip" size={20} color={colors.onSurface} />
          <Text
            style={[
              styles.attachmentText,
              { color: attachments.length > 0 ? colors.primary : colors.error },
            ]}
          >
            {attachments.length > 0
              ? `Đã đính kèm ${attachments.length}/${MAX_ATTACHMENTS} ảnh & tài liệu`
              : 'Thêm ảnh sân và ảnh giấy tờ từ thiết bị'}
          </Text>
          <Icon source="chevron-right" size={18} color={colors.onSurfaceVariant} />
        </Pressable>

        {imageAttachments.length > 0 ? (
          <View style={styles.thumbGrid}>
            {imageAttachments.map((item) => (
              <View key={item.uri} style={styles.thumbItem}>
                <Image source={privateImage(item.uri, session?.accessToken) ?? { uri: item.uri }} style={styles.thumbImage} />
                <Pressable
                  onPress={() =>
                    setAttachments((prev) => prev.filter((x) => x.uri !== item.uri))
                  }
                  style={styles.thumbRemoveBtn}
                  accessibilityLabel="Xóa ảnh"
                >
                  <Icon source="close" size={16} color="#FFFFFF" />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        {fileAttachments.length > 0 ? (
          <View style={styles.fileList}>
            {fileAttachments.map((item) => (
              <View key={item.uri} style={styles.fileChip}>
                <Icon
                  source={item.kind === 'pdf' ? 'file-pdf-box' : 'file-document-outline'}
                  size={18}
                  color={item.kind === 'pdf' ? colors.error : colors.primary}
                />
                <Text style={styles.fileChipText} numberOfLines={1}>
                  {item.name}
                </Text>
                <Pressable
                  onPress={() =>
                    setAttachments((prev) => prev.filter((x) => x.uri !== item.uri))
                  }
                  accessibilityLabel="Xóa tệp đính kèm"
                >
                  <Icon source="close" size={16} color={colors.onSurfaceVariant} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingHorizontal: horizontalInset, paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Text style={styles.footerHint}>
          Hồ sơ sẽ được gửi tới admin và phản hồi trong 24 giờ.
        </Text>
        <Pressable
          onPress={handleSubmit}
          disabled={submitting}
          style={({ pressed }) => [
            styles.submitBtn,
            pressed && { opacity: 0.9 },
            submitting && { opacity: 0.6 },
          ]}
          accessibilityRole="button"
        >
          <Text style={styles.submitBtnText}>
            {editingApp ? 'Lưu & gửi lại hồ sơ' : 'Gửi hồ sơ cho admin'}
          </Text>
          <Icon source="send-outline" size={18} color={colors.onPrimary} />
        </Pressable>
      </View>

      <Portal>
        <Dialog
          visible={pickerModalOpen}
          onDismiss={() => setPickerModalOpen(false)}
          style={styles.pickerDialog}
        >
          <Dialog.Title style={styles.pickerTitle}>Ảnh sân & giấy tờ xác minh</Dialog.Title>
          <Dialog.Content style={styles.pickerOptions}>
            <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant, marginBottom: 4 }}>
              Chọn ảnh sân hoặc ảnh chụp giấy tờ. Mỗi ảnh tối đa 5 MiB.
            </Text>

            <Pressable
              onPress={handlePickFromGallery}
              style={({ pressed }) => [styles.pickerRow, pressed && styles.pickerRowPressed]}
              accessibilityRole="button"
            >
              <View style={[styles.pickerIconBox, { backgroundColor: colors.primaryContainer }]}>
                <Icon source="image-multiple-outline" size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.pickerRowTitle}>Chọn ảnh từ thư viện</Text>
                <Text style={styles.pickerRowSub}>Ảnh sân, không gian, bảng giá (JPG, PNG)</Text>
              </View>
              <Icon source="chevron-right" size={18} color={colors.onSurfaceVariant} />
            </Pressable>

            <Pressable
              onPress={handleTakePhoto}
              style={({ pressed }) => [styles.pickerRow, pressed && styles.pickerRowPressed]}
              accessibilityRole="button"
            >
              <View style={[styles.pickerIconBox, { backgroundColor: colors.primaryContainer }]}>
                <Icon source="camera-outline" size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.pickerRowTitle}>Chụp ảnh bằng camera</Text>
                <Text style={styles.pickerRowSub}>Chụp trực tiếp sân hoặc giấy tờ</Text>
              </View>
              <Icon source="chevron-right" size={18} color={colors.onSurfaceVariant} />
            </Pressable>

            <Pressable
              onPress={handlePickDocument}
              style={({ pressed }) => [styles.pickerRow, pressed && styles.pickerRowPressed]}
              accessibilityRole="button"
            >
              <View style={[styles.pickerIconBox, { backgroundColor: colors.errorContainer }]}>
                <Icon source="file-pdf-box" size={20} color={colors.error} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.pickerRowTitle}>Chọn ảnh từ tệp</Text>
                <Text style={styles.pickerRowSub}>JPEG, PNG hoặc WebP</Text>
              </View>
              <Icon source="chevron-right" size={18} color={colors.onSurfaceVariant} />
            </Pressable>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setPickerModalOpen(false)}>Đóng</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <Snackbar visible={Boolean(errorMessage)} onDismiss={() => setErrorMessage('')} duration={2800}>
        {errorMessage}
      </Snackbar>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: MD3Theme['colors']) => StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  backButton: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { ...detailHeading, flexShrink: 1, color: colors.onSurface },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 16,
  },
  partnerBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: colors.primaryContainer,
    borderRadius: 16,
    padding: 14,
  },
  bannerIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTextWrap: { flex: 1, gap: 3 },
  bannerTitle: { fontFamily: fontFamily.semibold, fontSize: 14, color: colors.onSurface },
  bannerSubtitle: { fontSize: 13, lineHeight: 17, color: colors.onSurfaceVariant },
  fieldGroup: { gap: 8 },
  fieldLabel: { fontSize: 14, fontFamily: fontFamily.semibold, color: colors.onSurface },
  inputBox: {
    minHeight: 56,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surface,
    borderRadius: radius.control,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  inputBoxRow: {
    minHeight: 56,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.control,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  textInput: {
    fontSize: 16,
    fontFamily: fontFamily.medium,
    color: colors.onSurface,
    padding: 0,
  },
  unitSuffix: { fontSize: 14, color: colors.onSurfaceVariant, fontFamily: fontFamily.medium },
  attachmentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    borderRadius: radius.control,
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: colors.surface,
  },
  attachmentText: { flex: 1, fontSize: 14, fontFamily: fontFamily.medium },
  thumbGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  thumbItem: {
    width: 72,
    height: 72,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.surfaceVariant,
    position: 'relative',
  },
  thumbImage: { width: '100%', height: '100%' },
  thumbRemoveBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(17, 24, 39, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileList: { gap: 8 },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surfaceVariant,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  fileChipText: { flex: 1, fontSize: 14, fontFamily: fontFamily.medium, color: colors.onSurface },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.surfaceVariant,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: colors.surface,
    gap: 10,
  },
  footerHint: {
    fontSize: 12,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: radius.control,
    paddingVertical: 15,
  },
  submitBtnText: {
    color: colors.onPrimary,
    fontFamily: fontFamily.semibold,
    fontSize: 16,
  },
  pickerDialog: { borderRadius: 20, backgroundColor: colors.surface },
  pickerTitle: { fontSize: 20, fontFamily: fontFamily.semibold, color: colors.onSurface },
  pickerOptions: { gap: 10 },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceVariant,
    borderWidth: 1,
    borderColor: colors.surfaceVariant,
  },
  pickerRowPressed: { backgroundColor: colors.surfaceVariant },
  pickerIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerRowTitle: { fontSize: 14, fontFamily: fontFamily.semibold, color: colors.onSurface },
  pickerRowSub: { fontSize: 12, color: colors.onSurfaceVariant, marginTop: 1 },
});
