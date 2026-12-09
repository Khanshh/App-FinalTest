import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useState, type ComponentProps, type PropsWithChildren } from 'react';
import { AccessibilityInfo, Animated, Easing, type ViewStyle, type StyleProp } from 'react-native';
import { Button } from 'react-native-paper';

export const ReducedMotion = createContext(false);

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

function useEntrance(duration: number, delay: number) {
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

export function MotionPage({ children }: PropsWithChildren) {
  const { progress, enter } = useEntrance(300, 0);
  useFocusEffect(enter);
  return <Animated.View style={{
    flex: 1, opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
    transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
  }}>{children}</Animated.View>;
}

export function SlideUpSheet({ children }: PropsWithChildren) {
  const [height, setHeight] = useState(0);
  const { progress, enter } = useEntrance(460, 0);
  const measured = height > 0;
  useEffect(() => {
    if (measured) return enter();
  }, [enter, measured]);

  return <Animated.View onLayout={event => setHeight(event.nativeEvent.layout.height)} style={{
    opacity: measured ? 1 : 0,
    transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }],
  }}>{children}</Animated.View>;
}

export function Reveal({ children, order = 0, style }: PropsWithChildren<{
  order?: number; style?: StyleProp<ViewStyle>;
}>) {
  const { progress, enter } = useEntrance(340, order * 75);
  useEffect(enter, [enter]);
  return <Animated.View style={[style, {
    opacity: progress,
    transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
  }]}>{children}</Animated.View>;
}

export function usePressScale() {
  const reduced = useContext(ReducedMotion);
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    scale.setValue(1);
    return () => scale.stopAnimation();
  }, [reduced, scale]);
  return {
    style: { transform: [{ scale }] },
    onPressIn() {
      if (!reduced) Animated.timing(scale, {
        toValue: 0.96, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: true,
      }).start();
    },
    onPressOut() {
      if (!reduced) Animated.spring(scale, {
        toValue: 1, stiffness: 320, damping: 23, mass: 0.7, useNativeDriver: true,
      }).start();
    },
  };
}

export function MotionButton({ style, onPressIn, onPressOut, ...props }: ComponentProps<typeof Button>) {
  const press = usePressScale();
  return <Button {...props} style={[style, press.style]}
    onPressIn={event => { press.onPressIn(); onPressIn?.(event); }}
    onPressOut={event => { press.onPressOut(); onPressOut?.(event); }} />;
}
