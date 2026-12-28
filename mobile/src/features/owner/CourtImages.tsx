import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Button, HelperText, IconButton, Text } from 'react-native-paper';

import { useSession } from '@/features/auth/SessionProvider';
import { isUploadedImage, uploadSelection } from '@/lib/media';
import { usePrivateImage } from '@/lib/usePrivateImage';
import { useOwner } from './OwnerProvider';
import { pickImagesFromLibrary } from './mediaPicker';
import type { OwnerCourt } from './types';

function CourtPreview({ uri, index }: { uri: string; index: number }) {
  const { session } = useSession();
  const uploaded = usePrivateImage(uri, session?.accessToken);
  return <Image resizeMode="contain" style={styles.image} accessibilityLabel={'Ảnh sân ' + (index + 1)}
    source={isUploadedImage(uri) ? uploaded : { uri }} />;
}

export function CourtImages({ venueId, court }: { venueId: string; court: OwnerCourt }) {
  const { session } = useSession();
  const { saveCourtImages } = useOwner();
  const [draft, setDraft] = useState<string[]>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const images = draft ?? court.imageUrls;
  const [editing, setEditing] = useState(false);

  async function pick() {
    setWorking(true);
    setError('');
    try {
      const { items, denied } = await pickImagesFromLibrary(5 - images.length);
      if (denied) setError('Vui lòng cấp quyền chọn ảnh.');
      if (items.length) setDraft([...images, ...items.map(item => item.uri)].slice(0, 5));
    } catch {
      setError('Không thể mở thư viện ảnh.');
    } finally {
      setWorking(false);
    }
  }

  async function save() {
    if (!session || !draft) return;
    setWorking(true);
    setError('');
    try {
      const urls = await uploadSelection(session.accessToken, draft, 'court');
      setDraft(urls);
      await saveCourtImages(venueId, court.id, urls);
      setDraft(undefined);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu ảnh sân.');
    } finally {
      setWorking(false);
    }
  }

  if (!editing) {
    return <Button icon="image-outline" onPress={() => setEditing(true)}>Ảnh sân ({images.length}/5)</Button>;
  }
  return <View style={styles.wrap}>
    <Text variant="labelLarge">Ảnh công khai · {court.name}</Text>
    <View style={styles.row}>
      {images.map((uri, i) => (
        <View key={uri + i}>
          <CourtPreview uri={uri} index={i} />
          <IconButton icon="close" size={18} hitSlop={6} style={styles.remove} containerColor="white" iconColor="#122019"
            accessibilityLabel={'Gỡ ảnh ' + (i + 1)} disabled={working}
            onPress={() => setDraft(images.filter((_, index) => index !== i))} />
        </View>
      ))}
      {images.length < 5 && <Button compact icon="plus" disabled={working} onPress={pick}>Thêm ảnh</Button>}
    </View>
    {error && <HelperText type="error">{error}</HelperText>}
    <View style={styles.row}>
      <Button compact disabled={working} onPress={() => {
        setDraft(undefined);
        setError('');
        setEditing(false);
      }}>Hủy</Button>
      <Button mode="contained" disabled={working || !draft} loading={working} onPress={save}>Lưu ảnh</Button>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: 12, gap: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  image: { width: 92, height: 92, borderRadius: 12 },
  remove: { position: 'absolute', right: -4, top: -4 },
});
