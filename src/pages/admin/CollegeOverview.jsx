import React, { useState, useEffect, useMemo } from 'react';
import {
  Building2,
  UserCheck,
  Users,
  BookOpen,
  BarChart3,
  Clock,
  AlertTriangle,
  Plus,
  Calendar,
  Activity,
  ArrowRight,
  GraduationCap,
} from 'lucide-react';
import { db, collection, query, where, onSnapshot } from '../../firebase';
import {
  studentMatchesSection,
  attendanceMatchesSection,
} from '../../utils/sectionAllocations';
import { getSessionSubmittedAtMs } from '../../utils/attendancePolicy';
import './CollegeOverview.css';

const STANDARD_DEPTS = ['CSE', 'ECE', 'EEE', 'MECH', 'CIVIL', 'IT', 'CSD', 'CSM'];

const DEPT_COLORS = {
  CSE: '#3b82f6',
  CSD: '#8b5cf6',
  CSM: '#06b6d4',
  ECE: '#f59e0b',
  EEE: '#10b981',
  MECH: '#ef4444',
  CIVIL: '#84cc16',
  IT: '#f97316',
};

const CollegeOverview = ({
  adminCollegeCode,
  sections = [],
  teachers = [],
  students = [],
  coordinators = [],
  onNavigateTab,
  onAppointHodForDept,
}) => {
  const [sessions, setSessions] = useState([]);
  const [legacyDocs, setLegacyDocs] = useState([]);
  const [timetables, setTimetables] = useState([]);
  const [showAllBranches, setShowAllBranches] = useState(false);

  const today = new Date().toISOString().split('T')[0];

  useEffect(() => {
    if (!adminCollegeCode) return;
    const targetCode = adminCollegeCode.toUpperCase().trim();

    const unsubSess = onSnapshot(
      query(collection(db, 'sessions')),
      (snap) => {
        const docs = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((s) => {
            const c = (s.collegeCode || '').toUpperCase().trim();
            return Boolean(c) && c === targetCode;
          });
        setSessions(docs);
      },
      () => {}
    );

    const unsubLegacy = onSnapshot(
      query(collection(db, 'attendance'), where('collegeCode', '==', adminCollegeCode)),
      (snap) => {
        setLegacyDocs(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((r) => Array.isArray(r.students) && r.students.length > 0)
        );
      },
      () => {}
    );

    const unsubTT = onSnapshot(
      query(collection(db, 'timetables'), where('collegeCode', '==', adminCollegeCode)),
      (snap) => {
        setTimetables(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => {}
    );

    return () => {
      unsubSess();
      unsubLegacy();
      unsubTT();
    };
  }, [adminCollegeCode]);

  const allAttendance = useMemo(() => {
    const map = new Map();
    legacyDocs.forEach((r) => map.set(r.id, r));
    sessions.forEach((r) => map.set(r.id, r));
    return Array.from(map.values()).sort(
      (a, b) => (getSessionSubmittedAtMs(b) || 0) - (getSessionSubmittedAtMs(a) || 0)
    );
  }, [sessions, legacyDocs]);

  const inferRecordDept = (rec) => {
    if (rec.department) return rec.department.toUpperCase().trim();
    const secStr = String(rec.section || '').toUpperCase().trim();
    if (secStr.includes('-')) return secStr.split('-')[0].trim();
    const matchedSec = sections.find((s) => attendanceMatchesSection(rec, s));
    if (matchedSec?.department) return matchedSec.department.toUpperCase().trim();
    return 'CSE';
  };

  // Discover all departments with data or HODs + optional standard branches
  const deptSummaries = useMemo(() => {
    const deptSet = new Set();
    sections.forEach((s) => s.department && deptSet.add(s.department.toUpperCase().trim()));
    coordinators.forEach((c) => c.department && deptSet.add(c.department.toUpperCase().trim()));
    teachers.forEach((t) => t.department && deptSet.add(t.department.toUpperCase().trim()));
    students.forEach((st) => st.department && deptSet.add(st.department.toUpperCase().trim()));
    allAttendance.forEach((r) => deptSet.add(inferRecordDept(r)));

    const listToBuild = showAllBranches
      ? Array.from(new Set([...deptSet, ...STANDARD_DEPTS]))
      : deptSet.size > 0
      ? Array.from(deptSet)
      : ['CSE', 'ECE', 'EEE', 'MECH'];

    return listToBuild
      .map((dept) => {
        const hod = coordinators.find(
          (c) => (c.department || '').toUpperCase().trim() === dept
        );
        const deptSections = sections.filter(
          (s) => (s.department || '').toUpperCase().trim() === dept
        );
        const deptTeachers = teachers.filter(
          (t) => (t.department || 'CSE').toUpperCase().trim() === dept
        );
        const deptStudents = students.filter(
          (st) => (st.department || 'CSE').toUpperCase().trim() === dept
        );
        const deptRecords = allAttendance.filter((r) => inferRecordDept(r) === dept);
        const todayDeptRecords = deptRecords.filter((r) => r.date === today);

        let presentTotal = 0;
        let markedTotal = 0;
        deptRecords.forEach((r) => {
          const rows = r.students || r.attendance || [];
          if (rows.length > 0) {
            markedTotal += rows.length;
            presentTotal += rows.filter((x) => x.status === 'present').length;
          } else if (typeof r.totalCount === 'number') {
            markedTotal += r.totalCount;
            presentTotal += r.presentCount || 0;
          }
        });
        const rate = markedTotal > 0 ? Math.round((presentTotal / markedTotal) * 100) : null;

        // Calculate students below 75% in this department
        let atRiskCount = 0;
        if (deptRecords.length > 0) {
          deptStudents.forEach((st) => {
            let stTotal = 0;
            let stPresent = 0;
            deptRecords.forEach((r) => {
              const rows = r.students || r.attendance || [];
              const hit = rows.find(
                (x) =>
                  x.rollNo === st.rollNo ||
                  x.rollNo === st.collegeId ||
                  x.name === st.name
              );
              if (hit) {
                stTotal += 1;
                if (hit.status === 'present') stPresent += 1;
              }
            });
            if (stTotal > 0 && Math.round((stPresent / stTotal) * 100) < 75) {
              atRiskCount += 1;
            }
          });
        }

        const deptTimetables = timetables.filter(
          (tt) => (tt.department || '').toUpperCase().trim() === dept
        );

        const lastSession = deptRecords[0] || null;
        const hasActivity =
          Boolean(hod) ||
          deptSections.length > 0 ||
          deptTeachers.length > 0 ||
          deptStudents.length > 0 ||
          deptRecords.length > 0;

        return {
          dept,
          color: DEPT_COLORS[dept] || '#3b82f6',
          hod,
          sectionsCount: deptSections.length,
          teachersCount: deptTeachers.length,
          studentsCount: deptStudents.length,
          sessionsCount: deptRecords.length,
          todayCount: todayDeptRecords.length,
          timetablesCount: deptTimetables.length,
          rate,
          atRiskCount,
          lastSession,
          hasActivity,
        };
      })
      .sort((a, b) => {
        if (a.hasActivity !== b.hasActivity) return a.hasActivity ? -1 : 1;
        if (b.sessionsCount !== a.sessionsCount) return b.sessionsCount - a.sessionsCount;
        return a.dept.localeCompare(b.dept);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sections, coordinators, teachers, students, allAttendance, timetables, showAllBranches, today]);

  // Overall Campus Numbers
  const campusTotals = useMemo(() => {
    let present = 0;
    let total = 0;
    allAttendance.forEach((r) => {
      const rows = r.students || r.attendance || [];
      if (rows.length > 0) {
        total += rows.length;
        present += rows.filter((x) => x.status === 'present').length;
      } else if (typeof r.totalCount === 'number') {
        total += r.totalCount;
        present += r.presentCount || 0;
      }
    });
    const todayList = allAttendance.filter((r) => r.date === today);
    const activeBranches = deptSummaries.filter((d) => d.hasActivity).length;
    const riskStudents = deptSummaries.reduce((acc, d) => acc + d.atRiskCount, 0);

    return {
      rate: total > 0 ? Math.round((present / total) * 100) : null,
      totalSessions: allAttendance.length,
      todaySessions: todayList.length,
      activeBranches,
      hodCount: coordinators.length,
      riskStudents,
    };
  }, [allAttendance, deptSummaries, coordinators.length, today]);

  const getRateTone = (rate) => {
    if (rate === null) return 'fresh';
    if (rate >= 75) return 'good';
    if (rate >= 50) return 'warning';
    return 'critical';
  };

  // Suppress unused import linter warning if studentMatchesSection used for future checks
  void studentMatchesSection;

  return (
    <div className="co-wrap">
      {/* Campus-Wide Live Pulse KPIs */}
      <div className="co-kpi-grid">
        <div className="co-kpi-card">
          <div className="co-kpi-top">
            <span className="co-kpi-label">College Attendance</span>
            <span className={`co-pill tone-${getRateTone(campusTotals.rate)}`}>
              {campusTotals.rate !== null ? `${campusTotals.rate}%` : 'Baseline'}
            </span>
          </div>
          <div className="co-kpi-val">
            {campusTotals.rate !== null ? `${campusTotals.rate}%` : '0%'}
          </div>
          <div className="co-kpi-sub">
            {campusTotals.totalSessions} total class sessions recorded
          </div>
        </div>

        <div className="co-kpi-card">
          <div className="co-kpi-top">
            <span className="co-kpi-label">Classes Today</span>
            <span className="co-badge-icon blue">
              <Clock size={14} />
            </span>
          </div>
          <div className="co-kpi-val">{campusTotals.todaySessions}</div>
          <div className="co-kpi-sub">
            Live sessions submitted on {today}
          </div>
        </div>

        <div className="co-kpi-card">
          <div className="co-kpi-top">
            <span className="co-kpi-label">Active Departments</span>
            <span className="co-badge-icon green">
              <Building2 size={14} />
            </span>
          </div>
          <div className="co-kpi-val">
            {campusTotals.activeBranches}
            <span className="co-kpi-inline-sub"> • {campusTotals.hodCount} HODs</span>
          </div>
          <div className="co-kpi-sub">
            {sections.length} sections • {teachers.length} faculty • {students.length} students
          </div>
        </div>

        <div className="co-kpi-card">
          <div className="co-kpi-top">
            <span className="co-kpi-label">At-Risk (&lt;75%)</span>
            <span className="co-badge-icon amber">
              <AlertTriangle size={14} />
            </span>
          </div>
          <div className="co-kpi-val">{campusTotals.riskStudents}</div>
          <div className="co-kpi-sub">
            Students needing attendance follow-up
          </div>
        </div>
      </div>

      {/* Department-by-Department Intelligence Matrix */}
      <div className="co-section-block">
        <div className="co-block-header">
          <div>
            <h2 className="co-block-title">Department-Wise Live Status</h2>
            <p className="co-block-sub">
              Real-time overview across CSE, ECE, EEE and all campus branches
            </p>
          </div>
          <button
            type="button"
            className="co-toggle-btn"
            onClick={() => setShowAllBranches((v) => !v)}
          >
            {showAllBranches ? 'Show Active Branches Only' : 'Show All 8 Branches'}
          </button>
        </div>

        <div className="co-dept-grid">
          {deptSummaries.map((d) => (
            <div key={d.dept} className="co-dept-card">
              <div className="co-dept-top">
                <div className="co-dept-id">
                  <span
                    className="co-dept-badge"
                    style={{
                      background: `${d.color}16`,
                      color: d.color,
                      borderColor: `${d.color}38`,
                    }}
                  >
                    {d.dept}
                  </span>
                  {d.hod ? (
                    <span className="co-hod-chip" title={`HOD Login: ${d.hod.collegeId}`}>
                      <UserCheck size={12} /> {d.hod.name}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="co-no-hod-btn"
                      onClick={() => onAppointHodForDept && onAppointHodForDept(d.dept)}
                    >
                      <Plus size={11} /> Appoint HOD
                    </button>
                  )}
                </div>

                <span className={`co-rate-chip tone-${getRateTone(d.rate)}`}>
                  {d.rate !== null ? `${d.rate}%` : 'No data'}
                </span>
              </div>

              <div className="co-progress-wrap">
                <div className="co-progress-track">
                  <div
                    className={`co-progress-fill tone-${getRateTone(d.rate)}`}
                    style={{ width: `${d.rate !== null ? d.rate : 0}%` }}
                  />
                </div>
                <div className="co-progress-meta">
                  <span>
                    {d.todayCount} today • {d.sessionsCount} total sessions
                  </span>
                  {d.atRiskCount > 0 && (
                    <span className="co-risk-inline">{d.atRiskCount} &lt;75%</span>
                  )}
                </div>
              </div>

              <div className="co-dept-stats-strip">
                <div className="co-mini-stat">
                  <span className="co-mini-num">{d.sectionsCount}</span>
                  <span className="co-mini-lbl">Sections</span>
                </div>
                <div className="co-mini-div" />
                <div className="co-mini-stat">
                  <span className="co-mini-num">{d.teachersCount}</span>
                  <span className="co-mini-lbl">Faculty</span>
                </div>
                <div className="co-mini-div" />
                <div className="co-mini-stat">
                  <span className="co-mini-num">{d.studentsCount}</span>
                  <span className="co-mini-lbl">Students</span>
                </div>
                <div className="co-mini-div" />
                <div className="co-mini-stat">
                  <span className="co-mini-num">{d.timetablesCount}</span>
                  <span className="co-mini-lbl">Timetables</span>
                </div>
              </div>

              {d.lastSession ? (
                <div className="co-last-activity">
                  <Activity size={12} />
                  <span>
                    Latest: <strong>{d.lastSession.subject}</strong> ({d.lastSession.section}) •{' '}
                    {d.lastSession.date}
                  </span>
                </div>
              ) : (
                <div className="co-last-activity muted">
                  <Calendar size={12} />
                  <span>No attendance sessions recorded yet for {d.dept}</span>
                </div>
              )}

              <div className="co-dept-actions">
                <button
                  type="button"
                  className="co-act-btn"
                  onClick={() => onNavigateTab && onNavigateTab('sections', { dept: d.dept })}
                >
                  <Building2 size={13} /> Sections
                </button>
                <button
                  type="button"
                  className="co-act-btn"
                  onClick={() => onNavigateTab && onNavigateTab('attendance', { dept: d.dept })}
                >
                  <BarChart3 size={13} /> Attendance
                </button>
                <button
                  type="button"
                  className="co-act-btn primary"
                  onClick={() =>
                    d.hod
                      ? onNavigateTab && onNavigateTab('coordinators')
                      : onAppointHodForDept && onAppointHodForDept(d.dept)
                  }
                >
                  <span>{d.hod ? 'HOD Info' : 'Appoint'}</span>
                  <ArrowRight size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Campus Activity Feed */}
      <div className="co-section-block">
        <div className="co-block-header">
          <div>
            <h2 className="co-block-title">Recent Campus Classes</h2>
            <p className="co-block-sub">Latest attendance submissions synced from faculty across departments</p>
          </div>
          {allAttendance.length > 0 && (
            <button
              type="button"
              className="co-link-btn"
              onClick={() => onNavigateTab && onNavigateTab('attendance')}
            >
              View &amp; Audit All →
            </button>
          )}
        </div>

        {allAttendance.length === 0 ? (
          <div className="co-empty-card">
            <GraduationCap size={26} />
            <p>No live attendance classes submitted across departments yet.</p>
            <span>Once faculty submit attendance on Web or Mobile, each branch updates here live.</span>
          </div>
        ) : (
          <div className="co-feed-list">
            {allAttendance.slice(0, 6).map((rec) => {
              const rows = rec.students || rec.attendance || [];
              const total = rec.totalCount ?? rows.length;
              const present =
                rec.presentCount ?? rows.filter((x) => x.status === 'present').length;
              const pct = total > 0 ? Math.round((present / total) * 100) : 0;
              const recDept = inferRecordDept(rec);
              return (
                <div key={rec.id} className="co-feed-row">
                  <span
                    className="co-dept-badge sm"
                    style={{
                      background: `${DEPT_COLORS[recDept] || '#3b82f6'}16`,
                      color: DEPT_COLORS[recDept] || '#3b82f6',
                      borderColor: `${DEPT_COLORS[recDept] || '#3b82f6'}38`,
                    }}
                  >
                    {recDept}
                  </span>
                  <div className="co-feed-main">
                    <div className="co-feed-title">
                      {rec.subject || 'Class Session'}{' '}
                      <span className="co-feed-sec">• Sec {rec.section}</span>
                      {rec.year ? <span className="co-feed-yr"> ({rec.year})</span> : null}
                    </div>
                    <div className="co-feed-meta">
                      <BookOpen size={11} /> {rec.teacherName || 'Faculty'} • {rec.session || 'Period'} • {rec.date}
                    </div>
                  </div>
                  <div className="co-feed-right">
                    <span className="co-feed-count">
                      <Users size={11} /> {present}/{total}
                    </span>
                    <span className={`co-rate-chip tone-${getRateTone(pct)}`}>{pct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default CollegeOverview;
