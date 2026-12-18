import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Users,
  X,
  BarChart3,
  BookOpen,
  Calendar,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Smartphone,
  Search,
  Sparkles,
  GraduationCap,
  Sliders,
  Plus,
  Pencil,
  ArrowRight,
  Clock,
  Upload,
} from 'lucide-react';
import { db, collection, doc, query, where, onSnapshot } from '../../firebase';
import {
  studentMatchesSection,
  attendanceMatchesSection,
  getTeacherSectionAllocation,
} from '../../utils/sectionAllocations';
import FacultyProfileModal from '../../components/FacultyProfileModal';
import StudentBulkImportModal from '../../components/StudentBulkImportModal';
import './SectionAnalytics.css';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PERIOD_SLOTS = [1, 2, 3, 4, 5, 6, 7];

const SectionAnalytics = ({
  section,
  initialTab = 'overview',
  adminCollegeCode,
  onClose,
  onNavigateTab,
  onEditTeacherAllocations,
}) => {
  const [students, setStudents] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [collegeTeachers, setCollegeTeachers] = useState([]);
  const [timetable, setTimetable] = useState({});
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState(initialTab || 'overview');
  const [selectedFacultyProfile, setSelectedFacultyProfile] = useState(null);
  const [searchStudent, setSearchStudent] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'critical' | 'warning' | 'good' | 'fresh'
  const [showBulkImportModal, setShowBulkImportModal] = useState(false);
  const [importToast, setImportToast] = useState('');

  // Load students in this section & year
  useEffect(() => {
    if (!section || !adminCollegeCode) return;
    const targetCode = adminCollegeCode.toUpperCase().trim();
    const q = query(collection(db, 'users'), where('role', '==', 'student'));
    const unsub = onSnapshot(q, (snap) => {
      const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const filtered = all.filter((s) => {
        const code = (s.collegeCode || s.selectedCollegeCode || '').toUpperCase().trim();
        if (code && code !== targetCode) return false;
        return studentMatchesSection(s, section);
      });
      setStudents(filtered);
    });
    return () => unsub();
  }, [section, adminCollegeCode]);

  // Load attendance records for this section & year (merge sessions + legacy docs)
  useEffect(() => {
    if (!section || !adminCollegeCode) return;
    const targetCode = adminCollegeCode.toUpperCase().trim();
    let sessDocs = [];
    let legacyDocs = [];

    const syncMerged = () => {
      const byId = new Map();
      legacyDocs.forEach((r) => byId.set(r.id, r));
      sessDocs.forEach((r) => byId.set(r.id, r));
      const merged = Array.from(byId.values()).filter((r) =>
        attendanceMatchesSection(r, section)
      );
      setAttendance(merged);
      setLoading(false);
    };

    const unsubSess = onSnapshot(
      query(collection(db, 'sessions')),
      (snap) => {
        sessDocs = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((s) => {
            const code = (s.collegeCode || '').toUpperCase().trim();
            return Boolean(code) && code === targetCode;
          });
        syncMerged();
      },
      () => setLoading(false)
    );

    const unsubLegacy = onSnapshot(
      query(collection(db, 'attendance'), where('collegeCode', '==', adminCollegeCode)),
      (snap) => {
        legacyDocs = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((r) => Array.isArray(r.students) && r.students.length > 0);
        syncMerged();
      },
      () => {}
    );

    return () => {
      unsubSess();
      unsubLegacy();
    };
  }, [section, adminCollegeCode]);

  // Load all faculty for this college
  useEffect(() => {
    if (!section || !adminCollegeCode) return;
    const targetCode = adminCollegeCode.toUpperCase().trim();
    const q = query(collection(db, 'users'), where('role', '==', 'teacher'));
    const unsub = onSnapshot(q, (snap) => {
      const all = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((t) => {
          const code = (t.collegeCode || t.selectedCollegeCode || '').toUpperCase().trim();
          return Boolean(code) && code === targetCode;
        });
      setCollegeTeachers(all);
    });
    return () => unsub();
  }, [section, adminCollegeCode]);

  // Load timetable for this section
  useEffect(() => {
    if (!section || !adminCollegeCode) return;
    const yearClean = (section.year || '').replace(/\s/g, '');
    const ttId =
      section.id ||
      `${adminCollegeCode}_${section.department}_${yearClean}_${section.sectionLetter}`;

    const unsub = onSnapshot(doc(db, 'timetables', ttId), (snap) => {
      if (snap.exists() && snap.data()?.schedule) {
        setTimetable(snap.data().schedule || {});
      } else {
        setTimetable({});
      }
    });
    return () => unsub();
  }, [section, adminCollegeCode]);

  // Teachers assigned specifically to this section + academic year
  const teachers = useMemo(() => {
    return collegeTeachers
      .map((t) => {
        const alloc = getTeacherSectionAllocation(t, section, timetable);
        if (!alloc.assigned) return null;
        return { ...t, _sectionSubjects: alloc.subjects };
      })
      .filter(Boolean);
  }, [collegeTeachers, section, timetable]);

  const getTimetableCell = (day, periodNum) => {
    if (!timetable) return null;
    if (Array.isArray(timetable[day])) {
      return (
        timetable[day].find(
          (c) => c.period === periodNum || Number(c.period) === Number(periodNum)
        ) || null
      );
    }
    return timetable[`${day}_${periodNum}`] || timetable[`${day}_P${periodNum}`] || null;
  };

  const weeklyClassCount = useMemo(() => {
    let count = 0;
    DAYS.forEach((day) => {
      PERIOD_SLOTS.forEach((period) => {
        const cell = getTimetableCell(day, period);
        if (cell && cell.subject) count += 1;
      });
    });
    return count;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timetable]);

  // Per-student attendance stats
  const studentStats = useMemo(() => {
    return students.map((student) => {
      let totalClasses = 0;
      let presentCount = 0;

      attendance.forEach((record) => {
        const studentEntry = (record.students || []).find(
          (s) =>
            s.rollNo === student.rollNo ||
            s.rollNo === student.collegeId ||
            s.name === student.name
        );
        if (studentEntry !== undefined) {
          totalClasses++;
          if (studentEntry.status === 'present') presentCount++;
        }
      });

      const percentage =
        totalClasses > 0 ? Math.round((presentCount / totalClasses) * 100) : null;
      return { ...student, totalClasses, presentCount, percentage };
    });
  }, [students, attendance]);

  const below50 = studentStats.filter((s) => s.percentage !== null && s.percentage < 50);
  const below75 = studentStats.filter(
    (s) => s.percentage !== null && s.percentage >= 50 && s.percentage < 75
  );
  const above75 = studentStats.filter((s) => s.percentage !== null && s.percentage >= 75);
  const freshBaseline = studentStats.filter((s) => s.percentage === null);

  const filteredStudentsList = studentStats.filter((st) => {
    const matchSearch =
      (st.name || '').toLowerCase().includes(searchStudent.toLowerCase()) ||
      (st.rollNo || st.collegeId || '').toLowerCase().includes(searchStudent.toLowerCase());

    if (!matchSearch) return false;
    if (statusFilter === 'critical') return st.percentage !== null && st.percentage < 50;
    if (statusFilter === 'warning')
      return st.percentage !== null && st.percentage >= 50 && st.percentage < 75;
    if (statusFilter === 'good') return st.percentage !== null && st.percentage >= 75;
    if (statusFilter === 'fresh') return st.percentage === null;
    return true;
  });

  // Merge subjects across attendance logs, faculty allocations, and timetable slots
  const mergedSubjects = useMemo(() => {
    const map = new Map();
    const ensureSub = (rawName) => {
      const clean = (rawName || '').trim();
      if (!clean) return null;
      const key = clean.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: clean,
          classes: 0,
          total: 0,
          present: 0,
          weeklySlots: 0,
          facultyNames: new Set(),
        });
      }
      return map.get(key);
    };

    teachers.forEach((t) => {
      (t._sectionSubjects || []).forEach((sub) => {
        const entry = ensureSub(sub);
        if (entry && t.name) entry.facultyNames.add(t.name);
      });
    });

    DAYS.forEach((day) => {
      PERIOD_SLOTS.forEach((p) => {
        const cell = getTimetableCell(day, p);
        if (cell && cell.subject) {
          const entry = ensureSub(cell.subject);
          if (entry) {
            entry.weeklySlots += 1;
            if (cell.teacherName) entry.facultyNames.add(cell.teacherName);
          }
        }
      });
    });

    attendance.forEach((record) => {
      if (!record.subject) return;
      const entry = ensureSub(record.subject);
      if (!entry) return;
      const recs = record.students || [];
      entry.classes += 1;
      entry.total += recs.length;
      entry.present += recs.filter((s) => s.status === 'present').length;
    });

    return Array.from(map.values())
      .map((item) => ({
        name: item.name,
        classes: item.classes,
        weeklySlots: item.weeklySlots,
        facultyList: Array.from(item.facultyNames),
        rate: item.total > 0 ? Math.round((item.present / item.total) * 100) : null,
        avgPresent: item.classes > 0 ? Math.round(item.present / item.classes) : 0,
      }))
      .sort((a, b) => {
        if (a.rate !== null && b.rate === null) return -1;
        if (a.rate === null && b.rate !== null) return 1;
        if (a.rate !== null && b.rate !== null) return a.rate - b.rate;
        return a.name.localeCompare(b.name);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teachers, timetable, attendance]);

  const recordedSubjects = mergedSubjects.filter((s) => s.classes > 0);

  // Overall section attendance rate
  let totalPresent = 0;
  let totalAll = 0;
  attendance.forEach((r) => {
    const st = r.students || [];
    totalAll += st.length;
    totalPresent += st.filter((s) => s.status === 'present').length;
  });
  const overallRate = totalAll > 0 ? Math.round((totalPresent / totalAll) * 100) : null;

  const getRateColor = (rate) => {
    if (rate === null) return 'var(--accent-blue)';
    if (rate >= 75) return 'var(--present-color)';
    if (rate >= 50) return 'var(--warning-color)';
    return 'var(--absent-color)';
  };

  const getRateTone = (rate) => {
    if (rate === null) return 'fresh';
    if (rate >= 75) return 'good';
    if (rate >= 50) return 'warning';
    return 'critical';
  };

  const getRateLabel = (rate) => {
    if (rate === null) return 'Fresh Baseline';
    if (rate >= 75) return 'Healthy Standing';
    if (rate >= 50) return 'Needs Attention';
    return 'Critical Standing';
  };

  const getInitials = (name) => {
    if (!name) return 'S';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  const goToStudentsFilter = (filterKey) => {
    setStatusFilter(filterKey);
    setActiveView('students');
  };

  const deptColor = getDeptColor(section.department);

  return (
    <motion.div
      className="section-analytics-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="section-analytics-panel"
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: 0.18 }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="sa-panel-header" style={{ '--dept-color': deptColor }}>
          <div className="sa-section-title-block">
            <div className="sa-header-top-row">
              <span
                className="sa-dept-pill"
                style={{
                  background: `${deptColor}16`,
                  color: deptColor,
                  borderColor: `${deptColor}38`,
                }}
              >
                {section.department}
              </span>
              <span className="sa-year-pill">{section.year}</span>
              <span className="sa-count-pill">
                <Users size={11} /> {students.length} Enrolled
              </span>
            </div>
            <div className="sa-header-title-row">
              <h2 className="sa-section-big-badge">Section {section.displayName}</h2>
            </div>
          </div>

          <button
            type="button"
            className="sa-close-btn"
            onClick={onClose}
            title="Close modal"
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* Underline Navigation Tabs */}
        <div className="sa-tabs-bar" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'overview'}
            className={`sa-tab-btn ${activeView === 'overview' ? 'active-view' : ''}`}
            onClick={() => setActiveView('overview')}
          >
            <BarChart3 size={14} />
            <span>Overview</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'students'}
            className={`sa-tab-btn ${activeView === 'students' ? 'active-view' : ''}`}
            onClick={() => setActiveView('students')}
          >
            <Users size={14} />
            <span>Students</span>
            <span className="sa-tab-count">{students.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'subjects'}
            className={`sa-tab-btn ${activeView === 'subjects' ? 'active-view' : ''}`}
            onClick={() => setActiveView('subjects')}
          >
            <BookOpen size={14} />
            <span>Subjects</span>
            <span className="sa-tab-count">{mergedSubjects.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'faculty'}
            className={`sa-tab-btn ${activeView === 'faculty' ? 'active-view' : ''}`}
            onClick={() => setActiveView('faculty')}
          >
            <GraduationCap size={14} />
            <span>Faculty</span>
            <span className="sa-tab-count">{teachers.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'timetable'}
            className={`sa-tab-btn ${activeView === 'timetable' ? 'active-view' : ''}`}
            onClick={() => setActiveView('timetable')}
          >
            <Calendar size={14} />
            <span>Timetable</span>
          </button>
        </div>

        <div className="sa-panel-body">
          {loading ? (
            <div className="sa-loading">
              <div className="sa-spinner" />
              <span>Loading Section Analytics...</span>
            </div>
          ) : (
            <>
              {/* OVERVIEW TAB */}
              {activeView === 'overview' && (
                <div className="sa-overview">
                  {/* Hero Attendance & Snapshot Card */}
                  <div className="sa-hero-card">
                    <div className="sa-hero-main">
                      <span className="sa-overall-label">OVERALL SECTION ATTENDANCE</span>
                      <div className="sa-hero-rate-row">
                        <span className="sa-overall-rate">
                          {overallRate !== null ? `${overallRate}%` : '0%'}
                        </span>
                        <span className={`sa-status-pill tone-${getRateTone(overallRate)}`}>
                          {getRateLabel(overallRate)}
                        </span>
                      </div>
                      <p className="sa-overall-classes">
                        {attendance.length > 0
                          ? `${attendance.length} attendance ${attendance.length === 1 ? 'session' : 'sessions'} recorded • ${recordedSubjects.length} ${recordedSubjects.length === 1 ? 'subject' : 'subjects'}`
                          : `Awaiting first attendance session for ${section.displayName} (${section.year})`}
                      </p>
                    </div>

                    <div className="sa-hero-stats-group">
                      <div className="sa-hero-stat">
                        <span className="sa-hero-stat-val">{students.length}</span>
                        <span className="sa-hero-stat-lbl">Students</span>
                      </div>
                      <div className="sa-hero-divider" />
                      <div className="sa-hero-stat">
                        <span className="sa-hero-stat-val">{teachers.length}</span>
                        <span className="sa-hero-stat-lbl">Faculty</span>
                      </div>
                      <div className="sa-hero-divider" />
                      <div className="sa-hero-stat">
                        <span className="sa-hero-stat-val">{weeklyClassCount}</span>
                        <span className="sa-hero-stat-lbl">Weekly Slots</span>
                      </div>
                    </div>

                    <div className="sa-rate-donut">
                      <svg viewBox="0 0 36 36" width="68" height="68" className="donut-svg">
                        <circle
                          cx="18"
                          cy="18"
                          r="15.9"
                          fill="none"
                          stroke="var(--border-subtle)"
                          strokeWidth="3.2"
                        />
                        {overallRate !== null && overallRate > 0 && (
                          <circle
                            cx="18"
                            cy="18"
                            r="15.9"
                            fill="none"
                            stroke={getRateColor(overallRate)}
                            strokeWidth="3.2"
                            strokeDasharray={`${overallRate} ${100 - overallRate}`}
                            strokeDashoffset="25"
                            strokeLinecap="round"
                          />
                        )}
                      </svg>
                      <div className="donut-label">
                        {overallRate !== null ? `${overallRate}%` : '0%'}
                      </div>
                    </div>
                  </div>

                  {/* Balanced 3-Tier Interactive Filter Cards */}
                  <div className="sa-tier-grid">
                    <button
                      type="button"
                      className={`sa-tier-card tier-critical ${below50.length > 0 ? 'has-items' : ''}`}
                      onClick={() => goToStudentsFilter('critical')}
                    >
                      <div className="sa-tier-top">
                        <span className="sa-tier-icon critical">
                          <AlertOctagon size={15} />
                        </span>
                        <span className="sa-tier-title">Below 50%</span>
                        <ArrowRight size={13} className="sa-tier-arrow" />
                      </div>
                      <div className="sa-tier-bottom">
                        <span className="sa-tier-num">{below50.length}</span>
                        <span className="sa-tier-sub">
                          {below50.length > 0 ? 'Critical alerts' : 'None critical'}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      className={`sa-tier-card tier-warning ${below75.length > 0 ? 'has-items' : ''}`}
                      onClick={() => goToStudentsFilter('warning')}
                    >
                      <div className="sa-tier-top">
                        <span className="sa-tier-icon warning">
                          <AlertTriangle size={15} />
                        </span>
                        <span className="sa-tier-title">50–75% Risk</span>
                        <ArrowRight size={13} className="sa-tier-arrow" />
                      </div>
                      <div className="sa-tier-bottom">
                        <span className="sa-tier-num">{below75.length}</span>
                        <span className="sa-tier-sub">
                          {below75.length > 0 ? 'Needs follow-up' : 'None at risk'}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      className={`sa-tier-card tier-good ${above75.length > 0 ? 'has-items' : ''}`}
                      onClick={() => goToStudentsFilter('good')}
                    >
                      <div className="sa-tier-top">
                        <span className="sa-tier-icon good">
                          <CheckCircle2 size={15} />
                        </span>
                        <span className="sa-tier-title">Above 75%</span>
                        <ArrowRight size={13} className="sa-tier-arrow" />
                      </div>
                      <div className="sa-tier-bottom">
                        <span className="sa-tier-num">{above75.length}</span>
                        <span className="sa-tier-sub">
                          {above75.length > 0 ? 'On target' : 'Awaiting records'}
                        </span>
                      </div>
                    </button>
                  </div>

                  {/* Two-Column Executive Breakdown */}
                  <div className="sa-overview-split">
                    {/* Left Panel: Assigned Faculty */}
                    <div className="sa-split-card">
                      <div className="sa-split-header">
                        <span className="sa-split-title">
                          <GraduationCap size={14} /> Assigned Faculty ({teachers.length})
                        </span>
                        <button
                          type="button"
                          className="sa-link-btn"
                          onClick={() => setActiveView('faculty')}
                        >
                          View all →
                        </button>
                      </div>

                      {teachers.length === 0 ? (
                        <div className="sa-split-empty">
                          <p>No faculty assigned to {section.displayName} ({section.year}) yet.</p>
                          <button
                            type="button"
                            className="sa-inline-cta"
                            onClick={() => {
                              onClose();
                              if (onNavigateTab) onNavigateTab('teachers', section.displayName);
                            }}
                          >
                            <Plus size={13} /> Assign Faculty
                          </button>
                        </div>
                      ) : (
                        <div className="sa-mini-list">
                          {teachers.slice(0, 3).map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              className="sa-mini-row clickable"
                              onClick={() => setSelectedFacultyProfile(t)}
                            >
                              <div className="sa-mini-avatar faculty">
                                {(t.name || 'F').trim().charAt(0).toUpperCase()}
                              </div>
                              <div className="sa-mini-info">
                                <div className="sa-mini-name">{t.name}</div>
                                <div className="sa-mini-meta">
                                  {(t._sectionSubjects || []).join(', ') || 'Assigned to section'}
                                </div>
                              </div>
                              <span className="sa-mini-pill">Profile →</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Right Panel: Subject Performance OR Student Readiness */}
                    <div className="sa-split-card">
                      {recordedSubjects.length > 0 ? (
                        <>
                          <div className="sa-split-header">
                            <span className="sa-split-title">
                              <BookOpen size={14} /> Subject Attendance Rates
                            </span>
                            <button
                              type="button"
                              className="sa-link-btn"
                              onClick={() => setActiveView('subjects')}
                            >
                              All ({mergedSubjects.length}) →
                            </button>
                          </div>
                          <div className="sa-mini-list">
                            {recordedSubjects.slice(0, 4).map((sub) => (
                              <div key={sub.name} className="sa-subj-row">
                                <div className="sa-subj-name">{sub.name}</div>
                                <div className="sa-subj-bar-wrap">
                                  <div
                                    className="sa-subj-bar-fill"
                                    style={{
                                      width: `${sub.rate}%`,
                                      background: getRateColor(sub.rate),
                                    }}
                                  />
                                </div>
                                <div
                                  className="sa-subj-rate"
                                  style={{ color: getRateColor(sub.rate) }}
                                >
                                  {sub.rate}%
                                </div>
                              </div>
                            ))}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="sa-split-header">
                            <span className="sa-split-title">
                              <Users size={14} /> Enrolled Students ({students.length})
                            </span>
                            <button
                              type="button"
                              className="sa-link-btn"
                              onClick={() => goToStudentsFilter('all')}
                            >
                              View roster →
                            </button>
                          </div>

                          {students.length === 0 ? (
                            <div className="sa-split-empty">
                              <p>No students enrolled in {section.displayName} ({section.year}) yet.</p>
                              <div className="sa-inline-actions">
                                <button
                                  type="button"
                                  className="sa-inline-cta secondary"
                                  onClick={() => setShowBulkImportModal(true)}
                                >
                                  <Upload size={13} /> Upload CSV / Excel
                                </button>
                                <button
                                  type="button"
                                  className="sa-inline-cta"
                                  onClick={() => {
                                    onClose();
                                    if (onNavigateTab) onNavigateTab('students', section.displayName);
                                  }}
                                >
                                  <Plus size={13} /> Enroll Manual
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="sa-mini-list">
                              {studentStats.slice(0, 3).map((st) => (
                                <div key={st.id} className="sa-mini-row">
                                  <div className="sa-mini-avatar student">
                                    {getInitials(st.name)}
                                  </div>
                                  <div className="sa-mini-info">
                                    <div className="sa-mini-name">{st.name}</div>
                                    <div className="sa-mini-meta">
                                      {st.rollNo || st.collegeId || 'No Roll No'}
                                    </div>
                                  </div>
                                  <span className="sa-fresh-tag">Baseline</span>
                                </div>
                              ))}
                              <div className="sa-ready-strip">
                                <Smartphone size={13} />
                                <span>
                                  Mobile attendance is ready for <strong>{section.displayName}</strong>
                                </span>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* STUDENTS TAB */}
              {activeView === 'students' && (
                <div className="sa-students-view">
                  <div className="sa-students-actions-bar">
                    <span className="sa-students-actions-hint">
                      Add students manually or import a CSV / Excel roster into <strong>{section.displayName}</strong>
                    </span>
                    <div className="sa-inline-actions">
                      <button
                        type="button"
                        className="sa-inline-cta secondary"
                        onClick={() => setShowBulkImportModal(true)}
                      >
                        <Upload size={13} /> Upload CSV / Excel
                      </button>
                      <button
                        type="button"
                        className="sa-inline-cta"
                        onClick={() => {
                          onClose();
                          if (onNavigateTab) onNavigateTab('students', section.displayName);
                        }}
                      >
                        <Plus size={13} /> Enroll Student
                      </button>
                    </div>
                  </div>

                  {importToast && (
                    <div className="sa-import-toast" role="status">
                      <CheckCircle2 size={14} />
                      <span>{importToast}</span>
                    </div>
                  )}

                  <div className="sa-student-controls">
                    <div className="sa-search-input-wrap">
                      <Search size={14} className="sa-search-icon" />
                      <input
                        type="text"
                        className="sa-search-input"
                        placeholder="Search student by name or roll no..."
                        value={searchStudent}
                        onChange={(e) => setSearchStudent(e.target.value)}
                      />
                      {searchStudent && (
                        <button
                          type="button"
                          className="sa-search-clear"
                          onClick={() => setSearchStudent('')}
                          aria-label="Clear search"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>

                    <div className="sa-filter-chips">
                      <button
                        type="button"
                        className={`sa-filter-chip ${statusFilter === 'all' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('all')}
                      >
                        All ({studentStats.length})
                      </button>
                      <button
                        type="button"
                        className={`sa-filter-chip chip-critical ${statusFilter === 'critical' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('critical')}
                      >
                        <AlertOctagon size={12} /> Critical ({below50.length})
                      </button>
                      <button
                        type="button"
                        className={`sa-filter-chip chip-warning ${statusFilter === 'warning' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('warning')}
                      >
                        <AlertTriangle size={12} /> Risk ({below75.length})
                      </button>
                      <button
                        type="button"
                        className={`sa-filter-chip chip-good ${statusFilter === 'good' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('good')}
                      >
                        <CheckCircle2 size={12} /> On Track ({above75.length})
                      </button>
                      <button
                        type="button"
                        className={`sa-filter-chip chip-fresh ${statusFilter === 'fresh' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('fresh')}
                      >
                        <Sparkles size={12} /> Baseline ({freshBaseline.length})
                      </button>
                    </div>
                  </div>

                  {below50.length > 0 && statusFilter === 'all' && (
                    <div className="sa-critical-banner">
                      <AlertOctagon size={15} />
                      <span>
                        <strong>{below50.length} students</strong> are below 50% attendance — follow-up recommended.
                      </span>
                    </div>
                  )}

                  <div className="sa-student-list">
                    {filteredStudentsList.length === 0 ? (
                      <div className="sa-no-data-card">
                        <div className="sa-no-data-icon">
                          <GraduationCap size={26} />
                        </div>
                        <div className="sa-no-data-title">No Matching Students</div>
                        <div className="sa-no-data-sub">
                          Try clearing your search filter or switching attendance status buckets.
                        </div>
                      </div>
                    ) : (
                      filteredStudentsList.map((student) => {
                        const pct = student.percentage;
                        const isCritical = pct !== null && pct < 50;
                        const isWarning = pct !== null && pct >= 50 && pct < 75;
                        const isGood = pct !== null && pct >= 75;
                        const isFresh = pct === null;

                        return (
                          <div
                            key={student.id}
                            className={`sa-student-card ${isCritical ? 'critical-card' : isWarning ? 'warning-card' : isGood ? 'good-card' : ''}`}
                          >
                            <div className="sa-student-left">
                              <div className="sa-student-avatar">
                                {getInitials(student.name)}
                              </div>
                              <div className="sa-student-info">
                                <div className="sa-student-name">
                                  <span>{student.name}</span>
                                  {isCritical && <span className="sa-badge-tag critical">CRITICAL</span>}
                                  {isWarning && <span className="sa-badge-tag warning">AT RISK</span>}
                                  {isGood && <span className="sa-badge-tag good">ON TRACK</span>}
                                  {isFresh && <span className="sa-badge-tag fresh">BASELINE</span>}
                                </div>
                                <div className="sa-student-meta-row">
                                  <span className="sa-roll-badge">
                                    {student.rollNo || student.collegeId}
                                  </span>
                                  <span className="sa-dot">•</span>
                                  <span className="sa-classes-count">
                                    {isFresh
                                      ? '0 classes marked'
                                      : `${student.presentCount}/${student.totalClasses} Present`}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="sa-student-right">
                              {pct !== null ? (
                                <div className="sa-pct-block">
                                  <div className="sa-pct-value" style={{ color: getRateColor(pct) }}>
                                    {pct}%
                                  </div>
                                  <div className="sa-pct-bar-track">
                                    <div
                                      className="sa-pct-bar-fill"
                                      style={{ width: `${pct}%`, background: getRateColor(pct) }}
                                    />
                                  </div>
                                </div>
                              ) : (
                                <span className="sa-fresh-pill">Awaiting</span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* SUBJECTS TAB */}
              {activeView === 'subjects' && (
                <div className="sa-subjects-view">
                  {mergedSubjects.length === 0 ? (
                    <div className="sa-no-data-card">
                      <div className="sa-no-data-icon">
                        <BookOpen size={26} />
                      </div>
                      <div className="sa-no-data-title">No Subjects Configured Yet</div>
                      <div className="sa-no-data-sub">
                        Assign faculty subjects or build the timetable for <strong>{section.displayName}</strong> to see subject analytics here.
                      </div>
                    </div>
                  ) : (
                    mergedSubjects.map((sub) => (
                      <div key={sub.name} className="sa-subject-card">
                        <div className="sa-subj-card-top">
                          <div className="sa-subj-card-heading">
                            <span className="sa-subj-card-name">{sub.name}</span>
                            {sub.facultyList.length > 0 && (
                              <span className="sa-subj-faculty-tag">
                                {sub.facultyList.join(', ')}
                              </span>
                            )}
                          </div>
                          {sub.rate !== null ? (
                            <span
                              className="sa-subj-card-rate"
                              style={{ color: getRateColor(sub.rate) }}
                            >
                              {sub.rate}%
                            </span>
                          ) : (
                            <span className="sa-fresh-pill">Awaiting Sessions</span>
                          )}
                        </div>
                        <div className="sa-subj-full-bar">
                          <div
                            className="sa-subj-full-fill"
                            style={{
                              width: `${sub.rate !== null ? sub.rate : 0}%`,
                              background: getRateColor(sub.rate),
                            }}
                          />
                        </div>
                        <div className="sa-subj-card-meta">
                          <span>
                            {sub.classes > 0
                              ? `${sub.classes} classes conducted • Avg ${sub.avgPresent} present`
                              : 'No sessions recorded yet'}
                          </span>
                          {sub.weeklySlots > 0 && (
                            <span className="sa-subj-slots">
                              <Clock size={11} /> {sub.weeklySlots} slots/week
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* FACULTY TAB */}
              {activeView === 'faculty' && (
                <div className="sa-faculty-view">
                  <div className="sa-tab-header-row">
                    <div>
                      <h4 className="sa-tab-title">
                        <GraduationCap size={15} /> Faculty Assigned to {section.displayName} ({section.year})
                      </h4>
                      <p className="sa-tab-sub">
                        Teachers and subjects assigned specifically to {section.displayName} • {section.year}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn-sa-edit-action"
                      onClick={() => {
                        onClose();
                        if (onNavigateTab) onNavigateTab('teachers', section.displayName);
                      }}
                    >
                      <Sliders size={13} /> Manage Faculty Roster →
                    </button>
                  </div>

                  {teachers.length === 0 ? (
                    <div className="sa-no-data-card">
                      <div className="sa-no-data-icon">
                        <Users size={26} />
                      </div>
                      <div className="sa-no-data-title">No Faculty Assigned Yet</div>
                      <div className="sa-no-data-sub">
                        No faculty assigned to <strong>{section.displayName} ({section.year})</strong> yet. Assign teachers and subjects in the Faculty tab.
                      </div>
                      <button
                        type="button"
                        className="btn-sa-cta"
                        onClick={() => {
                          onClose();
                          if (onNavigateTab) onNavigateTab('teachers', section.displayName);
                        }}
                      >
                        <Plus size={14} /> Register / Assign Faculty
                      </button>
                    </div>
                  ) : (
                    <div className="sa-faculty-grid">
                      {teachers.map((t) => {
                        const subjs = t._sectionSubjects?.length ? t._sectionSubjects : [];
                        return (
                          <div
                            key={t.id}
                            className="sa-faculty-card sa-faculty-clickable"
                            onClick={() => setSelectedFacultyProfile(t)}
                          >
                            <div className="sa-faculty-card-top">
                              <div className="sa-faculty-avatar">
                                {(t.name || 'T').trim().charAt(0).toUpperCase()}
                              </div>
                              <div className="sa-faculty-info">
                                <div className="sa-faculty-name">{t.name}</div>
                                <div className="sa-faculty-id">
                                  ID: <span>{t.collegeId}</span> • {t.department || section.department}
                                </div>
                              </div>
                              <button
                                type="button"
                                className="btn-sa-profile"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedFacultyProfile(t);
                                }}
                              >
                                View Profile
                              </button>
                            </div>
                            <div className="sa-faculty-badges">
                              <div className="sa-badge-lbl">
                                SUBJECTS IN {section.displayName} ({section.year}):
                              </div>
                              <div className="sa-chips-row">
                                {subjs.length > 0 ? (
                                  subjs.map((sub) => (
                                    <span key={sub} className="sa-chip-subj">
                                      <BookOpen size={11} /> {sub}
                                    </span>
                                  ))
                                ) : (
                                  <span className="sa-muted-inline">No subjects listed</span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TIMETABLE TAB */}
              {activeView === 'timetable' && (
                <div className="sa-timetable-view">
                  <div className="sa-tab-header-row">
                    <div>
                      <h4 className="sa-tab-title">
                        <Calendar size={15} /> Live Weekly Timetable — Section {section.displayName}
                      </h4>
                      <p className="sa-tab-sub">
                        Weekly schedule auto-synced to Mobile App for teachers and students
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn-sa-edit-action primary"
                      onClick={() => {
                        onClose();
                        if (onNavigateTab) onNavigateTab('timetable', section.displayName);
                      }}
                    >
                      <Pencil size={13} /> Edit in Builder →
                    </button>
                  </div>

                  <div className="sa-tt-grid-wrapper">
                    <div className="sa-tt-grid">
                      <div className="sa-tt-cell sa-tt-corner">PERIOD</div>
                      {DAYS.map((day) => (
                        <div key={day} className="sa-tt-cell sa-tt-day-header">
                          {day.slice(0, 3).toUpperCase()}
                        </div>
                      ))}

                      {PERIOD_SLOTS.map((period) => (
                        <React.Fragment key={`p-${period}`}>
                          <div className="sa-tt-cell sa-tt-period-label">P{period}</div>
                          {DAYS.map((day) => {
                            const cell = getTimetableCell(day, period);
                            return (
                              <div
                                key={`${day}-${period}`}
                                className={`sa-tt-cell sa-tt-data-cell ${cell ? 'has-schedule' : ''}`}
                                onClick={() => {
                                  onClose();
                                  if (onNavigateTab) onNavigateTab('timetable', section.displayName);
                                }}
                              >
                                {cell ? (
                                  <div className="sa-tt-cell-inner">
                                    <div className="sa-tt-sub-name">{cell.subject}</div>
                                    <div className="sa-tt-fac-name">{cell.teacherName || 'Faculty'}</div>
                                  </div>
                                ) : (
                                  <span className="sa-tt-empty-dash">—</span>
                                )}
                              </div>
                            );
                          })}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </motion.div>

      {selectedFacultyProfile && (
        <FacultyProfileModal
          teacher={selectedFacultyProfile}
          adminCollegeCode={adminCollegeCode}
          onClose={() => setSelectedFacultyProfile(null)}
          onEditAllocations={
            onEditTeacherAllocations
              ? (t) => {
                  setSelectedFacultyProfile(null);
                  onClose();
                  onEditTeacherAllocations(t);
                }
              : undefined
          }
        />
      )}

      {showBulkImportModal && (
        <StudentBulkImportModal
          isOpen={showBulkImportModal}
          onClose={() => setShowBulkImportModal(false)}
          adminCollegeCode={adminCollegeCode}
          lockedDepartment={section.department || ''}
          initialSection={section.sectionLetter || section.displayName || 'A'}
          initialYear={section.year || ''}
          sections={[section]}
          existingStudents={students}
          onImported={({ enrolledCount, updatedCount }) => {
            const parts = [];
            if (enrolledCount > 0) parts.push(`enrolled ${enrolledCount}`);
            if (updatedCount > 0) parts.push(`updated ${updatedCount}`);
            setImportToast(`${section.displayName}: ${parts.join(', ')} student(s) imported.`);
            setTimeout(() => setImportToast(''), 4500);
          }}
        />
      )}
    </motion.div>
  );
};

const getDeptColor = (dept) => {
  const colors = {
    CSE: '#3b82f6',
    CSD: '#8b5cf6',
    CSM: '#06b6d4',
    ECE: '#f59e0b',
    EEE: '#10b981',
    MECH: '#ef4444',
    CIVIL: '#84cc16',
    IT: '#f97316',
  };
  return colors[dept] || '#3b82f6';
};

export default SectionAnalytics;
