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
  overallPctFormatted = '0.00',
  showBunkHint = false,
  emptyTitle = 'No classes recorded',
  emptySubtitle = 'Records will appear here once attendance is marked.',
  emptyActionLabel,
  onEmptyAction,
}) {
  const { colors } = useTheme();

  return (
    <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          onSubtitlePress ? (
            <TouchableOpacity onPress={onSubtitlePress} activeOpacity={0.75}>
              <Text style={[styles.subtitleText, { color: colors.accentBlue }]} numberOfLines={1}>
                {subtitle}
              </Text>
            </TouchableOpacity>
          ) : (
            <Text style={[styles.subtitleText, { color: colors.accentBlue }]} numberOfLines={1}>
              {subtitle}
            </Text>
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
            <Text style={[styles.colSubjHeader, { color: colors.textMuted }]}>Subject</Text>
            <Text style={[styles.colNumHeader, { color: colors.textMuted }]}>Att / Held</Text>
            <Text style={[styles.colPctHeader, { color: colors.textMuted }]}>Rate</Text>
          </View>

          {rows.map((row) => {
            const pctNum = parseFloat(row.pct);
            const isSafe = pctNum >= 75;
            const isWarn = pctNum >= 60 && pctNum < 75;
            const badgeColor = isSafe ? colors.present : isWarn ? colors.warning : colors.absent;
            const badgeBg = isSafe
              ? colors.presentBg
              : isWarn
              ? colors.warningBg
              : colors.absentBg;

            return (
              <View
                key={`${row.slNo}-${row.subject}`}
                style={[styles.tableRow, { borderBottomColor: colors.borderSubtle }]}
              >
                <View style={styles.colSubjCell}>
                  <Text style={[styles.subjName, { color: colors.textPrimary }]} numberOfLines={1}>
                    {row.subject}
                  </Text>
                  {showBunkHint && row.held > 0 && !isSafe && (
                    <Text style={[styles.hintText, { color: badgeColor }]}>
                      Attend next {row.subjClassesNeeded} class{row.subjClassesNeeded > 1 ? 'es' : ''}
                    </Text>
                  )}
                </View>

                <Text style={[styles.colNumCell, { color: colors.textSecondary }]}>
                  <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>{row.attended}</Text>/{row.held}
                </Text>

                <View style={styles.colPctCell}>
                  <View style={[styles.pctBadge, { backgroundColor: badgeBg }]}>
                    <Text style={[styles.pctText, { color: badgeColor }]}>
                      {Math.round(pctNum)}%
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}

          <View style={[styles.totalRow, { backgroundColor: colors.bgGlass }]}>
            <Text style={[styles.totalLabel, { color: colors.textPrimary }]}>Total</Text>
            <Text style={[styles.colNumCell, { color: colors.textPrimary, fontWeight: '700' }]}>
              {totalAttended}/{totalHeld}
            </Text>
            <View style={styles.colPctCell}>
              <Text
                style={[
                  styles.totalPct,
                  { color: overallPct >= 75 ? colors.present : colors.absent },
                ]}
              >
                {overallPctFormatted}%
              </Text>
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
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  subtitleText: {
    fontSize: 12,
    fontWeight: '600',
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
  colSubjHeader: { flex: 1, fontSize: 11, fontWeight: '600' },
  colNumHeader: { width: 68, fontSize: 11, fontWeight: '600', textAlign: 'center' },
  colPctHeader: { width: 54, fontSize: 11, fontWeight: '600', textAlign: 'right' },

  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  colSubjCell: { flex: 1, paddingRight: 8 },
  subjName: { fontSize: 13, fontWeight: '600' },
  hintText: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  colNumCell: { width: 68, fontSize: 13, textAlign: 'center' },
  colPctCell: { width: 54, alignItems: 'flex-end' },
  pctBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  pctText: {
    fontSize: 11,
    fontWeight: '700',
  },

  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    marginTop: 10,
  },
  totalLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  totalPct: {
    fontSize: 13,
    fontWeight: '800',
  },
});
