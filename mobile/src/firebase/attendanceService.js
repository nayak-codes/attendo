/**
 * attendanceService.js
 * All Firestore read/write operations for attendance.
 * NOTE: orderBy removed from queries to avoid requiring composite indexes.
 * Sorting is done client-side instead.
 */
import {
  db,
  collection, doc, addDoc, getDoc, getDocs, updateDoc, writeBatch,
  onSnapshot, query, where,
  serverTimestamp,
} from './firebaseConfig';
import {
  FACULTY_CUTOFF_LABEL,
  canEditAttendanceSession,
  canMarkAttendanceSlot,
  getSessionSubmittedAtMs,
} from '../utils/attendancePolicy';

/**
 * Submit a completed attendance session to Firestore.
 */
export async function submitSession(sessionInfo, attendanceList) {
  const batch = writeBatch(db);
  const actorRole = String(sessionInfo.editedByRole || sessionInfo.actorRole || 'teacher')
    .toLowerCase()
    .trim();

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
    } catch (e) {
      console.warn('Error fetching session by ID:', e.message);
    }
  }

  // If no explicit ID passed, check if a session with same date, section, subject & session exists
  if (!isUpdatingExisting) {
    try {
      const q = query(
        collection(db, 'sessions'),
        where('date', '==', sessionInfo.date),
        where('section', '==', sessionInfo.section),
        where('subject', '==', sessionInfo.subject),
        where('session', '==', sessionInfo.session)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        sessionId = snap.docs[0].id;
        existingData = { id: snap.docs[0].id, ...snap.docs[0].data() };
        isUpdatingExisting = true;
      }
    } catch (e) {
      console.warn('Error checking existing session in Firestore:', e.message);
    }
  }

  // Enforce class start time & 6:30 PM same-day cutoff for faculty
  const access = isUpdatingExisting && existingData
    ? canEditAttendanceSession({ session: existingData, role: actorRole })
    : canMarkAttendanceSlot({
        date: sessionInfo.date,
        slotTime: sessionInfo.session || sessionInfo.time,
        role: actorRole,
      });
  if (!access.allowed) {
    const err = new Error(
      access.message ||
        `Faculty attendance marking & editing closes at ${FACULTY_CUTOFF_LABEL}. Only an Admin can modify this record.`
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
    sessionInfo.collegeCode || existingData?.collegeCode || '';
  const resolvedTeacherId = isUpdatingExisting
    ? (existingData?.teacherId || sessionInfo.teacherId || 'unknown')
    : (sessionInfo.teacherId || 'unknown');
  const resolvedTeacherName = isUpdatingExisting
    ? (existingData?.teacherName || sessionInfo.teacherName || '')
    : (sessionInfo.teacherName || '');

  const compactStudents = attendanceList.map((record) => ({
    studentId: record.studentId || record.id,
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
    presentCount: attendanceList.filter(a => a.status === 'present').length,
    absentCount: attendanceList.filter(a => a.status === 'absent').length,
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
    sessionData.lastEditedByName = sessionInfo.editedByName || sessionInfo.teacherName || '';
  }

  batch.set(sessionRef, sessionData, { merge: true });

  // Delete prior attendance and notification records for this sessionId if updating
  if (isUpdatingExisting) {
    try {
      const oldAttQ = query(
        collection(db, 'attendance'),
        where('sessionId', '==', sessionId)
      );
      const oldAttSnap = await getDocs(oldAttQ);
      oldAttSnap.forEach(d => {
        batch.delete(d.ref);
      });

      const oldNotifQ = query(
        collection(db, 'notifications'),
        where('sessionId', '==', sessionId)
      );
      const oldNotifSnap = await getDocs(oldNotifQ);
      oldNotifSnap.forEach(d => {
        batch.delete(d.ref);
      });
    } catch (e) {
      console.warn('Error deleting old attendance records for session update:', e.message);
    }
  }

  // Write attendance records
  attendanceList.forEach(record => {
    const attRef = doc(collection(db, 'attendance'));
    batch.set(attRef, {
      sessionId: sessionId,
      studentId: record.studentId || record.id,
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

  // Create notifications for ABSENT students
  const absentStudents = attendanceList.filter(a => a.status === 'absent');
  absentStudents.forEach(student => {
    const notifRef = doc(collection(db, 'notifications'));
    batch.set(notifRef, {
      studentId: student.studentId || student.id,
      rollNo: student.rollNo,
      name: student.name,
      sessionId: sessionId,
      subject: sessionInfo.subject,
      section: sessionInfo.section,
      session: sessionInfo.session,
      collegeCode: resolvedCollegeCode,
      date: sessionInfo.date,
      type: 'absent',
      recipientRole: 'student',
      title: `Absent • ${sessionInfo.subject}`,
      message: `You are absent in ${sessionInfo.subject} class (${sessionInfo.session}) on ${sessionInfo.date}.`,
      read: false,
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
    });
  });

  // Notify assigned teacher if an Admin edits an existing attendance session
  if (isUpdatingExisting && actorRole === 'admin' && resolvedTeacherId && resolvedTeacherId !== 'unknown') {
    const teacherNotifRef = doc(collection(db, 'notifications'));
    batch.set(teacherNotifRef, {
      teacherId: resolvedTeacherId,
      recipientId: resolvedTeacherId,
      recipientRole: 'teacher',
      sessionId: sessionId,
      subject: sessionInfo.subject,
      section: sessionInfo.section,
      collegeCode: resolvedCollegeCode,
      date: sessionInfo.date,
      type: 'admin_edit',
      title: 'Admin Updated Attendance',
      message: `${sessionInfo.editedByName || 'College Admin'} updated attendance for ${sessionInfo.subject} (Sec ${sessionInfo.section}) on ${sessionInfo.date}.`,
      read: false,
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
    });
  }

  await batch.commit();
  return sessionId;
}

/**
 * Fetch student attendance records for a specific session ID.
 * Used as fallback when an older session document does not embed students[].
 */
export async function getAttendanceBySessionId(sessionId) {
  if (!sessionId) return [];
  const q = query(
    collection(db, 'attendance'),
    where('sessionId', '==', sessionId)
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/**
 * Real-time listener: ALL sessions belonging to a college (used by Admin).
 */
export function subscribeCollegeSessions(collegeCode, callback) {
  const target = (collegeCode || '').toUpperCase().trim();
  if (!target) {
    callback([]);
    return () => {};
  }
  const q = query(collection(db, 'sessions'));
  return onSnapshot(q, snapshot => {
    const list = snapshot.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(s => Boolean(s.collegeCode) && s.collegeCode.toUpperCase().trim() === target)
      .sort((a, b) => {
        const ta = getSessionSubmittedAtMs(a) || 0;
        const tb = getSessionSubmittedAtMs(b) || 0;
        if (tb !== ta) return tb - ta;
        return (b.date || '').localeCompare(a.date || '');
      });
    callback(list);
  }, err => {
    console.warn('subscribeCollegeSessions error:', err.message);
    callback([]);
  });
}

/**
 * Real-time listener: attendance records for a student (by rollNo).
 * No orderBy → no composite index required. Sorted client-side.
 */
export function subscribeStudentAttendance(rollNo, callback) {
  const q = query(
    collection(db, 'attendance'),
    where('rollNo', '==', rollNo)
  );
  return onSnapshot(q, snapshot => {
    const records = snapshot.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    callback(records);
  }, err => {
    console.warn('subscribeStudentAttendance error:', err.message);
    callback([]);
  });
}

const getNotifSortMs = (n) =>
  n.createdAtMs ||
  (typeof n.createdAt?.toMillis === 'function' ? n.createdAt.toMillis() : 0) ||
  (n.date ? Date.parse(n.date) || 0 : 0);

/**
 * Real-time listener: notifications for a student (by rollNo).
 * No orderBy → no composite index required. Sorted client-side.
 */
export function subscribeStudentNotifications(rollNo, callback) {
  const q = query(
    collection(db, 'notifications'),
    where('rollNo', '==', rollNo)
  );
  return onSnapshot(q, snapshot => {
    const notifs = snapshot.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => getNotifSortMs(b) - getNotifSortMs(a));
    callback(notifs);
  }, err => {
    console.warn('subscribeStudentNotifications error:', err.message);
    callback([]);
  });
}

/**
 * Real-time listener: notifications directed to a teacher (e.g., Admin overrides, faculty alerts).
 */
export function subscribeTeacherNotifications(teacherIds = [], callback) {
  const idSet = new Set((teacherIds || []).filter(Boolean).map((v) => String(v).trim()));
  if (idSet.size === 0) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, 'notifications'),
    where('recipientRole', '==', 'teacher')
  );
  return onSnapshot(q, snapshot => {
    const notifs = snapshot.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(n => {
        const targetId = String(n.teacherId || n.recipientId || '').trim();
        return targetId && idSet.has(targetId);
      })
      .sort((a, b) => getNotifSortMs(b) - getNotifSortMs(a));
    callback(notifs);
  }, err => {
    console.warn('subscribeTeacherNotifications error:', err.message);
    callback([]);
  });
}

/**
 * Send a real-time alert notification from Faculty to a Student.
 */
export async function sendStudentAlertNotification({
  student,
  subject,
  section,
  pct,
  teacherId,
  teacherName,
  collegeCode,
  isTodayAbsent = false,
  date,
}) {
  if (!student) return null;
  const rollNo = student.rollNo || student.collegeId || '';
  if (!rollNo && !student.id) return null;
  const nowMs = Date.now();
  const dStr = date || new Date().toISOString().split('T')[0];

  const payload = {
    studentId: student.id || rollNo,
    rollNo,
    name: student.name || 'Student',
    subject: subject || '',
    section: section || '',
    collegeCode: collegeCode || '',
    date: dStr,
    type: isTodayAbsent ? 'absent_alert' : 'low_attendance_alert',
    recipientRole: 'student',
    title: isTodayAbsent
      ? `Absent Today • ${subject || 'Class'}`
      : `Low Attendance • ${subject || 'Class'}`,
    message: isTodayAbsent
      ? `${teacherName || 'Faculty'} flagged you absent today in ${subject || 'class'} (Sec ${section || ''}).`
      : `${teacherName || 'Faculty'} reminded you: your ${subject || 'class'} attendance is ${pct}% (below 75%).`,
    teacherId: teacherId || '',
    teacherName: teacherName || 'Faculty',
    read: false,
    createdAtMs: nowMs,
    createdAt: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, 'notifications'), payload);
  return ref.id;
}

/**
 * Mark a notification as read.
 */
export async function markNotificationRead(notifId) {
  const ref = doc(db, 'notifications', notifId);
  await updateDoc(ref, { read: true });
}

/**
 * Batch-mark multiple Firestore notifications as read.
 */
export async function markAllFirestoreNotificationsRead(notifIds = []) {
  const ids = (notifIds || []).filter(Boolean);
  if (ids.length === 0) return;
  for (let i = 0; i < ids.length; i += 400) {
    const batch = writeBatch(db);
    ids.slice(i, i + 400).forEach((id) => {
      batch.update(doc(db, 'notifications', id), { read: true });
    });
    await batch.commit();
  }
}

/**
 * Real-time listener: college config (by collegeCode).
 */
export function subscribeCollegeConfig(collegeCode, callback) {
  if (!collegeCode) return () => {};
  const ref = doc(db, 'collegeConfig', collegeCode);
  return onSnapshot(ref, snap => {
    if (snap.exists()) {
      callback(snap.data());
    } else {
      callback({
        startTime: '09:00',
        periodsPerDay: 7,
        periodDuration: 50,
        hasLunchBreak: true,
        lunchAfterPeriod: 4,
        lunchDuration: 45,
      });
    }
  }, err => {
    console.warn('subscribeCollegeConfig error:', err.message);
  });
}

/**
 * Real-time listener: section timetables for college (by collegeCode).
 */
export function subscribeCollegeTimetables(collegeCode, callback) {
  if (!collegeCode) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, 'timetables'),
    where('collegeCode', '==', collegeCode)
  );
  return onSnapshot(q, snapshot => {
    const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    callback(list);
  }, err => {
    console.warn('subscribeCollegeTimetables error:', err.message);
    callback([]);
  });
}

/**
 * Real-time listener: sessions for teacher (by date + section).
 * No orderBy → no composite index required. Sorted client-side.
 */
export function subscribeTeacherSessions(date, section, callback) {
  const q = query(
    collection(db, 'sessions'),
    where('date', '==', date),
    where('section', '==', section)
  );
  return onSnapshot(q, snapshot => {
    const sessions = snapshot.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => {
        // Sort by submittedAt timestamp if available
        const ta = a.submittedAt?.toMillis?.() || 0;
        const tb = b.submittedAt?.toMillis?.() || 0;
        return tb - ta;
      });
    callback(sessions);
  }, err => {
    console.warn('subscribeTeacherSessions error:', err.message);
    callback([]);
  });
}

/**
 * Real-time listener: all students in a given section (by collegeCode + section).
 * Reads from the 'users' collection where role=='student'.
 */
export function subscribeStudentsBySection(collegeCode, section, callback) {
  if (!section) { callback([]); return () => {}; }
  const q = query(
    collection(db, 'users'),
    where('role', '==', 'student'),
    where('section', '==', section)
  );
  return onSnapshot(q, snapshot => {
    const students = snapshot.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(st => {
        if (!collegeCode) return true;
        const code = st.selectedCollegeCode || st.collegeCode || st.collegeId;
        return !code || code.toString().toUpperCase() === collegeCode.toString().toUpperCase();
      })
      .sort((a, b) => (a.rollNo || a.collegeId || '').localeCompare(b.rollNo || b.collegeId || ''));
    callback(students);
  }, err => {
    console.warn('subscribeStudentsBySection error:', err.message);
    callback([]);
  });
}

/**
 * Real-time listener: ALL sessions submitted by a teacher (by teacherId).
 * Used for live teacher-side analysis stats.
 */
export function subscribeTeacherAllSessions(teacherId, callback) {
  if (!teacherId) { callback([]); return () => {}; }
  const q = query(
    collection(db, 'sessions'),
    where('teacherId', '==', teacherId)
  );
  return onSnapshot(q, snapshot => {
    const list = snapshot.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => {
        const ta = a.submittedAt?.toMillis?.() || 0;
        const tb = b.submittedAt?.toMillis?.() || 0;
        return tb - ta;
      });
    callback(list);
  }, err => {
    console.warn('subscribeTeacherAllSessions error:', err.message);
    callback([]);
  });
}

/**
 * Real-time listener: attendance records for a specific subject+section combo.
 * Returns raw records; caller builds the per-student map.
 */
export function subscribeSubjectSectionAttendance(subject, section, callback) {
  if (!subject || !section) { callback([]); return () => {}; }
  const q = query(
    collection(db, 'attendance'),
    where('subject', '==', subject),
    where('section', '==', section)
  );
  return onSnapshot(q, snapshot => {
    const records = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    callback(records);
  }, err => {
    console.warn('subscribeSubjectSectionAttendance error:', err.message);
    callback([]);
  });
}
