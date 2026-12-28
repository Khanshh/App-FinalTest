import { useRef, useState } from 'react';
import { Animated, Modal, StyleSheet, View, type GestureResponderEvent, type ImageURISource } from 'react-native';
import { IconButton } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useOptionalTranslation } from '@/features/account/PreferencesProvider';

type Point = { x: number; y: number };
type Frame = { width: number; height: number };
type Touch = Point & { span: number };

function position({ nativeEvent: { touches } }: GestureResponderEvent): Touch | null {
  const [a, b] = touches;
  if (!a) return null;
  if (!b) return { x: a.pageX, y: a.pageY, span: 0 };
  return {
    x: (a.pageX + b.pageX) / 2, y: (a.pageY + b.pageY) / 2,
    span: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY),
  };
}

// Keep the point under the fingers stationary as the distance between them changes.
export function movePhoto(current: Point & { scale: number }, from: Touch, to: Touch, frame: Frame, image: Frame) {
  const scale = Math.min(6, Math.max(1, current.scale * (from.span && to.span ? to.span / from.span : 1)));
  const fit = Math.min(frame.width / image.width, frame.height / image.height);
  function axis(offset: number, start: number, end: number, size: number, pixels: number) {
    const limit = Math.max(0, (pixels * fit * scale - size) / 2);
    const value = end - size / 2 + (offset - start + size / 2) * scale / current.scale;
    return Math.min(limit, Math.max(-limit, value));
  }
  return {
    scale,
    x: axis(current.x, from.x, to.x, frame.width, image.width),
    y: axis(current.y, from.y, to.y, frame.height, image.height),
  };
}

export function PhotoViewer({ source, onClose }: { source: ImageURISource; onClose: () => void }) {
  const { t } = useOptionalTranslation();
  const frame = useRef<Frame>({ width: 1, height: 1 });
  const image = useRef<Frame>({ width: 1, height: 1 });
  const last = useRef<Touch | null>(null);
  const current = useRef({ x: 0, y: 0, scale: 1 });
  const [offset] = useState(() => new Animated.ValueXY());
  const [scale] = useState(() => new Animated.Value(1));
  const [failed, setFailed] = useState(false);

  function apply(value: typeof current.current) {
    current.current = value;
    offset.setValue({ x: value.x, y: value.y });
    scale.setValue(value.scale);
  }

  function move(event: GestureResponderEvent) {
    const from = last.current;
    const to = position(event);
    last.current = to;
    if (!from || !to || Boolean(from.span) !== Boolean(to.span)) return;
    apply(movePhoto(current.current, from, to, frame.current, image.current));
  }

  return <Modal visible statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <View style={styles.screen} onLayout={({ nativeEvent }) => {
      frame.current = nativeEvent.layout;
      apply({ scale: 1, x: 0, y: 0 });
    }} onStartShouldSetResponder={() => true} onResponderGrant={move} onResponderMove={move}
      onResponderRelease={() => { last.current = null; }} onResponderTerminate={() => { last.current = null; }}>
      {failed ? <IconButton icon="refresh" iconColor="white" accessibilityLabel={t('photo.retry')} onPress={() => setFailed(false)} /> :
        <Animated.Image source={source} resizeMode="contain" resizeMethod="scale" accessibilityLabel={t('photo.fullScreen')}
          onLoad={({ nativeEvent }) => { image.current = nativeEvent.source; }} onError={() => setFailed(true)}
          style={[StyleSheet.absoluteFill, { transform: [...offset.getTranslateTransform(), { scale }] }]} />}
    </View>
    <SafeAreaView pointerEvents="box-none" style={styles.toolbar}>
      <IconButton icon="close" iconColor="white" containerColor="#202020" accessibilityLabel={t('photo.close')} onPress={onClose} />
    </SafeAreaView>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'black', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  toolbar: { ...StyleSheet.absoluteFill, alignItems: 'flex-end' },
});
