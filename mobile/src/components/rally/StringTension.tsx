import { Canvas, Path } from '@shopify/react-native-skia';
import { useEffect, type PropsWithChildren } from 'react';
import { RefreshControl, StyleSheet, type ScrollViewProps } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useDesignColors } from '@/theme/theme';
import { buzz, Shuttle, unit, useQuiet } from './Flight';

type Props = PropsWithChildren<ScrollViewProps & { width: number; refreshing: boolean; refresh: () => Promise<void> }>;

export function StringTension({ width, refreshing, refresh, children, ...rest }: Props) {
  const c = useDesignColors();
  const quiet = useQuiet();
  const scroll = useSharedValue(0);
  const pull = useSharedValue(0);
  const anchor = useSharedValue(0.5);
  const canPull = useSharedValue(false);
  const armed = useSharedValue(false);
  const spin = useSharedValue(0);
  const run = refresh;
  useEffect(() => {
    if (!quiet && refreshing) spin.set(withRepeat(withTiming(2*Math.PI, { duration: 1050 }), -1));
    else {
      cancelAnimation(spin);
      spin.set(0);
      pull.set(quiet ? 0 : withSpring(0, { stiffness: 380, damping: 20 }));
    }
    return () => cancelAnimation(spin);
  }, [spin, pull, refreshing, quiet]);
  const onScroll = useAnimatedScrollHandler(e => { scroll.set(e.contentOffset.y); });
  const native = Gesture.Native();
  const drag = Gesture.Pan().enabled(!quiet && !refreshing).activeOffsetY(10).failOffsetX([-18,18])
    .onBegin(e => {
      canPull.set(scroll.value <= 0);
      anchor.set(Math.max(.18, Math.min(.82, e.x / width)));
    }).onUpdate(e => {
      if (!canPull.value) return;
      pull.set(Math.min(1.45, Math.max(0, e.translationY/90)));
      if (!armed.value && pull.value >= 1) scheduleOnRN(buzz, 'tap');
      armed.set(pull.value >= 1);
    }).onFinalize((_, ok) => {
      const launch = ok && armed.value;
      armed.set(false);
      pull.set(withSpring(launch ? .58 : 0, { stiffness: 410, damping: 15 }));
      if (launch) scheduleOnRN(run);
    });
  const wires = useDerivedValue(() => {
    let path = '';
    const x = anchor.value * width;
    for (let i = -3; i <= 3; i++) {
      const y = 17 + 4*i;
      const dip = pull.value*(35-i*i);
      path += `M0 ${y} Q${x*.7} ${y+dip} ${x} ${y+dip} Q${x+(width-x)*.3} ${y+dip} ${width} ${y}`;
    }
    for (let i = -6; i <= 6; i++) {
      const px = x+i*14;
      path += `M${px} 0 q${-i*pull.value*2} 12 0 ${30+pull.value*(31-Math.abs(i)*5)}`;
    }
    return path;
  });
  const ball = useDerivedValue(() => ({
    x: width * anchor.value, y: 17+pull.value*35, angle: Math.PI*.48 + spin.value, size: 1.08,
  }));
  const panel = useAnimatedStyle(() => ({ opacity: unit(pull.value*3) }));
  const list = useAnimatedStyle(() => ({ flex: 1, transform: [{ translateY: pull.value*68 }] }));
  if (quiet) return <Animated.ScrollView {...rest} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={run} tintColor={c.accent} />}>{children}</Animated.ScrollView>;
  return <Animated.View style={{ flex: 1, overflow: 'hidden' }}>
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', width, height: 100, alignSelf: 'center' }, panel]}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Path path={wires} style="stroke" color={c.accent} opacity={0.35} strokeWidth={1} />
        <Shuttle pose={ball} color={c.accent} />
      </Canvas>
    </Animated.View>
    <GestureDetector gesture={Gesture.Simultaneous(native, drag)}>
      <Animated.ScrollView {...rest} bounces={false} overScrollMode="never" style={list} onScroll={onScroll}>{children}</Animated.ScrollView>
    </GestureDetector>
  </Animated.View>;
}
