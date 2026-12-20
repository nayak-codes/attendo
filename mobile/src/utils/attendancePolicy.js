/**
 * Attendance marking & editing access-control time-window policy.
 * - Faculty can mark attendance for a class only once its scheduled start time arrives.
 * - Faculty can mark or edit same-day attendance until 6:30 PM (18:30 local time).
 * - After 6:30 PM on that day (or on past dates), only College Admins can edit records.
 */

export const FACULTY_CUTOFF_HOUR = 18;
export const FACULTY_CUTOFF_MINUTE = 30;
export const FACULTY_CUTOFF_LABEL = '6:30 PM';

export function getLocalDateString(input = Date.now()) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function extractTimestampMs(ts) {
  if (ts === null || ts === undefined) return null;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (typeof ts?.toMillis === 'function') {
    const ms = ts.toMillis();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof ts?.seconds === 'number') {
    return ts.seconds * 1000 + Math.floor((ts.nanoseconds || 0) / 1e6);
  }
  if (ts instanceof Date) {
    const ms = ts.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof ts === 'string') {
    const ms = Date.parse(ts);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

export function getSessionSubmittedAtMs(session) {
  if (!session) return null;
  return (
    extractTimestampMs(session.firstSubmittedAtMs) ??
    extractTimestampMs(session.firstSubmittedAt) ??
    extractTimestampMs(session.submittedAtMs) ??
    extractTimestampMs(session.submittedAt) ??
    extractTimestampMs(session.createdAtMs) ??
    extractTimestampMs(session.createdAt)
  );
}

/**
 * Extracts local { hour, minute, formatted } from strings like:
 * - "09:50 - 10:40"
 * - "14:15 – 15:05"
 * - "Session 1 (9:00 AM)"
 * - "Session 5 (2:00 PM)"
 */
export function parseClassStartTime(slotTimeStr) {
  const raw = String(slotTimeStr || '').trim();
  if (!raw) return null;

  // Check 12-hour AM/PM match first (e.g., "Session 5 (2:00 PM)")
  const amPmMatch = raw.match(/\b(\d{1,2}):(\d{2})\s*(AM|PM)\b/i);
  if (amPmMatch) {
    let hour = Number(amPmMatch[1]);
    const minute = Number(amPmMatch[2]);
    const meridiem = amPmMatch[3].toUpperCase();
    if (meridiem === 'PM' && hour < 12) hour += 12;
    if (meridiem === 'AM' && hour === 12) hour = 0;
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      return {
        hour,
        minute,
        formatted: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      };
    }
  }

  // Otherwise take first 24-hour HH:MM occurrence (e.g., "09:50 - 10:40" or "13:05 - 13:55")
  const match24 = raw.match(/\b(\d{1,2}):(\d{2})\b/);
  if (match24) {
    const hour = Number(match24[1]);
    const minute = Number(match24[2]);
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      return {
        hour,
        minute,
        formatted: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      };
    }
  }

  return null;
}

