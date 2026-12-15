import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import {
  submitSession,
  getAttendanceBySessionId,
  subscribeStudentAttendance,
  subscribeStudentNotifications,
  subscribeCollegeConfig,
  subscribeCollegeTimetables,
  subscribeTeacherAllSessions,
  subscribeStudentsBySection,
  subscribeSubjectSectionAttendance,
  markNotificationRead as firestoreMarkRead,
} from '../firebase/attendanceService';
import { getSessionSubmittedAtMs } from '../utils/attendancePolicy';
import { useAuth } from './AuthContext';

const AttendanceContext = createContext(null);
export const useAttendance = () => useContext(AttendanceContext);

export const AttendanceProvider = ({ children }) => {
  const { user } = useAuth();

  // For teacher: locally track submitted sessions (for same-session stats)
  const [localSessions, setLocalSessions] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  // For teacher: live Firestore sessions (all sessions ever submitted by this teacher)
  const [liveTeacherSessions, setLiveTeacherSessions] = useState([]);

  // For student & teacher: live Firestore data
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [timetables, setTimetables] = useState([]);
  const [collegeConfig, setCollegeConfig] = useState(null);
  const [loading, setLoading] = useState(false);

  // For teacher analysis: real students from Firestore
  // key: section string → value: array of student user objects
  const [sectionStudentsCache, setSectionStudentsCache] = useState({});
  // For teacher analysis: attendance records per subject+section
  // key: 'subject||section' → array of attendance records
  const [subjectAttendanceCache, setSubjectAttendanceCache] = useState({});

  // Subscription cleanup refs
  const unsubAttRef = useRef(null);
  const unsubNotifRef = useRef(null);
  const unsubConfigRef = useRef(null);
  const unsubTTRef = useRef(null);
  const unsubTeacherSessionsRef = useRef(null);
  // Dynamic section/subject listeners cleanup
  const sectionSubRefs = useRef({});
  const subjectAttSubRefs = useRef({});

  const collegeCode = user?.selectedCollegeCode || user?.collegeCode || '';

  // Live subscription to collegeConfig & timetables for all users
  useEffect(() => {
    if (!collegeCode) return;

    unsubConfigRef.current = subscribeCollegeConfig(collegeCode, (cfg) => {
      setCollegeConfig(cfg);
    });

    unsubTTRef.current = subscribeCollegeTimetables(collegeCode, (list) => {
      setTimetables(list);
    });

    return () => {
      if (unsubConfigRef.current) { unsubConfigRef.current(); unsubConfigRef.current = null; }
      if (unsubTTRef.current) { unsubTTRef.current(); unsubTTRef.current = null; }
    };
  }, [collegeCode]);

  // Live Firestore sessions for teacher (all submitted, not just local)
  useEffect(() => {
    if (user?.role !== 'teacher' || !user?.uid) {
      setLiveTeacherSessions([]);
      return;
    }
    if (unsubTeacherSessionsRef.current) unsubTeacherSessionsRef.current();
    unsubTeacherSessionsRef.current = subscribeTeacherAllSessions(user.uid, (sessions) => {
      setLiveTeacherSessions(sessions);
    });
    return () => {
      if (unsubTeacherSessionsRef.current) { unsubTeacherSessionsRef.current(); unsubTeacherSessionsRef.current = null; }
    };
  }, [user?.uid, user?.role]);

  /**
   * Teacher: subscribe to all students in a section (on-demand, cached).
   * Caller passes section string; returns unsubscribe.
   */
  const subscribeToSection = useCallback((section) => {
    if (!section) return () => {};
    const collegeCode = user?.selectedCollegeCode || user?.collegeCode || '';
    if (!collegeCode || sectionSubRefs.current[section]) return () => {}; // already subscribed
    const unsub = subscribeStudentsBySection(collegeCode, section, (students) => {
      setSectionStudentsCache(prev => ({ ...prev, [section]: students }));
    });
    sectionSubRefs.current[section] = unsub;
    return unsub;
  }, [user]);

  /**
   * Teacher: subscribe to all attendance records for a subject+section combo.
   */
  const subscribeToSubjectAttendance = useCallback((subject, section) => {
    if (!subject || !section) return () => {};
    const key = `${subject}||${section}`;
    if (subjectAttSubRefs.current[key]) return () => {}; // already subscribed
    const unsub = subscribeSubjectSectionAttendance(subject, section, (records) => {
      setSubjectAttendanceCache(prev => ({ ...prev, [key]: records }));
    });
    subjectAttSubRefs.current[key] = unsub;
    return unsub;
  }, []);

  // When student logs in → subscribe to their Firestore data
  // effectiveRollNo: prefer user.rollNo, fall back to user.collegeId
  useEffect(() => {
    const effectiveRollNo = user?.rollNo || user?.collegeId || '';

    if (user?.role === 'student' && effectiveRollNo) {
      setLoading(true);

      // Unsubscribe previous if any
      if (unsubAttRef.current) { unsubAttRef.current(); unsubAttRef.current = null; }
      if (unsubNotifRef.current) { unsubNotifRef.current(); unsubNotifRef.current = null; }

      // Attendance records — try primary rollNo first
      unsubAttRef.current = subscribeStudentAttendance(effectiveRollNo, (records) => {
        setAttendanceRecords(records);
        setLoading(false);
      });

      // If rollNo differs from collegeId, also subscribe via collegeId to catch both variants
      if (user?.rollNo && user?.collegeId && user.rollNo !== user.collegeId) {
        const unsubAlt = subscribeStudentAttendance(user.collegeId, (altRecords) => {
          setAttendanceRecords(prev => {
            const existingIds = new Set(prev.map(r => r.id));
            const newOnly = altRecords.filter(r => !existingIds.has(r.id));
            if (newOnly.length === 0) return prev;
            const merged = [...prev, ...newOnly].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
            return merged;
          });
        });
        // Store alt unsub so we can clean it up
        const origUnsub = unsubAttRef.current;
        unsubAttRef.current = () => { origUnsub?.(); unsubAlt?.(); };
      }

      // Notifications
      unsubNotifRef.current = subscribeStudentNotifications(effectiveRollNo, (notifs) => {
        setNotifications(notifs);
      });
    }

    // Cleanup on logout / user change
    return () => {
      if (unsubAttRef.current) { unsubAttRef.current(); unsubAttRef.current = null; }
      if (unsubNotifRef.current) { unsubNotifRef.current(); unsubNotifRef.current = null; }
      setAttendanceRecords([]);
      setNotifications([]);
      setLoading(false);
    };
  }, [user?.uid, user?.role, user?.rollNo, user?.collegeId]);

  /**
   * Teacher submits attendance — writes to Firestore.
   */
  const submitAttendance = useCallback(async (sessionInfo, attendanceList) => {
    setSubmitting(true);
    try {
      const actorRole = String(user?.role || 'teacher').toLowerCase();
      const college =
        sessionInfo.collegeCode ||
        user?.selectedCollegeCode ||
        user?.collegeCode ||
        '';
      const existingSubmittedMs = getSessionSubmittedAtMs(sessionInfo);
      const preservedSubmittedMs =
        sessionInfo.isEdit && existingSubmittedMs
          ? existingSubmittedMs
          : Date.now();

      const sessionId = await submitSession(
        {
          ...sessionInfo,
          collegeCode: college,
          teacherId: sessionInfo.teacherId || user?.uid || user?.id,
          teacherName: sessionInfo.teacherName || user?.name,
          editedByRole: actorRole,
          editedByName: user?.name || '',
        },
        attendanceList
      );

      // Keep locally for teacher dashboard today's sessions without resetting the 10h clock
      const newSession = {
        id: sessionId,
        ...sessionInfo,
        collegeCode: college,
        attendance: attendanceList,
        students: attendanceList,
        firstSubmittedAtMs: preservedSubmittedMs,
        submittedAtMs: preservedSubmittedMs,
        submittedAt:
          sessionInfo.isEdit && sessionInfo.submittedAt
            ? sessionInfo.submittedAt
            : new Date(preservedSubmittedMs).toISOString(),
        lastEditedAtMs: sessionInfo.isEdit ? Date.now() : undefined,
        lastEditedByRole: sessionInfo.isEdit ? actorRole : undefined,
      };
      setLocalSessions(prev => {
        const existingIdx = prev.findIndex(s =>
          s.id === sessionId ||
          (s.date === sessionInfo.date && s.section === sessionInfo.section && s.subject === sessionInfo.subject && s.session === sessionInfo.session)
        );
        if (existingIdx >= 0) {
          const prevSess = prev[existingIdx];
          const prevMs = getSessionSubmittedAtMs(prevSess) || preservedSubmittedMs;
          const updated = [...prev];
          updated[existingIdx] = {
            ...newSession,
            firstSubmittedAtMs: prevMs,
            submittedAtMs: prevMs,
            submittedAt: prevSess.submittedAt || newSession.submittedAt,
          };
          return updated;
        }
        return [newSession, ...prev];
      });
      return newSession;
    } finally {
      setSubmitting(false);
    }
  }, [user]);

  // ─── Derived data for student dashboard (100% live) ───────────

  /** Subject-wise attendance map: { 'Data Structures': { total, attended } } */
  const getStudentAttendance = useCallback((rollNo) => {
    const map = {};
    attendanceRecords.forEach(rec => {
      if (!map[rec.subject]) map[rec.subject] = { total: 0, attended: 0 };
      map[rec.subject].total += 1;
      if (rec.status === 'present') map[rec.subject].attended += 1;
    });
    return map;
  }, [attendanceRecords]);

  /** Calendar map: { 'YYYY-MM-DD': 'present' | 'absent' | 'mixed' } */
  const getStudentCalendar = useCallback((rollNo) => {
    const cal = {};
    attendanceRecords.forEach(rec => {
      if (!rec.date) return;
      const existing = cal[rec.date];
      if (!existing) {
        cal[rec.date] = rec.status;
      } else if (existing !== rec.status) {
        cal[rec.date] = 'mixed';
      }
    });
    return cal;
  }, [attendanceRecords]);

  /** Last 10 sessions for student */
  const getStudentSessions = useCallback((rollNo) => {
    return attendanceRecords.slice(0, 10).map(rec => ({
      id: rec.id,
      subject: rec.subject,
      session: rec.session,
      date: rec.date,
      attendance: [{ rollNo, status: rec.status }],
    }));
  }, [attendanceRecords]);

  /** Notifications for this student */
  const getStudentNotifications = useCallback((rollNo) => {
    return notifications;
  }, [notifications]);

  const markNotificationRead = useCallback(async (notifId) => {
    // Optimistic update
    setNotifications(prev =>
      prev.map(n => n.id === notifId ? { ...n, read: true } : n)
    );
    // Persist to Firestore
    await firestoreMarkRead(notifId);
  }, []);

  return (
    <AttendanceContext.Provider value={{
      // Teacher
      sessions: localSessions,
      liveTeacherSessions,
      sectionStudentsCache,
      subjectAttendanceCache,
      subscribeToSection,
      subscribeToSubjectAttendance,
      submitAttendance,
      getAttendanceBySessionId,
      submitting,
      // Timetable & Config
      timetables,
      collegeConfig,
      // Student
      loading,
      attendanceRecords,
      notifications,
      getStudentAttendance,
      getStudentCalendar,
      getStudentSessions,
      getStudentNotifications,
      markNotificationRead,
    }}>
      {children}
    </AttendanceContext.Provider>
  );
};

