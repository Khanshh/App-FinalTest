import { useState, type PropsWithChildren } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { IconButton } from 'react-native-paper';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { detailHeading, useDesignColors } from '@/theme/theme';
import { MotionButton, MotionModal } from './Motion';
import { useQuiet } from './rally/Flight';

export function FilterSheet({ children, close, reset, apply }: PropsWithChildren<{
  close: () => void; reset: () => void; apply: () => void;
}>) {
  const c = useDesignColors();
  const { bottom, top } = useSafeAreaInsets();
  const { height, fontScale, width } = useWindowDimensions();
  const [scrollable, setScrollable] = useState(false);
  const offset = useSharedValue(0);
  const quiet = useQuiet();
  const swipe = Gesture.Pan().activeOffsetY(8)
    .onUpdate(e => { if (!quiet) offset.set(Math.max(0,e.translationY)); })
    .onFinalize((e, ok) => {
      if (ok && (e.translationY > 90 || e.velocityY > 700)) scheduleOnRN(close);
      else offset.set(withSpring(0, { overshootClamping: true }));
    });
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));
  const maxHeight = height-top-24;
  return <MotionModal visible transparent animationType="slide" onRequestClose={close}>
    <GestureHandlerRootView style={styles.backdrop}>
      <Pressable accessibilityLabel="Đóng bộ lọc" style={StyleSheet.absoluteFill} onPress={close} />
      <Animated.View accessibilityViewIsModal style={[styles.sheet, style, { maxHeight, paddingBottom: bottom+12, backgroundColor: c.raised }]}>
        <GestureDetector gesture={swipe}>
          <View collapsable={false}>
            <View style={[styles.handle, { backgroundColor: c.line }]} />
            <View style={styles.header}>
              <Text accessibilityRole="header" style={{ ...detailHeading, color: c.ink, flex: 1 }}>Bộ lọc tìm sân</Text>
              <IconButton icon="close" accessibilityLabel="Đóng" style={{ width: 48, height: 48 }} onPress={close} />
            </View>
          </View>
        </GestureDetector>
        <ScrollView onContentSizeChange={(_,h) => setScrollable(h > maxHeight-160)}
          contentContainerStyle={{ gap: 16, paddingVertical: 12 }}>{children}</ScrollView>
        <View style={[styles.actions, scrollable && { borderTopWidth: 1, borderColor: c.line },
          width/fontScale < 310 && { flexDirection: 'column' }]}>
          <MotionButton contentStyle={styles.button} onPress={reset}>Đặt lại</MotionButton>
          <MotionButton mode="contained" style={{ flexGrow: 1, borderRadius: 14 }} contentStyle={styles.button} onPress={apply}>Áp dụng</MotionButton>
        </View>
      </Animated.View>
    </GestureHandlerRootView>
  </MotionModal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#001B1680', justifyContent: 'flex-end' },
  sheet: { alignSelf: 'center', width: '100%', maxWidth: 540, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20 },
  handle: { width: 48, height: 5, borderRadius: 4, alignSelf: 'center', marginTop: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actions: { flexDirection: 'row', paddingTop: 12, gap: 12 },
  button: { minHeight: 52 },
});
