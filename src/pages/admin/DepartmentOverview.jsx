import React, { useState, useEffect, useMemo } from 'react';
import {
  Building2,
  Users,
  BookOpen,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  BarChart3,
  GraduationCap,
  Coffee,
  Eye,
  Plus,
} from 'lucide-react';
import { db, collection, query, where, onSnapshot } from '../../firebase';
import {
  studentMatchesSection,
  attendanceMatchesSection,
  getTeacherSectionAllocation,
  sectionNameMatches,
} from '../../utils/sectionAllocations';
import { getSessionSubmittedAtMs } from '../../utils/attendancePolicy';
import SectionAnalytics from './SectionAnalytics';
import FacultyProfileModal from '../../components/FacultyProfileModal';
import './DepartmentOverview.css';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PERIOD_SLOTS = [1, 2, 3, 4, 5, 6, 7];

const DepartmentOverview = ({
  adminCollegeCode,
  department,
  sections = [],
  teachers = [],
  students = [],
  onNavigateTab,
  onEditTeacherAllocations,
}) => {
  const dept = (department || 'CSE').toUpperCase().trim();
  const [sessions, setSessions] = useState([]);
  const [legacyDocs, setLegacyDocs] = useState([]);
  const [timetablesMap, setTimetablesMap] = useState({});
  const [inspectSection, setInspectSection] = useState(null);
  const [profileTeacher, setProfileTeacher] = useState(null);

  const today = new Date().toISOString().split('T')[0];
  const todayDayName = DAYS[new Date().getDay()];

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
        const map = {};
        snap.docs.forEach((d) => {
          const data = d.data();
          if (data?.schedule) {
            map[d.id] = data.schedule;
            if (data.sectionId) map[data.sectionId] = data.schedule;
          }
        });
        setTimetablesMap(map);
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
    return Array.from(map.values())
      .filter((r) => {
        const recDept = (r.department || '').toUpperCase().trim();
        const recSec = String(r.section || '').toUpperCase().trim();
        return (
          recDept === dept ||
          recSec.startsWith(`${dept}-`) ||
          sections.some((s) => sectionNameMatches(r.section, s))
        );
      })
      .sort((a, b) => (getSessionSubmittedAtMs(b) || 0) - (getSessionSubmittedAtMs(a) || 0));
  }, [sessions, legacyDocs, dept, sections]);

  const getCellForSchedule = (schedule, day, periodNum) => {
    if (!schedule) return null;
    if (Array.isArray(schedule[day])) {
      return (
        schedule[day].find(
          (c) => c.period === periodNum || Number(c.period) === Number(periodNum)
        ) || null
      );
    }
    return schedule[`${day}_${periodNum}`] || schedule[`${day}_P${periodNum}`] || null;
  };

  // Detailed live intelligence for EVERY section in this HOD's department
  const sectionCards = useMemo(() => {
    return sections.map((sec) => {
      const yearClean = (sec.year || '').replace(/\s/g, '');
      const ttKey =
        sec.id || `${adminCollegeCode}_${sec.department}_${yearClean}_${sec.sectionLetter}`;
      const schedule = timetablesMap[ttKey] || timetablesMap[sec.id] || null;

      const secStudents = students.filter((st) => studentMatchesSection(st, sec));
      const secFaculty = teachers.filter(
        (t) => getTeacherSectionAllocation(t, sec, schedule).assigned
      );
      const secRecords = allAttendance.filter((r) => attendanceMatchesSection(r, sec));
      const todaySecRecords = secRecords.filter((r) => r.date === today);

      let presentTotal = 0;
      let totalMarked = 0;
      secRecords.forEach((r) => {
        const rows = r.students || r.attendance || [];
        if (rows.length > 0) {
          totalMarked += rows.length;
          presentTotal += rows.filter((x) => x.status === 'present').length;
        } else if (typeof r.totalCount === 'number') {
          totalMarked += r.totalCount;
          presentTotal += r.presentCount || 0;
        }
      });
      const rate = totalMarked > 0 ? Math.round((presentTotal / totalMarked) * 100) : null;

      // Per-student defaulters (<75%) in this section
      let below50Count = 0;
      let atRiskCount = 0;
      if (secRecords.length > 0) {
        secStudents.forEach((st) => {
          let total = 0;
          let present = 0;
          secRecords.forEach((r) => {
            const rows = r.students || r.attendance || [];
            const hit = rows.find(
              (x) =>
                x.rollNo === st.rollNo ||
                x.rollNo === st.collegeId ||
                x.name === st.name
            );
            if (hit) {
              total += 1;
              if (hit.status === 'present') present += 1;
            }
          });
          if (total > 0) {
            const stPct = Math.round((present / total) * 100);
            if (stPct < 50) below50Count += 1;
            else if (stPct < 75) atRiskCount += 1;
          }
        });
      }

      // Match today's scheduled timetable periods against today's submitted sessions
      const todaySchedule = [];
      if (todayDayName !== 'Sunday' && schedule) {
        PERIOD_SLOTS.forEach((p) => {
          const cell = getCellForSchedule(schedule, todayDayName, p);
          if (cell && cell.subject) {
            const matchedSess = todaySecRecords.find((r) => {
              const sSub = (r.subject || '').toLowerCase().trim();
              const cSub = cell.subject.toLowerCase().trim();
              const subOk = sSub === cSub || sSub.includes(cSub) || cSub.includes(sSub);
              const perOk =
                !r.session ||
                String(r.session).toLowerCase().includes(`period ${p}`) ||
                String(r.session).toLowerCase().includes(`p${p}`);
              return subOk && perOk;
            });
            let sessPct = null;
            if (matchedSess) {
              const rows = matchedSess.students || matchedSess.attendance || [];
              const tot = matchedSess.totalCount ?? rows.length;
              const pres =
                matchedSess.presentCount ??
                rows.filter((x) => x.status === 'present').length;
              sessPct = tot > 0 ? Math.round((pres / tot) * 100) : 100;
            }
            todaySchedule.push({
              period: p,
              subject: cell.subject,
              teacherName: cell.teacherName || 'Faculty',
              done: Boolean(matchedSess),
              rate: sessPct,
            });
          }
        });
      }

      return {
        sec,
        studentCount: secStudents.length,
        facultyList: secFaculty,
        facultyCount: secFaculty.length,
        sessionsCount: secRecords.length,
        todaySessionsCount: todaySecRecords.length,
        rate,
        below50Count,
        atRiskCount,
        lastSession: secRecords[0] || null,
        todaySchedule,
      };
    });
  }, [sections, adminCollegeCode, timetablesMap, students, teachers, allAttendance, today, todayDayName]);

  // Faculty Today Activity
  const facultyTodayStatus = useMemo(() => {
    return teachers.map((t) => {
      const tIds = new Set(
        [t.id, t.uid, t.collegeId].filter(Boolean).map((v) => String(v).trim().toLowerCase())
      );
      const tName = (t.name || '').toLowerCase().trim();
      const todayMarked = allAttendance.filter((r) => {
        if (r.date !== today) return false;
        const idHit = r.teacherId && tIds.has(String(r.teacherId).trim().toLowerCase());
        const nameHit = r.teacherName && tName && r.teacherName.toLowerCase().trim() === tName;
        return idHit || nameHit;
      });
      const totalMarked = allAttendance.filter((r) => {
        const idHit = r.teacherId && tIds.has(String(r.teacherId).trim().toLowerCase());
        const nameHit = r.teacherName && tName && r.teacherName.toLowerCase().trim() === tName;
        return idHit || nameHit;
      });

      // Scheduled today across department timetables
      let scheduledToday = 0;
      if (todayDayName !== 'Sunday') {
        Object.values(timetablesMap).forEach((sched) => {
          PERIOD_SLOTS.forEach((p) => {
            const cell = getCellForSchedule(sched, todayDayName, p);
            if (!cell || !cell.subject) return;
            const idHit = cell.teacherId && tIds.has(String(cell.teacherId).trim().toLowerCase());
            const nameHit =
              cell.teacherName && tName && cell.teacherName.toLowerCase().trim() === tName;
            if (idHit || nameHit) scheduledToday += 1;
          });
        });
      }

      return {
        teacher: t,
        todayMarkedCount: todayMarked.length,
        totalClassesCount: totalMarked.length,
        scheduledToday,
      };
    });
  }, [teachers, allAttendance, timetablesMap, today, todayDayName]);

  // Dept KPI totals
  const deptKpis = useMemo(() => {
    let pres = 0;
    let tot = 0;
    allAttendance.forEach((r) => {
      const rows = r.students || r.attendance || [];
      if (rows.length > 0) {
        tot += rows.length;
        pres += rows.filter((x) => x.status === 'present').length;
      } else if (typeof r.totalCount === 'number') {
        tot += r.totalCount;
        pres += r.presentCount || 0;
      }
    });
    const todayCount = allAttendance.filter((r) => r.date === today).length;
    const totalScheduledToday = sectionCards.reduce((a, s) => a + s.todaySchedule.length, 0);
    const totalDefaulters = sectionCards.reduce(
      (a, s) => a + s.below50Count + s.atRiskCount,
      0
    );
    return {
      rate: tot > 0 ? Math.round((pres / tot) * 100) : null,
      todayCount,
      totalScheduledToday,
      totalDefaulters,
    };
  }, [allAttendance, sectionCards, today]);

  const getRateTone = (rate) => {
    if (rate === null) return 'fresh';
    if (rate >= 75) return 'good';
    if (rate >= 50) return 'warning';
    return 'critical';
  };

  return (
    <div className="do-wrap">
      {/* Top Department Pulse KPIs */}
      <div className="do-kpi-grid">
        <div className="do-kpi-card">
          <div className="do-kpi-top">
            <span className="do-kpi-lbl">{dept} Attendance</span>
            <span className={`do-pill tone-${getRateTone(deptKpis.rate)}`}>
              {deptKpis.rate !== null ? `${deptKpis.rate}%` : 'Baseline'}
            </span>
          </div>
          <div className="do-kpi-val">{deptKpis.rate !== null ? `${deptKpis.rate}%` : '0%'}</div>
          <div className="do-kpi-sub">{allAttendance.length} recorded class sessions</div>
        </div>

        <div className="do-kpi-card">
          <div className="do-kpi-top">
            <span className="do-kpi-lbl">Today ({todayDayName.slice(0, 3)})</span>
            <span className="do-icon blue">
              <Clock size={14} />
            </span>
          </div>
          <div className="do-kpi-val">
            {deptKpis.todayCount}
            {deptKpis.totalScheduledToday > 0 && (
              <span className="do-kpi-denom"> / {deptKpis.totalScheduledToday}</span>
            )}
          </div>
          <div className="do-kpi-sub">
            {todayDayName === 'Sunday'
              ? 'Weekend — no classes scheduled'
              : 'Classes marked vs scheduled today'}
          </div>
        </div>

        <div className="do-kpi-card">
          <div className="do-kpi-top">
            <span className="do-kpi-lbl">Active Sections</span>
            <span className="do-icon green">
              <Building2 size={14} />
            </span>
          </div>
          <div className="do-kpi-val">{sections.length}</div>
          <div className="do-kpi-sub">
            {students.length} students • {teachers.length} faculty
          </div>
        </div>

        <div className="do-kpi-card">
          <div className="do-kpi-top">
            <span className="do-kpi-lbl">Follow-up (&lt;75%)</span>
            <span className="do-icon amber">
              <AlertTriangle size={14} />
            </span>
          </div>
          <div className="do-kpi-val">{deptKpis.totalDefaulters}</div>
          <div className="do-kpi-sub">Students below 75% attendance</div>
        </div>
      </div>

      {/* Section-by-Section Live Operations Cards */}
      <div className="do-block">
        <div className="do-block-head">
          <div>
            <h2 className="do-block-title">Section-by-Section Live Monitor</h2>
            <p className="do-block-sub">
              Real-time status, today&apos;s period completion, and defaulters across every {dept} section
            </p>
          </div>
          <button
            type="button"
            className="do-link-btn"
            onClick={() => onNavigateTab && onNavigateTab('sections')}
          >
            Manage Sections →
          </button>
        </div>

        {sectionCards.length === 0 ? (
          <div className="do-empty">
            <Building2 size={28} />
            <p>No {dept} sections created yet.</p>
            <button
              type="button"
              className="do-cta-btn"
              onClick={() => onNavigateTab && onNavigateTab('sections')}
            >
              <Plus size={14} /> Create First {dept} Section
            </button>
          </div>
        ) : (
          <div className="do-sec-grid">
            {sectionCards.map((item) => {
              const { sec } = item;
              const totalRisk = item.below50Count + item.atRiskCount;
              return (
                <div key={sec.id} className="do-sec-card">
                  <div className="do-sec-top">
                    <div className="do-sec-title-row">
                      <span className="do-sec-name">{sec.displayName}</span>
                      <span className="do-sec-year">{sec.year}</span>
                    </div>
                    <span className={`do-pill tone-${getRateTone(item.rate)}`}>
                      {item.rate !== null ? `${item.rate}% Attendance` : 'Baseline'}
                    </span>
                  </div>

                  {/* Attendance bar */}
                  <div className="do-bar-track">
                    <div
                      className={`do-bar-fill tone-${getRateTone(item.rate)}`}
                      style={{ width: `${item.rate !== null ? item.rate : 0}%` }}
                    />
                  </div>

                  {/* Quick stats row */}
                  <div className="do-sec-metrics">
                    <span>
                      <Users size={12} /> <strong>{item.studentCount}</strong> Students
                    </span>
                    <span>
                      <GraduationCap size={12} /> <strong>{item.facultyCount}</strong> Faculty
                    </span>
                    <span>
                      <BarChart3 size={12} /> <strong>{item.sessionsCount}</strong> Sessions
                    </span>
                    {totalRisk > 0 && (
                      <span className="do-risk-badge">
                        <AlertTriangle size={11} /> {totalRisk} &lt;75%
                      </span>
                    )}
                  </div>

                  {/* Today's Timetable Progress */}
                  <div className="do-today-box">
                    <div className="do-today-head">
                      <span>Today ({todayDayName.slice(0, 3)})</span>
                      <span className="do-today-count">
                        {todayDayName === 'Sunday'
                          ? 'Holiday'
                          : item.todaySchedule.length > 0
                          ? `${item.todaySchedule.filter((x) => x.done).length}/${item.todaySchedule.length} marked`
                          : `${item.todaySessionsCount} marked`}
                      </span>
                    </div>
                    {todayDayName === 'Sunday' ? (
                      <div className="do-today-empty">
                        <Coffee size={12} /> Sunday holiday — no scheduled periods
                      </div>
                    ) : item.todaySchedule.length === 0 ? (
                      <div className="do-today-empty">
                        No periods configured for {todayDayName} yet
                      </div>
                    ) : (
                      <div className="do-slot-pills">
                        {item.todaySchedule.map((sl) => (
                          <span
                            key={`p-${sl.period}`}
                            className={`do-slot-pill ${sl.done ? 'done' : 'pending'}`}
                            title={`${sl.subject} by ${sl.teacherName}`}
                          >
                            {sl.done ? <CheckCircle2 size={11} /> : <Clock size={11} />}
                            <span>
                              P{sl.period} {sl.subject}
                              {sl.done && sl.rate !== null ? ` (${sl.rate}%)` : ''}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Last session line */}
                  <div className="do-last-line">
                    {item.lastSession ? (
                      <>
                        Last: <strong>{item.lastSession.subject}</strong> •{' '}
                        {item.lastSession.teacherName || 'Faculty'} • {item.lastSession.date}
                      </>
                    ) : (
                      <span className="muted">Awaiting first attendance submission</span>
                    )}
                  </div>

                  <div className="do-sec-actions">
                    <button
                      type="button"
                      className="do-btn primary"
                      onClick={() => setInspectSection(sec)}
                    >
                      <BarChart3 size={13} /> Inspect Detail
                    </button>
                    <button
                      type="button"
                      className="do-btn"
                      onClick={() => onNavigateTab && onNavigateTab('timetable', sec)}
                    >
                      <Calendar size={13} /> Timetable
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Faculty Activity Tracker */}
      <div className="do-block">
        <div className="do-block-head">
          <div>
            <h2 className="do-block-title">{dept} Faculty Activity Today</h2>
            <p className="do-block-sub">
              Scheduled periods vs classes marked today by each {dept} faculty member
            </p>
          </div>
          <button
            type="button"
            className="do-link-btn"
            onClick={() => onNavigateTab && onNavigateTab('teachers')}
          >
            Faculty Directory →
          </button>
        </div>

        {facultyTodayStatus.length === 0 ? (
          <div className="do-empty">
            <BookOpen size={24} />
            <p>No {dept} faculty registered yet.</p>
          </div>
        ) : (
          <div className="do-fac-list">
            {facultyTodayStatus.map(({ teacher, todayMarkedCount, totalClassesCount, scheduledToday }) => (
              <div key={teacher.id} className="do-fac-row">
                <div className="do-fac-left">
                  <div className="do-fac-avatar">
                    {(teacher.name || 'F').trim().charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="do-fac-name">{teacher.name}</div>
                    <div className="do-fac-meta">
                      ID: {teacher.collegeId} •{' '}
                      {(teacher.sectionAllocations || []).length} section(s) allocated •{' '}
                      {totalClassesCount} total sessions
                    </div>
                  </div>
                </div>
                <div className="do-fac-right">
                  <span
                    className={`do-pill ${
                      todayMarkedCount > 0 ? 'tone-good' : 'tone-fresh'
                    }`}
                  >
                    {scheduledToday > 0
                      ? `${todayMarkedCount}/${scheduledToday} today`
                      : `${todayMarkedCount} today`}
                  </span>
                  <button
                    type="button"
                    className="do-btn sm"
                    onClick={() => setProfileTeacher(teacher)}
                  >
                    <Eye size={12} /> Profile
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {inspectSection && (
        <SectionAnalytics
          section={inspectSection}
          initialTab="overview"
          adminCollegeCode={adminCollegeCode}
          onClose={() => setInspectSection(null)}
          onNavigateTab={(tabId, targetSec) => {
            setInspectSection(null);
            if (onNavigateTab) onNavigateTab(tabId, targetSec);
          }}
          onEditTeacherAllocations={onEditTeacherAllocations}
        />
      )}

      {profileTeacher && (
        <FacultyProfileModal
          teacher={profileTeacher}
          adminCollegeCode={adminCollegeCode}
          onClose={() => setProfileTeacher(null)}
          onEditAllocations={
            onEditTeacherAllocations
              ? (t) => {
                  setProfileTeacher(null);
                  onEditTeacherAllocations(t);
                }
              : undefined
          }
        />
      )}
    </div>
  );
};

export default DepartmentOverview;
