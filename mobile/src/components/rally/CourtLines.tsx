import { Canvas, Circle, Group, Path } from '@shopify/react-native-skia';
import { useEffect } from 'react';
import { StyleSheet, type LayoutRectangle } from 'react-native';
import { cancelAnimation, Easing, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { useDesignColors } from '@/theme/theme';
import { buzz, Shuttle, unit, useQuiet } from './Flight';

function useStroke(key: string, duration: number) {
  const quiet = useQuiet();
  const p = useSharedValue(quiet ? 1 : 0);
  useEffect(() => {
    p.value = quiet ? 1 : 0;
    if (!quiet) p.value = withTiming(1, { duration, easing: Easing.out(Easing.quad) });
    return () => cancelAnimation(p);
  }, [key, quiet, p, duration]);
  return p;
}

// Follow measured tile edges. Wrap at a row break without crossing other times.
export function PerfectLine({ tiles, selection, obstruction }: {
  tiles: Record<string, LayoutRectangle>; selection: string[]; obstruction?: string;
}) {
  const c = useDesignColors();
  const quiet = useQuiet();
  const p = useStroke(selection.join(','), 220);
  const blocked = useStroke(obstruction ?? '', 400);
  const flash = useDerivedValue(() => 1 - Math.abs(2*blocked.value-1));
  if (!selection.length || quiet) return null;
  const frames = selection.map(id => tiles[id]).filter(Boolean);
  const stop = obstruction && tiles[obstruction];
  let outline = '';
  let joins = '';
  frames.forEach(({ x, y, width, height }, i) => {
    const right = x+width-4;
    const bottom = y+height-4;
    outline += `M${x+14} ${y+4} H${right-10} q10 0 10 10 V${bottom-10} q0 10 -10 10 H${x+14} q-10 0 -10 -10 V${y+14} q0 -10 10 -10 Z `;
    const next = frames[i+1];
    if (!next) return;
    if (next.y === y) joins += `M${right+3} ${y+height/2}H${next.x+1} `;
    else joins += `M${right-12} ${bottom+3}v5 H${next.x+16}V${next.y+1} `;
  });
  const first = frames[0];
  return first && <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Path path={outline} end={p} style="stroke" strokeWidth={1.5} color={c.onAccent} />
    {!!joins && <Path path={joins} end={p} strokeCap="round" style="stroke" strokeWidth={3} color={c.accent} />}
    <Circle cx={first.x+11} cy={first.y+11} r={3} color={c.onAccent} />
    {!!stop && <Group opacity={flash}>
      <Path path={`M${stop.x} ${stop.y+10}v${stop.height-20}`} end={flash} color={c.danger} style="stroke" strokeWidth={5} strokeCap="round" />
    </Group>}
  </Canvas>;
}

export function NetCrossing({ failed = false }: { failed?: boolean }) {
  const c = useDesignColors();
  const p = useStroke(String(failed), 420);
  const net = useDerivedValue(() => {
    const u = unit((p.value-.45)*2);
    const flex = Math.sin(u*10)*(1-u)*(failed ? 15 : 6);
    let d = '';
    for (let i = 0; i <= 6; i++) {
      const y = 28+i*5;
      d += `M71 ${y} Q100 ${y+flex} 129 ${y}`;
    }
    for (let i = 0; i <= 10; i++) d += `M${75+i*5} 28v30`;
    return d;
  });
  const pose = useDerivedValue(() => {
    const t = p.value;
    return failed
      ? { x: 26+240*t*(1-t), y: 51-66*t*(1-t), angle: t*3, size: .82 }
      : { x: 22+154*t, y: 51-160*t*(1-t), angle: Math.atan2(320*t-160,154), size: .78 };
  });
  if (useQuiet()) return null;
  return <Canvas pointerEvents="none" style={{ width: 200, height: 64, alignSelf: 'center' }}>
    <Path path={net} color={c.muted} style="stroke" opacity={.55} />
    <Path path="M8 59H192 M71 59V26 M129 59V26" color={c.accent} style="stroke" strokeWidth={2} end={p} />
    {!failed && <Path path="M22 51Q99 -29 176 51" color={c.accent} style="stroke" end={p} />}
    <Shuttle pose={pose} color={failed ? c.danger : c.accent} />
  </Canvas>;
}

export function MatchPoint({ celebrate }: { celebrate: boolean }) {
  const c = useDesignColors();
  const quiet = useQuiet();
  const play = celebrate && !quiet;
  const p = useSharedValue(play ? 0 : 1);
  useEffect(() => {
    if (!play) { p.value = 1; return; }
    p.value = withTiming(1, { duration: 770, easing: Easing.linear });
    const impact = setTimeout(() => buzz('win'), 305);
    return () => { cancelAnimation(p); clearTimeout(impact); };
  }, [play, p]);
  const t = useDerivedValue(() => Math.pow(unit(p.value/.4), 1.7));
  const hit = useDerivedValue(() => unit((p.value-.4)/.6));
  const tick = useDerivedValue(() => unit(hit.value*1.45));
  const pose = useDerivedValue(() => ({
    x: 176-86*t.value, y: 8+73*t.value, angle: 2.44, size: (1-tick.value)*1.15,
  }));
  const sparks = useDerivedValue(() => {
    let d = '';
    const r = 8+43*Math.sqrt(hit.value);
    for (let i=0;i<10;i++) {
      const a = i*Math.PI/5;
      const k = (1-hit.value)*12;
      d += `M${90+Math.cos(a)*r} ${81+Math.sin(a)*r}l${k*Math.cos(a+.18)} ${k*Math.sin(a+.18)}`;
    }
    return d;
  });
  return <Canvas pointerEvents="none" style={{ width: 200, height: 140 }}>
    <Circle cx={100} cy={68} r={49} color={c.accentSoft} />
    <Path path="M176 8L90 81" start={tick} end={t} style="stroke" strokeWidth={2} color={c.accent} />
    <Shuttle pose={pose} color={c.accent} />
    {play && <Path path={sparks} color={c.accent} style="stroke" strokeWidth={2} />}
    <Path path="M9 90H191 M42 103H158 M100 104V120" color={c.accent} opacity={.28} style="stroke" end={hit} />
    <Path path="M71 62L90 81L131 40" style="stroke" strokeWidth={8} strokeCap="round" strokeJoin="round" color={c.accent} end={tick} />
  </Canvas>;
}
