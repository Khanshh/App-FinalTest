import { Canvas, Circle, Group, Path } from '@shopify/react-native-skia';
import { useEffect } from 'react';
import { useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated';
import { useDesignColors } from '@/theme/theme';
import { useQuiet } from './Flight';

function Plume({ index, score, quiet, c }: {
  index: number; score: number; quiet: boolean; c: ReturnType<typeof useDesignColors>;
}) {
  const opened = score >= index+1;
  const angle = (index-2)*(opened ? .288 : .105);
  const turn = useSharedValue(angle);
  useEffect(() => {
    turn.set(quiet ? angle : withSpring(angle, { stiffness: 380, damping: 15 }));
  }, [angle,quiet,turn]);
  const tilt = useDerivedValue(() => [{ rotate: turn.value }]);
  return <Group origin={{ x: 60, y: 68 }} transform={tilt}>
    <Path path="M60 66L53 22Q60 4 67 22Z" color={opened ? c.accent : c.line} />
    <Path path="M60 66V21 M60 36L55 30 M60 31L65 25" color={c.raised} style="stroke" strokeWidth={1} />
  </Group>;
}

export function FeatherBloom({ score }: { score: number }) {
  const c = useDesignColors();
  const quiet = useQuiet();
  const roll = useSharedValue(0);
  useEffect(() => {
    roll.set(quiet || score !== 5 ? 0 : withSpring(.19, { damping: 10, stiffness: 300 }));
  }, [score,quiet,roll]);
  const turn = useDerivedValue(() => [{ rotate: roll.value }]);
  return <Canvas pointerEvents="none" style={{ width: 120, height: 88 }}>
    <Group origin={{ x: 60, y: 45 }} transform={turn}>
      {[0,4,1,3,2].map(i => <Plume key={i} score={score} index={i} quiet={quiet} c={c} />)}
      <Circle cx={60} cy={69} r={10} color={c.accent} />
      <Path path="M49 60H71 M46 48Q60 54 74 48" color={c.accent} style="stroke" strokeWidth={3} />
      <Path path="M51 65H69" color={c.onAccent} style="stroke" strokeWidth={2} />
    </Group>
  </Canvas>;
}
