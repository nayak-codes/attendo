import React, { useState, useEffect } from 'react';
import {
  X,
  Building2,
  BookOpen,
  Calendar,
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  Check,
  Clock,
  Sliders,
  CheckCircle2,
  GraduationCap,
} from 'lucide-react';
import { db, collection, query, where, onSnapshot } from '../firebase';
import { getSubjectsFromTimetableForTeacher } from '../utils/sectionAllocations';
import './FacultyProfileModal.css';

const DAYS_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const FacultyProfileModal = ({
  teacher,
  adminCollegeCode,
  onClose,
  onEditAllocations,
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const [copiedField, setCopiedField] = useState('');
  const [recentSessions, setRecentSessions] = useState([]);
  const [timetables, setTimetables] = useState([]);
  const [loadingActivity, setLoadingActivity] = useState(true);

  useEffect(() => {
    if (!teacher) return;
    setLoadingActivity(true);

    const tIdentifiers = new Set(
      [teacher.id, teacher.uid, teacher.collegeId]
        .filter(Boolean)
        .map((v) => String(v).trim().toLowerCase())
    );
    const tNameLower = (teacher.name || '').trim().toLowerCase();

    const sessQ = query(collection(db, 'sessions'));
    const unsubSess = onSnapshot(
      sessQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((s) => {
            const code = (s.collegeCode || '').toUpperCase().trim();
            if (adminCollegeCode && code && code !== adminCollegeCode.toUpperCase().trim()) {
              return false;
            }
            const idMatch =
              s.teacherId && tIdentifiers.has(String(s.teacherId).trim().toLowerCase());
            const nameMatch =
              s.teacherName && tNameLower && s.teacherName.trim().toLowerCase() === tNameLower;
            return idMatch || nameMatch;
          })
          .sort((a, b) => (b.firstSubmittedAtMs || 0) - (a.firstSubmittedAtMs || 0));
        setRecentSessions(list);
        setLoadingActivity(false);
      },
      () => setLoadingActivity(false)
    );

    const ttQ = adminCollegeCode
      ? query(collection(db, 'timetables'), where('collegeCode', '==', adminCollegeCode))
      : query(collection(db, 'timetables'));
    const unsubTt = onSnapshot(
      ttQ,
      (snap) => {
        setTimetables(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    return () => {
      unsubSess();
      unsubTt();
    };
  }, [teacher, adminCollegeCode]);

  if (!teacher) return null;

  const copyValue = (key, text) => {
    if (!text) return;
    navigator.clipboard?.writeText(String(text)).catch(() => {});
    setCopiedField(key);
    setTimeout(() => setCopiedField(''), 1800);
  };

  const allocs = Array.isArray(teacher.sectionAllocations) ? teacher.sectionAllocations : [];

  // Derive timetable slots assigned to this teacher across college timetables
  const tIds = new Set(
    [teacher.id, teacher.uid, teacher.collegeId].filter(Boolean).map((v) => String(v).trim())
  );
  const tName = (teacher.name || '').toLowerCase().trim();
  const weeklySlots = [];

  timetables.forEach((tt) => {
    const schedule = tt.schedule || {};
    DAYS_ORDER.forEach((day) => {
      const cells = Array.isArray(schedule[day]) ? schedule[day] : [];
      cells.forEach((cell) => {
        if (!cell) return;
        const idMatch = cell.teacherId && tIds.has(String(cell.teacherId).trim());
        const nameMatch =
          cell.teacherName && tName && cell.teacherName.toLowerCase().trim() === tName;
        if (idMatch || nameMatch) {
          weeklySlots.push({
            day,
            period: cell.period,
            subject: cell.subject || 'Session',
            section: tt.section || '—',
            year: tt.year || '',
          });
        }
      });
    });
  });

  // Derive all subjects across structured allocations + timetable
  const allSubjectsSet = new Set();
  allocs.forEach((a) => (a.subjects || []).forEach((s) => s && allSubjectsSet.add(s)));
  timetables.forEach((tt) => {
    getSubjectsFromTimetableForTeacher(teacher, tt.schedule).forEach((s) =>
      allSubjectsSet.add(s)
    );
  });
  if (allSubjectsSet.size === 0 && Array.isArray(teacher.assignedSubjects)) {
    teacher.assignedSubjects.forEach((s) => s && allSubjectsSet.add(s));
  }

  const initial = (teacher.name || 'F').trim().charAt(0).toUpperCase();

  return (
    <div className="fpm-overlay" onClick={onClose}>
      <div className="fpm-card" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="fpm-header">
          <div className="fpm-profile-top">
            <div className="fpm-avatar">{initial}</div>
            <div>
              <div className="fpm-badges-line">
                <span className="fpm-role-pill">
                  <GraduationCap size={11} /> Faculty Profile
                </span>
                <span className="fpm-dept-pill">{teacher.department || 'CSE'}</span>
                <span className="fpm-active-pill">
                  <span className="fpm-dot" /> Active
                </span>
              </div>
              <h2 className="fpm-name">{teacher.name || 'Faculty Member'}</h2>
              <p className="fpm-id-sub">
                Faculty ID: <strong>{teacher.collegeId || teacher.id}</strong>
                {teacher.collegeCode ? ` • ${teacher.collegeCode}` : ''}
              </p>
            </div>
          </div>
          <button type="button" className="fpm-close" onClick={onClose} aria-label="Close profile">
            <X size={16} />
          </button>
        </div>

        <div className="fpm-body">
          {/* Quick KPI strip */}
          <div className="fpm-stats-row">
            <div className="fpm-stat-box">
              <span className="fpm-stat-val">{allocs.length}</span>
              <span className="fpm-stat-lbl">Sections</span>
            </div>
            <div className="fpm-stat-box">
              <span className="fpm-stat-val">{allSubjectsSet.size}</span>
              <span className="fpm-stat-lbl">Subjects</span>
            </div>
            <div className="fpm-stat-box">
              <span className="fpm-stat-val">{weeklySlots.length}</span>
              <span className="fpm-stat-lbl">Weekly Slots</span>
            </div>
            <div className="fpm-stat-box">
              <span className="fpm-stat-val">{recentSessions.length}</span>
              <span className="fpm-stat-lbl">Classes Taken</span>
            </div>
          </div>

          {/* Credentials Box */}
          <div className="fpm-section">
            <div className="fpm-section-title">
              <KeyRound size={13} /> Portal Credentials
            </div>
            <div className="fpm-cred-grid">
              <div className="fpm-cred-item">
                <span className="fpm-cred-lbl">Login ID</span>
                <div className="fpm-cred-val-row">
                  <code>{teacher.collegeId || teacher.id}</code>
                  <button
                    type="button"
                    className="fpm-icon-mini"
                    onClick={() => copyValue('id', teacher.collegeId || teacher.id)}
                    title="Copy ID"
                  >
                    {copiedField === 'id' ? <Check size={12} /> : <Copy size={12} />}
                  </button>
                </div>
              </div>
              <div className="fpm-cred-item">
                <span className="fpm-cred-lbl">Password</span>
                <div className="fpm-cred-val-row">
                  <code>{showPassword ? teacher.password || 'teacher123' : '••••••••'}</code>
                  <button
                    type="button"
                    className="fpm-icon-mini"
                    onClick={() => setShowPassword((prev) => !prev)}
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={12} /> : <Eye size={12} />}
                  </button>
                  <button
                    type="button"
                    className="fpm-icon-mini"
                    onClick={() => copyValue('pw', teacher.password || 'teacher123')}
                    title="Copy password"
                  >
                    {copiedField === 'pw' ? <Check size={12} /> : <Copy size={12} />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Year & Section Allocations */}
          <div className="fpm-section">
            <div className="fpm-section-title">
              <Building2 size={13} /> Assigned Sections &amp; Subjects
            </div>
            {allocs.length === 0 ? (
              <div className="fpm-empty-box">
                No section/year assigned yet. Click &ldquo;Edit Allocations&rdquo; to assign sections and subjects.
              </div>
            ) : (
              <div className="fpm-alloc-grid">
                {allocs.map((a, idx) => (
                  <div key={a.sectionId || idx} className="fpm-alloc-card">
                    <div className="fpm-alloc-top">
                      <span className="fpm-alloc-sec">{a.section}</span>
                      <span className="fpm-alloc-yr">{a.year}</span>
                    </div>
                    <div className="fpm-subj-list">
                      {(a.subjects || []).map((s) => (
                        <span key={s} className="fpm-subj-chip">
                          <BookOpen size={11} /> {s}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Weekly Timetable Slots */}
          <div className="fpm-section">
            <div className="fpm-section-title">
              <Calendar size={13} /> Timetable Schedule ({weeklySlots.length})
            </div>
            {weeklySlots.length === 0 ? (
              <div className="fpm-empty-box">No timetable periods configured for this faculty yet.</div>
            ) : (
              <div className="fpm-slots-list">
                {weeklySlots.map((slot, idx) => (
                  <div key={`${slot.day}_${slot.period}_${idx}`} className="fpm-slot-row">
                    <span className="fpm-slot-day">{slot.day.slice(0, 3)} • P{slot.period}</span>
                    <span className="fpm-slot-subj">{slot.subject}</span>
                    <span className="fpm-slot-sec">
                      {slot.section} {slot.year ? `(${slot.year})` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Attendance Sessions */}
          <div className="fpm-section">
            <div className="fpm-section-title">
              <Clock size={13} /> Recent Attendance Sessions
            </div>
            {loadingActivity ? (
              <div className="fpm-empty-box">Loading activity...</div>
            ) : recentSessions.length === 0 ? (
              <div className="fpm-empty-box">No attendance sessions submitted by this faculty yet.</div>
            ) : (
              <div className="fpm-slots-list">
                {recentSessions.slice(0, 5).map((sess) => {
                  const present = sess.presentCount ?? 0;
                  const total = sess.totalCount ?? 0;
                  return (
                    <div key={sess.id} className="fpm-slot-row">
                      <span className="fpm-slot-day">{sess.date || '—'}</span>
                      <span className="fpm-slot-subj">
                        {sess.subject || 'Session'} ({sess.section})
                      </span>
                      <span className="fpm-att-pill">
                        <CheckCircle2 size={11} /> {present}/{total} P
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="fpm-footer">
          <button type="button" className="fpm-btn-secondary" onClick={onClose}>
            Close
          </button>
          {onEditAllocations && (
            <button
              type="button"
              className="fpm-btn-primary"
              onClick={() => onEditAllocations(teacher)}
            >
              <Sliders size={14} /> Edit Section &amp; Subject Allocations
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default FacultyProfileModal;
