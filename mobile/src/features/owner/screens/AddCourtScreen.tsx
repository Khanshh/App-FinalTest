import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Dialog, Icon, Portal, Snackbar, Switch, Text, useTheme } from 'react-native-paper';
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
    <View style={[styles.root, { backgroundColor: theme.colors.surface }]}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Icon source="arrow-left" size={20} color="#111827" />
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
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Tên sân</Text>
          <View style={styles.inputBox}>
            <TextInput
              value={courtName}
              onChangeText={setCourtName}
              placeholder="Nhập tên sân"
              placeholderTextColor="#9CA3AF"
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

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Giá mỗi giờ</Text>
          <View style={styles.inputBoxRow}>
            <TextInput
              value={hourlyPrice}
              onChangeText={(text) => setHourlyPrice(formatVndInput(text))}
              keyboardType="numeric"
              placeholder="120.000"
              placeholderTextColor="#9CA3AF"
              style={[styles.textInput, { flex: 1 }]}
            />
            <Text style={styles.unitSuffix}>đ / giờ</Text>
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Giờ mở cửa</Text>
          <View style={styles.inputBox}>
            <TextInput
              value={operatingHours}
              onChangeText={setOperatingHours}
              placeholder="06:00 - 22:00"
              placeholderTextColor="#9CA3AF"
              style={styles.textInput}
            />
          </View>
        </View>

        <View style={styles.toggleCard}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.toggleTitle}>Đang hoạt động</Text>
            <Text style={styles.toggleSubtitle}>Cho phép khách đặt sân này ngay</Text>
          </View>
          <Switch value={isActive} onValueChange={setIsActive} color="#176B50" />
        </View>

        <View style={styles.fieldGroup}>
          <View style={styles.imageHeaderRow}>
            <Text style={styles.fieldLabel}>Ảnh sân</Text>
            <Text style={styles.imageLimitText}>
              Tối đa {MAX_COURT_IMAGES} ảnh ({imageUrls.length}/{MAX_COURT_IMAGES})
            </Text>
          </View>
          <View style={styles.imageGrid}>
            {imageUrls.map((url, idx) => (
              <View key={`${url}-${idx}`} style={styles.imageThumb}>
                <Image source={{ uri: url }} style={styles.imagePreview} />
                <Pressable
                  onPress={() => setImageUrls((prev) => prev.filter((_, i) => i !== idx))}
                  style={styles.removeImageBtn}
                >
                  <Icon source="close" size={12} color="#FFFFFF" />
                </Pressable>
              </View>
            ))}
            {imageUrls.length < MAX_COURT_IMAGES ? (
              <Pressable
                onPress={() => setImageModalOpen(true)}
                style={styles.addImageTile}
                accessibilityRole="button"
              >
                <Icon source="image-plus-outline" size={22} color="#6B7280" />
                <Text style={styles.addImageText}>Thêm</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.infoBanner}>
          <Icon source="information-outline" size={18} color="#176B50" />
          <Text style={styles.infoBannerText}>
            Sân mới sẽ áp dụng ngay sau khi lưu và hiển thị công khai theo khung giờ.
          </Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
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
          <Icon source="check" size={18} color="#FFFFFF" />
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
              <View style={[styles.pickerIconBox, { backgroundColor: '#E9F5EF' }]}>
                <Icon source="image-multiple-outline" size={20} color="#176B50" />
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
              <View style={[styles.pickerIconBox, { backgroundColor: '#EEF2FF' }]}>
                <Icon source="camera-outline" size={20} color="#3730A3" />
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { flex: 1, fontWeight: '700', color: '#111827', fontSize: 18 },
  venueBadge: {
    backgroundColor: '#F3F4F6',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: 130,
  },
  venueBadgeText: { fontSize: 11, fontWeight: '600', color: '#4B5563' },
  content: { paddingHorizontal: 20, paddingBottom: 24, gap: 16 },
  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#4B5563' },
  inputBox: {
    backgroundColor: '#F3F4F6',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  inputBoxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  textInput: { fontSize: 15, fontWeight: '500', color: '#111827', padding: 0 },
  unitSuffix: { fontSize: 13, color: '#6B7280', fontWeight: '500' },
  categoryRow: { flexDirection: 'row', gap: 8 },
  categoryChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryChipActive: { backgroundColor: '#111827' },
  categoryText: { fontSize: 12, fontWeight: '600', color: '#4B5563' },
  categoryTextActive: { color: '#FFFFFF' },
  toggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
  },
  toggleTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  toggleSubtitle: { fontSize: 12, color: '#6B7280' },
  imageHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  imageLimitText: { fontSize: 11, color: '#9CA3AF' },
  imageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  addImageTile: {
    width: 72,
    height: 72,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#FAFAFA',
  },
  addImageText: { fontSize: 11, color: '#6B7280', fontWeight: '500' },
  imageThumb: {
    width: 72,
    height: 72,
    borderRadius: 14,
    backgroundColor: '#F3F4F6',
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
    backgroundColor: '#E9F5EF',
    borderRadius: 14,
    padding: 12,
  },
  infoBannerText: { flex: 1, fontSize: 12, lineHeight: 17, color: '#176B50' },
  footer: {
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: '#FFFFFF',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#176B50',
    borderRadius: 14,
    paddingVertical: 15,
  },
  saveBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  pickerDialog: { borderRadius: 20, backgroundColor: '#FFFFFF' },
  pickerTitle: { fontSize: 18, fontWeight: '700', color: '#111827' },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  pickerIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerRowTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  pickerRowSub: { fontSize: 11, color: '#6B7280', marginTop: 1 },
});
