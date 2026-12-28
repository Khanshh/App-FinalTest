import { Canvas } from '@shopify/react-native-skia';
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, type ComponentRef, type RefObject, useState, type PropsWithChildren } from 'react';
import { StyleSheet, Text, View, useWindowDimensions, type LayoutRectangle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { fontFamily, radius, useDesignColors } from '@/theme/theme';
import { CourtPhoto } from '@/features/venues/CourtPhoto';
import { Shuttle, unit, useQuiet } from './Flight';

type Photo = { id: string; name: string; url?: string | null };
type Node = ComponentRef<typeof View>;
type Frame = LayoutRectangle;
type PhotoFrames = { from: Frame; to: Frame };
type Effect = { kind: 'review' | 'cancel'; from?: Frame } |
  ({ kind: 'photo'; photo: Photo } & PhotoFrames);
type Controller = {
  nodes: Map<string, Node>;
  start: (photo: Photo) => void;
  arrive: (id: string, node: Node, animate: (frames: PhotoFrames | null) => void) => void;
  back: (id: string, node: Node) => void;
  finish: (kind: 'review' | 'cancel', node?: Node | null) => void;
};

const Context = createContext<Controller | null>(null);
export const useTransitions = () => useContext(Context);

function measure(node: Node, action: (frame?: Frame) => void) {
  node.measure((_x, _y, width, height, x, y) => {
    action(width > 0 && height > 0 && y + height > 0 ? { x, y, width, height } : undefined);
  });
}

function createController(show: (effect: Effect) => void): Controller {
  const nodes = new Map<string, Node>();
  let active: { photo: Photo; source: Node; frame?: Frame; shown: boolean } | undefined;
  return {
    nodes,
    start(photo) {
      const source = nodes.get(photo.id);
      if (!source) return;
      const entry = { photo, source, shown: false };
      active = entry;
      measure(source, frame => { if (active === entry) active.frame = frame; });
    },
    arrive(id, node, animate) {
      const entry = active;
      if (!entry || entry.photo.id !== id || entry.shown) return animate(null);
      measure(node, to => {
        if (entry !== active || !entry.frame || !to || entry.shown) return animate(null);
        entry.shown = true;
        animate({ from: entry.frame, to });
      });
    },
    back(id, node) {
      if (!active || active.photo.id !== id) return;
      const { photo, source, frame, shown } = active;
      active = undefined;
      if (shown && frame && nodes.get(id) === source) measure(node, from => {
        if (from) show({ kind: 'photo', from, to: frame, photo });
      });
    },
    finish(kind, node) {
      if (node) node.measureInWindow((x, y, width, height) => {
        const visible = width > 0 && height > 0 && y + height > 0;
        show({ kind, from: visible ? { x, y, width, height } : undefined });
      });
      else show({ kind });
    },
  };
}

export function TransitionLayer({ children }: PropsWithChildren) {
  const quiet = useQuiet();
  const [effect, show] = useState<Effect>();
  const controller = useMemo(() => createController(show), []);
  useEffect(() => {
    if (!effect) return;
    const timer = setTimeout(() => show(undefined), effect.kind === 'cancel' ? 1050 : 470);
    return () => clearTimeout(timer);
  }, [effect]);
  return <Context.Provider value={quiet ? null : controller}>
    {children}
    {!!effect && !quiet && <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {effect.kind === 'photo' ? <CourtReveal {...effect} /> : <Finish {...effect} />}
    </View>}
  </Context.Provider>;
}

export function PhotoAnchor({ id, children }: PropsWithChildren<{ id: string }>) {
  const controller = useTransitions();
  return <View collapsable={false} ref={node => {
    if (node) controller?.nodes.set(id, node);
    else controller?.nodes.delete(id);
  }}>{children}</View>;
}

function usePhotoMotion(frames: PhotoFrames | null | undefined, returning = false) {
  const progress = useSharedValue(0);
  const from = frames?.from;
  const to = frames?.to;
  useLayoutEffect(() => {
    if (!from || !to) return;
    progress.value = 0;
    progress.value = withTiming(1, { duration: 385, easing: Easing.out(Easing.cubic) });
  }, [from, to, progress]);
  return useAnimatedStyle(() => {
    if (!from || !to) return { opacity: frames === undefined ? 0 : 1 };
    const remaining = 1 - progress.value;
    const dx = from.x - to.x + (from.width - to.width) / 2;
    const dy = from.y - to.y + (from.height - to.height) / 2;
    return {
      opacity: returning ? unit(remaining * 15) : 1,
      transform: [
        { translateX: dx * remaining }, { translateY: dy * remaining },
        { scaleX: 1 + (from.width / to.width - 1) * remaining },
        { scaleY: 1 + (from.height / to.height - 1) * remaining },
      ],
    };
  });
}

// Move the banner itself on arrival so a second copy cannot show through underneath.
export function PhotoDestination({ id, ref, children }: PropsWithChildren<{ id: string; ref: RefObject<Node | null> }>) {
  const controller = useTransitions();
  // Wait for measurement before painting the first frame. Direct links have no source.
  const [frames, setFrames] = useState<PhotoFrames | null>();
  const motion = usePhotoMotion(frames);
  useLayoutEffect(() => {
    if (controller && ref.current) controller.arrive(id, ref.current, setFrames);
    else setFrames(null);
  }, [controller, id, ref]);
  return <Animated.View ref={ref} collapsable={false}
    style={[{ zIndex: 1, borderRadius: radius.photo, overflow: 'hidden' }, motion]}>
    {children}
  </Animated.View>;
}

// The detail route unmounts on back, so only the return trip needs an overlay.
function CourtReveal({ from, to, photo }: PhotoFrames & { photo: Photo }) {
  const motion = usePhotoMotion({ from, to }, true);
  return <Animated.View style={[{ position: 'absolute', left: to.x, top: to.y, width: to.width, height: to.height,
    borderRadius: radius.photo, overflow: 'hidden' }, motion]}>
    <CourtPhoto wide name={photo.name} url={photo.url} />
  </Animated.View>;
}

function Finish({ kind, from }: { kind: 'review' | 'cancel'; from?: Frame }) {
  const { width, height } = useWindowDimensions();
  const c = useDesignColors();
  const p = useSharedValue(0);
  useEffect(() => { p.value = withTiming(1, { duration: kind === 'review' ? 430 : 980 }); }, [kind,p]);
  const pose = useDerivedValue(() => {
    const t = p.value;
    return { x: (from ? from.x+from.width/2 : width*.5)+width*.6*t, y: (from ? from.y+from.height/2 : height*.6)-height*.72*t*(2-t),
      angle: -1.26+t*.7, size: 2*(1-t) };
  });
  const stamp = useAnimatedStyle(() => ({
    opacity: unit((1-p.value)*5), transform: [{ rotate: '-8deg' }, { scale: 1+Math.exp(-15*p.value)*Math.cos(p.value*26) }],
  }));
  return kind === 'review' ? <Canvas style={StyleSheet.absoluteFill}><Shuttle pose={pose} color={c.accent} /></Canvas>
    : <Animated.View style={[{ alignSelf: 'center', top: height*.32, padding: 16, backgroundColor: c.raised,
      borderColor: c.danger, borderRadius: 10, borderWidth: 3 }, stamp]}>
      <Text style={{ color: c.danger, fontFamily: fontFamily.semibold, letterSpacing: 2 }}>ĐÃ HỦY</Text>
    </Animated.View>;
}
