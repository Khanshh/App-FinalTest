import type { PropsWithChildren } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { court, fontFamily, useDesignColors } from '@/theme/theme';

export function SectionTitle({ children, index }: PropsWithChildren<{ index?: string }>) {
  const c = useDesignColors();
  return <View style={styles.section}>
    {index
      ? <Text style={[styles.index, { color: c.accent, backgroundColor: c.accentSoft }]}>{index}</Text>
      : <View style={[styles.stripe, { backgroundColor: c.accent }]} />}
    <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>{children}</Text>
  </View>;
}

export function Perforation() {
  const c = useDesignColors();
  return <View pointerEvents="none" style={[styles.seam, { borderColor: c.line }]} />;
}

export function CourtMark() {
  return <View pointerEvents="none" style={styles.mark}>
    <View style={styles.lane} />
    <View style={styles.net} />
    <View style={styles.lane} />
  </View>;
}

const styles = StyleSheet.create({
  section: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  title: { fontSize: 18, lineHeight: 26, letterSpacing: -.3, fontFamily: fontFamily.semibold, flexShrink: 1 },
  stripe: { height: 18, width: 4, borderRadius: 2, transform: [{ skewX: '-14deg' }] },
  index: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, fontSize: 13, fontFamily: fontFamily.semibold,
    fontVariant: ['tabular-nums'], overflow: 'hidden' },
  seam: { borderStyle: 'dashed', borderWidth: 1, marginVertical: 6 },
  mark: { position: 'absolute', top: -36, right: -4, width: 110, height: 240, opacity: .17,
    borderWidth: 2, borderColor: court.line, transform: [{ rotate: '26deg' }], justifyContent: 'space-evenly' },
  lane: { height: '23%', borderWidth: 1.5, borderColor: court.line, marginHorizontal: 9 },
  net: { height: 3, backgroundColor: court.line },
});