export function getLocalDateTimeMs(dateStr, hour, minute, second = 0) {
  const match = String(dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day, hour, minute, second, 0);
  const ms = d.getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function getDayCutoffMs(dateStr) {
  return getLocalDateTimeMs(dateStr, FACULTY_CUTOFF_HOUR, FACULTY_CUTOFF_MINUTE, 0);
}

export function formatTimeDisplay24or12(hour, minute) {
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return '';
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, '0')} ${suffix}`;
}

export function canMarkAttendanceSlot({
  date,
  slotTime,
  role,
  nowMs = Date.now(),
}) {
  const normalizedRole = String(role || '').toLowerCase().trim();
  const todayStr = getLocalDateString(nowMs);
  const targetDate = String(date || todayStr).trim().slice(0, 10);
  const cutoffMs = getDayCutoffMs(targetDate);
  const parsedStart = parseClassStartTime(slotTime);
  const opensAtMs = parsedStart
    ? getLocalDateTimeMs(targetDate, parsedStart.hour, parsedStart.minute, 0)
    : null;
  const opensLabel = parsedStart ? formatTimeDisplay24or12(parsedStart.hour, parsedStart.minute) : '';

  if (normalizedRole === 'admin') {
    return {
      allowed: true,
      reason: 'admin',
      opensAtMs,
      opensLabel,
      cutoffMs,
      remainingMs: 0,
    };
  }

  if (normalizedRole !== 'teacher') {
    return {
      allowed: false,
      reason: 'unauthorized',
      opensAtMs,
      opensLabel,
      cutoffMs,
      remainingMs: 0,
      message: 'Only assigned Faculty or College Admins can mark attendance.',
    };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
    return {
      allowed: false,
      reason: 'invalid_date',
      opensAtMs: null,
      opensLabel: '',
      cutoffMs: null,
      remainingMs: 0,
      message: 'Invalid class date.',
    };
  }

  if (targetDate < todayStr) {
    return {
      allowed: false,
      reason: 'closed_past_day',
      opensAtMs,
      opensLabel,
      cutoffMs,
      remainingMs: 0,
      message: `Attendance closed at ${FACULTY_CUTOFF_LABEL} on ${targetDate}. Contact Admin.`,
    };
  }

  if (targetDate > todayStr) {
    return {
      allowed: false,
      reason: 'not_today',
      opensAtMs,
      opensLabel,
      cutoffMs,
      remainingMs: 0,
      message: opensLabel
        ? `Attendance opens on ${targetDate} at ${opensLabel}.`
        : `Attendance opens on ${targetDate}.`,
    };
  }

  // Note: Even if cutoffMs <= opensAtMs (e.g. evening class scheduled after 6:30 PM),
  // check class start time first if now < opensAtMs, then 6:30 PM cutoff.
  if (opensAtMs !== null && nowMs < opensAtMs) {
    return {
      allowed: false,
      reason: 'before_class_time',
      opensAtMs,
      opensLabel,
      cutoffMs,
      remainingMs: 0,
      remainingUntilOpenMs: opensAtMs - nowMs,
      message: `Attendance opens at ${opensLabel}.`,
    };
  }

  if (cutoffMs !== null && nowMs > cutoffMs) {
    return {
      allowed: false,
      reason: 'after_cutoff',
      opensAtMs,
      opensLabel,
      cutoffMs,
      remainingMs: 0,
      message: `Attendance closed for today at ${FACULTY_CUTOFF_LABEL}. Contact Admin for changes.`,
    };
  }

  const remainingMs = cutoffMs !== null ? Math.max(0, cutoffMs - nowMs) : 0;
  return {
    allowed: true,
    reason: 'within_window',
    opensAtMs,
    opensLabel,
    cutoffMs,
    remainingMs,
    expiresAtMs: cutoffMs,
  };
}

export function canEditAttendanceSession({ session, role, nowMs = Date.now() }) {
  const normalizedRole = String(role || '').toLowerCase().trim();
  const submittedMs = getSessionSubmittedAtMs(session);
  const rawDate = session?.date ? String(session.date).trim().slice(0, 10) : '';
  const sessionDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? rawDate
    : submittedMs !== null
    ? getLocalDateString(submittedMs)
    : '';
  const cutoffMs = sessionDate ? getDayCutoffMs(sessionDate) : null;
  const teacherExpired = cutoffMs === null ? true : nowMs > cutoffMs;

  if (normalizedRole === 'admin') {
    return {
      allowed: true,
      reason: 'admin',
      isExpiredForTeacher: teacherExpired,
      submittedAtMs: submittedMs,
      cutoffMs,
      remainingMs: 0,
    };
  }

  if (!session) {
    return {
      allowed: true,
      reason: 'new',
      isExpiredForTeacher: false,
      submittedAtMs: null,
      cutoffMs: getDayCutoffMs(getLocalDateString(nowMs)),
      remainingMs: Math.max(0, (getDayCutoffMs(getLocalDateString(nowMs)) || nowMs) - nowMs),
    };
  }

  if (normalizedRole !== 'teacher') {
    return {
      allowed: false,
      reason: 'unauthorized',
      isExpiredForTeacher: true,
      submittedAtMs: submittedMs,
      cutoffMs,
      remainingMs: 0,
    };
  }

  if (!sessionDate || cutoffMs === null) {
    return {
      allowed: false,
      reason: 'missing_timestamp',
      isExpiredForTeacher: true,
      submittedAtMs: submittedMs,
      cutoffMs: null,
      remainingMs: 0,
    };
  }

  const slotText = session.session || session.time || '';
  if (slotText) {
    const slotCheck = canMarkAttendanceSlot({
      date: sessionDate,
      slotTime: slotText,
      role: normalizedRole,
      nowMs,
    });
    if (!slotCheck.allowed) {
      return {
        allowed: false,
        reason: slotCheck.reason === 'before_class_time' ? 'before_class_time' : 'expired',
        isExpiredForTeacher: true,
        submittedAtMs: submittedMs,
        cutoffMs,
        remainingMs: 0,
        expiresAtMs: cutoffMs,
        opensLabel: slotCheck.opensLabel || '',
        message: slotCheck.message,
      };
    }
  }

  const allowed = nowMs <= cutoffMs;
  const remainingMs = Math.max(0, cutoffMs - nowMs);

  return {
    allowed,
    reason: allowed ? 'within_window' : 'expired',
    isExpiredForTeacher: !allowed,
    submittedAtMs: submittedMs,
    cutoffMs,
    remainingMs,
    expiresAtMs: cutoffMs,
  };
}

export function formatRemainingEditTime(remainingMs) {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return `Closed (${FACULTY_CUTOFF_LABEL})`;
  const totalMinutes = Math.ceil(remainingMs / 60000);
  if (totalMinutes < 60) return `${totalMinutes}m left`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m left` : `${hours}h left`;
}

const cleanSecToken = (val) =>
  String(val || '')
    .toUpperCase()
    .trim()
    .replace(/^SECTION[\s:-]*/i, '');

export function normalizeRosterSectionLetter(val) {
  const cleaned = cleanSecToken(val);
  if (!cleaned) return '';
  return cleaned.includes('-') ? cleaned.split('-').pop().trim() : cleaned;
}

