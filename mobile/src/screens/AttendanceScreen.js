import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import HeaderBar from '../components/HeaderBar';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { subscribeStudents } from '../firebase/adminService';
import {
  canEditAttendanceSession,
  formatRemainingEditTime,
} from '../utils/attendancePolicy';

const normalizeSecCode = (v) =>
  String(v || 'A')
    .replace(/.*-/, '')
    .toUpperCase()
    .trim();

export default function AttendanceScreen({ sessionInfo, onNavigate }) {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const { colors } = useTheme();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [attendance, setAttendance] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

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
    if (!sessionInfo?.isEdit) return { allowed: true, reason: 'new', remainingMs: 0 };
    return canEditAttendanceSession({
      session: sessionInfo,
      role: actorRole,
      nowMs,
    });
  }, [sessionInfo, actorRole, nowMs]);

  const isLockedForUser = Boolean(sessionInfo?.isEdit && !editAccess.allowed);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeStudents((realStudents) => {
      const allStudents = realStudents || [];
      const targetSection = normalizeSecCode(sessionInfo.section || 'A');
      const classStudents = allStudents.filter(
        (s) => normalizeSecCode(s.section || 'A') === targetSection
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
  }, [sessionInfo.section, sessionInfo.existingAttendance, sessionInfo.attendanceList, collegeCode]);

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

        <View
          style={[
            styles.statusPill,
            isPresent
              ? { backgroundColor: colors.presentBg }
              : { backgroundColor: colors.absentBg, borderWidth: 1, borderColor: colors.absentBorder },
          ]}
        >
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

      <View
        style={[
          styles.sessionBanner,
          { backgroundColor: colors.bgSecondary, borderBottomColor: colors.borderSubtle },
        ]}
      >
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.bgGlass }]}
          onPress={() => onNavigate(backScreen)}
        >
          <Ionicons name="arrow-back" size={16} color={colors.textPrimary} />
        </TouchableOpacity>

        <View style={{ flex: 1 }}>
          <Text style={[styles.sessionSubject, { color: colors.textPrimary }]} numberOfLines={1}>
            {sessionInfo.subject || 'Data Structures'}
          </Text>
          <Text style={[styles.sessionMeta, { color: colors.textMuted }]}>
            Sec {normalizeSecCode(sessionInfo.section || 'A')} • {presentCount}/{totalStudents} present ({presentPct}%)
            {sessionInfo.isEdit && !isAdmin && editAccess.allowed
              ? ` • ${formatRemainingEditTime(editAccess.remainingMs)}`
              : ''}
          </Text>
        </View>
      </View>

      {isLockedForUser && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            marginHorizontal: 12,
            marginTop: 10,
            padding: 12,
            borderRadius: 10,
            backgroundColor: colors.absentBg,
            borderWidth: 1,
            borderColor: colors.absentBorder,
          }}
        >
          <Ionicons name="lock-closed-outline" size={16} color={colors.absent} />
          <Text style={{ flex: 1, fontSize: 12, fontWeight: '600', color: colors.absent }}>
            10-hour faculty edit window has expired. Only an Admin can edit this session now.
          </Text>
        </View>
      )}

      <View style={styles.controlsRow}>
        <View
          style={[
            styles.searchWrap,
            { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
          ]}
        >
          <Ionicons name="search-outline" size={15} color={colors.textMuted} />
          <TextInput
            style={[styles.searchInput, { color: colors.textPrimary }]}
            placeholder="Search student..."
            placeholderTextColor={colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>

        <TouchableOpacity
          style={[styles.bulkBtn, { backgroundColor: colors.presentBg }]}
          onPress={markAllPresent}
        >
          <Text style={[styles.bulkBtnTxt, { color: colors.present }]}>All P</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.bulkBtn, { backgroundColor: colors.absentBg }]}
          onPress={markAllAbsent}
        >
          <Text style={[styles.bulkBtnTxt, { color: colors.absent }]}>All A</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.accentBlue} />
        </View>
      ) : filteredStudents.length === 0 ? (
        <View style={styles.centerBox}>
          <Text style={{ color: colors.textMuted, fontSize: 14, fontWeight: '600' }}>
            No students found in Section {sessionInfo.section || 'A'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredStudents}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          renderItem={renderRow}
          ItemSeparatorComponent={() => (
            <View style={[styles.rowSeparator, { backgroundColor: colors.borderSubtle }]} />
          )}
        />
      )}

      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: colors.bgSecondary,
            borderTopColor: colors.borderSubtle,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.textSecondary }}>
          <Text style={{ color: colors.present }}>{presentCount} P</Text> •{' '}
          <Text style={{ color: colors.absent }}>{absentCount} A</Text>
        </Text>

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
              ? 'Locked (10h+)'
              : sessionInfo.isEdit
              ? 'Review & Update'
              : 'Review'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },

  sessionBanner: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sessionSubject: { fontSize: 15, fontWeight: '800' },
  sessionMeta: { fontSize: 12, marginTop: 1 },

  controlsRow: {
    flexDirection: 'row',
    padding: 12,
    gap: 8,
    alignItems: 'center',
  },
  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    gap: 6,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 8 },
  bulkBtn: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  bulkBtnTxt: { fontSize: 12, fontWeight: '700' },

  listContainer: { paddingBottom: 100 },
  rowSeparator: { height: 1 },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 12,
  },
  slText: { width: 22, fontSize: 12, fontWeight: '600' },
  colInfo: { flex: 1 },
  nameText: { fontSize: 14, fontWeight: '700' },
  rollText: { fontSize: 12, marginTop: 1 },
  statusPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  statusText: { fontSize: 12, fontWeight: '700' },

  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  previewBtn: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
  },
  previewBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
