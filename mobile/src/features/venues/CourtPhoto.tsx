import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from 'react-native-paper';

import { PhotoViewer } from '@/components/PhotoViewer';
import { useOptionalTranslation } from '@/features/account/PreferencesProvider';
import { courtImage } from '@/lib/media';
import { fontFamily, useDesignColors } from '@/theme/theme';

export function CourtPhoto({ url, name, size = 74, wide = false, expandable = false }: {
  url?: string | null; name: string; size?: number; wide?: boolean; expandable?: boolean;
}) {
  const { t } = useOptionalTranslation();
  const colors = useDesignColors();
  const [failed, setFailed] = useState<string>();
  const [expanded, setExpanded] = useState(false);
  const source = courtImage(url);
  const frame = [styles.tile, wide ? styles.wide : { width: size, height: size }];
  if (!source || source.uri === failed) {
    return (
      <View style={[frame, { backgroundColor: colors.surface }]}>
        <Icon source="image-outline" color={colors.muted} size={28} />
        {(wide || size >= 120) && <Text style={[styles.caption, { color: colors.muted }]}>
          {t(url ? 'venues.photoUnavailable' : 'venues.noPhoto')}
        </Text>}
      </View>
    );
  }

  const image = <Image key={source.uri} accessibilityLabel={t('venues.photo') + ' ' + name} source={source}
    resizeMethod="resize" resizeMode="contain" style={styles.image} onError={() => setFailed(source.uri)} />;
  if (!expandable) return <View style={frame}>{image}</View>;
  return (
    <Pressable style={frame} accessibilityRole="button" accessibilityLabel={t('venues.viewPhoto') + ' ' + name}
      onPress={() => setExpanded(true)}>
      {image}
      {expanded && <PhotoViewer source={source} onClose={() => setExpanded(false)} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: 14, overflow: 'hidden', backgroundColor: '#10251F',
    alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  wide: { width: '100%', aspectRatio: 1.8 },
  image: { width: '100%', height: '100%' },
  caption: { fontFamily: fontFamily.medium, fontSize: 13, textAlign: 'center' },
});
