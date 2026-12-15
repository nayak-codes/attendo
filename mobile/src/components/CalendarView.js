import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export default function CalendarView({
  calendarData = {},
  year,
  month,
  onMonthChange,
  selectedDate,
  rangeStart,
  rangeEnd,
  onSelectDate,
  compact = false,
}) {
  const { colors } = useTheme();

  const today = new Date();
  const displayYear = year ?? today.getFullYear();
  const displayMonth = month ?? today.getMonth();

  const { days, startOffset } = useMemo(() => {
    const firstDay = new Date(displayYear, displayMonth, 1);
    const offset = firstDay.getDay();
    const daysInMonth = new Date(displayYear, displayMonth + 1, 0).getDate();
    return { days: daysInMonth, startOffset: offset };
  }, [displayYear, displayMonth]);

  const getDateKey = (d) =>
    `${displayYear}-${String(displayMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  const getStatusColor = (status) => {
    if (status === 'present') return colors.present;
    if (status === 'absent') return colors.absent;
    if (status === 'mixed') return colors.warning;
    return null;
  };

  const getStatusBg = (status) => {
    if (status === 'present') return colors.presentBg;
    if (status === 'absent') return colors.absentBg;
    if (status === 'mixed') return colors.warningBg;
    return 'transparent';
  };

  const isToday = (d) =>
    today.getDate() === d &&
    today.getMonth() === displayMonth &&
    today.getFullYear() === displayYear;

  const isFuture = (d) => {
    const date = new Date(displayYear, displayMonth, d);
    return date > today;
  };

  const { presentCount, absentCount } = useMemo(() => {
    let p = 0;
    let a = 0;
    for (let d = 1; d <= days; d++) {
      const status = calendarData[getDateKey(d)];
      if (status === 'present') p++;
      else if (status === 'absent') a++;
    }
    return { presentCount: p, absentCount: a };
  }, [calendarData, days, displayYear, displayMonth]);

  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(d);

  const hasRange = Boolean(rangeStart || rangeEnd);
  const normStart =
    rangeStart && rangeEnd && rangeEnd < rangeStart ? rangeEnd : rangeStart;
  const normEnd =
    rangeStart && rangeEnd && rangeEnd < rangeStart ? rangeStart : rangeEnd;

  return (
    <View
      style={[
        styles.container,
        compact && styles.containerCompact,
        { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
      ]}
    >
      <View style={[styles.header, compact && styles.headerCompact]}>
        <TouchableOpacity
          style={[styles.navBtn, { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle }]}
          onPress={() => onMonthChange && onMonthChange(-1)}
          activeOpacity={0.75}
        >
          <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={[styles.monthTitle, { color: colors.textPrimary }]}>
            {MONTH_NAMES[displayMonth]} {displayYear}
          </Text>
          <View style={styles.monthStats}>
            <View style={styles.statDot}>
              <View style={[styles.dot, { backgroundColor: colors.present }]} />
              <Text style={[styles.statTxt, { color: colors.textSecondary }]}>
                {presentCount} Present
              </Text>
            </View>
            <View style={styles.statDot}>
              <View style={[styles.dot, { backgroundColor: colors.absent }]} />
              <Text style={[styles.statTxt, { color: colors.textSecondary }]}>
                {absentCount} Absent
              </Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.navBtn, { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle }]}
          onPress={() => onMonthChange && onMonthChange(1)}
          activeOpacity={0.75}
        >
          <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>

      <View style={styles.daysRow}>
        {DAY_LABELS.map((d) => (
          <Text key={d} style={[styles.dayLabel, { color: colors.textMuted }]}>
            {d}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((day, idx) => {
          if (!day) {
            return <View key={`empty-${idx}`} style={styles.cell} />;
          }
          const key = getDateKey(day);
          const status = calendarData[key];
          const future = isFuture(day);
          const todayFlag = isToday(day);
          const isRangeStart = Boolean(normStart && key === normStart);
          const isRangeEnd = Boolean(normEnd && key === normEnd);
          const isEndpoint = isRangeStart || isRangeEnd;
          const isInRange = Boolean(normStart && normEnd && key > normStart && key < normEnd);
          const isSelected = !hasRange && selectedDate === key;
          const statusColor = getStatusColor(status);
          const statusBg = getStatusBg(status);

          return (
            <TouchableOpacity
              key={day}
              activeOpacity={0.7}
              onPress={() => onSelectDate && onSelectDate(key)}
              style={[
                styles.cell,
                compact && styles.cellCompact,
                status && !future ? { backgroundColor: statusBg } : null,
                isInRange ? { backgroundColor: colors.accentBlueGlow } : null,
                todayFlag ? { borderWidth: 1.5, borderColor: colors.accentBlue } : null,
                isSelected
                  ? {
                      borderWidth: 2,
                      borderColor: colors.accentBlue,
                      backgroundColor: colors.accentBlueGlow,
                    }
                  : null,
                isEndpoint
                  ? {
                      borderWidth: 2,
                      borderColor: colors.accentBlue,
                      backgroundColor: colors.accentBlue,
                    }
                  : null,
              ]}
            >
              <Text
                style={[
                  styles.dayNum,
                  { color: colors.textSecondary },
                  statusColor && !future ? { color: statusColor, fontWeight: '800' } : null,
                  future ? { color: colors.textMuted, opacity: 0.55 } : null,
                  todayFlag ? { color: colors.accentBlue, fontWeight: '800' } : null,
                  isInRange ? { color: colors.accentBlue, fontWeight: '700' } : null,
                  isSelected ? { color: colors.accentBlue, fontWeight: '900' } : null,
                  isEndpoint ? { color: '#FFFFFF', fontWeight: '900', opacity: 1 } : null,
                ]}
              >
                {day}
              </Text>
              {status && !future && (
                <View
                  style={[
                    styles.statusDot,
                    {
                      backgroundColor: isEndpoint
                        ? '#FFFFFF'
                        : isSelected
                        ? colors.accentBlue
                        : statusColor,
                    },
                  ]}
                />
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={[styles.legend, compact && styles.legendCompact, { borderTopColor: colors.borderSubtle }]}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: colors.present }]} />
          <Text style={[styles.legendText, { color: colors.textMuted }]}>Present</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: colors.absent }]} />
          <Text style={[styles.legendText, { color: colors.textMuted }]}>Absent</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: colors.warning }]} />
          <Text style={[styles.legendText, { color: colors.textMuted }]}>Mixed</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: colors.borderStrong }]} />
          <Text style={[styles.legendText, { color: colors.textMuted }]}>No Class</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  containerCompact: {
    borderRadius: 16,
    padding: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerCompact: {
    marginBottom: 10,
  },
  headerCenter: {
    alignItems: 'center',
    flex: 1,
  },
  monthTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  monthStats: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  statDot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statTxt: {
    fontSize: 11,
    fontWeight: '600',
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  daysRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  dayLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    paddingVertical: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    marginVertical: 1,
  },
  cellCompact: {
    aspectRatio: undefined,
    height: 38,
    borderRadius: 9,
  },
  dayNum: {
    fontSize: 13,
    fontWeight: '600',
  },
  statusDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 2,
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 14,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    flexWrap: 'wrap',
  },
  legendCompact: {
    marginTop: 8,
    paddingTop: 8,
    gap: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
