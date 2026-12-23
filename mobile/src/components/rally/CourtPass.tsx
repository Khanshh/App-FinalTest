import { Canvas, Path } from '@shopify/react-native-skia';
import { useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { court, useDesignColors } from '@/theme/theme';
import { useQuiet } from './Flight';

export function CourtPass({ children, expanded = false }: PropsWithChildren<{ expanded?: boolean }>) {
  const c = useDesignColors();
  const quiet = useQuiet();
  const card = useRef<React.ComponentRef<typeof View>>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const sweep = useSharedValue(0);
  const draw = useSharedValue(quiet || !expanded ? 1 : 0);
  useEffect(() => {
    if (expanded && !quiet) draw.set(withTiming(1, { duration: 280 }));
    else draw.set(1);
  }, [expanded,quiet,draw]);
  const tilt = useAnimatedStyle(() => ({ transform: [{ perspective: 800 },
    { rotateY: x.value*4+'deg' }, { rotateX: -y.value*5+'deg' }] }));
  const shine = useAnimatedStyle(() => ({
    opacity: sweep.value, transform: [{ translateX: x.value*size.width*.48 }, { skewX: '-18deg' }],
  }));
  function release() {
    if (!touch.current) return;
    touch.current = null;
    x.set(withSpring(0, { stiffness: 310, damping: 17 }));
    y.set(withSpring(0, { stiffness: 310, damping: 17 }));
    sweep.set(withTiming(0, { duration: 160 }));
  }
  function onMove({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) {
    const start = touch.current;
    if (start && Math.hypot(start.x-pageX, start.y-pageY) > 10) release();
  }
  return <Animated.View ref={card} style={[styles.card, { backgroundColor: c.raised, borderColor: c.line }, !quiet && tilt]}
    onLayout={e => setSize(e.nativeEvent.layout)}
    onTouchStart={e => {
      if (quiet || !size.width) return;
      const { pageX, pageY } = e.nativeEvent;
      const start = { x: pageX, y: pageY };
      touch.current = start;
      card.current?.measureInWindow((left,top,w,h) => {
        if (touch.current !== start || !w || !h) return;
        x.set(withTiming((pageX-left)/w*2-1, { duration: 95 }));
        y.set(withTiming((pageY-top)/h*2-1, { duration: 95 }));
        sweep.set(withTiming(1, { duration: 100 }));
      });
    }} onTouchEnd={release} onTouchCancel={release} onTouchMove={onMove}>
    <View style={{ backgroundColor: court.deep, height: expanded ? 18 : 12 }}>
      {!expanded && <View pointerEvents="none" style={styles.tape}>
        <View style={styles.intersection} />
      </View>}
      {expanded && size.width > 0 && <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        <Path path={`M0 7H${size.width} M24 0V18 M34 0V18 M${size.width-35} 0V18 M${size.width-25} 0V18 M${size.width/2} 7V18`}
          color={court.mint} end={draw} style="stroke" strokeWidth={1.2} />
      </Canvas>}
    </View>
    {children}
    {size.width > 0 && !quiet && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, shine]}>
      <View style={styles.reflection}>
        <View style={styles.glint} />
      </View>
    </Animated.View>}
  </Animated.View>;
}
const styles = StyleSheet.create({
  tape: { marginHorizontal: 24, flex: 1, borderColor: court.mint, borderLeftWidth: 1, borderRightWidth: 1 },
  intersection: { borderColor: court.mint, marginTop: 6, borderTopWidth: 1, marginHorizontal: -24 },
  reflection: { width: '19%', height: '100%', backgroundColor: '#6DE9C01A', alignSelf: 'center' },
  glint: { flex: 1, marginHorizontal: '22%', backgroundColor: '#6DE9C024' },
  card: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
});
