import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Modal,
  TextInput,
  Alert,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import HeaderBar from '../components/HeaderBar';
import BottomNavBar from '../components/BottomNavBar';
import BrandWatermark from '../components/BrandWatermark';
import TeacherCampusModal from '../components/campus/TeacherCampusModal';
import { useAuth } from '../context/AuthContext';
import { useAttendance } from '../context/AttendanceContext';
import { useTheme } from '../context/ThemeContext';
import { MOCK_SESSIONS, MOCK_YEARS } from '../data/mockData';
import {
  FACULTY_CUTOFF_LABEL,
  canEditAttendanceSession,
  canMarkAttendanceSlot,
  formatRemainingEditTime,
  getLocalDateString,
  getSessionSubmittedAtMs,
} from '../utils/attendancePolicy';

const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EMPTY_FACULTY_SCHEDULE = WEEK_DAYS.map((day) => ({ day, classes: [] }));

const isCellAssignedToTeacher = (cell, tIds, tName) => {
  if (!cell || !cell.subject) return false;
  const idMatch = cell.teacherId && tIds.has(String(cell.teacherId).trim());
  const nameMatch =
    cell.teacherName && tName && String(cell.teacherName).toLowerCase().trim() === tName;
  return Boolean(idMatch || nameMatch);
};

