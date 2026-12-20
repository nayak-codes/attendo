import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Animated,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import HeaderBar from '../components/HeaderBar';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { subscribeStudents } from '../firebase/adminService';
import { subscribeCollegeSessions } from '../firebase/attendanceService';
import {
  FACULTY_CUTOFF_LABEL,
  buildLast3DaysAttendance,
  canEditAttendanceSession,
  canMarkAttendanceSlot,
  formatRemainingEditTime,
  getLocalDateString,
  studentMatchesSessionRoster,
} from '../utils/attendancePolicy';

const normalizeSecCode = (v) =>
  String(v || 'A')
    .replace(/.*-/, '')
    .toUpperCase()
    .trim();

const WEEKDAY_SHORT = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

const formatHistoryHeaderParts = (dateStr) => {
  const parts = String(dateStr || '').split('-');
  if (parts.length !== 3) return { dayNum: dateStr || '', weekday: '' };
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return { dayNum: String(parts[2] || dateStr || ''), weekday: '' };
  }
  const dt = new Date(year, month - 1, day);
  return {
    dayNum: String(day),
    weekday: WEEKDAY_SHORT[dt.getDay()] || '',
  };
};

function RosterControlsBar({
  searchQuery,
  onChangeSearch,
  onMarkAllPresent,
  onMarkAllAbsent,
  colors,
  inputRef,
  onFocus,
  onBlur,
  onLayout,
}) {
  return (
    <View style={styles.controlsRow} onLayout={onLayout}>
      <View
        style={[
          styles.searchWrap,
          { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
        ]}
      >
        <Ionicons name="search-outline" size={15} color={colors.textMuted} />
        <TextInput
          ref={inputRef}
          style={[styles.searchInput, { color: colors.textPrimary }]}
          placeholder="Search name or roll no..."
          placeholderTextColor={colors.textMuted}
          value={searchQuery}
          onChangeText={onChangeSearch}
          onFocus={onFocus}
          onBlur={onBlur}
        />
        {searchQuery ? (
          <TouchableOpacity onPress={() => onChangeSearch('')} hitSlop={8}>
            <Ionicons name="close-circle" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      <TouchableOpacity
        style={[
          styles.bulkBtn,
          {
            backgroundColor: colors.presentBg,
            borderColor: colors.presentBorder || 'rgba(16, 185, 129, 0.28)',
          },
        ]}
        onPress={onMarkAllPresent}
        activeOpacity={0.8}
      >
        <Ionicons name="checkmark-done" size={13} color={colors.present} />
        <Text style={[styles.bulkBtnTxt, { color: colors.present }]}>All P</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[
          styles.bulkBtn,
          {
            backgroundColor: colors.absentBg,
            borderColor: colors.absentBorder || 'rgba(239, 68, 68, 0.28)',
          },
        ]}
        onPress={onMarkAllAbsent}
        activeOpacity={0.8}
      >
        <Ionicons name="close" size={13} color={colors.absent} />
        <Text style={[styles.bulkBtnTxt, { color: colors.absent }]}>All A</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function AttendanceScreen({ sessionInfo, onNavigate }) {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const { colors } = useTheme();
  const [students, setStudents] = useState([]);
  const [collegeSessions, setCollegeSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [attendance, setAttendance] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showFloatingControls, setShowFloatingControls] = useState(false);
  const [floatingAnim] = useState(() => new Animated.Value(0));

  const inlineSearchRef = useRef(null);
  const floatingSearchRef = useRef(null);
  const floatingVisibleRef = useRef(false);
  const floatingFocusedRef = useRef(false);
  const controlsTopYRef = useRef(170);
  const controlsBottomYRef = useRef(210);
  const viewportHeightRef = useRef(0);
  const lastScrollYRef = useRef(0);
  const scrollDirRef = useRef('down');
  const scrollAnchorYRef = useRef(0);

  const setFloatingControlsVisible = (nextVisible, immediate = false) => {
    if (floatingVisibleRef.current === nextVisible) return;
    floatingVisibleRef.current = nextVisible;
    floatingAnim.stopAnimation();
    if (immediate) {
      floatingAnim.setValue(nextVisible ? 1 : 0);
    } else {
      Animated.timing(floatingAnim, {
        toValue: nextVisible ? 1 : 0,
        duration: 180,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    }
    setShowFloatingControls(nextVisible);
  };

  const handleScroll = (e) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const y = contentOffset?.y ?? 0;
    const prevY = lastScrollYRef.current;
    const dockY = Math.max(0, controlsTopYRef.current);
    const offscreenY = Math.max(dockY + 36, controlsBottomYRef.current);
    const maxScrollY = Math.max(
      0,
      (contentSize?.height ?? 0) - (layoutMeasurement?.height ?? 0)
    );

    if (y > prevY) {
      if (scrollDirRef.current !== 'down') {
        scrollDirRef.current = 'down';
        scrollAnchorYRef.current = prevY;
      }
    } else if (y < prevY) {
      if (scrollDirRef.current !== 'up') {
        scrollDirRef.current = 'up';
        scrollAnchorYRef.current = prevY;
      }
    }
    lastScrollYRef.current = y;

    if (y <= dockY + 8) {
      if (floatingVisibleRef.current) {
        setFloatingControlsVisible(false, true);
        if (floatingFocusedRef.current) {
          floatingFocusedRef.current = false;
          requestAnimationFrame(() => inlineSearchRef.current?.focus());
        }
      }
      return;
    }

    if (y <= offscreenY) {
      return;
    }

    if (floatingFocusedRef.current || String(searchQuery || '').trim().length > 0) {
      setFloatingControlsVisible(true);
      return;
    }

    if (scrollDirRef.current === 'up') {
      const clampedPeak = Math.min(scrollAnchorYRef.current, maxScrollY);
      const isNearBottomBounce = y >= maxScrollY - 2;
      if (!isNearBottomBounce && clampedPeak - y > 8) {
        setFloatingControlsVisible(true);
      }
    } else if (scrollDirRef.current === 'down') {
      if (y - scrollAnchorYRef.current > 10) {
        setFloatingControlsVisible(false);
      }
    }
  };

  const handleContentSizeChange = (_, contentHeight) => {
    const viewH = viewportHeightRef.current;
    if (viewH > 0 && contentHeight <= viewH + 2 && floatingVisibleRef.current) {
      lastScrollYRef.current = 0;
      setFloatingControlsVisible(false, true);
      if (floatingFocusedRef.current) {
        floatingFocusedRef.current = false;
        requestAnimationFrame(() => inlineSearchRef.current?.focus());
      }
    }
  };

  const actorRole = String(user?.role || 'teacher').toLowerCase();
  const isAdmin = actorRole === 'admin';
  const backScreen = isAdmin ? 'AdminDashboard' : 'TeacherDashboard';
  const collegeCode =
    sessionInfo.collegeCode ||
    user?.selectedCollegeCode ||
    user?.collegeCode ||
    '';

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const editAccess = useMemo(() => {
    if (sessionInfo?.isEdit) {
      return canEditAttendanceSession({
        session: sessionInfo,
        role: actorRole,
        nowMs,
      });
    }
    return canMarkAttendanceSlot({
      date: sessionInfo?.date,
      slotTime: sessionInfo?.session || sessionInfo?.time,
      role: actorRole,
      nowMs,
    });
  }, [sessionInfo, actorRole, nowMs]);

  const isLockedForUser = !editAccess.allowed;

  useEffect(() => {
    const unsubSess = subscribeCollegeSessions(collegeCode, (sessList) => {
      setCollegeSessions(sessList || []);
    });
    return () => unsubSess();
  }, [collegeCode]);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeStudents((realStudents) => {
      const allStudents = realStudents || [];
      const classStudents = allStudents
        .filter((s) => studentMatchesSessionRoster(s, sessionInfo))
        .sort((a, b) =>
          String(a.rollNo || a.collegeId || a.name || '').localeCompare(
            String(b.rollNo || b.collegeId || b.name || ''),
            undefined,
            { numeric: true, sensitivity: 'base' }
          )
        );
      setStudents(classStudents);
      setAttendance((prev) => {
        const init = { ...prev };
        const existingMap = sessionInfo.existingAttendance || {};
        const rollLookup = {};
        if (sessionInfo.attendanceList && Array.isArray(sessionInfo.attendanceList)) {
          sessionInfo.attendanceList.forEach((rec) => {
            const id = rec.studentId || rec.id;
            if (id) init[id] = rec.status;
            if (rec.rollNo) rollLookup[String(rec.rollNo).toUpperCase()] = rec.status;
          });
        }
        Object.entries(existingMap).forEach(([k, v]) => {
          init[k] = v;
          rollLookup[String(k).toUpperCase()] = v;
        });
        classStudents.forEach((s) => {
          const matchedStatus =
            init[s.id] ||
            existingMap[s.id] ||
            existingMap[s.rollNo] ||
            rollLookup[String(s.rollNo || s.collegeId || '').toUpperCase()];
          init[s.id] = matchedStatus || 'present';
        });
        return init;
      });
      setLoading(false);
    }, collegeCode);
    return () => unsub();
  }, [
    sessionInfo.section,
    sessionInfo.department,
    sessionInfo.year,
    sessionInfo.existingAttendance,
    sessionInfo.attendanceList,
    collegeCode,
  ]);

  const toggleStudent = (id) => {
    if (isLockedForUser) return;
    setAttendance((prev) => ({
      ...prev,
      [id]: prev[id] === 'present' ? 'absent' : 'present',
    }));
  };

  const markAllPresent = () => {
    if (isLockedForUser) return;
    const all = {};
    students.forEach((s) => {
      all[s.id] = 'present';
    });
    setAttendance(all);
  };

  const markAllAbsent = () => {
    if (isLockedForUser) return;
    const all = {};
    students.forEach((s) => {
      all[s.id] = 'absent';
    });
    setAttendance(all);
  };

  const presentCount = Object.values(attendance).filter((v) => v === 'present').length;
  const absentCount = Object.values(attendance).filter((v) => v === 'absent').length;
  const totalStudents = students.length;
  const presentPct = totalStudents > 0 ? Math.round((presentCount / totalStudents) * 100) : 0;

  const filteredStudents = useMemo(() => {
    if (!searchQuery) return students;
    const q = searchQuery.toLowerCase();
    return students.filter(
      (s) =>
        (s.name || '').toLowerCase().includes(q) ||
        (s.rollNo || s.collegeId || '').toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const last3Days = useMemo(
    () =>
      buildLast3DaysAttendance({
        sessions: collegeSessions,
        students,
        sessionInfo,
        targetDate: sessionInfo?.date || getLocalDateString(nowMs),
      }),
    [collegeSessions, students, sessionInfo, nowMs]
  );

  const handlePreview = () =>
    onNavigate('AttendancePreview', {
      sessionInfo,
      attendance,
      students,
      presentCount,
      absentCount,
    });

  const renderRow = ({ item, index }) => {
    const isPresent = attendance[item.id] === 'present';
    const rollNo = item.rollNo || item.collegeId || '—';
    const studentHistory =
      last3Days.byStudentKey[item.id] ||
      last3Days.byStudentKey[String(item.rollNo || item.collegeId || '').toUpperCase().trim()] ||
      [];

    return (
      <TouchableOpacity
        style={[
          styles.tableRow,
          { backgroundColor: !isPresent ? colors.absentBg : colors.bgCard },
        ]}
        onPress={() => toggleStudent(item.id)}
        activeOpacity={0.75}
      >
        <Text style={[styles.slText, { color: colors.textMuted }]}>{index + 1}</Text>

        <View style={styles.colInfo}>
          <Text style={[styles.nameText, { color: colors.textPrimary }]} numberOfLines={1}>
            {item.name || 'Student'}
          </Text>
          <Text style={[styles.rollText, { color: colors.textMuted }]} numberOfLines={1}>
            {rollNo.toUpperCase()}
          </Text>
        </View>

        {studentHistory.length > 0 && (
          <View style={styles.historyColsGroup}>
            {studentHistory.map((h) => (
              <View key={h.date} style={styles.historyColCell}>
                {h.status === 'present' ? (
                  <View style={[styles.historyCircle, { backgroundColor: colors.present }]} />
                ) : h.status === 'absent' ? (
                  <View
                    style={[
                      styles.historyCircle,
                      {
                        backgroundColor: colors.absentBg,
                        borderWidth: 1.5,
                        borderColor: colors.absent,
                      },
                    ]}
                  >
                    <Ionicons name="close" size={12} color={colors.absent} />
                  </View>
                ) : h.status === 'partial' ? (
                  <View
                    style={[
                      styles.historyCircle,
                      {
                        backgroundColor: 'rgba(245, 158, 11, 0.14)',
                        borderWidth: 1.5,
                        borderColor: '#D97706',
                      },
                    ]}
                  >
                    <Text style={[styles.historyCircleX, { color: '#D97706' }]}>~</Text>
                  </View>
                ) : (
                  <View
                    style={[
                      styles.historyCircle,
                      {
                        backgroundColor: colors.bgPrimary,
                        borderWidth: 1,
                        borderColor: colors.borderSubtle,
                      },
                    ]}
                  />
                )}
              </View>
            ))}
          </View>
        )}

        <View
          style={[
            styles.statusPill,
            isPresent
              ? {
                  backgroundColor: colors.presentBg,
                  borderWidth: 1,
                  borderColor: colors.presentBorder || 'rgba(16, 185, 129, 0.3)',
                }
              : {
                  backgroundColor: colors.absentBg,
                  borderWidth: 1,
                  borderColor: colors.absentBorder || 'rgba(239, 68, 68, 0.35)',
                },
          ]}
        >
          <View
            style={[
              styles.statusDot,
              { backgroundColor: isPresent ? colors.present : colors.absent },
            ]}
          />
          <Text
            style={[
              styles.statusText,
              { color: isPresent ? colors.present : colors.absent },
            ]}
          >
            {isPresent ? 'Present' : 'Absent'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  const sectionTitleLabel = `${
    sessionInfo.department ? `${sessionInfo.department}-` : 'Sec '
  }${normalizeSecCode(sessionInfo.section || 'A')}${
    sessionInfo.year ? ` • ${sessionInfo.year}` : ''
  }`;

  const floatingTranslateY = floatingAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-72, 0],
  });

  return (
    <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
      <HeaderBar
        subtitle={
          isAdmin ? 'Admin Edit' : sessionInfo.isEdit ? 'Edit Attendance' : 'Roll Call'
        }
        onLogout={() => {
          logout();
          onNavigate('Login');
        }}
      />

      <View style={styles.bodyWrap}>
        <ScrollView
          style={styles.scrollBody}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 96, 108) },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onScroll={handleScroll}
          onLayout={(e) => {
            viewportHeightRef.current = e.nativeEvent.layout.height;
          }}
          onContentSizeChange={handleContentSizeChange}
        >
        <View
          style={[
            styles.sessionCard,
            { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
          ]}
        >
          <View style={styles.sessionTopRow}>
            <TouchableOpacity
              style={[
                styles.backBtn,
                { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle },
              ]}
              onPress={() => onNavigate(backScreen)}
              accessibilityLabel="Go back"
            >
              <Ionicons name="arrow-back" size={16} color={colors.textPrimary} />
            </TouchableOpacity>

            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.sessionSubject, { color: colors.textPrimary }]} numberOfLines={1}>
                {sessionInfo.subject || 'Session'}
              </Text>
              <View style={styles.sessionBadgeRow}>
                <View style={[styles.sectionChip, { backgroundColor: colors.accentBlueGlow }]}>
                  <Text style={[styles.sectionChipText, { color: colors.accentBlue }]}>
                    {sectionTitleLabel}
                  </Text>
                </View>
                {sessionInfo.session ? (
                  <Text style={[styles.slotTimeText, { color: colors.textMuted }]} numberOfLines={1}>
                    {sessionInfo.session}
                  </Text>
                ) : null}
              </View>
            </View>

            {!isAdmin && editAccess.allowed && editAccess.remainingMs > 0 && (
              <View style={[styles.timerPill, { backgroundColor: colors.presentBg }]}>
                <Ionicons name="time-outline" size={12} color={colors.present} />
                <Text style={[styles.timerPillText, { color: colors.present }]}>
                  {formatRemainingEditTime(editAccess.remainingMs)}
                </Text>
              </View>
            )}
          </View>

          <View style={[styles.progressWrap, { borderTopColor: colors.borderSubtle }]}>
            <View style={styles.progressLabels}>
              <Text style={[styles.progressMetaText, { color: colors.textSecondary }]}>
                {presentCount} of {totalStudents} students present
              </Text>
              <Text
                style={[
                  styles.progressPctText,
                  { color: presentPct >= 75 ? colors.present : colors.accentBlue },
                ]}
              >
                {presentPct}%
              </Text>
            </View>
            <View style={[styles.progressTrack, { backgroundColor: colors.bgGlass }]}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${presentPct}%`,
                    backgroundColor: presentPct >= 75 ? colors.present : colors.accentBlue,
                  },
                ]}
              />
            </View>
          </View>
        </View>

        {isLockedForUser && (
          <View
            style={[
              styles.lockAlertBanner,
              {
                backgroundColor: colors.absentBg,
                borderColor: colors.absentBorder,
              },
            ]}
          >
            <Ionicons name="lock-closed-outline" size={16} color={colors.absent} />
            <Text style={[styles.lockAlertText, { color: colors.absent }]}>
              {editAccess.message ||
                `Same-day faculty mark/edit closed at ${FACULTY_CUTOFF_LABEL}. Only an Admin can edit now.`}
            </Text>
          </View>
        )}

        <RosterControlsBar
          searchQuery={searchQuery}
          onChangeSearch={setSearchQuery}
          onMarkAllPresent={markAllPresent}
          onMarkAllAbsent={markAllAbsent}
          colors={colors}
          inputRef={inlineSearchRef}
          onLayout={(e) => {
            const { y, height } = e.nativeEvent.layout;
            controlsTopYRef.current = y;
            controlsBottomYRef.current = y + height;
          }}
        />

        {loading ? (
          <View
            style={[
              styles.stateCard,
              { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
            ]}
          >
            <ActivityIndicator size="large" color={colors.accentBlue} />
          </View>
        ) : filteredStudents.length === 0 ? (
          <View
            style={[
              styles.stateCard,
              { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
            ]}
          >
            <Ionicons name="people-outline" size={26} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, fontSize: 13.5, fontWeight: '600', marginTop: 8 }}>
              No students found in {sectionTitleLabel}
            </Text>
          </View>
        ) : (
          <View
            style={[
              styles.tableCard,
              { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
            ]}
          >
            <View
              style={[
                styles.tableHeaderRow,
                { backgroundColor: colors.bgSecondary, borderBottomColor: colors.borderSubtle },
              ]}
            >
              <Text style={[styles.slHeaderText, { color: colors.textMuted }]}>#</Text>
              <Text style={[styles.colInfoHeader, { color: colors.textMuted }]}>STUDENT</Text>

              {last3Days.dates.length > 0 && (
                <View style={styles.historyColsGroup}>
                  {last3Days.dates.map((dStr) => {
                    const { dayNum, weekday } = formatHistoryHeaderParts(dStr);
                    return (
                      <View key={dStr} style={styles.historyColCell}>
                        <Text style={[styles.historyHeaderDay, { color: colors.textPrimary }]}>
                          {dayNum}
                        </Text>
                        <Text style={[styles.historyHeaderWeekday, { color: colors.textMuted }]}>
                          {weekday}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}

              <Text style={[styles.statusHeaderText, { color: colors.textMuted }]}>TODAY</Text>
            </View>

            {filteredStudents.map((item, index) => (
              <View key={item.id}>
                {renderRow({ item, index })}
                {index < filteredStudents.length - 1 && (
                  <View style={[styles.rowSeparator, { backgroundColor: colors.borderSubtle }]} />
                )}
              </View>
            ))}
          </View>
        )}
      </ScrollView>

        <Animated.View
          pointerEvents={showFloatingControls ? 'auto' : 'none'}
          style={[
            styles.floatingControlsOverlay,
            {
              backgroundColor: colors.bgPrimary,
              borderBottomColor: colors.borderSubtle,
              opacity: floatingAnim,
              transform: [{ translateY: floatingTranslateY }],
            },
          ]}
        >
          <RosterControlsBar
            searchQuery={searchQuery}
            onChangeSearch={setSearchQuery}
            onMarkAllPresent={markAllPresent}
            onMarkAllAbsent={markAllAbsent}
            colors={colors}
            inputRef={floatingSearchRef}
            onFocus={() => {
              floatingFocusedRef.current = true;
            }}
            onBlur={() => {
              floatingFocusedRef.current = false;
            }}
          />
        </Animated.View>
      </View>

      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: colors.bgCard,
            borderTopColor: colors.borderSubtle,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <View style={styles.bottomStatsWrap}>
          <View style={[styles.bottomStatChip, { backgroundColor: colors.presentBg }]}>
            <View style={[styles.bottomStatDot, { backgroundColor: colors.present }]} />
            <Text style={[styles.bottomStatText, { color: colors.present }]}>
              {presentCount} Present
            </Text>
          </View>
          <View style={[styles.bottomStatChip, { backgroundColor: colors.absentBg }]}>
            <View style={[styles.bottomStatDot, { backgroundColor: colors.absent }]} />
            <Text style={[styles.bottomStatText, { color: colors.absent }]}>
              {absentCount} Absent
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[
            styles.previewBtn,
            { backgroundColor: isLockedForUser ? colors.bgGlass : colors.accentBlue },
          ]}
          onPress={isLockedForUser ? () => onNavigate(backScreen) : handlePreview}
          activeOpacity={0.85}
        >
          <Text
            style={[
              styles.previewBtnText,
              isLockedForUser && { color: colors.textSecondary },
            ]}
          >
            {isLockedForUser
              ? editAccess.reason === 'before_class_time'
                ? `Opens ${editAccess.opensLabel}`
                : `Locked (${FACULTY_CUTOFF_LABEL})`
              : sessionInfo.isEdit
              ? 'Review & Update'
              : 'Review'}
          </Text>
          {!isLockedForUser && (
            <Ionicons name="arrow-forward" size={15} color="#FFFFFF" />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, minHeight: 0 },
  bodyWrap: { flex: 1, minHeight: 0, position: 'relative' },
  scrollBody: { flex: 1, minHeight: 0 },
  scrollContent: {
    paddingHorizontal: 12,
    paddingTop: 12,
    gap: 10,
  },
  floatingControlsOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 6,
  },

  sessionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  sessionTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sessionSubject: { fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  sessionBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  sectionChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  sectionChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  slotTimeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  timerPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  progressWrap: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  progressMetaText: {
    fontSize: 12,
    fontWeight: '600',
  },
  progressPctText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  progressTrack: {
    height: 5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },

  lockAlertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  lockAlertText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },

  controlsRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    height: 40,
    gap: 7,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 6 },
  bulkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 10,
    height: 40,
  },
  bulkBtnTxt: { fontSize: 12, fontWeight: '700' },

  stateCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 8,
    borderBottomWidth: 1,
  },
  slHeaderText: {
    width: 20,
    fontSize: 10.5,
    fontWeight: '700',
  },
  colInfoHeader: {
    flex: 1,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  statusHeaderText: {
    width: 74,
    textAlign: 'center',
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  rowSeparator: { height: 1 },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 8,
  },
  slText: { width: 20, fontSize: 12, fontWeight: '600' },
  colInfo: { flex: 1, minWidth: 0 },
  nameText: { fontSize: 13.5, fontWeight: '700' },
  rollText: { fontSize: 11, marginTop: 1.5, letterSpacing: 0.2 },
  historyColsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  historyColCell: {
    width: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyHeaderDay: {
    fontSize: 11,
    fontWeight: '800',
    lineHeight: 13,
  },
  historyHeaderWeekday: {
    fontSize: 8.5,
    fontWeight: '700',
    lineHeight: 10,
    letterSpacing: 0.2,
  },
  historyCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyCircleX: {
    fontSize: 10,
    fontWeight: '800',
    lineHeight: 12,
  },
  statusPill: {
    width: 74,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    borderRadius: 999,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: { fontSize: 11.5, fontWeight: '700' },

  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  bottomStatsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  bottomStatChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  bottomStatDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  bottomStatText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  previewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 12,
  },
  previewBtnText: { color: '#fff', fontSize: 13.5, fontWeight: '700' },
});
