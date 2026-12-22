import { useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { ReducedMotion, useEntrance } from '@/components/Motion';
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

// Bind scroll directly to the native animation graph, without rendering each frame.
export function usePrintScroll() {
  const [offset] = useState(() => new Animated.Value(0));
  const reduced = useContext(ReducedMotion);
  const onScroll = useMemo(() => reduced ? undefined : Animated.event(
    [{ nativeEvent: { contentOffset: { y: offset } } }], { useNativeDriver: true },
  ), [offset, reduced]);
  return { offset, onScroll };
}

export function PrintWindow({ height, offset, banner = false, children }: PropsWithChildren<{
  height: number; offset: Animated.Value; banner?: boolean;
}>) {
  const reduced = useContext(ReducedMotion);
  const colors = useDesignColors();
  const { progress, enter } = useEntrance(520, banner ? 0 : 80);
  useEffect(enter, [enter]);
  const translateY = offset.interpolate({
    inputRange: [0, height], outputRange: [0, height * 0.14], extrapolate: 'clamp',
  });
  const scale = offset.interpolate({
    inputRange: [-height, 0, height], outputRange: [1.4, 1, 1.29], extrapolate: 'clamp',
  });
  return (
    <View pointerEvents="none" style={[styles.mask, { height }]}>
      <Animated.View style={[styles.art, !reduced && { transform: [{ translateY }, { scale }] }]}>
        {children}
      </Animated.View>
      {!reduced && <Animated.View style={[StyleSheet.absoluteFill, {
        backgroundColor: colors.background,
        transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -540] }) }],
      }]} />}
    </View>
  );
}

export function CourtPrint({ height, offset, banner = false }: {
  height: number; offset: Animated.Value; banner?: boolean;
}) {
  return (
    <PrintWindow offset={offset} height={height} banner={banner}>
      <Animated.Image accessible={false} source={banner
        ? require('../../assets/flight.jpg') : require('../../assets/smash.jpg')} style={styles.art} />
    </PrintWindow>
  );
}

const styles = StyleSheet.create({
  mask: { overflow: 'hidden' },
  art: { width: '100%', height: '100%' },
});
