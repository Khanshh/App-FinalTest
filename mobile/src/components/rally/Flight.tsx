import { Circle, Group, Path } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { useContext } from 'react';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { ReducedMotion } from '../Motion';

export function buzz(type: 'tap' | 'warn' | 'hit' | 'win' = 'tap') {
  const result = type === 'tap' ? Haptics.selectionAsync()
    : type === 'hit' ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
      : Haptics.notificationAsync(type === 'win' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning);
  void result.catch(() => {});
}

export function useQuiet() {
  return useContext(ReducedMotion);
}

export function unit(value: number) {
  'worklet';
  return Math.min(1, Math.max(0, value));
}

export type Pose = { x: number; y: number; angle: number; size: number };

export function Shuttle({ pose, color }: { pose: SharedValue<Pose>; color: string }) {
  const transform = useDerivedValue(() => {
    const p = pose.value;
    return [{ translateX: p.x }, { translateY: p.y }, { rotate: p.angle }, { scale: p.size }];
  });
  return <Group transform={transform} color={color}>
    <Circle cx={0} cy={0} r={3.5} />
    <Path path="M-4 -3 L-17 -8 Q-20 -7 -18 -4 L-5 -1 Z M-5 -1 L-18 -3 Q-21 0 -18 3 L-5 1 Z M-5 1 L-18 4 Q-20 7 -17 8 L-4 3 Z" />
    <Path path="M-9 -5 Q-11 0 -9 5" style="stroke" strokeWidth={1.5} />
  </Group>;
}
