import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Icon } from 'react-native-paper';

import { courtImage } from '@/lib/media';
import { lime } from '@/theme/theme';

export function CourtPhoto({ url, name, size = 74, wide = false }: {
  url?: string | null; name: string; size?: number; wide?: boolean;
}) {
  const [failed, setFailed] = useState<string>();
  const source = courtImage(url);
  return (
    <View style={[styles.tile, wide ? styles.wide : { width: size, height: size }]}>
      {source && source.uri !== failed ? (
        <Image key={source.uri} accessibilityLabel={'Ảnh sân ' + name} source={source}
          style={StyleSheet.absoluteFill} onError={() => setFailed(source.uri)} />
      ) : (
        <View accessible accessibilityLabel="Sân chưa có ảnh" style={styles.art}>
          <View style={styles.field}>
            <View style={styles.line} /><View style={styles.net} /><View style={styles.line} />
          </View>
          <Icon source="badminton" size={32} color={lime} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: 15, overflow: 'hidden', backgroundColor: '#125746' },
  wide: { width: '100%', aspectRatio: 2 },
  art: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  field: { position: 'absolute', width: '85%', height: '150%', borderWidth: 2,
    borderColor: '#38806D', transform: [{ rotate: '28deg' }], justifyContent: 'space-evenly' },
  line: { height: 1, backgroundColor: '#38806D' },
  net: { height: 2, backgroundColor: '#38806D' },
});