export function extractSectionDepartment(sectionStr, explicitDept = '') {
  const direct = String(explicitDept || '').toUpperCase().trim();
  if (direct) return direct;
  const cleaned = cleanSecToken(sectionStr);
  if (cleaned.includes('-')) {
    const prefix = cleaned.split('-')[0].trim();
    if (prefix) return prefix;
  }
  return '';
}

export function normalizeRosterYear(val) {
  return String(val || '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .trim();
}

export function studentMatchesSessionRoster(student, sessionInfo) {
  if (!student || !sessionInfo) return false;
  const targetLetter = normalizeRosterSectionLetter(sessionInfo.section || 'A');
  const studentLetter = normalizeRosterSectionLetter(student.section || 'A');
  if (targetLetter && studentLetter !== targetLetter) return false;

  const targetDept = extractSectionDepartment(sessionInfo.section, sessionInfo.department);
  const studentDept = extractSectionDepartment(student.section, student.department);
  if (targetDept && studentDept && targetDept !== studentDept) return false;

  const targetYear = normalizeRosterYear(sessionInfo.year);
  const studentYear = normalizeRosterYear(student.year);
  if (targetYear && studentYear && targetYear !== studentYear) return false;

  return true;
}

function getPreviousCalendarDates(baseDateStr, count = 3) {
  const match = String(baseDateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const anchor = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();
  const out = [];
  for (let i = count; i >= 1; i -= 1) {
    const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - i);
    out.push(getLocalDateString(d));
  }
  return out;
}

function formatShortDayChip(dateStr) {
  const parts = String(dateStr || '').split('-');
  if (parts.length !== 3) return dateStr || '—';
  const dayNum = Number(parts[2]);
  return Number.isFinite(dayNum) ? String(dayNum) : parts[2];
}

/**
 * Builds the last 3 class-attendance days (< targetDate) for each student in a roster.
 * Returns { dates: ['2026-12-14', ...], byStudentKey: { [key]: [{ date, dayLabel, status }] } }
 * where status is 'present' | 'absent' | 'partial' | 'none'.
 */
export function buildLast3DaysAttendance({
  sessions = [],
  students = [],
  sessionInfo = {},
  targetDate = '',
}) {
  const refDate =
    /^\d{4}-\d{2}-\d{2}$/.test(String(targetDate || '').trim())
      ? String(targetDate).trim()
      : getLocalDateString();

  const pastSessions = (sessions || []).filter((s) => {
    if (!s?.date || s.date >= refDate) return false;
    return studentMatchesSessionRoster(
      {
        section: s.section,
        department: s.department,
        year: s.year,
      },
      sessionInfo
    );
  });

  // Pick up to the 3 most recent distinct active class dates (< refDate), sorted oldest -> newest.
  const distinctDatesDesc = Array.from(new Set(pastSessions.map((s) => s.date)))
    .sort((a, b) => b.localeCompare(a));

  let dates = distinctDatesDesc.slice(0, 3).sort((a, b) => a.localeCompare(b));
  if (dates.length < 3) {
    const fallbackDates = getPreviousCalendarDates(refDate, 5);
    const merged = new Set(dates);
    for (let i = fallbackDates.length - 1; i >= 0 && merged.size < 3; i -= 1) {
      merged.add(fallbackDates[i]);
    }
    dates = Array.from(merged).sort((a, b) => a.localeCompare(b)).slice(-3);
  }

  const byStudentKey = {};

  students.forEach((st) => {
    const stId = st.id ? String(st.id).trim() : '';
    const stRoll = st.rollNo || st.collegeId ? String(st.rollNo || st.collegeId).toUpperCase().trim() : '';
    const stName = st.name ? String(st.name).toLowerCase().trim() : '';

    const days = dates.map((dStr) => {
      let presentHits = 0;
      let absentHits = 0;

      pastSessions.forEach((sess) => {
        if (sess.date !== dStr) return;
        const rows = Array.isArray(sess.students) && sess.students.length > 0
          ? sess.students
          : Array.isArray(sess.attendance)
          ? sess.attendance
          : [];
        const matched = rows.find((r) => {
          const rId = r.studentId || r.id ? String(r.studentId || r.id).trim() : '';
          const rRoll = r.rollNo ? String(r.rollNo).toUpperCase().trim() : '';
          const rName = r.name ? String(r.name).toLowerCase().trim() : '';
          return (
            (stId && rId && stId === rId) ||
            (stRoll && rRoll && stRoll === rRoll) ||
            (stName && rName && stName === rName)
          );
        });
        if (matched) {
          if (matched.status === 'present') presentHits += 1;
          else if (matched.status === 'absent') absentHits += 1;
        }
      });

      let status = 'none';
      if (presentHits > 0 && absentHits === 0) status = 'present';
      else if (absentHits > 0 && presentHits === 0) status = 'absent';
      else if (presentHits > 0 && absentHits > 0) status = 'partial';

      return {
        date: dStr,
        dayLabel: formatShortDayChip(dStr),
        status,
      };
    });

    if (stId) byStudentKey[stId] = days;
    if (stRoll) byStudentKey[stRoll] = days;
  });

  return { dates, byStudentKey };
}

