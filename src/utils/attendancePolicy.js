/**
 * Attendance editing access-control & time-window policy.
 * Faculty can edit a submitted session for 10 hours from its initial submission.
 * After 10 hours, only College Admins can edit the session.
 */

export const TEACHER_EDIT_WINDOW_HOURS = 10;
export const TEACHER_EDIT_WINDOW_MS = TEACHER_EDIT_WINDOW_HOURS * 60 * 60 * 1000;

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

export function canEditAttendanceSession({ session, role, nowMs = Date.now() }) {
  const normalizedRole = String(role || '').toLowerCase().trim();
  const submittedMs = getSessionSubmittedAtMs(session);
  const teacherExpired =
    submittedMs === null ? true : nowMs - submittedMs >= TEACHER_EDIT_WINDOW_MS;

  if (normalizedRole === 'admin') {
    return {
      allowed: true,
      reason: 'admin',
      isExpiredForTeacher: teacherExpired,
      submittedAtMs: submittedMs,
      remainingMs: 0,
    };
  }

  if (!session) {
    return {
      allowed: true,
      reason: 'new',
      isExpiredForTeacher: false,
      submittedAtMs: null,
      remainingMs: TEACHER_EDIT_WINDOW_MS,
    };
  }

  if (normalizedRole !== 'teacher') {
    return {
      allowed: false,
      reason: 'unauthorized',
      isExpiredForTeacher: true,
      submittedAtMs: submittedMs,
      remainingMs: 0,
    };
  }

  if (submittedMs === null) {
    return {
      allowed: false,
      reason: 'missing_timestamp',
      isExpiredForTeacher: true,
      submittedAtMs: null,
      remainingMs: 0,
    };
  }

  const elapsedMs = Math.max(0, nowMs - submittedMs);
  const remainingMs = Math.max(0, TEACHER_EDIT_WINDOW_MS - elapsedMs);
  const allowed = elapsedMs < TEACHER_EDIT_WINDOW_MS;

  return {
    allowed,
    reason: allowed ? 'within_window' : 'expired',
    isExpiredForTeacher: !allowed,
    submittedAtMs: submittedMs,
    elapsedMs,
    remainingMs,
    expiresAtMs: submittedMs + TEACHER_EDIT_WINDOW_MS,
  };
}

export function formatRemainingEditTime(remainingMs) {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return '0m left';
  const totalMinutes = Math.ceil(remainingMs / 60000);
  if (totalMinutes < 60) return `${totalMinutes}m left`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m left` : `${hours}h left`;
}
