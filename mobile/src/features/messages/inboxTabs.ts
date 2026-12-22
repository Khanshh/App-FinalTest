import { StyleSheet } from 'react-native';
import type { useDesignColors } from '@/theme/theme';

export const inboxTabs = (colors: ReturnType<typeof useDesignColors>) => StyleSheet.create({
  segments: { marginTop: 14, marginBottom: 14, flexDirection: 'row', gap: 4, padding: 4, backgroundColor: colors.surface, borderRadius: 14 },
  segment: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', gap: 4, paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderRadius: 10 },
  segmentSelected: { backgroundColor: colors.background },
  filterText: { textAlign: 'center', color: colors.muted, fontSize: 11.5, fontWeight: '500' },
  filterTextSelected: { color: colors.ink, fontWeight: '600' },
});
