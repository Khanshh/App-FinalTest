import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentProps, type PropsWithChildren } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Platform, Pressable, type PressableProps, type ViewStyle, type StyleProp } from 'react-native';
import { Button } from 'react-native-paper';

export const ReducedMotion = createContext(false);
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function useSystemReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let awaitingInitial = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      awaitingInitial = false;
      setReduced(value);
    });
    AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (awaitingInitial) setReduced(value);
    }).catch(() => {});
    return () => { awaitingInitial = false; subscription.remove(); };
  }, []);
  return reduced;
}

export function useEntrance(duration: number, delay: number) {
  const reduced = useContext(ReducedMotion);
  const [progress] = useState(() => new Animated.Value(reduced ? 1 : 0));
  const enter = useCallback(() => {
    progress.setValue(reduced ? 1 : 0);
    if (reduced) return;
    const animation = Animated.timing(progress, {
      toValue: 1, duration, delay, easing: Easing.out(Easing.cubic),
      useNativeDriver: true, isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [delay, duration, progress, reduced]);
  return { progress, enter };
}

export function MotionModal(props: ComponentProps<typeof Modal>) {
  const reduced = useContext(ReducedMotion);
  return <Modal {...props} animationType={reduced ? 'none' : props.animationType} />;
}

export function MotionPage({ children }: PropsWithChildren) {
  const { progress, enter } = useEntrance(250, 0);
  useFocusEffect(enter);
  return <Animated.View style={{
    flex: 1, opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }),
  }}>{children}</Animated.View>;
}

export function Reveal({ children, order = 0, style }: PropsWithChildren<{
  order?: number; style?: StyleProp<ViewStyle>;
}>) {
  const { progress, enter } = useEntrance(300, Math.min(order, 4) * 54);
  useEffect(enter, [enter]);
  return <Animated.View style={[style, {
    opacity: progress,
    transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [13, 0] }) }],
  }]}>{children}</Animated.View>;
}

export function usePressScale({ selected, useNativeDriver = true }: {
  selected?: boolean; useNativeDriver?: boolean;
}) {
  const reduced = useContext(ReducedMotion);
  const [scale] = useState(() => new Animated.Value(1));
  const previous = useRef(selected);
  useEffect(() => {
    const picked = selected && previous.current === false;
    previous.current = selected;
    if (!picked || reduced) return;
    scale.setValue(0.94);
    Animated.timing(scale, {
      toValue: 1, duration: 205, easing: Easing.out(Easing.cubic),
      useNativeDriver, isInteraction: false,
    }).start();
  }, [reduced, scale, selected, useNativeDriver]);
  useEffect(() => {
    scale.setValue(1);
    return () => scale.stopAnimation();
  }, [reduced, scale]);
  return {
    style: { transform: [{ scale }] },
    onPressIn() {
      if (!reduced) Animated.timing(scale, {
        toValue: 0.977, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver,
      }).start();
    },
    onPressOut() {
      if (!reduced) Animated.timing(scale, {
        toValue: 1, duration: 160, easing: Easing.out(Easing.cubic), useNativeDriver,
      }).start();
    },
  };
}

export function MotionButton({ style, onPressIn, onPressOut, ...props }: ComponentProps<typeof Button>) {
  // Paper animates shadowOffset on the same iOS surface as our press transform.
  const press = usePressScale({ useNativeDriver: Platform.OS !== 'ios' });
  return <Button {...props} style={[style, press.style]}
    onPressIn={event => { press.onPressIn(); onPressIn?.(event); }}
    onPressOut={event => { press.onPressOut(); onPressOut?.(event); }} />;
}

export function MotionPressable({ style, onPressIn, onPressOut, ...props }: Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
}) {
  const press = usePressScale({ selected: props.accessibilityState?.selected });
  return <AnimatedPressable {...props} style={[style, press.style]}
    onPressIn={event => { press.onPressIn(); onPressIn?.(event); }}
    onPressOut={event => { press.onPressOut(); onPressOut?.(event); }} />;
}
