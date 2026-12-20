import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  db,
  collection,
  doc,
  getDoc,
  getDocs,
  updateDoc,
  onSnapshot,
  query,
  where,
  writeBatch,
  serverTimestamp,
} from '../firebase';
import { useAuth } from './AuthContext';
import {
  FACULTY_CUTOFF_LABEL,
  canEditAttendanceSession,
  canMarkAttendanceSlot,
  getSessionSubmittedAtMs,
} from '../utils/attendancePolicy';

const DEFAULT_ATTENDANCE_CONTEXT = {
  sessions: [],
  liveTeacherSessions: [],
  submitAttendance: async () => null,
  getAttendanceBySessionId: async () => [],
  submitting: false,
  loading: false,
  attendanceRecords: [],
  notifications: [],
  timetables: [],
  collegeConfig: null,
  getStudentAttendance: () => ({}),
  markNotificationRead: async () => {},
};

const AttendanceContext = import.meta.hot?.data?.AttendanceContext || createContext(DEFAULT_ATTENDANCE_CONTEXT);
if (import.meta.hot) {
  import.meta.hot.data.AttendanceContext = AttendanceContext;
}
export const useAttendance = () => useContext(AttendanceContext) || DEFAULT_ATTENDANCE_CONTEXT;

export const AttendanceProvider = ({ children }) => {
  const { user } = useAuth();

  // Teacher: live Firestore sessions & optimistic sessions submitted this session
  const [sessions, setSessions] = useState([]);
  const [liveTeacherSessions, setLiveTeacherSessions] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  // Student & Teacher live timetable & config data
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [timetables, setTimetables] = useState([]);
  const [collegeConfig, setCollegeConfig] = useState(null);
  const [loading, setLoading] = useState(false);

  const unsubAttRef = useRef(null);
  const unsubNotifRef = useRef(null);
  const unsubTTRef = useRef(null);
  const unsubConfigRef = useRef(null);
  const unsubTeacherSessionsRef = useRef(null);

  const collegeCode = user?.selectedCollegeCode || user?.collegeCode || '';

  // Live subscription to collegeConfig & timetables for all logged in users
  useEffect(() => {
    if (!collegeCode) return;

    // College Config Listener
    const configRef = doc(db, 'collegeConfig', collegeCode);
    unsubConfigRef.current = onSnapshot(configRef, snap => {
      if (snap.exists()) {
        setCollegeConfig(snap.data());
      } else {
        setCollegeConfig({
          startTime: '09:00',
          periodsPerDay: 7,
          periodDuration: 50,
          hasLunchBreak: true,
          lunchAfterPeriod: 4,
          lunchDuration: 45,
        });
      }
    }, err => console.warn('Config subscription error:', err.message));

    // Timetables Listener (all section timetables for college)
    const ttQuery = query(collection(db, 'timetables'), where('collegeCode', '==', collegeCode));
    unsubTTRef.current = onSnapshot(ttQuery, snap => {
      const ttList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setTimetables(ttList);
    }, err => console.warn('Timetables subscription error:', err.message));

    return () => {
      if (unsubConfigRef.current) { unsubConfigRef.current(); unsubConfigRef.current = null; }
      if (unsubTTRef.current) { unsubTTRef.current(); unsubTTRef.current = null; }
    };
  }, [collegeCode]);

  // Live Firestore sessions for logged-in faculty member
  useEffect(() => {
    const teacherIdentifiers = [user?.uid, user?.id, user?.collegeId]
      .filter(Boolean)
      .map((v) => String(v).trim());

    if (user?.role !== 'teacher' || teacherIdentifiers.length === 0) {
      setLiveTeacherSessions([]);
      return;
    }

    if (unsubTeacherSessionsRef.current) {
      unsubTeacherSessionsRef.current();
      unsubTeacherSessionsRef.current = null;
    }

    const q = query(collection(db, 'sessions'), where('collegeCode', '==', collegeCode));
    unsubTeacherSessionsRef.current = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((s) => {
            if (s.teacherId && teacherIdentifiers.includes(String(s.teacherId).trim())) {
              return true;
            }
            if (
              s.teacherName &&
              user?.name &&
              s.teacherName.toLowerCase().trim() === user.name.toLowerCase().trim()
            ) {
              return true;
            }
            return false;
          })
          .sort((a, b) => (getSessionSubmittedAtMs(b) || 0) - (getSessionSubmittedAtMs(a) || 0));
        setLiveTeacherSessions(list);
      },
      (err) => {
        console.warn('Teacher sessions subscription error:', err.message);
        setLiveTeacherSessions([]);
      }
    );

    return () => {
      if (unsubTeacherSessionsRef.current) {
        unsubTeacherSessionsRef.current();
        unsubTeacherSessionsRef.current = null;
      }
    };
  }, [user?.role, user?.uid, user?.id, user?.collegeId, user?.name, collegeCode]);

  // Subscribe to live student data when student logs in
  useEffect(() => {
    if (user?.role === 'student' && (user?.rollNo || user?.collegeId)) {
      const rollNo = user.rollNo || user.collegeId;
      setLoading(true);

      // Live attendance records (no orderBy = no composite index needed)
      const attQ = query(
        collection(db, 'attendance'),
        where('rollNo', '==', rollNo)
      );
      unsubAttRef.current = onSnapshot(attQ, snap => {
        // Sort client-side by date desc
        const records = snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        setAttendanceRecords(records);
        setLoading(false);
      }, err => {
        console.warn('attendance subscription error:', err.message);
        setLoading(false);
      });

      // Live notifications (no orderBy = no composite index needed)
      const notifQ = query(
        collection(db, 'notifications'),
        where('rollNo', '==', rollNo)
      );
      unsubNotifRef.current = onSnapshot(notifQ, snap => {
        const notifs = snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        setNotifications(notifs);
      }, err => {
        console.warn('notifications subscription error:', err.message);
      });
    }

    return () => {
      if (unsubAttRef.current) { unsubAttRef.current(); unsubAttRef.current = null; }
      if (unsubNotifRef.current) { unsubNotifRef.current(); unsubNotifRef.current = null; }
      setAttendanceRecords([]);
      setNotifications([]);
      setLoading(false);
    };
  }, [user?.uid, user?.role, user?.rollNo, user?.collegeId]);

  /**
   * Teacher or Admin submits/updates attendance — writes to Firestore.
   * Preserves original submission timestamp and enforces class start time + 6:30 PM same-day faculty cutoff.
   */
  const submitAttendance = useCallback(async (sessionInfo, attendanceListArg) => {
    setSubmitting(true);
    try {
      const attendanceList = Array.isArray(attendanceListArg)
        ? attendanceListArg
        : Array.isArray(sessionInfo?.attendance)
        ? sessionInfo.attendance
        : Array.isArray(sessionInfo?.students)
        ? sessionInfo.students
        : [];

      const actorRole = String(sessionInfo?.editedByRole || user?.role || 'teacher')
        .toLowerCase()
        .trim();

      const batch = writeBatch(db);

      let sessionId = sessionInfo.existingSessionId || sessionInfo.id;
      let existingData = null;
      let isUpdatingExisting = false;

      if (sessionId) {
        try {
          const existingSnap = await getDoc(doc(db, 'sessions', sessionId));
          if (existingSnap.exists()) {
            existingData = { id: existingSnap.id, ...existingSnap.data() };
            isUpdatingExisting = true;
          }
        } catch (err) {
          console.warn('Error loading existing session:', err.message);
        }
      }

      if (!isUpdatingExisting && sessionInfo?.date && sessionInfo?.section && sessionInfo?.subject) {
        try {
          const dupQ = query(
            collection(db, 'sessions'),
            where('date', '==', sessionInfo.date),
            where('section', '==', sessionInfo.section),
            where('subject', '==', sessionInfo.subject)
          );
          const dupSnap = await getDocs(dupQ);
          const matchingDoc = dupSnap.docs.find((d) => {
            const data = d.data();
            return !sessionInfo.session || !data.session || data.session === sessionInfo.session;
          });
          if (matchingDoc) {
            sessionId = matchingDoc.id;
            existingData = { id: matchingDoc.id, ...matchingDoc.data() };
            isUpdatingExisting = true;
          }
        } catch (err) {
          console.warn('Duplicate session lookup warning:', err.message);
        }
      }

      const access =
        isUpdatingExisting && existingData
          ? canEditAttendanceSession({ session: existingData, role: actorRole })
          : canMarkAttendanceSlot({
              date: sessionInfo?.date,
              slotTime: sessionInfo?.session || sessionInfo?.time,
              role: actorRole,
            });
      if (!access.allowed) {
        const err = new Error(
          access.message ||
            `Same-day faculty mark/edit window closes at ${FACULTY_CUTOFF_LABEL}. Only an Admin can edit this session.`
        );
        err.code = 'EDIT_WINDOW_EXPIRED';
        throw err;
      }

      let sessionRef;
      if (sessionId) {
        sessionRef = doc(db, 'sessions', sessionId);
      } else {
        sessionRef = doc(collection(db, 'sessions'));
        sessionId = sessionRef.id;
      }

      const nowMs = Date.now();
      const preservedSubmittedMs = isUpdatingExisting
        ? (getSessionSubmittedAtMs(existingData) ??
            getSessionSubmittedAtMs(sessionInfo) ??
            nowMs)
        : nowMs;

      const resolvedCollegeCode =
        sessionInfo.collegeCode || existingData?.collegeCode || collegeCode || '';
      const resolvedTeacherId = isUpdatingExisting
        ? (existingData?.teacherId || sessionInfo.teacherId || user?.id || user?.uid || 'unknown')
        : (sessionInfo.teacherId || user?.id || user?.uid || 'unknown');
      const resolvedTeacherName = isUpdatingExisting
        ? (existingData?.teacherName || sessionInfo.teacherName || user?.name || '')
        : (sessionInfo.teacherName || user?.name || '');

      const compactStudents = attendanceList.map((record) => ({
        studentId: record.id || record.studentId,
        rollNo: record.rollNo || '',
        name: record.name || '',
        status: record.status,
      }));

      const sessionData = {
        subject: sessionInfo.subject,
        section: sessionInfo.section,
        year: sessionInfo.year || existingData?.year || '',
        department: sessionInfo.department || existingData?.department || 'CSE',
        collegeCode: resolvedCollegeCode,
        session: sessionInfo.session,
        time: sessionInfo.session,
        date: sessionInfo.date,
        teacherId: resolvedTeacherId,
        teacherName: resolvedTeacherName,
        presentCount: attendanceList.filter((a) => a.status === 'present').length,
        absentCount: attendanceList.filter((a) => a.status === 'absent').length,
        totalCount: attendanceList.length,
        students: compactStudents,
        firstSubmittedAtMs: preservedSubmittedMs,
        submittedAtMs: preservedSubmittedMs,
        firstSubmittedAt: isUpdatingExisting
          ? (existingData?.firstSubmittedAt || existingData?.submittedAt || serverTimestamp())
          : serverTimestamp(),
        submittedAt: isUpdatingExisting
          ? (existingData?.submittedAt || serverTimestamp())
          : serverTimestamp(),
      };

      if (isUpdatingExisting) {
        sessionData.lastEditedAt = serverTimestamp();
        sessionData.lastEditedAtMs = nowMs;
        sessionData.lastEditedByRole = actorRole;
        sessionData.lastEditedByName = sessionInfo.editedByName || user?.name || '';
      }

      batch.set(sessionRef, sessionData, { merge: true });

      if (isUpdatingExisting) {
        try {
          const oldAttQ = query(collection(db, 'attendance'), where('sessionId', '==', sessionId));
          const oldAttSnap = await getDocs(oldAttQ);
          oldAttSnap.forEach((d) => batch.delete(d.ref));

          const oldNotifQ = query(collection(db, 'notifications'), where('sessionId', '==', sessionId));
          const oldNotifSnap = await getDocs(oldNotifQ);
          oldNotifSnap.forEach((d) => batch.delete(d.ref));
        } catch (err) {
          console.warn('Error clearing stale session records:', err.message);
        }
      }

      // Attendance records
      attendanceList.forEach((record) => {
        const attRef = doc(collection(db, 'attendance'));
        batch.set(attRef, {
          sessionId: sessionId,
          studentId: record.id || record.studentId,
          rollNo: record.rollNo,
          name: record.name,
          status: record.status,
          subject: sessionInfo.subject,
          section: sessionInfo.section,
          year: sessionInfo.year || existingData?.year || '',
          collegeCode: resolvedCollegeCode,
          date: sessionInfo.date,
          session: sessionInfo.session,
          teacherName: resolvedTeacherName,
          createdAt: serverTimestamp(),
        });
      });

      // Notifications for absent students
      attendanceList.filter((a) => a.status === 'absent').forEach((student) => {
        const notifRef = doc(collection(db, 'notifications'));
        batch.set(notifRef, {
          studentId: student.id || student.studentId,
          rollNo: student.rollNo,
          name: student.name,
          sessionId: sessionId,
          subject: sessionInfo.subject,
          session: sessionInfo.session,
          collegeCode: resolvedCollegeCode,
          date: sessionInfo.date,
          message: `You are absent in ${sessionInfo.subject} (${sessionInfo.session}) on ${sessionInfo.date}.`,
          read: false,
          createdAt: serverTimestamp(),
        });
      });

      await batch.commit();

      const newSession = {
        id: sessionId,
        ...sessionInfo,
        collegeCode: resolvedCollegeCode,
        teacherId: resolvedTeacherId,
        teacherName: resolvedTeacherName,
        attendance: attendanceList,
        students: compactStudents,
        firstSubmittedAtMs: preservedSubmittedMs,
        submittedAtMs: preservedSubmittedMs,
        submittedAt:
          isUpdatingExisting && existingData?.submittedAt
            ? existingData.submittedAt
            : new Date(preservedSubmittedMs).toISOString(),
        lastEditedByRole: isUpdatingExisting ? actorRole : undefined,
      };
      setSessions((prev) => {
        const idx = prev.findIndex(
          (s) =>
            s.id === sessionId ||
            (s.date === sessionInfo.date &&
              s.section === sessionInfo.section &&
              s.subject === sessionInfo.subject &&
              s.session === sessionInfo.session)
        );
        if (idx >= 0) {
          const prevSess = prev[idx];
          const prevMs = getSessionSubmittedAtMs(prevSess) || preservedSubmittedMs;
          const updated = [...prev];
          updated[idx] = {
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
  }, [user, collegeCode]);

  const getAttendanceBySessionId = useCallback(async (sessionId) => {
    if (!sessionId) return [];
    const q = query(collection(db, 'attendance'), where('sessionId', '==', sessionId));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }, []);

  /** Subject-wise map from live records */
  const getStudentAttendance = useCallback((rollNo) => {
    const map = {};
    attendanceRecords.forEach(rec => {
      if (!map[rec.subject]) map[rec.subject] = { total: 0, attended: 0 };
      map[rec.subject].total += 1;
      if (rec.status === 'present') map[rec.subject].attended += 1;
    });
    return map;
  }, [attendanceRecords]);

  const markNotificationRead = useCallback(async (notifId) => {
    setNotifications(prev => prev.map(n => n.id === notifId ? { ...n, read: true } : n));
    try {
      await updateDoc(doc(db, 'notifications', notifId), { read: true });
    } catch (e) {
      console.warn('markRead error:', e.message);
    }
  }, []);

  return (
    <AttendanceContext.Provider value={{
      sessions,
      liveTeacherSessions,
      submitAttendance,
      getAttendanceBySessionId,
      submitting,
      loading,
      attendanceRecords,
      notifications,
      timetables,
      collegeConfig,
      getStudentAttendance,
      markNotificationRead,
    }}>
      {children}
    </AttendanceContext.Provider>
  );
};
