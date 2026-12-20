import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import HeaderBar from '../components/HeaderBar';
import { useAttendance } from '../context/AttendanceContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  FACULTY_CUTOFF_LABEL,
  canEditAttendanceSession,
  canMarkAttendanceSlot,
} from '../utils/attendancePolicy';

export default function AttendancePreviewScreen({ data, onNavigate }) {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const { colors } = useTheme();
  const { submitAttendance, submitting: contextSubmitting } = useAttendance();
  const [localSubmitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const submitting = contextSubmitting || localSubmitting;
  const actorRole = String(user?.role || 'teacher').toLowerCase();
  const returnScreen = actorRole === 'admin' ? 'AdminDashboard' : 'TeacherDashboard';

  const { sessionInfo, attendance, students, presentCount, absentCount } = data;
  const absentStudents = students.filter((s) => attendance[s.id] === 'absent');
  const presentStudents = students.filter((s) => attendance[s.id] === 'present');
  const ratePct = students.length > 0 ? Math.round((presentCount / students.length) * 100) : 0;

  const handleSubmit = async () => {
    const access = sessionInfo?.isEdit
      ? canEditAttendanceSession({ session: sessionInfo, role: actorRole })
      : canMarkAttendanceSlot({
          date: sessionInfo?.date,
          slotTime: sessionInfo?.session || sessionInfo?.time,
          role: actorRole,
        });
    if (!access.allowed) {
      Alert.alert(
        access.reason === 'before_class_time' ? 'Class Not Started Yet' : 'Attendance Window Closed',
        access.message ||
          `Faculty can mark or edit same-day attendance until ${FACULTY_CUTOFF_LABEL}. Only an Admin can edit after that.`,
        [{ text: 'OK', onPress: () => onNavigate(returnScreen) }]
      );
      return;
    }

    setSubmitting(true);
    try {
      const attendanceList = students.map((s) => ({
        studentId: s.id,
        name: s.name,
        rollNo: s.rollNo,
        status: attendance[s.id],
      }));
      await submitAttendance(sessionInfo, attendanceList);
      setSubmitted(true);
      setTimeout(() => onNavigate(returnScreen), 1800);
    } catch (err) {
      console.error('Submit failed:', err);
      if (err?.code === 'EDIT_WINDOW_EXPIRED') {
        Alert.alert('Edit Window Expired', err.message, [
          { text: 'OK', onPress: () => onNavigate(returnScreen) },
        ]);
      } else {
        Alert.alert('Submission Failed', 'Check your internet connection and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <View style={[styles.successContainer, { backgroundColor: colors.bgPrimary }]}>
        <View style={[styles.successCard, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Ionicons name="checkmark-circle" size={56} color={colors.present} style={{ marginBottom: 12 }} />
          <Text style={[styles.successTitle, { color: colors.textPrimary }]}>
            {sessionInfo?.isEdit ? 'Attendance Updated' : 'Attendance Submitted'}
          </Text>
          <Text style={[styles.successDesc, { color: colors.textSecondary }]}>
            {presentCount} Present • {absentCount} Absent
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
      <HeaderBar
        subtitle="Review"
        onLogout={() => {
          logout();
          onNavigate('Login');
        }}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.subjectTitle, { color: colors.textPrimary }]}>{sessionInfo.subject}</Text>
          <Text style={[styles.sessionMeta, { color: colors.textMuted }]}>
            Sec {sessionInfo.section} • {sessionInfo.date}
          </Text>

          <View style={[styles.statRow, { borderTopColor: colors.borderSubtle }]}>
            <View style={styles.statCol}>
              <Text style={[styles.statNum, { color: colors.present }]}>{presentCount}</Text>
              <Text style={[styles.statLbl, { color: colors.textMuted }]}>Present</Text>
            </View>
            <View style={[styles.vDivider, { backgroundColor: colors.borderSubtle }]} />
            <View style={styles.statCol}>
              <Text style={[styles.statNum, { color: colors.absent }]}>{absentCount}</Text>
              <Text style={[styles.statLbl, { color: colors.textMuted }]}>Absent</Text>
            </View>
            <View style={[styles.vDivider, { backgroundColor: colors.borderSubtle }]} />
            <View style={styles.statCol}>
              <Text style={[styles.statNum, { color: colors.accentBlue }]}>{ratePct}%</Text>
              <Text style={[styles.statLbl, { color: colors.textMuted }]}>Rate</Text>
            </View>
          </View>
        </View>

        {absentStudents.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
            <Text style={[styles.sectionTitle, { color: colors.absent }]}>
              Absent ({absentCount})
            </Text>
            {absentStudents.map((s, idx) => (
              <View
                key={s.id}
                style={[
                  styles.studentRow,
                  idx < absentStudents.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: colors.borderSubtle,
                  },
                ]}
              >
                <Text style={[styles.nameText, { color: colors.textPrimary }]}>{s.name}</Text>
                <Text style={[styles.rollText, { color: colors.textMuted }]}>{s.rollNo}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.sectionTitle, { color: colors.present }]}>
            Present ({presentCount})
          </Text>
          {presentStudents.map((s, idx) => (
            <View
              key={s.id}
              style={[
                styles.studentRow,
                idx < presentStudents.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: colors.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.nameText, { color: colors.textPrimary }]}>{s.name}</Text>
              <Text style={[styles.rollText, { color: colors.textMuted }]}>{s.rollNo}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      <View
        style={[
          styles.actionRow,
          {
            backgroundColor: colors.bgSecondary,
            borderTopColor: colors.borderSubtle,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <TouchableOpacity
          style={[styles.editBtn, { backgroundColor: colors.bgGlass }]}
          onPress={() => onNavigate('Attendance', sessionInfo)}
        >
          <Text style={[styles.editBtnText, { color: colors.textPrimary }]}>Edit</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.submitBtn, { backgroundColor: colors.accentBlue }]}
          onPress={handleSubmit}
          disabled={submitting}
          activeOpacity={0.85}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.submitBtnText}>
              {sessionInfo?.isEdit ? 'Update Attendance' : 'Submit Attendance'}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 96, gap: 12 },
  card: { borderRadius: 16, padding: 16, borderWidth: 1 },
  subjectTitle: { fontSize: 18, fontWeight: '800' },
  sessionMeta: { fontSize: 12, marginTop: 2, marginBottom: 14 },
  statRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 14, borderTopWidth: 1 },
  statCol: { flex: 1, alignItems: 'center' },
  statNum: { fontSize: 20, fontWeight: '800' },
  statLbl: { fontSize: 11, marginTop: 2 },
  vDivider: { width: 1, height: 24 },

  sectionTitle: { fontSize: 14, fontWeight: '800', marginBottom: 8 },
  studentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  nameText: { fontSize: 14, fontWeight: '600' },
  rollText: { fontSize: 12 },

  actionRow: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    flexDirection: 'row',
    gap: 10,
  },
  editBtn: {
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: 12,
    justifyContent: 'center',
  },
  editBtnText: { fontSize: 14, fontWeight: '700' },
  submitBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },

  successContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  successCard: { borderRadius: 20, padding: 28, alignItems: 'center', borderWidth: 1, width: '100%' },
  successTitle: { fontSize: 20, fontWeight: '800', marginBottom: 6 },
  successDesc: { fontSize: 14, fontWeight: '600' },
});