export default function TeacherDashboardScreen({ onNavigate }) {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const {
    sessions,
    liveTeacherSessions,
    sectionStudentsCache,
    subjectAttendanceCache,
    subscribeToSection,
    subscribeToSubjectAttendance,
    getAttendanceBySessionId,
    sendStudentAlert,
    timetables,
    collegeConfig,
  } = useAttendance();
  const { colors, themeMode, toggleTheme } = useTheme();

  const allocatedClasses = useMemo(() => {
    const list = [];
    const seen = new Set();

    const pushClass = (dept, year, sectionName, subject) => {
      const secClean = String(sectionName || '').trim();
      const yrClean = String(year || '').trim() || '3rd Year';
      const subClean = String(subject || '').trim();
      if (!secClean || !subClean) return;
      const key = `${secClean.toUpperCase()}_${yrClean.toUpperCase()}_${subClean.toUpperCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      list.push({
        key,
        department: String(dept || user?.department || 'CSE').toUpperCase().trim(),
        year: yrClean,
        section: secClean,
        subject: subClean,
      });
    };

    const tIds = new Set(
      [user?.id, user?.uid, user?.collegeId].filter(Boolean).map((v) => String(v).trim())
    );
    const tName = String(user?.name || '').toLowerCase().trim();

    (timetables || []).forEach((tt) => {
      const schedule = tt?.schedule || {};
      Object.values(schedule).forEach((entry) => {
        const cells = Array.isArray(entry)
          ? entry
          : entry && typeof entry === 'object'
          ? [entry]
          : [];
        cells.forEach((cell) => {
          if (isCellAssignedToTeacher(cell, tIds, tName)) {
            pushClass(tt.department || user?.department, tt.year, tt.section, cell.subject);
          }
        });
      });
    });

    return list;
  }, [user, timetables]);

  const assignedSections = useMemo(
    () => [...new Set(allocatedClasses.map((c) => c.section).filter(Boolean))],
    [allocatedClasses]
  );

  const assignedSubjects = useMemo(
    () => [...new Set(allocatedClasses.map((c) => c.subject).filter(Boolean))],
    [allocatedClasses]
  );

  const [activeBottomTab, setActiveBottomTab] = useState('home');

  const [form, setForm] = useState({
    department: user?.department || 'CSE',
    year: allocatedClasses[0]?.year || '3rd Year',
    section: assignedSections[0] || '',
    subject: assignedSubjects[0] || '',
    session: MOCK_SESSIONS[0],
    date: getLocalDateString(),
  });

  const [analysisSubject, setAnalysisSubject] = useState('');
  const [analysisSection, setAnalysisSection] = useState('');
  const [analysisYear, setAnalysisYear] = useState('');
  const [analysisFilter, setAnalysisFilter] = useState('all');
  const [alertSentMap, setAlertSentMap] = useState({});
  const [toastMessage, setToastMessage] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [campusModalTool, setCampusModalTool] = useState(null);

  const effectiveAnalysisSubject = assignedSubjects.includes(analysisSubject)
    ? analysisSubject
    : assignedSubjects[0] || '';

  const analysisAllocOptions = useMemo(() => {
    if (!effectiveAnalysisSubject) return [];
    const matched = allocatedClasses.filter(
      (c) => c.subject.toLowerCase() === effectiveAnalysisSubject.toLowerCase()
    );
    const seen = new Set();
    return matched.filter((row) => {
      const k = `${row.section.toUpperCase()}__${row.year.toUpperCase()}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [allocatedClasses, effectiveAnalysisSubject]);

  const matchedAnalysisAlloc =
    analysisAllocOptions.find(
      (o) =>
        o.section === analysisSection &&
        (!analysisYear || o.year === analysisYear)
    ) ||
    analysisAllocOptions[0] ||
    null;

  const effectiveAnalysisSection =
    matchedAnalysisAlloc?.section || assignedSections[0] || '';
  const effectiveAnalysisYear = matchedAnalysisAlloc?.year || '';

  const formYears = useMemo(() => {
    const yrs = [...new Set(allocatedClasses.map((c) => c.year).filter(Boolean))];
    return yrs.length > 0 ? yrs : MOCK_YEARS;
  }, [allocatedClasses]);

  const effectiveFormYear = formYears.includes(form.year) ? form.year : formYears[0] || '3rd Year';

  const formSections = useMemo(() => {
    if (allocatedClasses.length === 0) return assignedSections;
    const byYear = [
      ...new Set(
        allocatedClasses
          .filter((c) => c.year === effectiveFormYear)
          .map((c) => c.section)
          .filter(Boolean)
      ),
    ];
    return byYear.length > 0 ? byYear : assignedSections;
  }, [allocatedClasses, effectiveFormYear, assignedSections]);

  const effectiveFormSection = formSections.includes(form.section)
    ? form.section
    : formSections[0] || '';

  const formSubjects = useMemo(() => {
    if (allocatedClasses.length === 0) return assignedSubjects;
    const matched = [
      ...new Set(
        allocatedClasses
          .filter(
            (c) =>
              c.section === effectiveFormSection &&
              (!effectiveFormYear || c.year === effectiveFormYear)
          )
          .map((c) => c.subject)
          .filter(Boolean)
      ),
    ];
    return matched.length > 0 ? matched : assignedSubjects;
  }, [allocatedClasses, effectiveFormSection, effectiveFormYear, assignedSubjects]);

  const effectiveFormSubject = formSubjects.includes(form.subject)
    ? form.subject
    : formSubjects[0] || '';

  const effectiveFormDept =
    allocatedClasses.find(
      (c) =>
        c.section === effectiveFormSection &&
        c.subject === effectiveFormSubject &&
        (!effectiveFormYear || c.year === effectiveFormYear)
    )?.department ||
    user?.department ||
    'CSE';

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const today = getLocalDateString(nowMs);
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const currentRealDay = dayNames[new Date(nowMs).getDay()];
  const activeTodayName = currentRealDay === 'Sunday' ? 'Monday' : currentRealDay;

  const [selectedScheduleDay, setSelectedScheduleDay] = useState(activeTodayName);
  const [showEditTtModal, setShowEditTtModal] = useState(false);
  const [editTtForm, setEditTtForm] = useState({
    day: 'Monday',
    time: '09:00 - 10:00',
    subject: assignedSubjects[0] || 'Operating Systems',
    classSec: `CSE 3-${assignedSections[0] || 'A'}`,
    room: 'LH 105',
  });

  const liveFirestoreSchedule = useMemo(() => {
    if (!timetables || timetables.length === 0) return EMPTY_FACULTY_SCHEDULE;

    const cfg = collegeConfig || {
      startTime: '09:00',
      periodsPerDay: 7,
      periodDuration: 50,
      hasLunchBreak: true,
      lunchAfterPeriod: 4,
      lunchDuration: 45,
    };
    const timelineMap = {};
    let current = cfg.startTime || '09:00';

    const addMins = (t, mins) => {
      if (!t) return '';
      const [h, m] = t.split(':').map(Number);
      const total = h * 60 + m + mins;
      const newH = Math.floor(total / 60) % 24;
      const newM = total % 60;
      return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
    };

    for (let i = 1; i <= (cfg.periodsPerDay || 7); i++) {
      const end = addMins(current, cfg.periodDuration || 50);
      timelineMap[i] = `${current} - ${end}`;
      current = end;
      if (cfg.hasLunchBreak && i === cfg.lunchAfterPeriod) {
        current = addMins(current, cfg.lunchDuration || 45);
      }
    }

    const tIds = new Set(
      [user?.id, user?.uid, user?.collegeId].filter(Boolean).map((v) => String(v).trim())
    );
    const tName = String(user?.name || '').toLowerCase().trim();

    let hasCustom = false;
    const res = WEEK_DAYS.map((dayName) => {
      const classes = [];
      timetables.forEach((tt) => {
        const secName = tt.section || 'A';
        const schedule = tt.schedule || {};
        const dayCells = schedule[dayName] || [];
        dayCells.forEach((cell) => {
          if (isCellAssignedToTeacher(cell, tIds, tName)) {
            hasCustom = true;
            classes.push({
              time: timelineMap[cell.period] || `Period ${cell.period}`,
              subject: cell.subject,
              rawSubject: cell.subject,
              classSec: secName,
              rawSec: secName,
              year: tt.year || '3rd Year',
              department: tt.department || user?.department || 'CSE',
              room: `LH ${100 + (cell.period || 1)}`,
            });
          }
        });
      });
      return { day: dayName, classes };
    });

    return hasCustom ? res : EMPTY_FACULTY_SCHEDULE;
  }, [timetables, collegeConfig, user]);

  const [timetableData, setTimetableData] = useState(EMPTY_FACULTY_SCHEDULE);

  const activeScheduleData =
    timetables && timetables.length > 0 ? liveFirestoreSchedule : timetableData;

  const isViewingToday = selectedScheduleDay === currentRealDay;

  const activeDaySchedule =
    (activeScheduleData.find((d) => d.day === selectedScheduleDay) || { classes: [] }).classes;

  const getExistingSessionForClass = (cls) => {
    if (!cls) return null;
    const clsSubj = (cls.rawSubject || cls.subject || '').toLowerCase().trim();
    const clsSec = (cls.rawSec || cls.classSec || '')
      .replace(/.*-/, '')
      .toLowerCase()
      .trim();
    const clsTime = (cls.time || '').toLowerCase().trim();

    const allSessions = [...sessions, ...liveTeacherSessions];
    return (
      allSessions.find((s) => {
        if (s.date !== today) return false;
        const sSubj = (s.subject || '').toLowerCase().trim();
        const sSec = (s.section || '').replace(/.*-/, '').toLowerCase().trim();
        const sSession = (s.session || '').toLowerCase().trim();

        const secMatch = !sSec || !clsSec || sSec === clsSec;
        const yearMatchOk =
          !cls.year ||
          !s.year ||
          String(s.year).toLowerCase().replace(/\s+/g, '') ===
            String(cls.year).toLowerCase().replace(/\s+/g, '');
        const subjMatch =
          sSubj === clsSubj || sSubj.includes(clsSubj) || clsSubj.includes(sSubj);
        const timeMatch =
          !clsTime ||
          !sSession ||
          sSession === clsTime ||
          sSession.includes(clsTime.split(' ')[0]) ||
          clsTime.includes(sSession.split(' ')[0]);

        return secMatch && yearMatchOk && subjMatch && timeMatch;
      }) || null
    );
  };

  const buildEditableSessionPayload = async (existingSession, baseSessionInfo) => {
    let attendanceList = [];
    const existingAttMap = {};
    const rawList =
      (Array.isArray(existingSession.attendance) && existingSession.attendance.length > 0)
        ? existingSession.attendance
        : (Array.isArray(existingSession.students) && existingSession.students.length > 0)
        ? existingSession.students
        : [];

    if (rawList.length > 0) {
      attendanceList = rawList;
    } else if (existingSession.id && getAttendanceBySessionId) {
      try {
        attendanceList = await getAttendanceBySessionId(existingSession.id);
      } catch (e) {
        console.warn('Could not load session attendance rows:', e.message);
      }
    }

    attendanceList.forEach((rec) => {
      const sId = rec.studentId || rec.id;
      if (sId) existingAttMap[sId] = rec.status;
      if (rec.rollNo) existingAttMap[rec.rollNo] = rec.status;
    });

    const submittedAtMs = getSessionSubmittedAtMs(existingSession);

    return {
      ...baseSessionInfo,
      collegeCode:
        existingSession.collegeCode ||
        user?.selectedCollegeCode ||
        user?.collegeCode ||
        '',
      existingSessionId: existingSession.id || null,
      existingAttendance: existingAttMap,
      attendanceList,
      firstSubmittedAtMs: submittedAtMs,
      submittedAtMs,
      submittedAt: existingSession.submittedAt || null,
      teacherId: existingSession.teacherId || user?.uid || user?.id,
      teacherName: existingSession.teacherName || user?.name,
      isEdit: true,
    };
  };

  const handleMarkAttendanceForClass = async (cls) => {
    if (!isViewingToday) {
      Alert.alert(
        'Not Scheduled Today',
        `You can only mark attendance for ${currentRealDay}'s classes.`
      );
      return;
    }

    const existingSession = getExistingSessionForClass(cls);
    const baseSessionInfo = {
      ...form,
      department: cls.department || form.department,
      year: cls.year || form.year,
      collegeCode: user?.selectedCollegeCode || user?.collegeCode || '',
      subject:
        cls.rawSubject || cls.subject.replace(/ Lab$/i, '').replace(/ Mentorship$/i, ''),
      section: cls.rawSec || (cls.classSec ? cls.classSec.replace(/.*-/, '') : 'A'),
      session: cls.time || form.session,
      date: today,
    };

    if (existingSession) {
      const access = canEditAttendanceSession({
        session: existingSession,
        role: user?.role || 'teacher',
        nowMs,
      });
      if (!access.allowed) {
        Alert.alert(
          'Edit Window Closed',
          access.message ||
            `Same-day attendance edits close at ${FACULTY_CUTOFF_LABEL}. Contact your Admin for changes.`
        );
        return;
      }
      const editPayload = await buildEditableSessionPayload(existingSession, baseSessionInfo);
      setForm(editPayload);
      onNavigate('Attendance', editPayload);
      return;
    }

    const slotAccess = canMarkAttendanceSlot({
      date: today,
      slotTime: cls.time,
      role: user?.role || 'teacher',
      nowMs,
    });
    if (!slotAccess.allowed) {
      Alert.alert(
        slotAccess.reason === 'before_class_time' ? 'Class Not Started Yet' : 'Attendance Closed',
        slotAccess.message ||
          `Attendance is open from class start time until ${FACULTY_CUTOFF_LABEL}.`
      );
      return;
    }

    const freshInfo = {
      ...baseSessionInfo,
      existingSessionId: null,
      existingAttendance: {},
      attendanceList: [],
      isEdit: false,
    };
    setForm(freshInfo);
    onNavigate('Attendance', freshInfo);
  };

  const manualMatchSession = useMemo(() => {
    const allSessions = [...sessions, ...liveTeacherSessions];
    const targetDate = today;
    return (
      allSessions.find(
        (s) =>
          s.date === targetDate &&
          String(s.section || '').replace(/.*-/, '').toLowerCase().trim() ===
            String(effectiveFormSection || '').replace(/.*-/, '').toLowerCase().trim() &&
          String(s.subject || '').toLowerCase().trim() ===
            String(effectiveFormSubject || '').toLowerCase().trim() &&
          String(s.session || '').toLowerCase().trim() ===
            String(form.session || '').toLowerCase().trim()
      ) || null
    );
  }, [sessions, liveTeacherSessions, today, effectiveFormSection, effectiveFormSubject, form.session]);

  const manualSlotAccess = useMemo(() => {
    const role = user?.role || 'teacher';
    if (manualMatchSession) {
      return canEditAttendanceSession({ session: manualMatchSession, role, nowMs });
    }
    return canMarkAttendanceSlot({ date: today, slotTime: form.session, role, nowMs });
  }, [manualMatchSession, user?.role, today, form.session, nowMs]);

  const handleOpenManualSession = async () => {
    if (!effectiveFormSection || !effectiveFormSubject) {
      Alert.alert(
        'No Classes Assigned',
        'No section or subject is allocated to your account yet. Contact your HOD or College Admin.'
      );
      return;
    }

    const sessionPayloadBase = {
      ...form,
      department: effectiveFormDept,
      year: effectiveFormYear,
      section: effectiveFormSection,
      subject: effectiveFormSubject,
      date: today,
      collegeCode: user?.selectedCollegeCode || user?.collegeCode || '',
    };

    if (manualMatchSession) {
      if (!manualSlotAccess.allowed) {
        Alert.alert(
          'Edit Window Closed',
          manualSlotAccess.message ||
            `Same-day attendance edits close at ${FACULTY_CUTOFF_LABEL}. Contact your Admin for changes.`
        );
        return;
      }
      const editPayload = await buildEditableSessionPayload(
        manualMatchSession,
        sessionPayloadBase
      );
      onNavigate('Attendance', editPayload);
      return;
    }

    if (!manualSlotAccess.allowed) {
      Alert.alert(
        manualSlotAccess.reason === 'before_class_time' ? 'Slot Not Open Yet' : 'Attendance Closed',
        manualSlotAccess.message ||
          `Attendance can only be marked once the class starts and until ${FACULTY_CUTOFF_LABEL}.`
      );
      return;
    }

    onNavigate('Attendance', {
      ...sessionPayloadBase,
      existingSessionId: null,
      existingAttendance: {},
      attendanceList: [],
      isEdit: false,
    });
  };

  const renderClassAction = (item) => {
    if (!isViewingToday) {
      return (
        <View
          style={[
            styles.lockedStatusPill,
            { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle },
          ]}
        >
          <Ionicons name="calendar-outline" size={12} color={colors.textMuted} />
          <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textMuted }}>
            {selectedScheduleDay.slice(0, 3)} Only
          </Text>
        </View>
      );
    }

    const existingSession = getExistingSessionForClass(item);
    const isCompleted = !!existingSession;
    const presentCount =
      existingSession?.presentCount ??
      (existingSession?.attendance?.filter((a) => a.status === 'present').length ??
        existingSession?.students?.filter((a) => a.status === 'present').length ??
        0);

    if (!isCompleted) {
      const slotAccess = canMarkAttendanceSlot({
        date: today,
        slotTime: item.time,
        role: user?.role || 'teacher',
        nowMs,
      });

      if (!slotAccess.allowed) {
        const isBefore = slotAccess.reason === 'before_class_time';
        return (
          <TouchableOpacity
            style={[
              styles.lockedStatusPill,
              { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle },
            ]}
            onPress={() => handleMarkAttendanceForClass(item)}
            activeOpacity={0.75}
          >
            <Ionicons
              name={isBefore ? 'time-outline' : 'lock-closed-outline'}
              size={12}
              color={colors.textMuted}
            />
            <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textMuted }}>
              {isBefore ? `Opens ${slotAccess.opensLabel}` : `Closed (${FACULTY_CUTOFF_LABEL})`}
            </Text>
          </TouchableOpacity>
        );
      }

      return (
        <TouchableOpacity
          style={[styles.rowActionBtn, { backgroundColor: colors.accentBlue }]}
          onPress={() => handleMarkAttendanceForClass(item)}
          activeOpacity={0.85}
        >
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>Mark</Text>
            <Text style={{ fontSize: 10, fontWeight: '600', color: 'rgba(255,255,255,0.85)', marginTop: 1 }}>
              {formatRemainingEditTime(slotAccess.remainingMs)}
            </Text>
          </View>
        </TouchableOpacity>
      );
    }

    const editAccess = canEditAttendanceSession({
      session: existingSession,
      role: user?.role || 'teacher',
      nowMs,
    });

    if (editAccess.allowed) {
      return (
        <TouchableOpacity
          style={[
            styles.rowActionBtn,
            {
              backgroundColor: colors.presentBg,
              borderWidth: 1,
              borderColor: colors.presentBorder || colors.borderSubtle,
            },
          ]}
          onPress={() => handleMarkAttendanceForClass(item)}
          activeOpacity={0.85}
        >
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: colors.present }}>
              Edit ({presentCount}P)
            </Text>
            <Text style={{ fontSize: 10, fontWeight: '600', color: colors.textMuted, marginTop: 1 }}>
              {formatRemainingEditTime(editAccess.remainingMs)}
            </Text>
          </View>
        </TouchableOpacity>
      );
    }

    return (
      <View
        style={[
          styles.lockedStatusPill,
          { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle },
        ]}
      >
        <Ionicons name="lock-closed-outline" size={12} color={colors.textMuted} />
        <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textMuted }}>
          Marked ({presentCount}P)
        </Text>
      </View>
    );
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleSaveTtSlot = () => {
    setTimetableData((prev) =>
      prev.map((d) => {
        if (d.day === editTtForm.day) {
          return {
            ...d,
            classes: [
              ...d.classes.filter((c) => c.time !== editTtForm.time),
              {
                time: editTtForm.time,
                subject: editTtForm.subject,
                classSec: editTtForm.classSec,
                room: editTtForm.room,
              },
            ],
          };
        }
        return d;
      })
    );
    setShowEditTtModal(false);
    showToast(`Updated ${editTtForm.day} schedule`);
  };

  const todaySessions = sessions.filter((s) => s.date === today);
  const totalPresent = todaySessions.reduce(
    (acc, s) => acc + (s.attendance?.filter((a) => a.status === 'present').length || 0),
    0
  );

  const teacherTotalSessions = sessions.length;
  const teacherTotalStudentsMarked = sessions.reduce(
    (acc, s) => acc + (s.attendance?.length || 0),
    0
  );
  const teacherTotalPresentMarked = sessions.reduce(
    (acc, s) => acc + (s.attendance?.filter((a) => a.status === 'present').length || 0),
    0
  );
  const teacherAvgPct =
    teacherTotalStudentsMarked > 0
      ? Math.round((teacherTotalPresentMarked / teacherTotalStudentsMarked) * 100)
      : 0;

  const greetHour = new Date().getHours();
  const greeting =
    greetHour < 12 ? 'Good Morning' : greetHour < 17 ? 'Good Afternoon' : 'Good Evening';

  useEffect(() => {
    assignedSections.forEach((sec) => subscribeToSection(sec));
  }, [assignedSections, subscribeToSection]);

  useEffect(() => {
    if (effectiveAnalysisSection) subscribeToSection(effectiveAnalysisSection);
    if (effectiveAnalysisSubject && effectiveAnalysisSection) {
      subscribeToSubjectAttendance(effectiveAnalysisSubject, effectiveAnalysisSection);
    }
  }, [effectiveAnalysisSection, effectiveAnalysisSubject, subscribeToSection, subscribeToSubjectAttendance]);

  const firestoreSectionStudents = useMemo(() => {
    const raw = sectionStudentsCache[effectiveAnalysisSection] || [];
    if (!effectiveAnalysisYear) return raw;
    const targetYr = effectiveAnalysisYear.toLowerCase().replace(/\s+/g, '');
    return raw.filter((s) => {
      if (!s.year) return true;
      return String(s.year).toLowerCase().replace(/\s+/g, '') === targetYr;
    });
  }, [sectionStudentsCache, effectiveAnalysisSection, effectiveAnalysisYear]);

  const attKey = `${effectiveAnalysisSubject}||${effectiveAnalysisSection}`;
  const subjectAttRecords = useMemo(() => {
    const raw = subjectAttendanceCache[attKey] || [];
    if (!effectiveAnalysisYear) return raw;
    const targetYr = effectiveAnalysisYear.toLowerCase().replace(/\s+/g, '');
    return raw.filter((rec) => {
      if (!rec.year) return true;
      return String(rec.year).toLowerCase().replace(/\s+/g, '') === targetYr;
    });
  }, [subjectAttendanceCache, attKey, effectiveAnalysisYear]);

  const matchingSessions = useMemo(() => {
    const all = [...liveTeacherSessions, ...sessions];
    const seen = new Set();
    const targetYr = effectiveAnalysisYear
      ? effectiveAnalysisYear.toLowerCase().replace(/\s+/g, '')
      : '';
    return all.filter((s) => {
      if (seen.has(s.id)) return false;
      seen.add(s.id);
      const subMatch =
        !effectiveAnalysisSubject ||
        (s.subject &&
          s.subject.toLowerCase().trim() === effectiveAnalysisSubject.toLowerCase().trim());
      const secMatch =
        !effectiveAnalysisSection ||
        (s.section &&
          s.section.toLowerCase().trim() === effectiveAnalysisSection.toLowerCase().trim());
      const yrMatch =
        !targetYr ||
        !s.year ||
        String(s.year).toLowerCase().replace(/\s+/g, '') === targetYr;
      return subMatch && secMatch && yrMatch;
    });
  }, [liveTeacherSessions, sessions, effectiveAnalysisSubject, effectiveAnalysisSection, effectiveAnalysisYear]);

  const totalClasses = matchingSessions.length;

  const firestoreAttMap = useMemo(() => {
    const map = {};
    subjectAttRecords.forEach((rec) => {
      const key = rec.rollNo || rec.studentId || rec.name || 'unknown';
      if (!map[key]) map[key] = { attended: 0, total: 0 };
      map[key].total += 1;
      if (rec.status === 'present') map[key].attended += 1;
    });
    return map;
  }, [subjectAttRecords]);

  const sectionStudents = useMemo(() => {
    let studentList = firestoreSectionStudents;

    if (studentList.length === 0 && subjectAttRecords.length > 0) {
      const seen = new Set();
      studentList = subjectAttRecords
        .filter((r) => {
          const k = r.rollNo || r.name;
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        })
        .map((r) => ({
          id: r.studentId || r.rollNo,
          name: r.name,
          rollNo: r.rollNo,
          section: effectiveAnalysisSection,
        }));
    }

    return studentList.map((st) => {
      const key = st.rollNo || st.name || 'unknown';
      const firestoreAtt = firestoreAttMap[key];
      if (firestoreAtt) {
        return { ...st, total: firestoreAtt.total, attended: firestoreAtt.attended };
      }
      let attCount = 0;
      matchingSessions.forEach((sess) => {
        const rows =
          Array.isArray(sess.students) && sess.students.length > 0
            ? sess.students
            : sess.attendance || [];
        const rec = rows.find(
          (a) =>
            (st.rollNo && a.rollNo && String(a.rollNo).toUpperCase() === String(st.rollNo).toUpperCase()) ||
            (a.name && st.name && a.name.toLowerCase() === st.name.toLowerCase())
        );
        if (rec && rec.status === 'present') attCount++;
      });
      return { ...st, total: totalClasses, attended: attCount };
    });
  }, [
    firestoreSectionStudents,
    subjectAttRecords,
    firestoreAttMap,
    matchingSessions,
    totalClasses,
    effectiveAnalysisSection,
  ]);

  const todaySessionsForSubject = useMemo(
    () => matchingSessions.filter((s) => s.date === today),
    [matchingSessions, today]
  );

  const todaySubjectAttRecords = useMemo(
    () => subjectAttRecords.filter((rec) => rec.date === today),
    [subjectAttRecords, today]
  );

  const getTodayStudentStatus = useCallback(
    (st) => {
      if (todaySessionsForSubject.length === 0 && todaySubjectAttRecords.length === 0) {
        return { status: 'none', label: '' };
      }
      const stId = st.id ? String(st.id).trim() : '';
      const stRoll = String(st.rollNo || st.collegeId || '').toUpperCase().trim();
      const stName = String(st.name || '').toLowerCase().trim();
      const matchesStudent = (rec) => {
        if (!rec) return false;
        const rId = rec.studentId || rec.id ? String(rec.studentId || rec.id).trim() : '';
        const rRoll = String(rec.rollNo || rec.collegeId || '').toUpperCase().trim();
        const rName = String(rec.name || '').toLowerCase().trim();
        return (
          (stId && rId && stId === rId) ||
          (stRoll && rRoll && stRoll === rRoll) ||
          (stName && rName && stName === rName)
        );
      };

      let isPresent = false;
      let isAbsent = false;

      todaySessionsForSubject.forEach((sess) => {
        const rows =
          Array.isArray(sess.students) && sess.students.length > 0
            ? sess.students
            : Array.isArray(sess.attendance)
            ? sess.attendance
            : [];
        const rec = rows.find(matchesStudent);
        if (rec) {
          if (rec.status === 'present') isPresent = true;
          if (rec.status === 'absent') isAbsent = true;
        }
      });

      todaySubjectAttRecords.forEach((rec) => {
        if (matchesStudent(rec)) {
          if (rec.status === 'present') isPresent = true;
          if (rec.status === 'absent') isAbsent = true;
        }
      });

      if (isPresent) return { status: 'present', label: 'P' };
      if (isAbsent) return { status: 'absent', label: 'A' };
      return { status: 'none', label: '' };
    },
    [todaySessionsForSubject, todaySubjectAttRecords]
  );

  const todayAbsentStudents = useMemo(
    () => sectionStudents.filter((s) => getTodayStudentStatus(s).status === 'absent'),
    [sectionStudents, getTodayStudentStatus]
  );
  const lowAttendanceStudents = sectionStudents.filter(
    (s) => s.total > 0 && s.attended / s.total < 0.75
  );
  const safeAttendanceStudents = sectionStudents.filter(
    (s) => s.total > 0 && s.attended / s.total >= 0.75
  );
  const hasTodayMarked = todaySessionsForSubject.length > 0 || todaySubjectAttRecords.length > 0;

  const displayedStudents =
    analysisFilter === 'today_absent'
      ? todayAbsentStudents
      : analysisFilter === 'low'
      ? lowAttendanceStudents
      : analysisFilter === 'safe'
      ? safeAttendanceStudents
      : sectionStudents;

  const classAvgPct =
    sectionStudents.length > 0
      ? Math.round(
          sectionStudents.reduce((sum, s) => {
            const pct = s.total > 0 ? (s.attended / s.total) * 100 : 0;
            return sum + pct;
          }, 0) / sectionStudents.length
        )
      : 0;

  const handleSendAlert = async (student, pct, isTodayAbsent = false) => {
    const key = student?.id || student?.rollNo;
    if (!key) return;
    setAlertSentMap((prev) => ({ ...prev, [key]: true }));
    try {
      if (sendStudentAlert) {
        await sendStudentAlert({
          student,
          subject: effectiveAnalysisSubject,
          section: effectiveAnalysisSection,
          pct,
          isTodayAbsent,
          date: today,
        });
      }
      showToast(`Alert sent to ${student.name || 'student'}`);
    } catch (e) {
      console.warn('Send student alert failed:', e.message);
      showToast(`Saved reminder for ${student.name || 'student'}`);
    }
  };

  const handleCallGuardian = (st) => {
    const phone = st.parentPhone || st.phone;
    if (phone) {
      Linking.openURL(`tel:${phone.replace(/\s+/g, '')}`).catch(() => {
        Alert.alert(st.name || 'Guardian', phone);
      });
    } else {
      Alert.alert('No Phone', `No contact number registered for ${st.name || 'this student'}.`);
    }
  };

  const totalAssignedStudents = assignedSections.reduce(
    (total, sec) => total + (sectionStudentsCache[sec]?.length || 0),
    0
  );

  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const markedTodayCount = isViewingToday
    ? activeDaySchedule.filter((cls) => !!getExistingSessionForClass(cls)).length
    : 0;
  const markedTodayPct =
    activeDaySchedule.length > 0
      ? Math.round((markedTodayCount / activeDaySchedule.length) * 100)
      : 0;

  const teacherLiveNotifications = (() => {
    const items = [];
    const realTodayClasses =
      (activeScheduleData.find((d) => d.day === currentRealDay) || { classes: [] }).classes;

    realTodayClasses.forEach((cls) => {
      const existingSess = getExistingSessionForClass(cls);
      if (!existingSess) {
        const slotCheck = canMarkAttendanceSlot({
          date: today,
          slotTime: cls.time,
          role: user?.role || 'teacher',
          nowMs,
        });
        if (slotCheck.allowed) {
          items.push({
            id: `local:teacher_open_${today}_${cls.subject}_${cls.classSec}_${cls.time}`,
            type: 'open_slot',
            title: 'Roll Call Open',
            context: `${cls.subject} • Sec ${cls.classSec}`,
            message: `${cls.time} slot is open to mark attendance until ${FACULTY_CUTOFF_LABEL}.`,
            date: today,
            createdAtMs: nowMs,
            actionLabel: 'Mark Now',
            onPress: () => {
              setSelectedScheduleDay(currentRealDay);
              handleMarkAttendanceForClass(cls);
            },
          });
        }
      } else {
        const editCheck = canEditAttendanceSession({
          session: existingSess,
          role: user?.role || 'teacher',
          nowMs,
        });
        if (editCheck.allowed && editCheck.remainingMs > 0) {
          items.push({
            id: `local:teacher_edit_${today}_${cls.subject}_${cls.classSec}_${cls.time}`,
            type: 'info',
            title: 'Edit Window Active',
            context: `${cls.subject} • Sec ${cls.classSec}`,
            message: `${formatRemainingEditTime(editCheck.remainingMs)} for today's ${cls.time} session.`,
            date: today,
            actionLabel: 'Open Roster',
            onPress: () => {
              setSelectedScheduleDay(currentRealDay);
              handleMarkAttendanceForClass(cls);
            },
          });
        }
      }
    });

    if (todayAbsentStudents.length > 0 && effectiveAnalysisSubject && effectiveAnalysisSection) {
      items.push({
        id: `local:teacher_absent_${today}_${effectiveAnalysisSubject}_${effectiveAnalysisSection}_${todayAbsentStudents.length}`,
        type: 'absent_alert',
        title: `${todayAbsentStudents.length} Student${
          todayAbsentStudents.length === 1 ? '' : 's'
        } Absent Today`,
        context: `${effectiveAnalysisSubject} • Sec ${effectiveAnalysisSection}`,
        message: 'Review absent students or send parent & student alerts.',
        date: today,
        createdAtMs: nowMs,
        actionLabel: 'View Today Absent',
        onPress: () => {
          setAnalysisFilter('today_absent');
          setActiveBottomTab('analysis');
        },
      });
    }

    if (lowAttendanceStudents.length > 0 && effectiveAnalysisSubject && effectiveAnalysisSection) {
      items.push({
        id: `local:teacher_low_${today}_${effectiveAnalysisSubject}_${effectiveAnalysisSection}_${lowAttendanceStudents.length}`,
        type: 'low_attendance_alert',
        title: `${lowAttendanceStudents.length} Student${
          lowAttendanceStudents.length === 1 ? '' : 's'
        } Below 75%`,
        context: `${effectiveAnalysisSubject} • Sec ${effectiveAnalysisSection}`,
        message: 'Students need upcoming attendance to stay exam eligible.',
        date: today,
        actionLabel: 'View Below 75%',
        onPress: () => {
          setAnalysisFilter('low');
          setActiveBottomTab('analysis');
        },
      });
    }

    return items;
  })();

  return (
    <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
      <HeaderBar
        subtitle="Faculty"
        onLogout={() => {
          logout();
          onNavigate('Login');
        }}
        extraNotifications={teacherLiveNotifications}
        onNotificationPress={() => setActiveBottomTab('analysis')}
      />

      {toastMessage ? (
        <View
          style={[
            styles.toastContainer,
            { top: Math.max(insets.top + 60, 68), backgroundColor: colors.present },
          ]}
        >
          <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
          <Text style={styles.toastText}>{toastMessage}</Text>
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { backgroundColor: colors.bgPrimary }]}
        showsVerticalScrollIndicator={false}
      >
        {/* ══════ TAB 1: HOME ══════ */}
        {activeBottomTab === 'home' && (
          <View style={styles.sectionStack}>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
            >
              <View style={styles.greetingRow}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={[styles.greeting, { color: colors.textPrimary }]}>
                    {greeting}, {user?.name?.split(' ')[0] || 'Faculty'}
                  </Text>
                  <Text style={[styles.greetingSub, { color: colors.textMuted }]} numberOfLines={1}>
                    {assignedSubjects.length > 0
                      ? assignedSubjects.join(' • ')
                      : 'No subjects assigned yet'}
                  </Text>
                </View>
                <View style={[styles.dateChip, { backgroundColor: colors.bgGlass }]}>
                  <Text style={[styles.dateChipText, { color: colors.textSecondary }]}>
                    {todayLabel}
                  </Text>
                </View>
              </View>

              <View style={[styles.progressWrap, { borderTopColor: colors.borderSubtle }]}>
                <View style={styles.progressHeadRow}>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: colors.textSecondary }}>
                    {selectedScheduleDay === activeTodayName ? "Today's sessions" : `${selectedScheduleDay} classes`}
                  </Text>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: colors.accentBlue }}>
                    {markedTodayCount}/{activeDaySchedule.length} marked
                  </Text>
                </View>
                <View style={[styles.progressTrack, { backgroundColor: colors.bgGlass }]}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${markedTodayPct}%`, backgroundColor: colors.accentBlue },
                    ]}
                  />
                </View>
              </View>

              <View
                style={[
                  styles.statsTripleRow,
                  { borderTopColor: colors.borderSubtle },
                ]}
              >
                <View style={styles.statCol}>
                  <Text style={[styles.statNum, { color: colors.accentBlue }]}>
                    {activeDaySchedule.length}
                  </Text>
                  <Text style={[styles.statLbl, { color: colors.textMuted }]}>Classes</Text>
                </View>
                <View style={[styles.vDivider, { backgroundColor: colors.borderSubtle }]} />
                <View style={styles.statCol}>
                  <Text style={[styles.statNum, { color: colors.present }]}>{totalPresent}</Text>
                  <Text style={[styles.statLbl, { color: colors.textMuted }]}>Present Today</Text>
                </View>
                <View style={[styles.vDivider, { backgroundColor: colors.borderSubtle }]} />
                <View style={styles.statCol}>
                  <Text style={[styles.statNum, { color: colors.textPrimary }]}>
                    {totalAssignedStudents || '—'}
                  </Text>
                  <Text style={[styles.statLbl, { color: colors.textMuted }]}>Students</Text>
                </View>
              </View>
            </View>

            <View style={styles.quickActionsRow}>
              <TouchableOpacity
                style={[styles.quickActionPrimary, { backgroundColor: colors.accentBlue }]}
                onPress={() => setActiveBottomTab('attendance')}
                activeOpacity={0.85}
              >
                <Ionicons name="checkbox-outline" size={17} color="#FFFFFF" />
                <Text style={styles.quickActionPrimaryText}>Take Attendance</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.quickActionBtn,
                  { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
                ]}
                onPress={() => setActiveBottomTab('analysis')}
                activeOpacity={0.8}
              >
                <Ionicons name="bar-chart-outline" size={17} color={colors.accentBlue} />
                <Text style={[styles.quickActionText, { color: colors.textPrimary }]}>Analytics</Text>
              </TouchableOpacity>
            </View>

            {/* Campus Publishing & Approval Tools */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle, paddingVertical: 12 },
              ]}
            >
              <Text style={{ fontSize: 13, fontWeight: '700', color: colors.textPrimary, marginBottom: 8 }}>
                Campus Tools
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {[
                  { id: 'midMarks', label: 'Mid Marks', icon: 'bar-chart', color: colors.warning, bg: colors.warningBg },
                  { id: 'assignments', label: 'Assignments', icon: 'document-text', color: colors.absent, bg: colors.absentBg },
                  { id: 'circulars', label: 'Circulars', icon: 'megaphone', color: colors.accentBlue, bg: colors.accentBlueGlow },
                  { id: 'outings', label: 'Outings', icon: 'walk', color: colors.present, bg: colors.presentBg },
                ].map((tool) => (
                  <TouchableOpacity
                    key={tool.id}
                    activeOpacity={0.82}
                    onPress={() => setCampusModalTool(tool.id)}
                    style={{
                      width: '48.5%',
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      paddingHorizontal: 10,
                      paddingVertical: 9,
                      borderRadius: 11,
                      borderWidth: 1,
                      borderColor: colors.borderSubtle,
                      backgroundColor: colors.bgPrimary,
                    }}
                  >
                    <View
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: tool.bg,
                      }}
                    >
                      <Ionicons name={tool.icon} size={14} color={tool.color} />
                    </View>
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.textPrimary }} numberOfLines={1}>
                      {tool.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Full-width Day Selector */}
            <View style={styles.dayGridRow}>
              {WEEK_DAYS.map((dayName) => {
                const isSelected = selectedScheduleDay === dayName;
                const isToday = activeTodayName === dayName;
                return (
                  <TouchableOpacity
                    key={dayName}
                    style={[
                      styles.dayFlexPill,
                      {
                        backgroundColor: isSelected ? colors.accentBlue : colors.bgCard,
                        borderColor: isSelected
                          ? colors.accentBlue
                          : isToday
                          ? colors.accentBlueBorder
                          : colors.borderSubtle,
                      },
                    ]}
                    onPress={() => setSelectedScheduleDay(dayName)}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: isSelected
                          ? '#FFFFFF'
                          : isToday
                          ? colors.accentBlue
                          : colors.textSecondary,
                      }}
                    >
                      {dayName.slice(0, 3)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Schedule Card */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle, padding: 0, overflow: 'hidden' },
              ]}
            >
              {activeDaySchedule.map((item, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.classRow,
                      idx < activeDaySchedule.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: colors.borderSubtle,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.textMuted }}>
                        {item.time}
                      </Text>
                      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginTop: 2 }}>
                        {item.subject}
                      </Text>
                      <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
                        {item.classSec} • {item.room}
                      </Text>
                    </View>

                    {renderClassAction(item)}
                  </View>
                ))}
            </View>

            {lowAttendanceStudents.length > 0 && (
              <TouchableOpacity
                style={[
                  styles.alertStrip,
                  { backgroundColor: colors.absentBg, borderColor: colors.absentBorder },
                ]}
                onPress={() => {
                  setAnalysisFilter('low');
                  setActiveBottomTab('analysis');
                }}
                activeOpacity={0.85}
              >
                <Ionicons name="alert-circle-outline" size={17} color={colors.absent} />
                <Text style={{ fontSize: 12, fontWeight: '600', color: colors.absent, flex: 1 }}>
                  {lowAttendanceStudents.length} student{lowAttendanceStudents.length === 1 ? '' : 's'} below 75% in {effectiveAnalysisSubject} (Sec {effectiveAnalysisSection})
                </Text>
                <Ionicons name="chevron-forward" size={15} color={colors.absent} />
              </TouchableOpacity>
            )}

            <BrandWatermark />
          </View>
        )}

        {/* ══════ TAB 2: SESSION CONFIGURATOR ══════ */}
        {activeBottomTab === 'attendance' && (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
            ]}
          >
            <View style={styles.configHeaderRow}>
              <TouchableOpacity
                style={[styles.inlineBackBtn, { backgroundColor: colors.bgGlass }]}
                onPress={() => setActiveBottomTab('home')}
              >
                <Ionicons name="arrow-back" size={16} color={colors.textSecondary} />
              </TouchableOpacity>
              <Text style={[styles.configTitle, { color: colors.textPrimary }]}>
                New Attendance Session
              </Text>
            </View>

            <Text style={[styles.label, { color: colors.textSecondary }]}>Year</Text>
            <View style={styles.chipRow}>
              {formYears.map((y) => {
                const active = effectiveFormYear === y;
                return (
                  <TouchableOpacity
                    key={y}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.accentBlue : colors.bgGlass,
                        borderColor: active ? colors.accentBlue : colors.borderSubtle,
                      },
                    ]}
                    onPress={() => setForm({ ...form, year: y })}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? '#FFFFFF' : colors.textSecondary },
                      ]}
                    >
                      {y}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { color: colors.textSecondary }]}>Section</Text>
            {formSections.length === 0 ? (
              <Text style={{ fontSize: 12.5, color: colors.textMuted }}>
                No sections assigned yet. Contact your HOD / College Admin.
              </Text>
            ) : (
              <View style={styles.chipRow}>
                {formSections.map((s) => {
                  const active = effectiveFormSection === s;
                  return (
                    <TouchableOpacity
                      key={s}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.accentBlue : colors.bgGlass,
                          borderColor: active ? colors.accentBlue : colors.borderSubtle,
                        },
                      ]}
                      onPress={() => setForm({ ...form, section: s })}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? '#FFFFFF' : colors.textSecondary },
                        ]}
                      >
                        Sec {s}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <Text style={[styles.label, { color: colors.textSecondary }]}>Subject</Text>
            {formSubjects.length === 0 ? (
              <Text style={{ fontSize: 12.5, color: colors.textMuted }}>
                No subjects assigned for this section yet.
              </Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hScroll}>
                {formSubjects.map((subj) => {
                  const active = effectiveFormSubject === subj;
                  return (
                    <TouchableOpacity
                      key={subj}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.accentBlue : colors.bgGlass,
                          borderColor: active ? colors.accentBlue : colors.borderSubtle,
                        },
                      ]}
                      onPress={() => setForm({ ...form, subject: subj })}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? '#FFFFFF' : colors.textSecondary },
                        ]}
                      >
                        {subj}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            <Text style={[styles.label, { color: colors.textSecondary }]}>Slot</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hScroll}>
              {MOCK_SESSIONS.map((sess) => {
                const active = form.session === sess;
                return (
                  <TouchableOpacity
                    key={sess}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.accentBlue : colors.bgGlass,
                        borderColor: active ? colors.accentBlue : colors.borderSubtle,
                      },
                    ]}
                    onPress={() => setForm({ ...form, session: sess })}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? '#FFFFFF' : colors.textSecondary },
                      ]}
                    >
                      {sess}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {!manualSlotAccess.allowed && (
              <View
                style={[
                  styles.alertStrip,
                  {
                    backgroundColor: colors.absentBg,
                    borderColor: colors.absentBorder,
                    marginTop: 14,
                  },
                ]}
              >
                <Ionicons
                  name={
                    manualSlotAccess.reason === 'before_class_time'
                      ? 'time-outline'
                      : 'lock-closed-outline'
                  }
                  size={16}
                  color={colors.absent}
                />
                <Text style={{ flex: 1, fontSize: 12, fontWeight: '600', color: colors.absent }}>
                  {manualSlotAccess.message ||
                    `Attendance opens at class start time and closes at ${FACULTY_CUTOFF_LABEL}.`}
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={[
                styles.startBtn,
                {
                  backgroundColor: manualSlotAccess.allowed
                    ? manualMatchSession
                      ? colors.present
                      : colors.accentBlue
                    : colors.bgGlass,
                },
              ]}
              onPress={handleOpenManualSession}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.startBtnText,
                  !manualSlotAccess.allowed && { color: colors.textMuted },
                ]}
              >
                {!manualSlotAccess.allowed
                  ? manualSlotAccess.reason === 'before_class_time'
                    ? `Opens at ${manualSlotAccess.opensLabel}`
                    : `Closed at ${FACULTY_CUTOFF_LABEL}`
                  : manualMatchSession
                  ? `Edit Session (${formatRemainingEditTime(manualSlotAccess.remainingMs)})`
                  : 'Open Roster'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ══════ TAB 3: ANALYTICS ══════ */}
        {activeBottomTab === 'analysis' && (
          <View style={styles.sectionStack}>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
            >
              <Text style={[styles.cardHeading, { color: colors.textPrimary, marginBottom: 10 }]}>
                Class Analytics
              </Text>

              {assignedSubjects.length === 0 ? (
                <Text style={{ fontSize: 13, color: colors.textMuted, paddingVertical: 6 }}>
                  No subjects or sections are assigned to you yet. Once your HOD or College Admin allocates classes or timetable slots, they will appear here automatically.
                </Text>
              ) : (
                <>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hScroll}>
                    {assignedSubjects.map((sub) => {
                      const active = effectiveAnalysisSubject === sub;
                      return (
                        <TouchableOpacity
                          key={sub}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? colors.accentBlue : colors.bgGlass,
                              borderColor: active ? colors.accentBlue : colors.borderSubtle,
                            },
                          ]}
                          onPress={() => {
                            setAnalysisSubject(sub);
                            setAnalysisYear('');
                          }}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              { color: active ? '#FFFFFF' : colors.textSecondary },
                            ]}
                          >
                            {sub}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  <View style={[styles.chipRow, { marginTop: 10 }]}>
                    {analysisAllocOptions.map((opt) => {
                      const active =
                        effectiveAnalysisSection === opt.section &&
                        (!effectiveAnalysisYear || effectiveAnalysisYear === opt.year);
                      const sameSecCount = analysisAllocOptions.filter(
                        (o) => o.section === opt.section
                      ).length;
                      const chipLabel =
                        sameSecCount > 1 && opt.year
                          ? `Sec ${opt.section} (${opt.year})`
                          : `Sec ${opt.section}`;
                      return (
                        <TouchableOpacity
                          key={`${opt.section}_${opt.year}`}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? colors.accentBlueGlow : colors.bgGlass,
                              borderColor: active ? colors.accentBlue : colors.borderSubtle,
                            },
                          ]}
                          onPress={() => {
                            setAnalysisSection(opt.section);
                            setAnalysisYear(opt.year);
                          }}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              { color: active ? colors.accentBlue : colors.textSecondary },
                            ]}
                          >
                            {chipLabel}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

              <View
                style={[
                  styles.statsTripleRow,
                  { marginTop: 14, borderTopColor: colors.borderSubtle },
                ]}
              >
                <View style={styles.statCol}>
                  <Text style={[styles.statNum, { color: colors.accentBlue }]}>{totalClasses}</Text>
                  <Text style={[styles.statLbl, { color: colors.textMuted }]}>Sessions</Text>
                </View>
                <View style={[styles.vDivider, { backgroundColor: colors.borderSubtle }]} />
                <View style={styles.statCol}>
                  <Text style={[styles.statNum, { color: colors.present }]}>{classAvgPct}%</Text>
                  <Text style={[styles.statLbl, { color: colors.textMuted }]}>Average</Text>
                </View>
                <View style={[styles.vDivider, { backgroundColor: colors.borderSubtle }]} />
                <View style={styles.statCol}>
                  <Text style={[styles.statNum, { color: colors.absent }]}>
                    {lowAttendanceStudents.length}
                  </Text>
                  <Text style={[styles.statLbl, { color: colors.textMuted }]}>Below 75%</Text>
                </View>
              </View>
            </View>

            {/* Filter Row */}
            <View
              style={[
                styles.segmentBarWrap,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
            >
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.segmentScrollContent}
              >
                {[
                  { id: 'all', label: `All (${sectionStudents.length})` },
                  {
                    id: 'today_absent',
                    label: `Today Absent (${todayAbsentStudents.length})`,
                    tone: 'absent',
                  },
                  { id: 'low', label: `Low (${lowAttendanceStudents.length})` },
                  { id: 'safe', label: `Safe (${safeAttendanceStudents.length})` },
                ].map((f) => {
                  const active = analysisFilter === f.id;
                  const activeBg = f.tone === 'absent' ? colors.absent : colors.accentBlue;
                  const inactiveColor =
                    f.tone === 'absent' && todayAbsentStudents.length > 0
                      ? colors.absent
                      : colors.textSecondary;
                  return (
                    <TouchableOpacity
                      key={f.id}
                      style={[
                        styles.segmentItem,
                        active && { backgroundColor: activeBg },
                      ]}
                      onPress={() => setAnalysisFilter(f.id)}
                    >
                      <Text
                        numberOfLines={1}
                        style={{
                          fontSize: 12,
                          fontWeight: active ? '700' : '600',
                          color: active ? '#FFFFFF' : inactiveColor,
                        }}
                      >
                        {f.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* Student Roster */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle, paddingVertical: 8 },
              ]}
            >
              {displayedStudents.length === 0 ? (
                <View style={{ alignItems: 'center', paddingVertical: 24, paddingHorizontal: 12 }}>
                  <Text style={{ fontSize: 13, color: colors.textMuted, textAlign: 'center' }}>
                    {analysisFilter === 'today_absent'
                      ? hasTodayMarked
                        ? `No absent students today in ${effectiveAnalysisSubject} (Sec ${effectiveAnalysisSection})`
                        : `Today's attendance not marked yet for ${effectiveAnalysisSubject} (Sec ${effectiveAnalysisSection})`
                      : 'No matching students'}
                  </Text>
                </View>
              ) : (
                displayedStudents.map((st, idx) => {
                  const stTotal = st.total || 0;
                  const pct = stTotal > 0 ? Math.round((st.attended / stTotal) * 100) : 0;
                  const isLow = stTotal > 0 && pct < 75;
                  const stKey = st.id || st.rollNo;
                  const isAlertSent = alertSentMap[stKey];
                  const todayStatus = getTodayStudentStatus(st);
                  const isTodayAbsent = todayStatus.status === 'absent';
                  const showActions = isLow || isTodayAbsent;

                  return (
                    <View
                      key={st.id || st.rollNo}
                      style={[
                        styles.studentAnalysisRow,
                        idx < displayedStudents.length - 1 && {
                          borderBottomWidth: 1,
                          borderBottomColor: colors.borderSubtle,
                        },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 14, fontWeight: '700', color: colors.textPrimary }}>
                          {st.name || 'Student'}
                        </Text>
                        <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 1 }}>
                          {st.rollNo || 'N/A'} • {st.attended}/{stTotal} classes
                          {todayStatus.label ? (
                            <Text
                              style={{
                                fontWeight: '700',
                                color: isTodayAbsent ? colors.absent : colors.present,
                              }}
                            >
                              {` • Today: ${todayStatus.label}`}
                            </Text>
                          ) : null}
                        </Text>
                      </View>

                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {showActions && (
                          <>
                            <TouchableOpacity
                              style={[
                                styles.miniIconAction,
                                { backgroundColor: isAlertSent ? colors.bgGlass : colors.absentBg },
                              ]}
                              onPress={() => handleSendAlert(st, pct, isTodayAbsent)}
                              disabled={isAlertSent}
                            >
                              <Ionicons
                                name={isAlertSent ? 'checkmark' : 'notifications-outline'}
                                size={14}
                                color={isAlertSent ? colors.textMuted : colors.absent}
                              />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.miniIconAction, { backgroundColor: colors.accentBlueGlow }]}
                              onPress={() => handleCallGuardian(st)}
                            >
                              <Ionicons name="call-outline" size={14} color={colors.accentBlue} />
                            </TouchableOpacity>
                          </>
                        )}

                        <View
                          style={[
                            styles.pctBadge,
                            {
                              backgroundColor:
                                stTotal === 0
                                  ? colors.bgGlass
                                  : isLow
                                  ? colors.absentBg
                                  : colors.presentBg,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '700',
                              color:
                                stTotal === 0
                                  ? colors.textMuted
                                  : isLow
                                  ? colors.absent
                                  : colors.present,
                            }}
                          >
                            {stTotal === 0 ? '—' : `${pct}%`}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </View>
        )}

        {/* ══════ TAB 4: SCHEDULE ══════ */}
        {activeBottomTab === 'timetable' && (
          <View style={styles.sectionStack}>
            <View style={styles.ttTopBar}>
              <Text style={[styles.ttTitle, { color: colors.textPrimary }]}>Schedule</Text>
              <TouchableOpacity
                style={[styles.editSlotBtn, { backgroundColor: colors.accentBlueGlow }]}
                onPress={() => setShowEditTtModal(true)}
              >
                <Ionicons name="create-outline" size={14} color={colors.accentBlue} />
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.accentBlue }}>
                  Edit Slot
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.dayGridRow}>
              {WEEK_DAYS.map((dayName) => {
                const active = selectedScheduleDay === dayName;
                return (
                  <TouchableOpacity
                    key={dayName}
                    style={[
                      styles.dayFlexPill,
                      {
                        backgroundColor: active ? colors.accentBlue : colors.bgCard,
                        borderColor: active ? colors.accentBlue : colors.borderSubtle,
                      },
                    ]}
                    onPress={() => setSelectedScheduleDay(dayName)}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: active ? '#FFFFFF' : colors.textSecondary,
                      }}
                    >
                      {dayName.slice(0, 3)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle, padding: 0, overflow: 'hidden' },
              ]}
            >
              {activeDaySchedule.map((cls, index) => (
                  <View
                    key={index}
                    style={[
                      styles.classRow,
                      index < activeDaySchedule.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: colors.borderSubtle,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.textMuted }}>
                        {cls.time}
                      </Text>
                      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginTop: 2 }}>
                        {cls.subject}
                      </Text>
                      <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
                        {cls.classSec} • {cls.room}
                      </Text>
                    </View>

                    {renderClassAction(cls)}
                  </View>
                ))}
            </View>
          </View>
        )}

        {/* ══════ TAB 5: PROFILE ══════ */}
        {activeBottomTab === 'profile' && (
          <View style={styles.sectionStack}>
            <View
              style={[
                styles.profileCard,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
            >
              <View style={[styles.bigAvatar, { backgroundColor: colors.accentBlue }]}>
                <Text style={styles.bigAvatarText}>{user?.name?.charAt(0) || 'F'}</Text>
              </View>
              <Text style={[styles.bigName, { color: colors.textPrimary }]}>
                {user?.name || 'Faculty Member'}
              </Text>
              <Text style={[styles.bigRoll, { color: colors.textMuted }]}>
                {user?.collegeId || user?.uid || 'Faculty'} • {user?.selectedCollegeCode || user?.collegeCode || 'Campus'}
              </Text>
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
            >
              {[
                { label: 'Department', value: user?.department || '—' },
                {
                  label: 'Subjects',
                  value: assignedSubjects.length > 0 ? assignedSubjects.join(', ') : 'Not assigned',
                },
                {
                  label: 'Sections',
                  value: assignedSections.length > 0 ? assignedSections.join(', ') : 'Not assigned',
                },
                { label: 'Sessions Taken', value: String(teacherTotalSessions) },
                { label: 'Average Rate', value: `${teacherAvgPct}%` },
              ].map((item, idx, arr) => (
                <View
                  key={item.label}
                  style={[
                    styles.infoRow,
                    {
                      borderBottomColor: colors.borderSubtle,
                      borderBottomWidth: idx < arr.length - 1 ? 1 : 0,
                    },
                  ]}
                >
                  <Text style={[styles.infoLbl, { color: colors.textMuted }]}>{item.label}</Text>
                  <Text style={[styles.infoVal, { color: colors.textPrimary }]} numberOfLines={3}>
                    {item.value}
                  </Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              style={[
                styles.card,
                styles.settingRow,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
              onPress={toggleTheme}
              activeOpacity={0.75}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Ionicons
                  name={themeMode === 'dark' ? 'sunny-outline' : 'moon-outline'}
                  size={18}
                  color={colors.accentBlue}
                />
                <Text style={{ fontSize: 14, fontWeight: '600', color: colors.textPrimary }}>
                  {themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.logoutFullBtn,
                { backgroundColor: colors.absentBg, borderColor: colors.absentBorder },
              ]}
              onPress={() => {
                Alert.alert('Sign Out', 'Sign out of Knapsack?', [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Sign Out',
                    style: 'destructive',
                    onPress: () => {
                      logout();
                      onNavigate('Login');
                    },
                  },
                ]);
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.logoutFullText, { color: colors.absent }]}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      <BottomNavBar
        activeTab={activeBottomTab === 'attendance' ? 'home' : activeBottomTab}
        onSelectTab={setActiveBottomTab}
        role="teacher"
      />

      <TeacherCampusModal
        visible={Boolean(campusModalTool)}
        initialTool={campusModalTool || 'midMarks'}
        onClose={() => setCampusModalTool(null)}
        collegeCode={user?.selectedCollegeCode || user?.collegeCode || ''}
        teacher={user}
        allocatedClasses={allocatedClasses}
        sectionStudentsCache={sectionStudentsCache}
        onToast={showToast}
      />

      {/* EDIT TIMETABLE MODAL */}
      <Modal
        visible={showEditTtModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowEditTtModal(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBackdrop }]}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.bgPrimary,
                borderColor: colors.borderSubtle,
                paddingBottom: Math.max(insets.bottom + 14, 22),
              },
            ]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.borderSubtle }]}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Edit Slot</Text>
              <TouchableOpacity
                style={[styles.modalCloseBtn, { backgroundColor: colors.bgGlass }]}
                onPress={() => setShowEditTtModal(false)}
              >
                <Ionicons name="close" size={18} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 14 }}>
              <Text style={[styles.label, { color: colors.textSecondary, marginTop: 0 }]}>Day</Text>
              <View style={styles.chipRow}>
                {WEEK_DAYS.map((d) => {
                  const active = editTtForm.day === d;
                  return (
                    <TouchableOpacity
                      key={d}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.accentBlue : colors.bgGlass,
                          borderColor: active ? colors.accentBlue : colors.borderSubtle,
                        },
                      ]}
                      onPress={() => setEditTtForm({ ...editTtForm, day: d })}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? '#FFFFFF' : colors.textSecondary },
                        ]}
                      >
                        {d.slice(0, 3)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.label, { color: colors.textSecondary }]}>Time</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hScroll}>
                {['09:00 - 10:00', '10:00 - 11:00', '11:15 - 12:15', '02:00 - 03:00', '02:00 - 04:00'].map((t) => {
                  const active = editTtForm.time === t;
                  return (
                    <TouchableOpacity
                      key={t}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.accentBlue : colors.bgGlass,
                          borderColor: active ? colors.accentBlue : colors.borderSubtle,
                        },
                      ]}
                      onPress={() => setEditTtForm({ ...editTtForm, time: t })}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? '#FFFFFF' : colors.textSecondary },
                        ]}
                      >
                        {t}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={[styles.label, { color: colors.textSecondary }]}>Subject</Text>
              <TextInput
                style={[
                  styles.inputField,
                  { backgroundColor: colors.bgCard, color: colors.textPrimary, borderColor: colors.borderSubtle },
                ]}
                value={editTtForm.subject}
                onChangeText={(txt) => setEditTtForm({ ...editTtForm, subject: txt })}
                placeholder="Subject Name"
                placeholderTextColor={colors.textMuted}
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>Room</Text>
              <TextInput
                style={[
                  styles.inputField,
                  { backgroundColor: colors.bgCard, color: colors.textPrimary, borderColor: colors.borderSubtle },
                ]}
                value={editTtForm.room}
                onChangeText={(txt) => setEditTtForm({ ...editTtForm, room: txt })}
                placeholder="Room"
                placeholderTextColor={colors.textMuted}
              />

              <TouchableOpacity
                style={[styles.startBtn, { backgroundColor: colors.accentBlue, marginTop: 6 }]}
                onPress={handleSaveTtSlot}
                activeOpacity={0.85}
              >
                <Text style={styles.startBtnText}>Save</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 24 },
  sectionStack: { gap: 12 },

  toastContainer: {
    position: 'absolute',
    left: 16,
    right: 16,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
    zIndex: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  toastText: { color: '#FFF', fontSize: 13, fontWeight: '700', flex: 1 },

  card: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  greeting: { fontSize: 19, fontWeight: '800', letterSpacing: -0.2 },
  greetingSub: { fontSize: 12, marginTop: 2 },
  dateChip: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  dateChipText: { fontSize: 11, fontWeight: '600' },
  progressWrap: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, gap: 6 },
  progressHeadRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
  statsTripleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  statCol: { flex: 1, alignItems: 'center' },
  statNum: { fontSize: 18, fontWeight: '800' },
  statLbl: { fontSize: 11, marginTop: 2 },
  vDivider: { width: 1, height: 24 },

  quickActionsRow: { flexDirection: 'row', gap: 10 },
  quickActionPrimary: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12,
    borderRadius: 12,
  },
  quickActionPrimaryText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  quickActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  quickActionText: { fontSize: 13, fontWeight: '700' },

  dayGridRow: { flexDirection: 'row', gap: 6 },
  dayFlexPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },

  classRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  rowActionBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  lockedStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },

  alertStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },

  configHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  inlineBackBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  configTitle: { fontSize: 16, fontWeight: '800' },

  label: { fontSize: 12, fontWeight: '600', marginTop: 10, marginBottom: 6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hScroll: { flexDirection: 'row', gap: 8 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontWeight: '600' },

  startBtn: {
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 18,
  },
  startBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },

  cardHeading: { fontSize: 16, fontWeight: '800' },
  segmentBarWrap: {
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
  },
  segmentScrollContent: {
    flexGrow: 1,
    flexDirection: 'row',
    gap: 4,
  },
  segmentItem: {
    flexGrow: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },

  studentAnalysisRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    gap: 10,
  },
  miniIconAction: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pctBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },

  ttTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ttTitle: { fontSize: 20, fontWeight: '800' },
  editSlotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },

  profileCard: {
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
  },
  bigAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  bigAvatarText: { fontSize: 26, fontWeight: '800', color: '#FFF' },
  bigName: { fontSize: 19, fontWeight: '800' },
  bigRoll: { fontSize: 13, marginTop: 2 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 11, gap: 12 },
  infoLbl: { fontSize: 13 },
  infoVal: { fontSize: 13, fontWeight: '600', maxWidth: '60%', textAlign: 'right' },
  settingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logoutFullBtn: { borderWidth: 1, borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  logoutFullText: { fontSize: 14, fontWeight: '700' },

  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 18,
    maxHeight: '84%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputField: { borderRadius: 11, padding: 11, borderWidth: 1, fontSize: 14 },
});
