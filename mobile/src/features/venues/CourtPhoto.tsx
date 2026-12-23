import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { courtImage } from '@/lib/media';
import { fontFamily } from '@/theme/theme';

const ink = ['#005C49', '#104F53', '#173D36', '#205340', '#225F53'];

function CourtMonogram({ name, size }: { name: string; size: number }) {
  const words = name.trim().replace(/^(?:clb|sân)?\s*(?:cầu lông|badminton)\s*/i, '').match(/[\p{L}\p{N}]+/gu) ?? [];
  const initials = words.slice(-2).map(word => Array.from(word)[0]).join('').toUpperCase();
  const tone = Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0) % ink.length;
  return (
    <View accessible accessibilityLabel="Sân chưa có ảnh" style={[styles.art, { backgroundColor: ink[tone] }]}>
      <View style={styles.field}>
        <View style={styles.line} /><View style={styles.net} /><View style={styles.line} />
      </View>
      <View style={styles.sun} />
      <Text allowFontScaling={false} style={[styles.initials, { fontSize: size * 0.4 }]}>{initials || 'S'}</Text>
    </View>
  );
}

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
        <CourtMonogram name={name} size={wide ? 138 : size} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: 14, overflow: 'hidden', backgroundColor: '#125746' },
  wide: { width: '100%', aspectRatio: 1.8 },
  art: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  sun: { position: 'absolute', right: '10%', top: '10%', width: '13%', aspectRatio: 1, borderRadius: 99, backgroundColor: '#6DE9C0' },
  initials: { fontFamily: fontFamily.brand, color: '#F5FFFA', includeFontPadding: false },
  field: { position: 'absolute', width: '85%', height: '150%', borderWidth: 2,
    borderColor: '#B8F6DC68', transform: [{ rotate: '28deg' }], justifyContent: 'space-evenly' },
  line: { height: 1, backgroundColor: '#B8F6DC68' },
  net: { height: 2, backgroundColor: '#B8F6DC68' },
});
