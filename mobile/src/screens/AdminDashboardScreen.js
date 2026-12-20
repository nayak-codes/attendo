import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Modal,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import HeaderBar from '../components/HeaderBar';
import AdminCampusTab from '../components/campus/AdminCampusTab';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  addTeacher,
  addStudent,
  subscribeTeachers,
  subscribeStudents,
  deleteUser,
  updateTeacherAssignments,
} from '../firebase/adminService';
import {
  subscribeCollegeSessions,
  getAttendanceBySessionId,
} from '../firebase/attendanceService';
import {
  FACULTY_CUTOFF_LABEL,
  canEditAttendanceSession,
  formatRemainingEditTime,
  getSessionSubmittedAtMs,
} from '../utils/attendancePolicy';

const DEFAULT_SECTIONS = ['A', 'B', 'C', 'D'];
const DEFAULT_SUBJECTS = [
  'Operating Systems',
  'DBMS',
  'Machine Learning',
  'Computer Networks',
  'Data Structures',
  'Web Development',
  'Python Programming',
  'Software Engineering',
];

export default function AdminDashboardScreen({ onNavigate }) {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const { colors } = useTheme();
  const [activeTab, setActiveTab] = useState('teachers');
  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);
  const [collegeSessions, setCollegeSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [sessionSectionFilter, setSessionSectionFilter] = useState('ALL');
  const [openingSessionId, setOpeningSessionId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const [modalType, setModalType] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const [assignModalTeacher, setAssignModalTeacher] = useState(null);
  const [assignedSecs, setAssignedSecs] = useState([]);
  const [assignedSubjs, setAssignedSubjs] = useState([]);
  const [customSubjInput, setCustomSubjInput] = useState('');

  const [tName, setTName] = useState('');
  const [tCollegeId, setTCollegeId] = useState('');
  const [tSubject, setTSubject] = useState('');
  const [tDepartment] = useState('CSE');
  const [tPassword, setTPassword] = useState('teacher123');
  const [tInitialSections] = useState(['A']);
  const [tInitialSubjects] = useState(['Operating Systems']);

  const [sName, setSName] = useState('');
  const [sRollNo, setSRollNo] = useState('');
  const [sDepartment] = useState('CSE');
  const [sSection, setSSection] = useState('A');
  const [sYear, setSYear] = useState('3rd Year');
  const [sPassword, setSPassword] = useState('student123');

  const currentCollegeCode = user?.selectedCollegeCode || user?.collegeCode || '';

  useEffect(() => {
    setLoading(true);
    setLoadingSessions(true);
    const unsubTeachers = subscribeTeachers((data) => {
      setTeachers(data || []);
      setLoading(false);
    }, currentCollegeCode);
    const unsubStudents = subscribeStudents((data) => {
      setStudents(data || []);
      setLoading(false);
    }, currentCollegeCode);
    const unsubSessions = subscribeCollegeSessions(currentCollegeCode, (data) => {
      setCollegeSessions(data || []);
      setLoadingSessions(false);
    });

    return () => {
      unsubTeachers();
      unsubStudents();
      unsubSessions();
    };
  }, [currentCollegeCode]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleAddTeacherSubmit = async () => {
    if (!tName.trim() || !tCollegeId.trim() || !tSubject.trim()) {
      Alert.alert('Missing Info', 'Enter Name, ID, and Subject.');
      return;
    }
    setIsSubmitting(true);
    try {
      const allSubjs = Array.from(new Set([tSubject.trim(), ...tInitialSubjects]));
      await addTeacher({
        name: tName,
        collegeId: tCollegeId,
        subject: tSubject,
        department: tDepartment,
        password: tPassword || 'teacher123',
        assignedSections: tInitialSections,
        assignedSubjects: allSubjs,
      });
      showToast(`Added ${tName}`);
    } catch (err) {
      Alert.alert('Error', 'Failed to add faculty. Check connection.');
    }
    setModalType(null);
    setTName('');
    setTCollegeId('');
    setTSubject('');
    setTPassword('teacher123');
    setIsSubmitting(false);
  };

  const handleOpenAssignModal = (teacher) => {
    setAssignModalTeacher(teacher);
    setAssignedSecs(
      teacher.assignedSections && teacher.assignedSections.length > 0
        ? teacher.assignedSections
        : ['A']
    );
    setAssignedSubjs(
      teacher.assignedSubjects && teacher.assignedSubjects.length > 0
        ? teacher.assignedSubjects
        : [teacher.subject || 'Operating Systems']
    );
  };

  const handleToggleAssignSection = (sec) => {
    setAssignedSecs((prev) =>
      prev.includes(sec) ? (prev.length > 1 ? prev.filter((s) => s !== sec) : prev) : [...prev, sec]
    );
  };

  const handleToggleAssignSubject = (subj) => {
    setAssignedSubjs((prev) =>
      prev.includes(subj)
        ? prev.length > 1
          ? prev.filter((s) => s !== subj)
          : prev
        : [...prev, subj]
    );
  };

  const handleAddCustomSubject = () => {
    if (customSubjInput.trim() && !assignedSubjs.includes(customSubjInput.trim())) {
      setAssignedSubjs((prev) => [...prev, customSubjInput.trim()]);
      setCustomSubjInput('');
    }
  };

  const handleSaveAssignmentsSubmit = async () => {
    if (!assignModalTeacher) return;
    setIsSubmitting(true);
    try {
      await updateTeacherAssignments(assignModalTeacher.id, assignedSecs, assignedSubjs);
      showToast(`Updated ${assignModalTeacher.name}`);
      setAssignModalTeacher(null);
    } catch (err) {
      Alert.alert('Error', 'Failed to update allocation.');
    }
    setIsSubmitting(false);
  };

  const handleAddStudentSubmit = async () => {
    if (!sName.trim() || !sRollNo.trim()) {
      Alert.alert('Missing Info', 'Enter Student Name and Roll Number.');
      return;
    }
    setIsSubmitting(true);
    try {
      await addStudent({
        name: sName,
        rollNo: sRollNo,
        department: sDepartment,
        section: sSection,
        year: sYear,
        password: sPassword || 'student123',
      });
      showToast(`Added ${sName}`);
    } catch (err) {
      Alert.alert('Error', 'Failed to add student. Check connection.');
    }
    setModalType(null);
    setSName('');
    setSRollNo('');
    setSPassword('student123');
    setIsSubmitting(false);
  };

  const handleDelete = (userId, name) => {
    Alert.alert('Remove User', `Remove "${name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await deleteUser(userId);
          showToast(`Removed ${name}`);
        },
      },
    ]);
  };

  const filteredTeachers = teachers.filter(
    (t) =>
      (t.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.collegeId || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.subject || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredStudents = students.filter(
    (s) =>
      (s.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.rollNo || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.department || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const sessionSectionOptions = Array.from(
    new Set([
      'ALL',
      ...DEFAULT_SECTIONS,
      ...collegeSessions
        .map((s) => String(s.section || '').replace(/.*-/, '').toUpperCase().trim())
        .filter(Boolean),
    ])
  );

  const filteredSessions = collegeSessions.filter((sess) => {
    const q = searchQuery.toLowerCase().trim();
    const secNorm = String(sess.section || '').replace(/.*-/, '').toUpperCase().trim();
    const matchesSec =
      sessionSectionFilter === 'ALL' || secNorm === sessionSectionFilter;
    if (!matchesSec) return false;
    if (!q) return true;
    return (
      (sess.subject || '').toLowerCase().includes(q) ||
      (sess.teacherName || '').toLowerCase().includes(q) ||
      (sess.date || '').toLowerCase().includes(q) ||
      secNorm.toLowerCase().includes(q)
    );
  });

  const handleAdminEditSession = async (sess) => {
    if (!sess) return;
    setOpeningSessionId(sess.id);
    try {
      let attendanceList =
        Array.isArray(sess.students) && sess.students.length > 0
          ? sess.students
          : Array.isArray(sess.attendance) && sess.attendance.length > 0
          ? sess.attendance
          : [];

      if (attendanceList.length === 0 && sess.id) {
        attendanceList = await getAttendanceBySessionId(sess.id);
      }

      const existingAttMap = {};
      attendanceList.forEach((rec) => {
        const sId = rec.studentId || rec.id;
        if (sId) existingAttMap[sId] = rec.status;
        if (rec.rollNo) existingAttMap[rec.rollNo] = rec.status;
      });

      const submittedAtMs = getSessionSubmittedAtMs(sess);
      onNavigate('Attendance', {
        subject: sess.subject || 'Session',
        section: String(sess.section || 'A').replace(/.*-/, '').trim() || 'A',
        year: sess.year || '3rd Year',
        department: sess.department || 'CSE',
        collegeCode: sess.collegeCode || currentCollegeCode,
        session: sess.session || sess.time || '',
        date: sess.date || '',
        existingSessionId: sess.id,
        existingAttendance: existingAttMap,
        attendanceList,
        firstSubmittedAtMs: submittedAtMs,
        submittedAtMs,
        submittedAt: sess.submittedAt || null,
        teacherId: sess.teacherId,
        teacherName: sess.teacherName,
        editedByRole: 'admin',
        editedByName: user?.name || 'Admin',
        isEdit: true,
      });
    } catch (err) {
      Alert.alert('Error', 'Unable to open this attendance record. Please try again.');
    } finally {
      setOpeningSessionId(null);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
      <HeaderBar
        subtitle="Admin"
        onLogout={() => {
          logout();
          onNavigate('Login');
        }}
      />

      {toastMessage ? (
        <View style={[styles.toastBanner, { backgroundColor: colors.present }]}>
          <Text style={styles.toastText}>{toastMessage}</Text>
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 24, 40) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.welcomeTitle, { color: colors.textPrimary }]}>
            {user?.name || 'College Admin'}
          </Text>
          <View style={[styles.statsRow, { borderTopColor: colors.borderSubtle }]}>
            <View style={styles.statCol}>
              <Text style={[styles.statValue, { color: colors.accentBlue }]}>{teachers.length}</Text>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>Faculty</Text>
            </View>
            <View style={[styles.vDivider, { backgroundColor: colors.borderSubtle }]} />
            <View style={styles.statCol}>
              <Text style={[styles.statValue, { color: colors.accentPurple }]}>{students.length}</Text>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>Students</Text>
            </View>
            <View style={[styles.vDivider, { backgroundColor: colors.borderSubtle }]} />
            <View style={styles.statCol}>
              <Text style={[styles.statValue, { color: colors.present }]}>{collegeSessions.length}</Text>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>Sessions</Text>
            </View>
          </View>
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: colors.accentBlue }]}
            onPress={() => setModalType('teacher')}
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Add Faculty</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: colors.accentPurple }]}
            onPress={() => setModalType('student')}
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Add Student</Text>
          </TouchableOpacity>
        </View>

        <View
          style={[
            styles.tabContainer,
            { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.tabBtn,
              activeTab === 'teachers' && { backgroundColor: colors.accentBlue },
            ]}
            onPress={() => setActiveTab('teachers')}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.tabText,
                { fontSize: 12, color: activeTab === 'teachers' ? '#FFFFFF' : colors.textSecondary },
              ]}
            >
              Faculty ({teachers.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tabBtn,
              activeTab === 'students' && { backgroundColor: colors.accentBlue },
            ]}
            onPress={() => setActiveTab('students')}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.tabText,
                { fontSize: 12, color: activeTab === 'students' ? '#FFFFFF' : colors.textSecondary },
              ]}
            >
              Students ({students.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tabBtn,
              activeTab === 'attendance' && { backgroundColor: colors.accentBlue },
            ]}
            onPress={() => setActiveTab('attendance')}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.tabText,
                { fontSize: 12, color: activeTab === 'attendance' ? '#FFFFFF' : colors.textSecondary },
              ]}
            >
              Sessions ({collegeSessions.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tabBtn,
              activeTab === 'campus' && { backgroundColor: colors.accentBlue },
            ]}
            onPress={() => setActiveTab('campus')}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.tabText,
                { fontSize: 12, color: activeTab === 'campus' ? '#FFFFFF' : colors.textSecondary },
              ]}
            >
              Campus
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab !== 'campus' && (
          <View
            style={[
              styles.searchBox,
              { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
            ]}
          >
            <Ionicons name="search-outline" size={16} color={colors.textMuted} />
            <TextInput
              style={[styles.searchInput, { color: colors.textPrimary }]}
              placeholder={
                activeTab === 'teachers'
                  ? 'Search faculty...'
                  : activeTab === 'students'
                  ? 'Search students...'
                  : 'Search subject, faculty, date...'
              }
              placeholderTextColor={colors.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
        )}

        {activeTab === 'campus' ? (
          <AdminCampusTab
            collegeCode={currentCollegeCode}
            adminName={user?.name || 'College Admin'}
            students={students}
            onToast={showToast}
          />
        ) : activeTab === 'attendance' ? (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6, paddingVertical: 2 }}
            >
              {sessionSectionOptions.map((sec) => {
                const selected = sessionSectionFilter === sec;
                return (
                  <TouchableOpacity
                    key={sec}
                    onPress={() => setSessionSectionFilter(sec)}
                    style={[
                      styles.chipBtn,
                      {
                        backgroundColor: selected ? colors.accentBlue : colors.bgCard,
                        borderColor: selected ? colors.accentBlue : colors.borderSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: selected ? '#FFFFFF' : colors.textSecondary,
                      }}
                    >
                      {sec === 'ALL' ? 'All Sections' : `Sec ${sec}`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {loadingSessions ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator size="large" color={colors.accentBlue} />
              </View>
            ) : filteredSessions.length === 0 ? (
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                No attendance sessions recorded yet
              </Text>
            ) : (
              filteredSessions.map((sess) => {
                const presentCount =
                  sess.presentCount ??
                  (sess.students?.filter((s) => s.status === 'present').length || 0);
                const totalCount = sess.totalCount ?? sess.students?.length ?? 0;
                const absentCount = Math.max(0, totalCount - presentCount);
                const pct = totalCount > 0 ? Math.round((presentCount / totalCount) * 100) : 0;
                const teacherWindow = canEditAttendanceSession({
                  session: sess,
                  role: 'teacher',
                });
                const isOpening = openingSessionId === sess.id;

                return (
                  <View
                    key={sess.id}
                    style={[
                      styles.userCard,
                      { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
                    ]}
                  >
                    <View style={styles.userCardTop}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <View style={[styles.secTag, { backgroundColor: colors.accentBlueGlow }]}>
                            <Text style={{ fontSize: 11, fontWeight: '800', color: colors.accentBlue }}>
                              Sec {String(sess.section || 'A').replace(/.*-/, '')}
                            </Text>
                          </View>
                          <Text style={[styles.userName, { color: colors.textPrimary }]}>
                            {sess.subject || 'Session'}
                          </Text>
                        </View>
                        <Text style={[styles.userSub, { color: colors.textMuted, marginTop: 4 }]}>
                          {sess.date || '—'} • {sess.session || sess.time || '—'} • {sess.teacherName || 'Faculty'}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.ratePill,
                          {
                            backgroundColor:
                              pct >= 75 ? colors.presentBg : colors.absentBg,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '800',
                            color: pct >= 75 ? colors.present : colors.absent,
                          }}
                        >
                          {pct}%
                        </Text>
                      </View>
                    </View>

                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginTop: 10,
                        paddingTop: 10,
                        borderTopWidth: 1,
                        borderTopColor: colors.borderSubtle,
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.present }}>
                          {presentCount}P
                        </Text>
                        <Text style={{ fontSize: 12, color: colors.textMuted }}>•</Text>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.absent }}>
                          {absentCount}A
                        </Text>
                        <View
                          style={[
                            styles.lockMetaPill,
                            {
                              backgroundColor: teacherWindow.allowed
                                ? colors.presentBg
                                : colors.bgGlass,
                              borderColor: colors.borderSubtle,
                            },
                          ]}
                        >
                          <Ionicons
                            name={teacherWindow.allowed ? 'time-outline' : 'lock-closed-outline'}
                            size={11}
                            color={teacherWindow.allowed ? colors.present : colors.textMuted}
                          />
                          <Text
                            style={{
                              fontSize: 10,
                              fontWeight: '700',
                              color: teacherWindow.allowed ? colors.present : colors.textMuted,
                            }}
                          >
                            {teacherWindow.allowed
                              ? `Faculty: ${formatRemainingEditTime(teacherWindow.remainingMs)}`
                              : `Faculty Locked (${FACULTY_CUTOFF_LABEL})`}
                          </Text>
                        </View>
                        {sess.lastEditedByRole === 'admin' && (
                          <Text style={{ fontSize: 10, fontWeight: '700', color: colors.accentPurple }}>
                            • Admin Edited
                          </Text>
                        )}
                      </View>

                      <TouchableOpacity
                        style={[styles.adminEditBtn, { backgroundColor: colors.accentBlue }]}
                        onPress={() => handleAdminEditSession(sess)}
                        disabled={isOpening}
                        activeOpacity={0.85}
                      >
                        {isOpening ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <>
                            <Ionicons name="create-outline" size={14} color="#FFFFFF" />
                            <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>
                              Edit
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )}
          </>
        ) : loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.accentBlue} />
          </View>
        ) : activeTab === 'teachers' ? (
          filteredTeachers.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>No faculty found</Text>
          ) : (
            filteredTeachers.map((item) => {
              const itemSecs =
                item.assignedSections && item.assignedSections.length > 0
                  ? item.assignedSections
                  : ['A'];
              const itemSubjs =
                item.assignedSubjects && item.assignedSubjects.length > 0
                  ? item.assignedSubjects
                  : [item.subject || 'Operating Systems'];

              return (
                <View
                  key={item.id}
                  style={[
                    styles.userCard,
                    { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
                  ]}
                >
                  <View style={styles.userCardTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.userName, { color: colors.textPrimary }]}>{item.name}</Text>
                      <Text style={[styles.userSub, { color: colors.textMuted }]}>
                        {item.collegeId} • {item.department || 'CSE'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.iconActionBtn, { backgroundColor: colors.accentBlueGlow }]}
                      onPress={() => handleOpenAssignModal(item)}
                    >
                      <Ionicons name="options-outline" size={16} color={colors.accentBlue} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.iconActionBtn, { backgroundColor: colors.absentBg }]}
                      onPress={() => handleDelete(item.id, item.name)}
                    >
                      <Ionicons name="trash-outline" size={16} color={colors.absent} />
                    </TouchableOpacity>
                  </View>

                  <Text style={[styles.allocText, { color: colors.textSecondary }]}>
                    Sec {itemSecs.join(', ')} • {itemSubjs.join(', ')}
                  </Text>
                </View>
              );
            })
          )
        ) : filteredStudents.length === 0 ? (
          <Text style={[styles.emptyText, { color: colors.textMuted }]}>No students found</Text>
        ) : (
          filteredStudents.map((item) => (
            <View
              key={item.id}
              style={[
                styles.userCard,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
            >
              <View style={styles.userCardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.userName, { color: colors.textPrimary }]}>{item.name}</Text>
                  <Text style={[styles.userSub, { color: colors.textMuted }]}>
                    {item.rollNo || item.collegeId} • {item.department || 'CSE'} • Sec{' '}
                    {item.section || 'A'}
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.iconActionBtn, { backgroundColor: colors.absentBg }]}
                  onPress={() => handleDelete(item.id, item.name)}
                >
                  <Ionicons name="trash-outline" size={16} color={colors.absent} />
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* ADD TEACHER MODAL */}
      <Modal visible={modalType === 'teacher'} animationType="slide" transparent>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBackdrop }]}>
          <ScrollView contentContainerStyle={styles.modalScrollWrap} keyboardShouldPersistTaps="handled">
            <View style={[styles.modalCard, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Add Faculty</Text>

              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Name</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder="Dr. Ramesh Kumar"
                placeholderTextColor={colors.textMuted}
                value={tName}
                onChangeText={setTName}
              />

              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Faculty ID</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder={`${currentCollegeCode}-T-003`}
                placeholderTextColor={colors.textMuted}
                value={tCollegeId}
                onChangeText={setTCollegeId}
              />

              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Subject</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder="Operating Systems"
                placeholderTextColor={colors.textMuted}
                value={tSubject}
                onChangeText={setTSubject}
              />

              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Password</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder="teacher123"
                placeholderTextColor={colors.textMuted}
                value={tPassword}
                onChangeText={setTPassword}
              />

              <View style={styles.modalBtnRow}>
                <TouchableOpacity style={[styles.cancelBtn, { backgroundColor: colors.bgGlass }]} onPress={() => setModalType(null)}>
                  <Text style={[styles.cancelBtnText, { color: colors.textSecondary }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.accentBlue }]} onPress={handleAddTeacherSubmit} disabled={isSubmitting}>
                  {isSubmitting ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveBtnText}>Save</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* ADD STUDENT MODAL */}
      <Modal visible={modalType === 'student'} animationType="slide" transparent>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBackdrop }]}>
          <ScrollView contentContainerStyle={styles.modalScrollWrap} keyboardShouldPersistTaps="handled">
            <View style={[styles.modalCard, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Add Student</Text>

              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Name</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder="Vikram Rao"
                placeholderTextColor={colors.textMuted}
                value={sName}
                onChangeText={setSName}
              />

              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Roll Number</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder={`${currentCollegeCode}2105`}
                placeholderTextColor={colors.textMuted}
                value={sRollNo}
                onChangeText={setSRollNo}
              />

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Section</Text>
                  <TextInput
                    style={[styles.modalInput, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                    placeholder="A"
                    placeholderTextColor={colors.textMuted}
                    value={sSection}
                    onChangeText={setSSection}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Year</Text>
                  <TextInput
                    style={[styles.modalInput, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                    placeholder="3rd Year"
                    placeholderTextColor={colors.textMuted}
                    value={sYear}
                    onChangeText={setSYear}
                  />
                </View>
              </View>

              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Password</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder="student123"
                placeholderTextColor={colors.textMuted}
                value={sPassword}
                onChangeText={setSPassword}
              />

              <View style={styles.modalBtnRow}>
                <TouchableOpacity style={[styles.cancelBtn, { backgroundColor: colors.bgGlass }]} onPress={() => setModalType(null)}>
                  <Text style={[styles.cancelBtnText, { color: colors.textSecondary }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.accentPurple }]} onPress={handleAddStudentSubmit} disabled={isSubmitting}>
                  {isSubmitting ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveBtnText}>Save</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* ALLOCATE SECTION & SUBJECT MODAL */}
      <Modal visible={!!assignModalTeacher} animationType="slide" transparent>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBackdrop }]}>
          <ScrollView contentContainerStyle={styles.modalScrollWrap} keyboardShouldPersistTaps="handled">
            <View style={[styles.modalCard, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                {assignModalTeacher?.name}
              </Text>

              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Sections</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                {DEFAULT_SECTIONS.map((sec) => {
                  const selected = assignedSecs.includes(sec);
                  return (
                    <TouchableOpacity
                      key={sec}
                      onPress={() => handleToggleAssignSection(sec)}
                      style={[
                        styles.chipBtn,
                        {
                          backgroundColor: selected ? colors.accentBlue : colors.bgGlass,
                          borderColor: selected ? colors.accentBlue : colors.borderSubtle,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: selected ? '#FFF' : colors.textSecondary }}>
                        Sec {sec}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Subjects</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                {DEFAULT_SUBJECTS.map((subj) => {
                  const selected = assignedSubjs.includes(subj);
                  return (
                    <TouchableOpacity
                      key={subj}
                      onPress={() => handleToggleAssignSubject(subj)}
                      style={[
                        styles.chipBtn,
                        {
                          backgroundColor: selected ? colors.accentPurple : colors.bgGlass,
                          borderColor: selected ? colors.accentPurple : colors.borderSubtle,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '600', color: selected ? '#FFF' : colors.textSecondary }}>
                        {subj}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <TextInput
                  style={[styles.modalInput, { flex: 1, backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                  placeholder="Custom subject"
                  placeholderTextColor={colors.textMuted}
                  value={customSubjInput}
                  onChangeText={setCustomSubjInput}
                />
                <TouchableOpacity
                  style={{ backgroundColor: colors.accentBlue, paddingHorizontal: 14, borderRadius: 10, justifyContent: 'center' }}
                  onPress={handleAddCustomSubject}
                >
                  <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>Add</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.modalBtnRow}>
                <TouchableOpacity style={[styles.cancelBtn, { backgroundColor: colors.bgGlass }]} onPress={() => setAssignModalTeacher(null)}>
                  <Text style={[styles.cancelBtnText, { color: colors.textSecondary }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.present }]} onPress={handleSaveAssignmentsSubmit} disabled={isSubmitting}>
                  {isSubmitting ? <ActivityIndicator color="#FFF" /> : <Text style={styles.saveBtnText}>Save</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, gap: 12 },
  toastBanner: { paddingVertical: 10, paddingHorizontal: 16, alignItems: 'center' },
  toastText: { color: '#FFF', fontWeight: '700', fontSize: 13 },

  card: { borderRadius: 16, padding: 16, borderWidth: 1 },
  welcomeTitle: { fontSize: 19, fontWeight: '800' },
  statsRow: { flexDirection: 'row', alignItems: 'center', marginTop: 14, paddingTop: 14, borderTopWidth: 1 },
  statCol: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 19, fontWeight: '800' },
  statLabel: { fontSize: 11, marginTop: 2 },
  vDivider: { width: 1, height: 24 },

  actionRow: { flexDirection: 'row', gap: 10 },
  addBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
  },
  addBtnText: { color: '#FFF', fontWeight: '700', fontSize: 13 },

  tabContainer: { flexDirection: 'row', borderRadius: 12, padding: 4, borderWidth: 1 },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  tabText: { fontSize: 13, fontWeight: '700' },

  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13 },

  loadingWrap: { paddingVertical: 32, alignItems: 'center' },
  emptyText: { fontSize: 13, textAlign: 'center', paddingVertical: 24 },

  userCard: { borderRadius: 14, padding: 14, borderWidth: 1 },
  userCardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  userName: { fontSize: 15, fontWeight: '700' },
  userSub: { fontSize: 12, marginTop: 2 },
  iconActionBtn: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  allocText: { fontSize: 12, marginTop: 8 },

  modalOverlay: { flex: 1, justifyContent: 'center' },
  modalScrollWrap: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  modalCard: { borderRadius: 18, padding: 20, borderWidth: 1 },
  modalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 10 },
  fieldLabel: { fontSize: 12, fontWeight: '600', marginBottom: 5, marginTop: 10 },
  modalInput: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  modalBtnRow: { flexDirection: 'row', gap: 10, marginTop: 18 },
  cancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  cancelBtnText: { fontSize: 13, fontWeight: '700' },
  saveBtn: { flex: 1.5, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  saveBtnText: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  chipBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 9, borderWidth: 1 },
  secTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  ratePill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  lockMetaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  adminEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
});
