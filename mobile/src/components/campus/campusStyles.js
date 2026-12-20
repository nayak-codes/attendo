import { StyleSheet } from 'react-native';

export const formatShortDate = (msOrStr) => {
  if (!msOrStr) return 'Recent';
  if (typeof msOrStr === 'number' && msOrStr > 0) {
    const diffSec = Math.max(0, Math.floor((Date.now() - msOrStr) / 1000));
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return new Date(msOrStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }
  const s = String(msOrStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [yy, mm, dd] = s.split('-').map(Number);
    return new Date(yy, mm - 1, dd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }
  return s;
};

export const campusStyles = StyleSheet.create({
  stack: { gap: 12 },
  card: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    gap: 10,
  },
  subHeading: { fontSize: 14, fontWeight: '800' },
  sectionMeta: { fontSize: 12, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    gap: 10,
  },
  colHeader: { fontSize: 11, fontWeight: '700', letterSpacing: 0.3 },
  rowTitle: { fontSize: 13.5, fontWeight: '700' },
  rowSub: { fontSize: 12, marginTop: 2, lineHeight: 17 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: { fontSize: 11, fontWeight: '700' },
  actionChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionChipText: { fontSize: 12, fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  choiceChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterBar: {
    flexDirection: 'row',
    borderRadius: 11,
    padding: 3,
    borderWidth: 1,
    gap: 4,
  },
  filterItem: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  primaryBtn: {
    borderRadius: 11,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  emptyBox: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  emptyTitle: { fontSize: 14, fontWeight: '700', marginTop: 8 },
  emptySub: { fontSize: 12, textAlign: 'center', marginTop: 4, lineHeight: 17 },
  summaryBanner: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
});
