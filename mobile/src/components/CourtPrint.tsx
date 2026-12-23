import { useEffect } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { useEntrance } from '@/components/Motion';
import { fontFamily, useDesignColors } from '@/theme/theme';

export function Wordmark({ width }: { width: number }) {
  const { ink, accent } = useDesignColors();
  const { progress, enter } = useEntrance(660, 0);
  useEffect(enter, [enter]);
  const size = width / 3.14;
  return (
    <View accessible accessibilityLabel="SHUTTLE" style={[styles.mask, { width, flexDirection: 'row', justifyContent: 'space-between' }]}>
      {Array.from('SHUTTLE', (letter, i) => (
        <Animated.Text key={i} allowFontScaling={false} style={{
          fontFamily: fontFamily.brand, fontSize: size, lineHeight: Math.ceil(size * 1.22),
          includeFontPadding: false, color: i === 3 ? accent : ink,
          transform: [{ translateY: progress.interpolate({
            inputRange: [i * 0.057, 0.65 + i * 0.057], outputRange: [size * 1.25, 0], extrapolate: 'clamp',
          }) }],
        }}>{letter}</Animated.Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  mask: { overflow: 'hidden' },
});
