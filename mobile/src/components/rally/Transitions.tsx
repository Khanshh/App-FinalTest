import { Canvas, Path } from '@shopify/react-native-skia';
import { createContext, useContext, useEffect, useMemo, type ComponentRef, useState, type PropsWithChildren } from 'react';
import { StyleSheet, Text, View, useWindowDimensions, type LayoutRectangle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { court, fontFamily, useDesignColors } from '@/theme/theme';
import { CourtPhoto } from '@/features/venues/CourtPhoto';
import { Shuttle, unit, useQuiet } from './Flight';

type Photo = { id: string; name: string; url?: string | null };
type Node = ComponentRef<typeof View>;
type Frame = LayoutRectangle;
type Effect = { kind: 'review' | 'cancel'; from?: Frame } |
  { kind: 'photo'; photo: Photo; from: Frame; to: Frame };
type Controller = {
  nodes: Map<string, Node>;
  start: (photo: Photo) => void;
  arrive: (id: string, node: Node) => void;
  back: (id: string, node: Node) => void;
  finish: (kind: 'review' | 'cancel', node?: Node | null) => void;
};

const Context = createContext<Controller | null>(null);
export const useTransitions = () => useContext(Context);

function measure(node: Node | undefined, action: (frame: Frame) => void) {
  node?.measureInWindow((x,y,width,height) => {
    if (width > 0 && height > 0 && y+height > 0) action({ x,y,width,height });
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
    arrive(id, node) {
      const entry = active;
      if (!entry || entry.photo.id !== id || entry.shown) return;
      measure(node, to => {
        if (entry !== active || !entry.frame || entry.shown) return;
        entry.shown = true;
        show({ kind: 'photo', from: entry.frame, to, photo: entry.photo });
      });
    },
    back(id, node) {
      if (!active || active.photo.id !== id) return;
      const { photo, source, frame, shown } = active;
      active = undefined;
      if (shown && frame && nodes.get(id) === source) measure(node, from => {
        show({ kind: 'photo', from, to: frame, photo });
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

function CourtReveal({ from, to, photo }: { from: Frame; to: Frame; photo: Photo }) {
  const p = useSharedValue(0);
  const width = Math.max(from.width, to.width);
  const height = Math.max(from.height, to.height);
  useEffect(() => {
    p.value = 0;
    p.value = withTiming(1, { duration: 385, easing: Easing.out(Easing.cubic) });
  }, [from, to, p]);
  const style = useAnimatedStyle(() => {
    const t = p.value;
    const w = from.width+(to.width-from.width)*t;
    const h = from.height+(to.height-from.height)*t;
    return {
      opacity: unit((1-t)*15),
      transform: [
        { translateX: from.x+(to.x-from.x)*t+(w-width)/2 },
        { translateY: from.y+(to.y-from.y)*t+(h-height)/2 },
        { scaleX: w/width }, { scaleY: h/height },
      ],
    };
  });
  return <Animated.View style={[{ position: 'absolute', width, height, borderRadius: 16, overflow: 'hidden' }, style]}>
    <CourtPhoto wide name={photo.name} url={photo.url} />
    <Canvas style={StyleSheet.absoluteFill}>
      <Path path={`M8 8 H${width-8} V${height-8} H8 Z M8 ${height*.78}H${width-8} M${width*.5} ${height*.78}V${height-8}`}
        end={p} color={court.mint} style="stroke" strokeWidth={2} />
    </Canvas>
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
