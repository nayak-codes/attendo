import React, { useState, useMemo, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ClipboardCheck,
  Search,
  CheckCircle2,
  XCircle,
  Eye,
  BarChart3,
  Send,
  Lock,
  LayoutGrid,
  List,
} from 'lucide-react';
import StudentCard from '../components/StudentCard';
import { useAuth } from '../context/AuthContext';
import { useAttendance } from '../context/AttendanceContext';
import { db, collection, query, where, onSnapshot } from '../firebase';
import {
  FACULTY_CUTOFF_LABEL,
  buildLast3DaysAttendance,
  canEditAttendanceSession,
  canMarkAttendanceSlot,
  formatRemainingEditTime,
  getLocalDateString,
  studentMatchesSessionRoster,
} from '../utils/attendancePolicy';
import './AttendancePage.css';

const normalizeSecCode = (v) =>
  String(v || 'A')
    .replace(/.*-/, '')
    .toUpperCase()
    .trim();

const AttendancePage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const sessionInfo = useMemo(
    () => location.state?.sessionInfo || {},
    [location.state]
  );
  const [liveStudents, setLiveStudents] = useState([]);
  const [collegeSessions, setCollegeSessions] = useState([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const actorRole = String(user?.role || 'teacher').toLowerCase();
  const returnPath = actorRole === 'admin' ? '/admin' : '/teacher';
  const targetSection = normalizeSecCode(sessionInfo.section || 'A');
  const collegeCode =
    sessionInfo.collegeCode ||
    user?.selectedCollegeCode ||
    user?.collegeCode ||
    '';

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!collegeCode) return;
    const targetCode = collegeCode.toUpperCase().trim();
    const unsubSess = onSnapshot(
      query(collection(db, 'sessions')),
      (snap) => {
        const docs = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((s) => Boolean(s.collegeCode) && s.collegeCode.toUpperCase().trim() === targetCode);
        setCollegeSessions(docs);
      },
      () => {}
    );
    return () => unsubSess();
  }, [collegeCode]);

  useEffect(() => {
    const q = query(collection(db, 'users'), where('role', '==', 'student'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((s) => {
            const c = s.selectedCollegeCode || s.collegeCode || s.collegeId;
            if (
              c &&
              collegeCode &&
              !String(c).toUpperCase().startsWith(collegeCode.toUpperCase()) &&
              String(c).toUpperCase() !== collegeCode.toUpperCase()
            ) {
              return false;
            }
            return studentMatchesSessionRoster(s, sessionInfo);
          })
          .sort((a, b) =>
            String(a.rollNo || a.collegeId || a.name || '').localeCompare(
              String(b.rollNo || b.collegeId || b.name || ''),
              undefined,
              { numeric: true, sensitivity: 'base' }
            )
          );
        setLiveStudents(docs);
      },
      () => {}
    );
    return () => unsub();
  }, [collegeCode, targetSection, sessionInfo.department, sessionInfo.year]);

  const sectionStudents = liveStudents;

  const last3Days = useMemo(
    () =>
      buildLast3DaysAttendance({
        sessions: collegeSessions,
        students: sectionStudents,
        sessionInfo,
        targetDate: sessionInfo.date || getLocalDateString(nowMs),
      }),
    [collegeSessions, sectionStudents, sessionInfo, nowMs]
  );

  const editAccess = useMemo(() => {
    if (sessionInfo.isEdit) {
      return canEditAttendanceSession({
        session: sessionInfo,
        role: actorRole,
        nowMs,
      });
    }
    return canMarkAttendanceSlot({
      date: sessionInfo.date,
      slotTime: sessionInfo.session || sessionInfo.time,
      role: actorRole,
      nowMs,
    });
  }, [sessionInfo, actorRole, nowMs]);

  const isLocked = !editAccess.allowed;

  const [attendance, setAttendance] = useState(() => {
    const existing = sessionInfo.existingAttendance || {};
    const listMap = {};
    (sessionInfo.attendanceList || []).forEach((rec) => {
      const k = rec.studentId || rec.id;
      if (k) listMap[k] = rec.status;
      if (rec.rollNo) listMap[String(rec.rollNo).toUpperCase()] = rec.status;
    });
    const init = {};
    sectionStudents.forEach((s) => {
      init[s.id] =
        existing[s.id] ||
        existing[s.rollNo] ||
        listMap[s.id] ||
        listMap[String(s.rollNo || '').toUpperCase()] ||
        'present';
    });
    return init;
  });

  useEffect(() => {
    const existing = sessionInfo.existingAttendance || {};
    const listMap = {};
    (sessionInfo.attendanceList || []).forEach((rec) => {
      const k = rec.studentId || rec.id;
      if (k) listMap[k] = rec.status;
      if (rec.rollNo) listMap[String(rec.rollNo).toUpperCase()] = rec.status;
    });
    setAttendance((prev) => {
      const next = { ...prev };
      sectionStudents.forEach((s) => {
        if (!next[s.id]) {
          next[s.id] =
            existing[s.id] ||
            existing[s.rollNo] ||
            listMap[s.id] ||
            listMap[String(s.rollNo || '').toUpperCase()] ||
            'present';
        }
      });
      return next;
    });
  }, [sectionStudents, sessionInfo.existingAttendance, sessionInfo.attendanceList]);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'present' | 'absent'
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [showPreview, setShowPreview] = useState(false);

  const toggleStudent = (studentId) => {
    if (isLocked) return;
    setAttendance((prev) => ({
      ...prev,
      [studentId]: prev[studentId] === 'present' ? 'absent' : 'present',
    }));
  };

  const markAllPresent = () => {
    if (isLocked) return;
    const all = {};
    sectionStudents.forEach((s) => {
      all[s.id] = 'present';
    });
    setAttendance(all);
  };

  const markAllAbsent = () => {
    if (isLocked) return;
    const all = {};
    sectionStudents.forEach((s) => {
      all[s.id] = 'absent';
    });
    setAttendance(all);
  };

  const presentCount = Object.values(attendance).filter((v) => v === 'present').length;
  const absentCount = Object.values(attendance).filter((v) => v === 'absent').length;
  const total = sectionStudents.length;
  const presentPct = total > 0 ? Math.round((presentCount / total) * 100) : 0;

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sectionStudents.filter((s) => {
      const matchesStatus =
        statusFilter === 'all' || attendance[s.id] === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.rollNo || '').toLowerCase().includes(q) ||
        String(s.collegeId || '').toLowerCase().includes(q) ||
        String(s.id || '').toLowerCase().includes(q)
      );
    });
  }, [sectionStudents, searchQuery, statusFilter, attendance]);

  const absentRollPreview = useMemo(
    () =>
      sectionStudents
        .filter((s) => attendance[s.id] === 'absent')
        .map((s) => s.rollNo || s.collegeId || s.name)
        .slice(0, 4),
    [sectionStudents, attendance]
  );

  if (showPreview) {
    return (
      <AttendancePreview
        sessionInfo={sessionInfo}
        attendance={attendance}
        students={sectionStudents}
        presentCount={presentCount}
        absentCount={absentCount}
        onBack={() => setShowPreview(false)}
        navigate={navigate}
        returnPath={returnPath}
        actorRole={actorRole}
        isLocked={isLocked}
      />
    );
  }

  return (
    <div className="attendance-page page-wrapper">
      <div className="att-header">
        <div className="container">
          <div className="att-header-inner">
            <div className="att-session-info">
              <button type="button" className="back-btn" onClick={() => navigate(returnPath)}>
                <ArrowLeft size={14} />
                <span>Back</span>
              </button>
              <div>
                <h1 className="att-title">
                  <ClipboardCheck size={20} style={{ verticalAlign: 'text-bottom', marginRight: 8 }} />
                  {sessionInfo.isEdit ? 'Edit Attendance' : 'Attendance'} — {sessionInfo.subject || 'Session'}
                </h1>
                <p className="att-meta">
                  {sessionInfo.department} • {sessionInfo.year} • Section {sessionInfo.section} •{' '}
                  {sessionInfo.session} • {sessionInfo.date}
                  {sessionInfo.isEdit && actorRole !== 'admin' && editAccess.allowed
                    ? ` • ${formatRemainingEditTime(editAccess.remainingMs)}`
                    : ''}
                </p>
              </div>
            </div>

            <div className="live-counter">
              <div className="counter-item present-counter">
                <span className="counter-num">{presentCount}</span>
                <span className="counter-label">Present</span>
              </div>
              <div className="counter-divider" />
              <div className="counter-item absent-counter">
                <span className="counter-num">{absentCount}</span>
                <span className="counter-label">Absent</span>
              </div>
              <div className="counter-divider" />
              <div className="counter-item total-counter">
                <span className="counter-num">{total}</span>
                <span className="counter-label">Total</span>
              </div>
            </div>
          </div>

          <div className="att-progress-bar-wrapper">
            <div className="att-progress-bar">
              <motion.div
                className="att-progress-fill"
                initial={{ width: '100%' }}
                animate={{ width: `${presentPct}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
            <span className="att-progress-label">{presentPct}% Present</span>
          </div>
        </div>
      </div>

      <div className="container att-body">
        <div className="att-controls">
          <div className="search-wrapper">
            <Search size={15} className="search-icon" />
            <input
              id="student-search"
              type="text"
              className="input-field search-input"
              placeholder="Search by student name or roll number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="att-filter-pills" role="group" aria-label="Filter students by status">
            {[
              { id: 'all', label: `All (${total})` },
              { id: 'present', label: `Present (${presentCount})` },
              { id: 'absent', label: `Absent (${absentCount})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                className={`att-filter-pill ${statusFilter === f.id ? 'active' : ''}`}
                onClick={() => setStatusFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="bulk-actions">
            <button
              type="button"
              className="bulk-btn present-bulk"
              onClick={markAllPresent}
              disabled={isLocked}
              id="mark-all-present"
            >
              <CheckCircle2 size={14} />
              <span>All Present</span>
            </button>
            <button
              type="button"
              className="bulk-btn absent-bulk"
              onClick={markAllAbsent}
              disabled={isLocked}
              id="mark-all-absent"
            >
              <XCircle size={14} />
              <span>All Absent</span>
            </button>

            <div className="att-view-switch" role="group" aria-label="Card layout">
              <button
                type="button"
                className={`att-view-btn ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setViewMode('grid')}
                title="Grid view"
                aria-label="Grid view"
              >
                <LayoutGrid size={15} />
              </button>
              <button
                type="button"
                className={`att-view-btn ${viewMode === 'list' ? 'active' : ''}`}
                onClick={() => setViewMode('list')}
                title="Compact list view"
                aria-label="Compact list view"
              >
                <List size={15} />
              </button>
            </div>
          </div>
        </div>

        <div className="att-instruction">
          <div className="att-instruction-left">
            {isLocked ? (
              <>
                <Lock size={14} style={{ color: 'var(--absent-color)' }} />
                <span>
                  <strong>
                    {editAccess.reason === 'before_class_time'
                      ? `Opens at ${editAccess.opensLabel}.`
                      : `Same-day faculty window closed at ${FACULTY_CUTOFF_LABEL}.`}
                  </strong>{' '}
                  Only an Admin can edit this attendance record.
                </span>
              </>
            ) : (
              <>
                <span className="pulse-dot green-pulse" />
                <span>
                  Students default to <strong>Present</strong> — click any card to toggle{' '}
                  <strong>Absent</strong>.
                </span>
              </>
            )}
          </div>
          {last3Days.dates?.length > 0 && (
            <div className="att-legend-right">
              <span>Last {last3Days.dates.length} classes:</span>
              <span className="att-leg-item">
                <i className="att-leg-dot present" /> Present
              </span>
              <span className="att-leg-item">
                <i className="att-leg-dot absent">X</i> Absent
              </span>
            </div>
          )}
        </div>

        <div className={`student-grid ${viewMode === 'list' ? 'is-list' : ''}`}>
          {filteredStudents.map((student) => {
            const hist =
              last3Days.byStudentKey[student.id] ||
              last3Days.byStudentKey[String(student.rollNo || student.collegeId || '').toUpperCase().trim()] ||
              [];
            return (
              <StudentCard
                key={student.id}
                student={student}
                status={attendance[student.id]}
                onToggle={toggleStudent}
                recentHistory={hist}
                compact={viewMode === 'list'}
              />
            );
          })}
        </div>

        {filteredStudents.length === 0 && (
          <div className="no-results glass-card">
            <p>
              No students found
              {searchQuery ? ` matching "${searchQuery}"` : ` with status "${statusFilter}"`}.
            </p>
          </div>
        )}
      </div>

      <div className="preview-sticky">
        <div className="container preview-sticky-inner">
          <div className="preview-summary">
            <span className="summary-chip present-chip">
              <CheckCircle2 size={14} /> {presentCount} Present
            </span>
            <span className="summary-chip absent-chip">
              <XCircle size={14} /> {absentCount} Absent
            </span>
            {absentRollPreview.length > 0 && (
              <span className="preview-absent-rolls">
                Absent: {absentRollPreview.join(', ')}
                {absentCount > absentRollPreview.length
                  ? ` +${absentCount - absentRollPreview.length} more`
                  : ''}
              </span>
            )}
          </div>
          <button
            type="button"
            id="preview-attendance-btn"
            className="btn-primary preview-btn"
            onClick={() => setShowPreview(true)}
            disabled={isLocked}
          >
            {isLocked ? <Lock size={16} /> : <Eye size={16} />}
            <span>
              {isLocked
                ? editAccess.reason === 'before_class_time'
                  ? `Opens ${editAccess.opensLabel}`
                  : `Locked (${FACULTY_CUTOFF_LABEL})`
                : sessionInfo.isEdit
                ? 'Preview & Update'
                : 'Preview & Submit'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

const AttendancePreview = ({
  sessionInfo,
  attendance,
  students,
  presentCount,
  absentCount,
  onBack,
  navigate,
  returnPath,
  actorRole,
  isLocked,
}) => {
  const { submitAttendance } = useAttendance();
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const absentStudents = students.filter((s) => attendance[s.id] === 'absent');
  const presentStudents = students.filter((s) => attendance[s.id] === 'present');
  const pct = students.length > 0 ? Math.round((presentCount / students.length) * 100) : 0;

  const handleSubmit = async () => {
    setSubmitError('');
    const access = sessionInfo.isEdit
      ? canEditAttendanceSession({ session: sessionInfo, role: actorRole })
      : canMarkAttendanceSlot({
          date: sessionInfo.date,
          slotTime: sessionInfo.session || sessionInfo.time,
          role: actorRole,
        });
    if (!access.allowed || isLocked) {
      setSubmitError(
        access.message ||
          `Faculty attendance marking & editing closes at ${FACULTY_CUTOFF_LABEL}. Only an Admin can modify this session.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const list = students.map((s) => ({
        studentId: s.id,
        id: s.id,
        name: s.name,
        rollNo: s.rollNo,
        status: attendance[s.id],
      }));
      await submitAttendance(sessionInfo, list);
      setSubmitted(true);
      setTimeout(() => navigate(returnPath || '/teacher'), 1800);
    } catch (err) {
      setSubmitError(err?.message || 'Failed to save attendance. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div
        className="page-wrapper"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '80vh' }}
      >
        <div
          className="success-card glass-card"
          style={{ textAlign: 'center', padding: '44px 36px', maxWidth: '420px' }}
        >
          <CheckCircle2 size={44} color="var(--present-color)" style={{ marginBottom: 14 }} />
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700, marginBottom: '8px' }}>
            Attendance Submitted
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '16px' }}>
            {presentCount} Present • {absentCount} Absent
          </p>
          <div
            style={{
              width: '100%',
              height: '4px',
              background: 'var(--bg-card-hover)',
              borderRadius: '999px',
              overflow: 'hidden',
            }}
          >
            <motion.div
              style={{ height: '100%', background: 'var(--present-color)', borderRadius: '999px' }}
              initial={{ width: '0%' }}
              animate={{ width: '100%' }}
              transition={{ duration: 2 }}
            />
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '10px' }}>
            Returning to dashboard...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="preview-page page-wrapper">
      <div className="container" style={{ paddingTop: '28px', paddingBottom: '60px' }}>
        <button type="button" className="back-btn" onClick={onBack} style={{ marginBottom: '18px' }}>
          <ArrowLeft size={14} />
          <span>Edit Attendance</span>
        </button>

        <h1 className="att-title">Preview Attendance</h1>
        <p className="att-meta" style={{ marginBottom: '22px' }}>
          {sessionInfo.subject} • {sessionInfo.date} • {sessionInfo.session}
        </p>

        <div className="preview-summary-grid">
          <div className="preview-stat-card present-stat">
            <div className="preview-stat-num">{presentCount}</div>
            <div className="preview-stat-label">
              <CheckCircle2 size={14} /> Present
            </div>
          </div>
          <div className="preview-stat-card absent-stat">
            <div className="preview-stat-num">{absentCount}</div>
            <div className="preview-stat-label">
              <XCircle size={14} /> Absent
            </div>
          </div>
          <div className="preview-stat-card">
            <div className="preview-stat-num">{pct}%</div>
            <div className="preview-stat-label">
              <BarChart3 size={14} /> Attendance
            </div>
          </div>
        </div>

        {absentStudents.length > 0 && (
          <div className="preview-section glass-card" style={{ marginBottom: '16px' }}>
            <h3 className="preview-section-title absent-title">Absent Students ({absentCount})</h3>
            <div className="preview-list">
              {absentStudents.map((s) => (
                <div key={s.id} className="preview-row absent-row">
                  <span className="preview-roll">{s.rollNo}</span>
                  <span className="preview-name">{s.name}</span>
                  <span className="preview-badge absent-badge">ABSENT</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="preview-section glass-card" style={{ marginBottom: '28px' }}>
          <h3 className="preview-section-title present-title">Present Students ({presentCount})</h3>
          <div className="preview-list">
            {presentStudents.map((s) => (
              <div key={s.id} className="preview-row">
                <span className="preview-roll">{s.rollNo}</span>
                <span className="preview-name">{s.name}</span>
                <span className="preview-badge present-badge">PRESENT</span>
              </div>
            ))}
          </div>
        </div>

        {submitError && (
          <div
            style={{
              background: 'var(--absent-bg)',
              border: '1px solid var(--border-absent)',
              color: 'var(--absent-color)',
              padding: '10px 14px',
              borderRadius: '10px',
              fontSize: '0.85rem',
              marginBottom: '16px',
            }}
          >
            {submitError}
          </div>
        )}

        <div className="preview-actions">
          <button type="button" className="btn-secondary" onClick={onBack}>
            <ArrowLeft size={15} />
            <span>Edit</span>
          </button>
          <button
            type="button"
            id="submit-attendance-btn"
            className="btn-primary submit-btn"
            onClick={handleSubmit}
            disabled={submitting || isLocked}
          >
            {submitting ? (
              <span className="loading-dots">
                <span />
                <span />
                <span />
              </span>
            ) : (
              <>
                <Send size={15} />
                <span>{sessionInfo.isEdit ? 'Update Attendance' : 'Submit Attendance'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AttendancePage;
