import { SectionTitle } from '@/components/CourtDetails';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Dialog, Icon, Portal, Snackbar, Switch, Text, useTheme, type MD3Theme } from 'react-native-paper';
import { detailHeading, fontFamily, radius, touchTarget } from '@/theme/theme';
import { usePageLayout } from '@/theme/usePageLayout';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { pickImagesFromLibrary, takePhotoWithCamera } from '../mediaPicker';
import { useSession } from '@/features/auth/SessionProvider';
import { uploadSelection } from '@/lib/media';
import { useOwner } from '../OwnerProvider';

const MAX_COURT_IMAGES = 5;

const COURT_CATEGORIES = [
  { key: 'Sân đơn', label: 'Sân đơn' },
  { key: 'Sân đôi', label: 'Sân đôi' },
  { key: 'Thảm PVC', label: 'Thảm PVC' },
  { key: 'Sân VIP', label: 'Sân VIP' },
];

function formatVndInput(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function parseHoursRange(raw: string): { openingHour: number; closingHour: number } | null {
  const match = raw.trim().match(/^(\d{1,2}):00\s*-\s*(\d{1,2}):00$/);
  if (!match) return null;
  const open = Number(match[1]);
  const close = Number(match[2]);
  if (open < 0 || close > 24 || open >= close) return null;
  return { openingHour: open, closingHour: close };
}

export function AddCourtScreen() {
  const router = useRouter();
  const { session } = useSession();
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { horizontalInset } = usePageLayout();
  const insets = useSafeAreaInsets();
  const { venueId } = useLocalSearchParams<{ venueId?: string }>();
  const { venues, selectedVenueId, addCourt } = useOwner();

  const targetVenue =
    venues.find((v) => v.id === (venueId || selectedVenueId));

  const [courtName, setCourtName] = useState('');
  const [category, setCategory] = useState('Sân đôi');
  const [hourlyPrice, setHourlyPrice] = useState('');
  const [operatingHours, setOperatingHours] = useState('06:00 - 22:00');
  const [isActive, setIsActive] = useState(true);
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  async function handlePickImages() {
    setImageModalOpen(false);
    const remaining = MAX_COURT_IMAGES - imageUrls.length;
    if (remaining <= 0) return;
    try {
      const { items, denied } = await pickImagesFromLibrary(remaining);
      if (denied) {
        setErrorMessage('Vui lòng cấp quyền thư viện ảnh để chọn ảnh sân.');
        return;
      }
      if (items.length > 0) {
        setImageUrls((prev) =>
          [...prev, ...items.map((item) => item.uri)].slice(0, MAX_COURT_IMAGES),
        );
      }
    } catch {
      setErrorMessage('Không thể mở thư viện ảnh trên thiết bị.');
    }
  }

  async function handleTakePhoto() {
    setImageModalOpen(false);
    if (imageUrls.length >= MAX_COURT_IMAGES) return;
    try {
      const { item, denied } = await takePhotoWithCamera();
      if (denied) {
        setErrorMessage('Vui lòng cấp quyền camera để chụp ảnh sân.');
        return;
      }
      if (item) {
        setImageUrls((prev) => [...prev, item.uri].slice(0, MAX_COURT_IMAGES));
      }
    } catch {
      setErrorMessage('Không thể mở camera trên thiết bị.');
    }
  }

  async function handleSave() {
    if (!targetVenue || !session) {
      setErrorMessage('Chưa chọn được cơ sở. Vui lòng kiểm tra lại.');
      return;
    }
    if (!courtName.trim()) {
      setErrorMessage('Vui lòng nhập tên sân.');
      return;
    }
    const priceDigits = hourlyPrice.replace(/[^\d]/g, '');
    if (!priceDigits || Number(priceDigits) <= 0) {
      setErrorMessage('Giá mỗi giờ phải lớn hơn 0đ.');
      return;
    }
    const parsedHours = parseHoursRange(operatingHours);
    if (!parsedHours) {
      setErrorMessage('Nhập giờ mở và đóng theo giờ tròn (ví dụ: 06:00 - 22:00).');
      return;
    }

    setSaving(true);
    try {
      await addCourt(targetVenue.id, {
        name: courtName.trim(),
        courtCategory: category,
        hourlyPriceVnd: priceDigits,
        openingHour: parsedHours.openingHour,
        closingHour: parsedHours.closingHour,
        isActive,
        imageUrls: await uploadSelection(session.accessToken, imageUrls, 'court'),
      });
      router.back();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Không thể lưu sân mới. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingHorizontal: horizontalInset, paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Icon source="arrow-left" size={20} color={colors.onSurface} />
        </Pressable>
        <Text variant="titleMedium" style={styles.headerTitle}>
          Thêm sân mới
        </Text>
        <View style={styles.venueBadge}>
          <Text style={styles.venueBadgeText} numberOfLines={1}>
            {targetVenue?.name ?? 'Cơ sở'}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingHorizontal: horizontalInset }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <SectionTitle index="01">Thông tin sân</SectionTitle>
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Tên sân</Text>
          <View style={styles.inputBox}>
            <TextInput accessibilityLabel="Tên sân"
              value={courtName}
              onChangeText={setCourtName}
              placeholder="Nhập tên sân"
              placeholderTextColor={colors.onSurfaceVariant}
              style={styles.textInput}
            />
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Loại sân</Text>
          <View style={styles.categoryRow}>
            {COURT_CATEGORIES.map((item) => {
              const active = category === item.key;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => setCategory(item.key)}
                  style={[styles.categoryChip, active && styles.categoryChipActive]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.categoryText, active && styles.categoryTextActive]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <SectionTitle index="02">Giá và giờ hoạt động</SectionTitle>
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Giá mỗi giờ</Text>
          <View style={styles.inputBoxRow}>
            <TextInput accessibilityLabel="Giá mỗi giờ"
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
          <Text style={styles.fieldLabel}>Giờ mở cửa</Text>
          <View style={styles.inputBox}>
            <TextInput accessibilityLabel="Giờ mở cửa"
              value={operatingHours}
              onChangeText={setOperatingHours}
              placeholder="06:00 - 22:00"
              placeholderTextColor={colors.onSurfaceVariant}
              style={styles.textInput}
            />
          </View>
        </View>

        <View style={styles.toggleCard}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.toggleTitle}>Đang hoạt động</Text>
            <Text style={styles.toggleSubtitle}>Cho phép khách đặt sân này ngay</Text>
          </View>
          <Switch accessibilityLabel="Đang hoạt động" value={isActive} onValueChange={setIsActive} color={colors.primary} />
        </View>

        <SectionTitle index="03">Ảnh sân</SectionTitle>
        <View style={styles.fieldGroup}>
          <View style={styles.imageHeaderRow}>

            <Text style={styles.imageLimitText}>
              Ảnh giới thiệu công khai ({imageUrls.length}/{MAX_COURT_IMAGES})
            </Text>
          </View>
          <View style={styles.imageGrid}>
            {imageUrls.map((url, idx) => (
              <View key={`${url}-${idx}`} style={styles.imageThumb}>
                <Image source={{ uri: url }} resizeMode="contain" style={styles.imagePreview} />
                <Pressable
                  onPress={() => setImageUrls((prev) => prev.filter((_, i) => i !== idx))}
                  style={styles.removeImageBtn}
                >
                  <Icon source="close" size={16} color="#FFFFFF" />
                </Pressable>
              </View>
            ))}
            {imageUrls.length < MAX_COURT_IMAGES ? (
              <Pressable
                onPress={() => setImageModalOpen(true)}
                style={styles.addImageTile}
                accessibilityRole="button"
              >
                <Icon source="image-plus-outline" size={22} color={colors.onSurfaceVariant} />
                <Text style={styles.addImageText}>Thêm</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.infoBanner}>
          <Icon source="information-outline" size={18} color={colors.primary} />
          <Text style={styles.infoBannerText}>
            Sân mới sẽ áp dụng ngay sau khi lưu và hiển thị công khai theo khung giờ.
          </Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingHorizontal: horizontalInset, paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Pressable
          onPress={handleSave}
          disabled={saving}
          style={({ pressed }) => [
            styles.saveBtn,
            pressed && { opacity: 0.9 },
            saving && { opacity: 0.6 },
          ]}
          accessibilityRole="button"
        >
          <Text style={styles.saveBtnText}>Lưu sân</Text>
          <Icon source="check" size={18} color={colors.onPrimary} />
        </Pressable>
      </View>

      <Portal>
        <Dialog
          visible={imageModalOpen}
          onDismiss={() => setImageModalOpen(false)}
          style={styles.pickerDialog}
        >
          <Dialog.Title style={styles.pickerTitle}>Thêm ảnh sân</Dialog.Title>
          <Dialog.Content style={{ gap: 10 }}>
            <Pressable
              onPress={handlePickImages}
              style={styles.pickerRow}
              accessibilityRole="button"
            >
              <View style={[styles.pickerIconBox, { backgroundColor: colors.primaryContainer }]}>
                <Icon source="image-multiple-outline" size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.pickerRowTitle}>Chọn ảnh từ thư viện</Text>
                <Text style={styles.pickerRowSub}>Chọn tối đa {MAX_COURT_IMAGES} ảnh từ thiết bị</Text>
              </View>
            </Pressable>

            <Pressable
              onPress={handleTakePhoto}
              style={styles.pickerRow}
              accessibilityRole="button"
            >
              <View style={[styles.pickerIconBox, { backgroundColor: colors.primaryContainer }]}>
                <Icon source="camera-outline" size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.pickerRowTitle}>Chụp ảnh bằng camera</Text>
                <Text style={styles.pickerRowSub}>Chụp trực tiếp ảnh sân cầu lông</Text>
              </View>
            </Pressable>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setImageModalOpen(false)}>Đóng</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <Snackbar visible={Boolean(errorMessage)} onDismiss={() => setErrorMessage('')} duration={2500}>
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
    gap: 10,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  backButton: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: 24,
    backgroundColor: colors.surfaceVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { ...detailHeading, flex: 1, color: colors.onSurface },
  venueBadge: {
    backgroundColor: colors.surfaceVariant,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: 130,
  },
  venueBadgeText: { fontSize: 12, fontFamily: fontFamily.semibold, color: colors.onSurfaceVariant },
  content: { paddingHorizontal: 20, paddingBottom: 24, gap: 16 },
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
  textInput: { fontSize: 16, fontFamily: fontFamily.medium, color: colors.onSurface, padding: 0 },
  unitSuffix: { fontSize: 14, color: colors.onSurfaceVariant, fontFamily: fontFamily.medium },
  categoryRow: { flexWrap: 'wrap', flexDirection: 'row', gap: 8 },
  categoryChip: {
    minHeight: touchTarget,
    flexGrow: 1,
    flexBasis: 112,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.surfaceVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryChipActive: { backgroundColor: colors.primary },
  categoryText: { fontSize: 13, fontFamily: fontFamily.semibold, color: colors.onSurfaceVariant },
  categoryTextActive: { color: colors.onPrimary },
  toggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    borderRadius: radius.control,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.surface,
  },
  toggleTitle: { fontSize: 14, fontFamily: fontFamily.semibold, color: colors.onSurface },
  toggleSubtitle: { fontSize: 13, color: colors.onSurfaceVariant },
  imageHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  imageLimitText: { fontSize: 12, color: colors.onSurfaceVariant },
  imageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  addImageTile: {
    width: 72,
    height: 72,
    borderRadius: radius.control,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: colors.surfaceVariant,
  },
  addImageText: { fontSize: 12, color: colors.onSurfaceVariant, fontFamily: fontFamily.medium },
  imageThumb: {
    width: 72,
    height: 72,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceVariant,
    overflow: 'hidden',
    position: 'relative',
  },
  imagePreview: { width: '100%', height: '100%' },
  removeImageBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(17, 24, 39, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: colors.primaryContainer,
    borderRadius: radius.control,
    padding: 12,
  },
  infoBannerText: { flex: 1, fontSize: 13, lineHeight: 17, color: colors.primary },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.surfaceVariant,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: colors.surface,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: radius.control,
    paddingVertical: 15,
  },
  saveBtnText: { color: colors.onPrimary, fontFamily: fontFamily.semibold, fontSize: 16 },
  pickerDialog: { borderRadius: 20, backgroundColor: colors.surface },
  pickerTitle: { fontSize: 20, fontFamily: fontFamily.semibold, color: colors.onSurface },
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
