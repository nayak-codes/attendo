import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

export default function AttendanceSheetTable({
  title = 'Subject Attendance',
  subtitle,
  onSubtitlePress,
  rows = [],
  totalHeld = 0,
  totalAttended = 0,
  overallPct = 0,
  overallPctFormatted = '0.0',
  showBunkHint = false,
  emptyTitle = 'No classes recorded',
  emptySubtitle = 'Records will appear here once attendance is marked.',
  emptyActionLabel,
  onEmptyAction,
}) {
  const { colors } = useTheme();
  const isOverallSafe = overallPct >= 75;
  const isOverallWarn = !isOverallSafe && overallPct >= 65;
  const totalBadgeColor = isOverallSafe
    ? colors.present
    : isOverallWarn
    ? colors.warning
    : colors.absent;
  const totalBadgeBg = isOverallSafe
    ? colors.presentBg
    : isOverallWarn
    ? colors.warningBg
    : colors.absentBg;
  const totalBadgeBorder = isOverallSafe
    ? colors.presentBorder
    : isOverallWarn
    ? colors.warningBorder
    : colors.absentBorder;

  return (
    <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>
            {title}
          </Text>
          {rows.length > 0 ? (
            <Text style={[styles.countSub, { color: colors.textMuted }]}>
              {rows.length} {rows.length === 1 ? 'subject' : 'subjects'}
            </Text>
          ) : null}
        </View>
        {subtitle ? (
          onSubtitlePress ? (
            <TouchableOpacity
              onPress={onSubtitlePress}
              activeOpacity={0.75}
              style={[
                styles.subtitlePill,
                { backgroundColor: colors.accentBlueGlow, borderColor: colors.accentBlueBorder },
              ]}
            >
              <Ionicons name="calendar-outline" size={12} color={colors.accentBlue} />
              <Text style={[styles.subtitleText, { color: colors.accentBlue }]} numberOfLines={1}>
                {subtitle}
              </Text>
            </TouchableOpacity>
          ) : (
            <View
              style={[
                styles.subtitlePill,
                { backgroundColor: colors.accentBlueGlow, borderColor: colors.accentBlueBorder },
              ]}
            >
              <Text style={[styles.subtitleText, { color: colors.accentBlue }]} numberOfLines={1}>
                {subtitle}
              </Text>
            </View>
          )
        ) : null}
      </View>

      {rows.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Ionicons name="folder-open-outline" size={26} color={colors.textMuted} style={{ marginBottom: 8 }} />
          <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>{emptyTitle}</Text>
          <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>{emptySubtitle}</Text>
          {emptyActionLabel && onEmptyAction ? (
            <TouchableOpacity
              onPress={onEmptyAction}
              style={[styles.emptyActionBtn, { backgroundColor: colors.accentBlueGlow }]}
              activeOpacity={0.8}
            >
              <Text style={[styles.emptyActionText, { color: colors.accentBlue }]}>
                {emptyActionLabel}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : (
        <>
          <View style={[styles.tableHeader, { borderBottomColor: colors.borderSubtle }]}>
            <Text style={[styles.colSubjHeader, { color: colors.textMuted }]}>SUBJECT</Text>
            <Text style={[styles.colNumHeader, { color: colors.textMuted }]}>ATT / HELD</Text>
            <Text style={[styles.colPctHeader, { color: colors.textMuted }]}>RATE</Text>
          </View>

          {rows.map((row, idx) => {
            const pctNum = Math.max(0, Math.min(100, parseFloat(row.pct) || 0));
            const hasHeld = (row.held || 0) > 0;
            const isSafe = pctNum >= 75;
            const isWarn = pctNum >= 65 && pctNum < 75;
            const badgeColor = !hasHeld
              ? colors.textMuted
              : isSafe
              ? colors.present
              : isWarn
              ? colors.warning
              : colors.absent;
            const badgeBg = !hasHeld
              ? colors.bgGlass
              : isSafe
              ? colors.presentBg
              : isWarn
              ? colors.warningBg
              : colors.absentBg;
            const badgeBorder = !hasHeld
              ? colors.borderSubtle
              : isSafe
              ? colors.presentBorder
              : isWarn
              ? colors.warningBorder
              : colors.absentBorder;

            return (
              <View
                key={`${row.slNo}-${row.subject}`}
                style={[
                  styles.tableRow,
                  idx < rows.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: colors.borderSubtle,
                  },
                ]}
              >
                <View style={styles.colSubjCell}>
                  <View style={styles.subjTopLine}>
                    <View style={[styles.subjStatusDot, { backgroundColor: badgeColor }]} />
                    <Text style={[styles.subjName, { color: colors.textPrimary }]} numberOfLines={1}>
                      {row.subject}
                    </Text>
                  </View>

                  <View style={[styles.subjBarTrack, { backgroundColor: colors.bgGlass }]}>
                    <View
                      style={[
                        styles.subjBarFill,
                        { width: `${pctNum}%`, backgroundColor: badgeColor },
                      ]}
                    />
                  </View>

                  {showBunkHint && hasHeld ? (
                    isSafe ? (
                      <Text style={[styles.hintText, { color: colors.textMuted }]}>
                        {row.subjBunkMargin > 0
                          ? `Safe margin • +${row.subjBunkMargin} class${row.subjBunkMargin > 1 ? 'es' : ''}`
                          : 'On 75% target'}
                      </Text>
                    ) : (
                      <Text style={[styles.hintText, { color: badgeColor }]}>
                        Attend next {row.subjClassesNeeded} class{row.subjClassesNeeded > 1 ? 'es' : ''}
                      </Text>
                    )
                  ) : null}
                </View>

                <Text style={[styles.colNumCell, { color: colors.textMuted }]}>
                  <Text style={{ color: colors.textPrimary, fontWeight: '800' }}>{row.attended}</Text>/{row.held}
                </Text>

                <View style={styles.colPctCell}>
                  <View
                    style={[
                      styles.pctBadge,
                      { backgroundColor: badgeBg, borderColor: badgeBorder },
                    ]}
                  >
                    <Text style={[styles.pctText, { color: badgeColor }]}>
                      {hasHeld ? `${Math.round(pctNum)}%` : '—'}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}

          <View
            style={[
              styles.totalRow,
              { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.totalLabel, { color: colors.textPrimary }]}>Total</Text>
            </View>
            <Text style={[styles.colNumCell, { color: colors.textPrimary, fontWeight: '800' }]}>
              {totalAttended}/{totalHeld}
            </Text>
            <View style={styles.colPctCell}>
              <View
                style={[
                  styles.totalBadge,
                  { backgroundColor: totalBadgeBg, borderColor: totalBadgeBorder },
                ]}
              >
                <Text style={[styles.totalPct, { color: totalBadgeColor }]}>
                  {overallPctFormatted}%
                </Text>
              </View>
            </View>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  titleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 7,
    minWidth: 0,
  },
  title: {
    fontSize: 15.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  countSub: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  subtitlePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  subtitleText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 22,
    paddingHorizontal: 12,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  emptySubtitle: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
  },
  emptyActionBtn: {
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  emptyActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tableHeader: {
    flexDirection: 'row',
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  colSubjHeader: { flex: 1, fontSize: 10.5, fontWeight: '700', letterSpacing: 0.4 },
  colNumHeader: { width: 66, fontSize: 10.5, fontWeight: '700', textAlign: 'center', letterSpacing: 0.4 },
  colPctHeader: { width: 60, fontSize: 10.5, fontWeight: '700', textAlign: 'right', letterSpacing: 0.4 },

  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  colSubjCell: { flex: 1, paddingRight: 10, minWidth: 0 },
  subjTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  subjStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  subjName: { fontSize: 13.5, fontWeight: '700', flex: 1 },
  subjBarTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: 6,
  },
  subjBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  hintText: { fontSize: 11, fontWeight: '600', marginTop: 4 },
  colNumCell: { width: 66, fontSize: 13, textAlign: 'center' },
  colPctCell: { width: 60, alignItems: 'flex-end' },
  pctBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    minWidth: 46,
    alignItems: 'center',
  },
  pctText: {
    fontSize: 11.5,
    fontWeight: '700',
  },

  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 8,
  },
  totalLabel: {
    fontSize: 13,
    fontWeight: '800',
  },
  totalBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  totalPct: {
    fontSize: 12,
    fontWeight: '800',
  },
});
