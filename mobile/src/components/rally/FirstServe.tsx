import { Canvas, Circle, Group, LinearGradient, Oval, Path, Rect, vec } from '@shopify/react-native-skia';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Easing, useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { court, fontFamily } from '@/theme/theme';
import { buzz, Shuttle, unit, useQuiet } from './Flight';

export function FirstServe({ width: w, height: h }: { width: number; height: number }) {
  const quiet = useQuiet();
  const flex = useSharedValue(0);
  const travel = useSharedValue(0);
  const curve = useSharedValue(0);
  const x = w * 0.68;
  const y = h * 0.69;
  const r = Math.min(w * 0.185, h * 0.23);
  const landing = w * 0.56;

  function serve(vx: number, vy: number) {
    'worklet';
    curve.value = Math.max(-w * 0.24, Math.min(w * 0.24, vx * 0.06));
    flex.value = withSpring(0, { stiffness: 430, damping: 12 });
    travel.value = 0;
    travel.value = withTiming(1, { duration: 880 - Math.min(230, Math.abs(vy) / 6), easing: Easing.out(Easing.quad) });
    scheduleOnRN(buzz, 'hit');
  }

  const pan = Gesture.Pan().enabled(!quiet).minDistance(5)
    .onStart(() => { travel.value = 0; })
    .onUpdate(e => { flex.value = unit(e.translationY / 76); })
    .onEnd(e => { serve(e.velocityX, e.velocityY); })
    .onFinalize((_, ok) => { if (!ok) flex.value = withSpring(0); });
  const strings = useDerivedValue(() => {
    const drop = flex.value * r * 0.42;
    let path = '';
    for (let i = -7; i <= 7; i++) {
      const a = i / 8;
      const length = Math.sqrt(1 - a * a);
      const depth = 2 * drop * length * length;
      const px = x + a * r;
      const py = y + a * r * 0.62;
      path += 'M' + px + ' ' + (y - length*r*0.62) + 'Q' + (px - a*depth*0.4) + ' ' + (y+depth) + ' ' + px + ' ' + (y+length*r*0.62);
      path += 'M' + (x-length*r) + ' ' + py + 'Q' + x + ' ' + (py+depth) + ' ' + (x+length*r) + ' ' + py;
    }
    return path;
  });
  const trail = useDerivedValue(() =>
    'M' + x + ' ' + y + ' Q' + (w*0.14+curve.value) + ' ' + (h*0.06) + ' ' + landing + ' ' + h*0.355);
  const pose = useDerivedValue(() => {
    const t = travel.value;
    const u = 1-t;
    const cx = w*0.14+curve.value;
    return {
      x: u*u*x+2*u*t*cx+t*t*landing,
      y: u*u*(y+flex.value*r*0.42)+2*u*t*h*0.06+t*t*h*0.355,
      angle: t === 0 ? 2.1 : Math.atan2(u*(h*0.06-y)+t*h*0.295, u*(cx-x)+t*(landing-cx)),
      size: (1.9-t*1.08) * r/62,
    };
  });
  const start = useDerivedValue(() => unit(travel.value - 0.3 + unit((travel.value-0.92)*12)*0.3));
  return <View style={{ width: w, height: h, borderRadius: 24, overflow: 'hidden', backgroundColor: court.deep }}>
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Rect x={0} y={0} width={w} height={h}>
        <LinearGradient start={vec(0,0)} end={vec(w,h)} colors={['#052E28', '#006251', '#00835E']} />
      </Rect>
      <Group color={court.line} opacity={0.45} style="stroke" strokeWidth={1.5}>
        <Path path={`M0 ${h*.45}H${w} M0 ${h*.51}H${w} M${w*.15} ${h*.45}L${-w*.16} ${h} M${w*.23} ${h*.45}L${w*.04} ${h} M${w*.85} ${h*.45}L${w*1.16} ${h} M${w*.77} ${h*.45}L${w*.96} ${h} M0 ${h*.84}H${w} M${w*.5} ${h*.51}V${h*.84}`} />
      </Group>
      <Group origin={vec(x,y)} transform={[{ rotate: -0.29 }]}>
        <Path path={`M${x-r*.65} ${y+r*.48} L${x-r*2.7} ${h+50}`} color={court.deep} style="stroke" strokeWidth={10} />
        <Path path={`M${x-r*.65} ${y+r*.48} L${x-r*2.7} ${h+50}`} color={court.mint} style="stroke" strokeWidth={4} />
        <Oval x={x-r} y={y-r*.62} width={2*r} height={1.24*r} color={court.deep} />
        <Path path={strings} style="stroke" strokeWidth={1} color={court.mint} opacity={0.7} />
        <Oval x={x-r} y={y-r*.62} width={2*r} height={1.24*r} color={court.white} style="stroke" strokeWidth={5} />
      </Group>
      <Circle cx={landing} cy={h*.355} r={r*.18} color={court.mint} style="stroke" strokeWidth={1.5} />
      <Path path={trail} start={start} end={travel} color={court.mint} style="stroke" strokeWidth={2} />
      <Shuttle pose={pose} color={court.white} />
    </Canvas>
    <Text accessible accessibilityLabel="SHUTTLE" allowFontScaling={false} pointerEvents="none"
      style={{ alignSelf: 'center', fontFamily: fontFamily.brand, fontSize: Math.min(w*.26,h*.25), color: court.white, includeFontPadding: false }}>
      SHU<Text style={{ color: court.mint }}>T</Text>TLE
    </Text>
    {!quiet && <GestureDetector gesture={pan}>
      <Pressable accessibilityRole="button" accessibilityLabel="Giao cầu" onPress={() => serve(0, 750)}
        style={{ position: 'absolute', bottom: 0, right: 0, width: '64%', height: '64%' }} />
    </GestureDetector>}
    {!quiet && <Text pointerEvents="none" style={{ position: 'absolute', left: 16, bottom: 14, color: court.white,
      fontFamily: fontFamily.medium, fontSize: 12 }}>Kéo để giao cầu</Text>}
  </View>;
}
