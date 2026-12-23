import { Canvas, Path } from '@shopify/react-native-skia';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { Easing, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { useDesignColors } from '@/theme/theme';
import { Shuttle, unit } from './Flight';

export type Delivery = { x: number; y: number; endX: number; endY: number; rapid: boolean };

export function ShuttlePost({ delivery }: { delivery: Delivery }) {
  const c = useDesignColors();
  const t = useSharedValue(0);
  const { x, y, endX, endY, rapid } = delivery;
  const arc = rapid ? 10 : 34;
  useEffect(() => {
    t.set(0);
    t.set(withTiming(1, { duration: rapid ? 130 : 240, easing: Easing.out(Easing.quad) }));
  }, [delivery, rapid, t]);
  const pose = useDerivedValue(() => {
    const u = t.value;
    return { x: x+(endX-x)*u-2*arc*u*(1-u), y: y+(endY-y)*u,
      angle: Math.atan2(endY-y,endX-x-2*arc*(1-2*u)), size: unit((1-u)*6)*.8 };
  });
  const tail = useDerivedValue(() => unit((t.value-.32)/.68));
  return <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Path path={`M${x} ${y} Q${(x+endX)/2-arc} ${(y+endY)/2} ${endX} ${endY}`}
      style="stroke" strokeWidth={2} color={c.accent} start={tail} end={t} />
    <Shuttle pose={pose} color={c.accent} />
  </Canvas>;
}
