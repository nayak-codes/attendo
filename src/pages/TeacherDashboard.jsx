import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarDays,
  ClipboardCheck,
  BarChart3,
  Users,
  CheckCircle2,
  Building2,
  BookOpen,
  Calendar,
  Play,
  ArrowRight,
  Coffee,
  Inbox,
  User,
  Pencil,
  Lock,
  Clock,
  GraduationCap,
  AlertTriangle,
  Search,
  Sparkles,
  FileText,
  Megaphone,
  Footprints,
  Briefcase,
  Star,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAttendance } from '../context/AttendanceContext';
import { db, collection, query, where, onSnapshot } from '../firebase';
import WebCampusTools from '../components/WebCampusTools';
import {
  subscribeAssignments,
  subscribeAssignmentSubmissions,
  subscribeCirculars,
  subscribeOutings,
  subscribeOpportunities,
  subscribeOpportunityApplications,
  subscribeAiEvents,
  subscribeAiRegistrations,
  subscribeFeedback,
} from '../utils/campusService';
import {
  FACULTY_CUTOFF_LABEL,
  canEditAttendanceSession,
  canMarkAttendanceSlot,
  formatRemainingEditTime,
  getLocalDateString,
  getSessionSubmittedAtMs,
} from '../utils/attendancePolicy';
import {
  studentMatchesSection,
  sectionNameMatches,
  yearMatches,
} from '../utils/sectionAllocations';
import './TeacherDashboard.css';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const YEAR_OPTIONS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

const isCellAssignedToTeacher = (cell, tIds, tName) => {
  if (!cell || !cell.subject) return false;
  const idMatch = cell.teacherId && tIds.has(String(cell.teacherId).trim());
  const nameMatch =
    cell.teacherName && tName && String(cell.teacherName).toLowerCase().trim() === tName;
  return Boolean(idMatch || nameMatch);
};
const SESSION_OPTIONS = [
  'Session 1 (9:00 AM)',
  'Session 2 (10:00 AM)',
  'Session 3 (11:00 AM)',
  'Session 4 (12:00 PM)',
  'Session 5 (2:00 PM)',
  'Session 6 (3:00 PM)',
];

const addMinutes = (time, mins) => {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + mins;
  const newH = Math.floor(total / 60) % 24;
  const newM = total % 60;
  return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
};

const buildTimelineMap = (config) => {
  const cfg = config || {
    startTime: '09:00',
    periodsPerDay: 7,
    periodDuration: 50,
    hasLunchBreak: true,
    lunchAfterPeriod: 4,
    lunchDuration: 45,
  };
  const map = {};
  let current = cfg.startTime || '09:00';
  for (let i = 1; i <= (cfg.periodsPerDay || 7); i++) {
    const end = addMinutes(current, cfg.periodDuration || 50);
    map[i] = { period: i, start: current, end, label: `Period ${i}` };
    current = end;
    if (cfg.hasLunchBreak && i === cfg.lunchAfterPeriod) {
      current = addMinutes(current, cfg.lunchDuration || 45);
    }
  }
  return map;
};

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Good Morning';
  if (h < 17) return 'Good Afternoon';
  return 'Good Evening';
};

const TABS = [
  { id: 'home', Icon: LayoutDashboard, label: 'Dashboard' },
  { id: 'timetable', Icon: CalendarDays, label: 'Timetable' },
  { id: 'analytics', Icon: GraduationCap, label: 'My Classes & Analytics' },
  { id: 'campus', Icon: Sparkles, label: 'Campus Tools' },
  { id: 'attendance', Icon: ClipboardCheck, label: 'Mark Attendance' },
  { id: 'sessions', Icon: BarChart3, label: 'Sessions' },
];

const EMPTY_LIST = [];

const TeacherDashboard = () => {
  const { user } = useAuth();
  const { sessions, liveTeacherSessions, getAttendanceBySessionId, timetables, collegeConfig } = useAttendance();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('home');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const today = getLocalDateString(nowMs);
  const realDayName = DAYS[new Date(nowMs).getDay()];
  const collegeCode = user?.selectedCollegeCode || user?.collegeCode || '';
  const [selectedDay, setSelectedDay] = useState(realDayName);

  // Live college students & attendance sessions for teacher's class analytics
  const [collegeStudents, setCollegeStudents] = useState([]);
  const [selectedClassKey, setSelectedClassKey] = useState('');
  const [analyticsSearch, setAnalyticsSearch] = useState('');
  const [analyticsFilter, setAnalyticsFilter] = useState('all'); // 'all' | 'risk' | 'critical' | 'good'

  // Live Campus Services data for Faculty quick buttons & Campus Tools workspace
  const [campusTool, setCampusTool] = useState('midMarks');
  const [assignments, setAssignments] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [circulars, setCirculars] = useState([]);
  const [outings, setOutings] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [applications, setApplications] = useState([]);
  const [aiEvents, setAiEvents] = useState([]);
  const [aiRegistrations, setAiRegistrations] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);

  useEffect(() => {
    if (!collegeCode) return undefined;
    const unsubs = [
      subscribeAssignments(collegeCode, setAssignments),
      subscribeAssignmentSubmissions(collegeCode, setSubmissions),
      subscribeCirculars(collegeCode, setCirculars),
      subscribeOutings(collegeCode, setOutings),
      subscribeOpportunities(collegeCode, setOpportunities),
      subscribeOpportunityApplications(collegeCode, setApplications),
      subscribeAiEvents(collegeCode, setAiEvents),
      subscribeAiRegistrations(collegeCode, setAiRegistrations),
      subscribeFeedback(collegeCode, setFeedbacks),
    ];
    return () => {
      unsubs.forEach((u) => {
        if (typeof u === 'function') u();
      });
    };
  }, [collegeCode]);

  const liveAssignments = collegeCode ? assignments : EMPTY_LIST;
  const liveSubmissions = collegeCode ? submissions : EMPTY_LIST;
  const liveCirculars = collegeCode ? circulars : EMPTY_LIST;
  const liveOutings = collegeCode ? outings : EMPTY_LIST;
  const liveOpportunities = collegeCode ? opportunities : EMPTY_LIST;
  const liveApplications = collegeCode ? applications : EMPTY_LIST;
  const liveAiEvents = collegeCode ? aiEvents : EMPTY_LIST;
  const liveAiRegistrations = collegeCode ? aiRegistrations : EMPTY_LIST;
  const liveFeedbacks = collegeCode ? feedbacks : EMPTY_LIST;

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!collegeCode) return;
    const targetCode = collegeCode.toUpperCase().trim();
    const unsub = onSnapshot(
      query(collection(db, 'users'), where('role', '==', 'student')),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((st) => {
            const c = (st.collegeCode || st.selectedCollegeCode || '').toUpperCase().trim();
            return Boolean(c) && c === targetCode;
          });
        setCollegeStudents(list);
      },
      () => {}
    );
    return () => unsub();
  }, [collegeCode]);

  // Derive allocated classes strictly from active schedule (timetables)
  const allocatedClasses = useMemo(() => {
    const list = [];
    const seen = new Set();
    const pushClass = (dept, year, sectionName, subject) => {
      const secClean = (sectionName || '').trim();
      const yrClean = (year || '3rd Year').trim();
      const subClean = (subject || '').trim();
      if (!secClean || !subClean) return;
      const key = `${secClean.toUpperCase()}_${yrClean.toUpperCase()}_${subClean.toUpperCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      list.push({
        key,
        department: (dept || user?.department || 'CSE').toUpperCase(),
        year: yrClean,
        section: secClean,
        subject: subClean,
      });
    };

    const tIds = new Set(
      [user?.id, user?.uid, user?.collegeId].filter(Boolean).map((v) => String(v).trim())
    );
    const tName = (user?.name || '').toLowerCase().trim();

    (timetables || []).forEach((tt) => {
      const schedule = tt.schedule || {};
      Object.values(schedule).forEach((entry) => {
        const cells = Array.isArray(entry)
          ? entry
          : entry && typeof entry === 'object'
          ? [entry]
          : [];
        cells.forEach((cell) => {
          if (isCellAssignedToTeacher(cell, tIds, tName)) {
            pushClass(tt.department || user?.department, tt.year, tt.section, cell.subject);
          }
        });
      });
    });

    return list;
  }, [user, timetables]);

  const assignedSections = useMemo(
    () => [...new Set(allocatedClasses.map((c) => c.section).filter(Boolean))],
    [allocatedClasses]
  );

  const assignedSubjects = useMemo(
    () => [...new Set(allocatedClasses.map((c) => c.subject).filter(Boolean))],
    [allocatedClasses]
  );

  const firstClass = allocatedClasses[0] || {};
  const [form, setForm] = useState({
    department: firstClass.department || user?.department || 'CSE',
    year: firstClass.year || '3rd Year',
    section: firstClass.section || assignedSections[0] || '',
    subject: firstClass.subject || assignedSubjects[0] || '',
    session: SESSION_OPTIONS[0],
    date: today,
  });

  const effectiveFormYears = useMemo(() => {
    const yrs = [...new Set(allocatedClasses.map((c) => c.year).filter(Boolean))];
    return yrs.length > 0 ? yrs : YEAR_OPTIONS;
  }, [allocatedClasses]);

  const effectiveFormYear = effectiveFormYears.includes(form.year)
    ? form.year
    : effectiveFormYears[0] || '3rd Year';

  const effectiveFormSections = useMemo(() => {
    const byYear = [
      ...new Set(
        allocatedClasses
          .filter((c) => c.year === effectiveFormYear)
          .map((c) => c.section)
          .filter(Boolean)
      ),
    ];
    return byYear.length > 0 ? byYear : assignedSections;
  }, [allocatedClasses, effectiveFormYear, assignedSections]);

  const effectiveFormSection = effectiveFormSections.includes(form.section)
    ? form.section
    : effectiveFormSections[0] || '';

  const effectiveFormSubjects = useMemo(() => {
    const matched = [
      ...new Set(
        allocatedClasses
          .filter(
            (c) =>
              c.section === effectiveFormSection &&
              (!effectiveFormYear || c.year === effectiveFormYear)
          )
          .map((c) => c.subject)
          .filter(Boolean)
      ),
    ];
    return matched.length > 0 ? matched : assignedSubjects;
  }, [allocatedClasses, effectiveFormSection, effectiveFormYear, assignedSubjects]);

  const effectiveFormSubject = effectiveFormSubjects.includes(form.subject)
    ? form.subject
    : effectiveFormSubjects[0] || '';

  const effectiveFormDepartment =
    allocatedClasses.find(
      (c) =>
        c.section === effectiveFormSection &&
        c.subject === effectiveFormSubject &&
        (!effectiveFormYear || c.year === effectiveFormYear)
    )?.department ||
    form.department ||
    user?.department ||
    'CSE';

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const allSessions = useMemo(() => {
    const map = new Map();
    [...(liveTeacherSessions || []), ...(sessions || [])].forEach((s) => {
      if (s?.id && !map.has(s.id)) map.set(s.id, s);
    });
    return Array.from(map.values());
  }, [liveTeacherSessions, sessions]);

  const getExistingSessionForSlot = (slot) => {
    if (!slot) return null;
    const slotSubj = (slot.subject || '').toLowerCase().trim();
    const slotSec = String(slot.section || '').replace(/.*-/, '').toLowerCase().trim();
    const slotTime = `${slot.periodLabel || ''} (${slot.start || ''}–${slot.end || ''})`.toLowerCase();

    return (
      allSessions.find((s) => {
        if (s.date !== today) return false;
        const sSubj = (s.subject || '').toLowerCase().trim();
        const sSec = String(s.section || '').replace(/.*-/, '').toLowerCase().trim();
        const sTime = (s.session || '').toLowerCase().trim();
        const secMatch = !sSec || !slotSec || sSec === slotSec;
        const yearMatchOk = !slot.year || !s.year || yearMatches(s.year, slot.year);
        const subjMatch = sSubj === slotSubj || sSubj.includes(slotSubj) || slotSubj.includes(sSubj);
        const timeMatch =
          !sTime ||
          sTime === slotTime ||
          (slot.start && sTime.includes(slot.start.toLowerCase())) ||
          (slot.periodLabel && sTime.includes(slot.periodLabel.toLowerCase()));
        return secMatch && yearMatchOk && subjMatch && timeMatch;
      }) || null
    );
  };

  const openSessionForEdit = async (sess, overrides = {}) => {
    let list =
      Array.isArray(sess.attendance) && sess.attendance.length > 0
        ? sess.attendance
        : Array.isArray(sess.students) && sess.students.length > 0
        ? sess.students
        : [];
    if (list.length === 0 && sess.id && getAttendanceBySessionId) {
      try {
        list = await getAttendanceBySessionId(sess.id);
      } catch (e) {
        console.warn('Could not load session rows:', e.message);
      }
    }
    const existingAttendance = {};
    list.forEach((rec) => {
      const id = rec.studentId || rec.id;
      if (id) existingAttendance[id] = rec.status;
      if (rec.rollNo) existingAttendance[rec.rollNo] = rec.status;
    });
    const submittedMs = getSessionSubmittedAtMs(sess);
    navigate('/attendance', {
      state: {
        sessionInfo: {
          department: sess.department || overrides.department || user?.department || 'CSE',
          year: sess.year || overrides.year || '3rd Year',
          section: sess.section || overrides.section || 'A',
          subject: sess.subject || overrides.subject || '',
          session: sess.session || overrides.session || SESSION_OPTIONS[0],
          date: sess.date || today,
          collegeCode: sess.collegeCode || collegeCode,
          existingSessionId: sess.id,
          existingAttendance,
          attendanceList: list,
          firstSubmittedAtMs: submittedMs,
          submittedAtMs: submittedMs,
          submittedAt: sess.submittedAt || null,
          teacherId: sess.teacherId,
          teacherName: sess.teacherName,
          isEdit: true,
        },
      },
    });
  };

  const manualMatchSession = useMemo(() => {
    return (
      allSessions.find(
        (s) =>
          s.date === form.date &&
          String(s.section || '').replace(/.*-/, '').toLowerCase().trim() ===
            String(effectiveFormSection || '').replace(/.*-/, '').toLowerCase().trim() &&
          (!effectiveFormYear || !s.year || yearMatches(s.year, effectiveFormYear)) &&
          String(s.subject || '').toLowerCase().trim() ===
            String(effectiveFormSubject || '').toLowerCase().trim() &&
          String(s.session || '').toLowerCase().trim() ===
            String(form.session || '').toLowerCase().trim()
      ) || null
    );
  }, [allSessions, form.date, form.session, effectiveFormSection, effectiveFormYear, effectiveFormSubject]);

  const manualMatchAccess = manualMatchSession
    ? canEditAttendanceSession({ session: manualMatchSession, role: user?.role || 'teacher', nowMs })
    : canMarkAttendanceSlot({
        date: form.date,
        slotTime: form.session,
        role: user?.role || 'teacher',
        nowMs,
      });

  const handleStart = () => {
    if (!manualMatchAccess.allowed || !effectiveFormSection || !effectiveFormSubject) return;
    const resolvedForm = {
      ...form,
      department: effectiveFormDepartment,
      year: effectiveFormYear,
      section: effectiveFormSection,
      subject: effectiveFormSubject,
    };
    if (manualMatchSession) {
      openSessionForEdit(manualMatchSession, resolvedForm);
      return;
    }
    navigate('/attendance', {
      state: {
        sessionInfo: {
          ...resolvedForm,
          collegeCode,
          isEdit: false,
        },
      },
    });
  };

  const handleStartFromSlot = (slot, isTodaySlot = true) => {
    if (!isTodaySlot) return;
    const slotSessionStr = `${slot.periodLabel} (${slot.start}–${slot.end})`;
    const existing = getExistingSessionForSlot(slot);
    if (existing) {
      const access = canEditAttendanceSession({
        session: existing,
        role: user?.role || 'teacher',
        nowMs,
      });
      if (!access.allowed) return;
      openSessionForEdit(existing, {
        department: slot.department,
        year: slot.year,
        subject: slot.subject,
        section: slot.section,
        session: slotSessionStr,
      });
      return;
    }
    const slotAccess = canMarkAttendanceSlot({
      date: today,
      slotTime: slotSessionStr,
      role: user?.role || 'teacher',
      nowMs,
    });
    if (!slotAccess.allowed) return;
    setForm((prev) => ({
      ...prev,
      department: slot.department || prev.department,
      year: slot.year || prev.year,
      subject: slot.subject,
      section: slot.section,
      session: slotSessionStr,
      date: today,
    }));
    setActiveTab('attendance');
  };

  const timelineMap = buildTimelineMap(collegeConfig);

  const teacherSlotsByDay = useMemo(() => {
    const map = {};
    DAYS.forEach((d) => {
      map[d] = [];
    });

    const tIds = new Set(
      [user?.id, user?.uid, user?.collegeId].filter(Boolean).map((v) => String(v).trim())
    );
    const tName = (user?.name || '').toLowerCase().trim();

    (timetables || []).forEach((tt) => {
      const secName = tt.section || '—';
      const schedule = tt.schedule || {};
      DAYS.forEach((d) => {
        (schedule[d] || []).forEach((cell) => {
          if (isCellAssignedToTeacher(cell, tIds, tName)) {
            const timeInfo = timelineMap[cell.period] || {
              start: '09:00',
              end: '09:50',
              label: `Period ${cell.period}`,
            };
            map[d].push({
              period: cell.period,
              periodLabel: timeInfo.label,
              start: timeInfo.start,
              end: timeInfo.end,
              subject: cell.subject,
              section: secName,
              year: tt.year || '3rd Year',
              department: tt.department || user?.department || 'CSE',
              teacherName: cell.teacherName || user?.name || '',
            });
          }
        });
      });
    });

    DAYS.forEach((d) => {
      map[d].sort((a, b) => a.period - b.period);
    });
    return map;
  }, [timetables, timelineMap, user]);

  const activeDaySlots = teacherSlotsByDay[selectedDay] || [];
  const todaySlots = teacherSlotsByDay[realDayName] || [];
  const todayMarkedSlotCount = todaySlots.filter((sl) => Boolean(getExistingSessionForSlot(sl))).length;

  const todaySessions = allSessions.filter((s) => s.date === today);
  const totalStudentsMarked = todaySessions.reduce(
    (acc, s) => acc + (s.totalCount ?? s.attendance?.length ?? s.students?.length ?? 0),
    0
  );
  const totalPresentToday = todaySessions.reduce(
    (acc, s) =>
      acc +
      (s.presentCount ??
        s.attendance?.filter((a) => a.status === 'present').length ??
        s.students?.filter((a) => a.status === 'present').length ??
        0),
    0
  );
  const avgPctToday =
    totalStudentsMarked > 0 ? Math.round((totalPresentToday / totalStudentsMarked) * 100) : 0;

  // Compute complete Analytics per allocated (Section + Year + Subject)
  const classAnalyticsCards = useMemo(() => {
    return allocatedClasses.map((cls) => {
      const secObj = {
        displayName: cls.section,
        sectionLetter: cls.section.includes('-') ? cls.section.split('-')[1] : cls.section,
        department: cls.department,
        year: cls.year,
      };

      const enrolled = collegeStudents.filter((st) => studentMatchesSection(st, secObj));
      const matchedSessions = allSessions.filter((sess) => {
        const subOk =
          String(sess.subject || '').toLowerCase().trim() === cls.subject.toLowerCase().trim();
        const secOk = sectionNameMatches(sess.section, secObj);
        const yrOk = !cls.year || !sess.year || yearMatches(sess.year, cls.year);
        return subOk && secOk && yrOk;
      });

      let presentSum = 0;
      let markedSum = 0;
      matchedSessions.forEach((r) => {
        const rows = r.attendance || r.students || [];
        if (rows.length > 0) {
          markedSum += rows.length;
          presentSum += rows.filter((x) => x.status === 'present').length;
        } else if (typeof r.totalCount === 'number') {
          markedSum += r.totalCount;
          presentSum += r.presentCount || 0;
        }
      });
      const rate = markedSum > 0 ? Math.round((presentSum / markedSum) * 100) : null;

      const studentRoster = enrolled.map((st) => {
        let total = 0;
        let present = 0;
        matchedSessions.forEach((r) => {
          const rows = r.attendance || r.students || [];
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
        const pct = total > 0 ? Math.round((present / total) * 100) : null;
        return { ...st, totalClasses: total, presentClasses: present, percentage: pct };
      });

      const riskCount = studentRoster.filter((s) => s.percentage !== null && s.percentage < 75).length;

      return {
        ...cls,
        studentsCount: enrolled.length,
        sessionsCount: matchedSessions.length,
        rate,
        riskCount,
        studentRoster,
      };
    });
  }, [allocatedClasses, collegeStudents, allSessions]);

  const activeClassCard =
    classAnalyticsCards.find((c) => c.key === selectedClassKey) || classAnalyticsCards[0] || null;

  const filteredClassStudents = useMemo(() => {
    if (!activeClassCard) return [];
    const q = analyticsSearch.toLowerCase().trim();
    return activeClassCard.studentRoster.filter((st) => {
      const matchQ =
        !q ||
        (st.name || '').toLowerCase().includes(q) ||
        (st.rollNo || st.collegeId || '').toLowerCase().includes(q);
      if (!matchQ) return false;
      if (analyticsFilter === 'critical') return st.percentage !== null && st.percentage < 50;
      if (analyticsFilter === 'risk') return st.percentage !== null && st.percentage < 75;
      if (analyticsFilter === 'good') return st.percentage !== null && st.percentage >= 75;
      return true;
    });
  }, [activeClassCard, analyticsSearch, analyticsFilter]);

  const statsData = [
    { label: "Today's Classes", value: todaySlots.length, Icon: CalendarDays, tone: 'blue' },
    { label: 'Sessions Done', value: todaySessions.length, Icon: CheckCircle2, tone: 'green' },
    { label: 'My Classes', value: allocatedClasses.length, Icon: GraduationCap, tone: 'indigo' },
    { label: 'Avg Attendance', value: avgPctToday ? `${avgPctToday}%` : '—', Icon: BarChart3, tone: 'amber' },
  ];

  const renderSlotAction = (slot, startLabel = 'Start', isTodaySlot = true) => {
    if (!isTodaySlot) {
      return (
        <span className="tdc-locked-pill" title={`Scheduled for ${selectedDay}`}>
          <Lock size={12} />
          <span>{selectedDay.slice(0, 3)} Only</span>
        </span>
      );
    }

    const existing = getExistingSessionForSlot(slot);
    if (!existing) {
      const slotSessionStr = `${slot.periodLabel} (${slot.start}–${slot.end})`;
      const slotAccess = canMarkAttendanceSlot({
        date: today,
        slotTime: slotSessionStr,
        role: user?.role || 'teacher',
        nowMs,
      });
      if (!slotAccess.allowed) {
        const isBefore = slotAccess.reason === 'before_class_time';
        return (
          <span
            className="tdc-locked-pill"
            title={slotAccess.message || `Closed at ${FACULTY_CUTOFF_LABEL}`}
          >
            {isBefore ? <Clock size={12} /> : <Lock size={12} />}
            <span>{isBefore ? `Opens ${slotAccess.opensLabel}` : `Closed (${FACULTY_CUTOFF_LABEL})`}</span>
          </span>
        );
      }

      return (
        <button
          type="button"
          className="btn-primary tdc-slot-btn"
          onClick={() => handleStartFromSlot(slot, true)}
        >
          <Play size={14} />
          <span>{startLabel}</span>
        </button>
      );
    }

    const access = canEditAttendanceSession({
      session: existing,
      role: user?.role || 'teacher',
      nowMs,
    });
    const present =
      existing.presentCount ??
      existing.attendance?.filter((a) => a.status === 'present').length ??
      existing.students?.filter((a) => a.status === 'present').length ??
      0;

    if (access.allowed) {
      return (
        <button
          type="button"
          className="tdc-edit-btn"
          onClick={() => handleStartFromSlot(slot, true)}
        >
          <Pencil size={13} />
          <span>Edit ({present}P)</span>
          <span className="tdc-time-left">{formatRemainingEditTime(access.remainingMs)}</span>
        </button>
      );
    }

    return (
      <span className="tdc-locked-pill" title={`Edit window closed at ${FACULTY_CUTOFF_LABEL} — contact Admin`}>
        <Lock size={12} />
        <span>Marked ({present}P)</span>
      </span>
    );
  };

  const renderSessionCard = (sess, includeDate = false) => {
    const list = sess.attendance || sess.students || [];
    const present = sess.presentCount ?? list.filter((a) => a.status === 'present').length;
    const total = sess.totalCount ?? list.length;
    const pct = total > 0 ? Math.round((present / total) * 100) : 0;
    const access = canEditAttendanceSession({
      session: sess,
      role: user?.role || 'teacher',
      nowMs,
    });

    return (
      <div key={sess.id} className="tdc-sess-item glass-card">
        <div className="tdc-sess-left">
          <div className={`tdc-pct-ring ${pct >= 75 ? 'ring-good' : 'ring-low'}`}>
            {pct}%
          </div>
          <div>
            <div className="tdc-sess-subj">{sess.subject}</div>
            <div className="tdc-sess-meta">
              {sess.session} • Sec {sess.section}
              {sess.year ? ` (${sess.year})` : ''}
              {includeDate ? ` • ${sess.date}` : ''}
            </div>
          </div>
        </div>
        <div className="tdc-sess-right">
          <span className="tdc-sess-stat present">{present} Present</span>
          <span className="tdc-sess-stat absent">{Math.max(0, total - present)} Absent</span>
          {includeDate && (
            <span className={`tdc-sess-badge ${pct >= 75 ? 'badge-good' : 'badge-low'}`}>
              {pct}%
            </span>
          )}
          {access.allowed ? (
            <button
              type="button"
              className="tdc-edit-btn"
              onClick={() => openSessionForEdit(sess)}
            >
              <Pencil size={12} />
              <span>Edit</span>
              <span className="tdc-time-left">
                {formatRemainingEditTime(access.remainingMs)}
              </span>
            </button>
          ) : (
            <span className="tdc-locked-pill" title={`Edit available only for Admin after ${FACULTY_CUTOFF_LABEL}`}>
              <Lock size={12} />
              <span>Locked (Admin only)</span>
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="teacher-dashboard page-wrapper">
      <div className="tdc-container">
        <div className="tdc-hero glass-card">
          <div className="tdc-hero-left">
            <h1 className="tdc-greeting">
              {getGreeting()}, {user?.name?.split(' ')[0] || 'Faculty'}
            </h1>
            <p className="tdc-subtext">
              {assignedSubjects.length > 0 ? assignedSubjects.join(' • ') : 'No subjects assigned yet'} • Dept. of {user?.department || 'CSE'}
            </p>
            <p className="tdc-date">
              {new Date().toLocaleDateString('en-IN', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </p>
          </div>

          <div className="tdc-hero-stats">
            {statsData.map(({ label, value, Icon, tone }) => (
              <div key={label} className={`tdc-stat-chip tdc-tone-${tone}`}>
                <div className="tdc-stat-top">
                  <span className="tdc-stat-lbl">{label}</span>
                  <Icon size={15} className="tdc-stat-icon" />
                </div>
                <span className="tdc-stat-val">{value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="tdc-tabs" role="tablist">
          {TABS.map(({ id, Icon, label }) => (
            <button
              key={id}
              type="button"
              className={`tdc-tab-btn ${activeTab === id ? 'active' : ''}`}
              onClick={() => setActiveTab(id)}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* HOME TAB */}
        {activeTab === 'home' && (
          <div className="tdc-tab-content">
            {/* Daily Checklist Progress Bar */}
            {todaySlots.length > 0 && (
              <div className="tdc-progress-banner glass-card">
                <div className="tdc-progress-top">
                  <span className="tdc-progress-label">
                    Today&apos;s Teaching Checklist ({todayMarkedSlotCount} of {todaySlots.length} marked)
                  </span>
                  <span className="tdc-progress-pct">
                    {Math.round((todayMarkedSlotCount / todaySlots.length) * 100)}% Complete
                  </span>
                </div>
                <div className="tdc-progress-track">
                  <div
                    className="tdc-progress-fill"
                    style={{
                      width: `${Math.round((todayMarkedSlotCount / todaySlots.length) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="tdc-section-header">
              <h2 className="tdc-section-title">
                <CalendarDays size={17} />
                <span>Today&apos;s Classes</span>
                <span className="tdc-today-chip">{realDayName}</span>
              </h2>
              <button type="button" className="tdc-see-all" onClick={() => setActiveTab('timetable')}>
                <span>Full Week</span>
                <ArrowRight size={14} />
              </button>
            </div>

            {todaySlots.length === 0 ? (
              <div className="tdc-empty glass-card">
                <Coffee size={28} className="tdc-empty-icon" />
                <p>No classes scheduled for {realDayName}.</p>
                <p className="tdc-empty-sub">
                  {realDayName === 'Sunday'
                    ? 'Weekend holiday — no teaching periods configured.'
                    : 'Assigned subjects appear here once configured in Timetable Builder.'}
                </p>
              </div>
            ) : (
              <div className="tdc-today-slots">
                {todaySlots.map((slot, i) => (
                  <div key={i} className="tdc-slot-card glass-card">
                    <div className="tdc-slot-left">
                      <span className="tdc-period-badge">P{slot.period}</span>
                      <span className="tdc-slot-time">
                        {slot.start} – {slot.end}
                      </span>
                    </div>
                    <div className="tdc-slot-mid">
                      <div className="tdc-slot-subject">{slot.subject}</div>
                      <div className="tdc-slot-meta">
                        <span className="tdc-sec-chip">
                          <Building2 size={12} /> Sec {slot.section} • {slot.year}
                        </span>
                      </div>
                    </div>
                    {renderSlotAction(slot, 'Start')}
                  </div>
                ))}
              </div>
            )}

            {/* Campus Services & Faculty Action Buttons */}
            <div className="tdc-section-header" style={{ marginTop: 18 }}>
              <h2 className="tdc-section-title">
                <Sparkles size={17} />
                <span>Campus Services &amp; Tools</span>
              </h2>
              <button type="button" className="tdc-see-all" onClick={() => setActiveTab('campus')}>
                <span>Open Workspace</span>
                <ArrowRight size={14} />
              </button>
            </div>

            <div className="tdc-campus-grid">
              {[
                {
                  id: 'midMarks',
                  title: 'Mid Marks',
                  sub: `${allocatedClasses.length} ${allocatedClasses.length === 1 ? 'class' : 'classes'} • /30`,
                  Icon: BarChart3,
                  tone: 'amber',
                },
                {
                  id: 'assignments',
                  title: 'Assignments',
                  sub:
                    liveAssignments.length > 0
                      ? `${liveAssignments.length} posted • ${liveSubmissions.length} submitted`
                      : 'Post & grade tasks',
                  dot: liveSubmissions.length > 0 ? 'warn' : null,
                  Icon: FileText,
                  tone: 'red',
                },
                {
                  id: 'circulars',
                  title: 'Circulars',
                  sub:
                    liveCirculars.length > 0
                      ? `${liveCirculars.length} live ${liveCirculars.length === 1 ? 'notice' : 'notices'}`
                      : 'Publish announcements',
                  dot: liveCirculars.length > 0 ? 'blue' : null,
                  Icon: Megaphone,
                  tone: 'blue',
                },
                {
                  id: 'outings',
                  title: 'Outings',
                  sub: (() => {
                    const pendingCount = liveOutings.filter((o) => o.status === 'Pending').length;
                    return pendingCount > 0
                      ? `${pendingCount} pending approval`
                      : `${liveOutings.length} gate ${liveOutings.length === 1 ? 'pass' : 'passes'}`;
                  })(),
                  dot: liveOutings.some((o) => o.status === 'Pending') ? 'warn' : null,
                  Icon: Footprints,
                  tone: 'green',
                },
                {
                  id: 'aiAwareness',
                  title: 'AI Awareness',
                  sub:
                    liveAiEvents.length > 0
                      ? `${liveAiEvents.length} scheduled • ${liveAiRegistrations.length} RSVPs`
                      : 'Workshops & seminars',
                  Icon: Sparkles,
                  tone: 'purple',
                },
                {
                  id: 'careers',
                  title: 'Internships & Jobs',
                  sub:
                    liveOpportunities.length > 0
                      ? `${liveOpportunities.length} drives • ${liveApplications.length} applied`
                      : 'Campus placements',
                  Icon: Briefcase,
                  tone: 'cyan',
                },
                {
                  id: 'feedback',
                  title: 'Student Feedback',
                  sub:
                    liveFeedbacks.length > 0
                      ? `${liveFeedbacks.length} ${liveFeedbacks.length === 1 ? 'review' : 'reviews'}`
                      : 'Ratings & comments',
                  dot: liveFeedbacks.length > 0 ? 'green' : null,
                  Icon: Star,
                  tone: 'amber',
                },
              ].map((btn) => {
                const BtnIcon = btn.Icon;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    className="tdc-campus-btn glass-card"
                    onClick={() => {
                      setCampusTool(btn.id);
                      setActiveTab('campus');
                    }}
                  >
                    <span className={`tdc-campus-icon tone-${btn.tone}`}>
                      <BtnIcon size={18} />
                    </span>
                    <span className="tdc-campus-text">
                      <span className="tdc-campus-title">{btn.title}</span>
                      <span className="tdc-campus-sub">
                        {btn.dot ? <span className={`tdc-campus-dot ${btn.dot}`} /> : null}
                        <span>{btn.sub}</span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Quick Allocated Classes Summary */}
            <div className="tdc-section-header" style={{ marginTop: 18 }}>
              <h2 className="tdc-section-title">
                <GraduationCap size={17} />
                <span>My Allocated Classes ({classAnalyticsCards.length})</span>
              </h2>
              <button type="button" className="tdc-see-all" onClick={() => setActiveTab('analytics')}>
                <span>Class Analytics</span>
                <ArrowRight size={14} />
              </button>
            </div>

            <div className="tdc-alloc-grid">
              {classAnalyticsCards.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  className="tdc-alloc-card glass-card"
                  onClick={() => {
                    setSelectedClassKey(c.key);
                    setActiveTab('analytics');
                  }}
                >
                  <div className="tdc-alloc-top">
                    <span className="tdc-alloc-sec">{c.section} ({c.year})</span>
                    <span className={`tdc-alloc-rate ${c.rate !== null && c.rate < 75 ? 'low' : 'good'}`}>
                      {c.rate !== null ? `${c.rate}%` : 'Baseline'}
                    </span>
                  </div>
                  <div className="tdc-alloc-sub">{c.subject}</div>
                  <div className="tdc-alloc-foot">
                    <span>{c.studentsCount} Students</span>
                    <span>•</span>
                    <span>{c.sessionsCount} Classes</span>
                    {c.riskCount > 0 && (
                      <span className="tdc-alloc-risk">{c.riskCount} &lt;75%</span>
                    )}
                  </div>
                </button>
              ))}
            </div>

            {todaySessions.length > 0 && (
              <>
                <div className="tdc-section-header" style={{ marginTop: 18 }}>
                  <h2 className="tdc-section-title">
                    <CheckCircle2 size={17} />
                    <span>Completed Sessions Today</span>
                  </h2>
                  <button
                    type="button"
                    className="tdc-see-all"
                    onClick={() => setActiveTab('sessions')}
                  >
                    <span>View All</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
                <div className="tdc-sessions-list">
                  {todaySessions.map((sess) => renderSessionCard(sess, false))}
                </div>
              </>
            )}
          </div>
        )}

        {/* TIMETABLE TAB */}
        {activeTab === 'timetable' && (
          <div className="tdc-tab-content">
            <div className="tdc-tt-card glass-card">
              <div className="tdc-tt-header">
                <div>
                  <h2 className="tdc-tt-title">My Teaching Schedule</h2>
                  <p className="tdc-tt-sub">Assigned periods from Department Timetable Builder</p>
                </div>
                <div className="tdc-day-pills">
                  {DAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      className={`tdc-day-pill ${selectedDay === day ? 'active' : ''} ${
                        realDayName === day ? 'today' : ''
                      }`}
                      onClick={() => setSelectedDay(day)}
                    >
                      {day.slice(0, 3)}
                      {realDayName === day && <span className="today-dot" />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="tdc-slots-body">
                {activeDaySlots.length === 0 ? (
                  <div className="tdc-empty">
                    <Coffee size={26} className="tdc-empty-icon" />
                    <p>
                      No classes assigned for <strong>{selectedDay}</strong>.
                    </p>
                    <p className="tdc-empty-sub">
                      {selectedDay === 'Sunday'
                        ? 'Weekend holiday — no scheduled classes.'
                        : 'Configure section slots in Timetable Builder.'}
                    </p>
                  </div>
                ) : (
                  activeDaySlots.map((slot, i) => (
                    <div key={i} className="tdc-slot-card glass-card">
                      <div className="tdc-slot-left">
                        <span className="tdc-period-badge">P{slot.period}</span>
                        <span className="tdc-slot-time">
                          {slot.start} – {slot.end}
                        </span>
                      </div>
                      <div className="tdc-slot-mid">
                        <div className="tdc-slot-subject">{slot.subject}</div>
                        <div className="tdc-slot-meta">
                          <span className="tdc-sec-chip">
                            <Building2 size={12} /> Sec {slot.section} • {slot.year}
                          </span>
                          <span className="tdc-teacher-chip">
                            <User size={12} /> {slot.teacherName}
                          </span>
                        </div>
                      </div>
                      {renderSlotAction(slot, 'Start Attendance', selectedDay === realDayName)}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* MY CLASSES & STUDENT ANALYTICS TAB */}
        {activeTab === 'analytics' && (
          <div className="tdc-tab-content">
            <div className="tdc-alloc-grid">
              {classAnalyticsCards.map((c) => {
                const isSel = activeClassCard?.key === c.key;
                return (
                  <button
                    key={c.key}
                    type="button"
                    className={`tdc-alloc-card glass-card ${isSel ? 'selected' : ''}`}
                    onClick={() => setSelectedClassKey(c.key)}
                  >
                    <div className="tdc-alloc-top">
                      <span className="tdc-alloc-sec">{c.section} ({c.year})</span>
                      <span className={`tdc-alloc-rate ${c.rate !== null && c.rate < 75 ? 'low' : 'good'}`}>
                        {c.rate !== null ? `${c.rate}%` : 'Baseline'}
                      </span>
                    </div>
                    <div className="tdc-alloc-sub">{c.subject}</div>
                    <div className="tdc-alloc-foot">
                      <span>{c.studentsCount} Students</span>
                      <span>•</span>
                      <span>{c.sessionsCount} Sessions</span>
                      {c.riskCount > 0 && (
                        <span className="tdc-alloc-risk">{c.riskCount} &lt;75%</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {activeClassCard && (
              <div className="tdc-roster-panel glass-card">
                <div className="tdc-roster-head">
                  <div>
                    <h2 className="tdc-tt-title">
                      {activeClassCard.section} ({activeClassCard.year}) — {activeClassCard.subject}
                    </h2>
                    <p className="tdc-tt-sub">
                      Live student-by-student attendance summary ({activeClassCard.sessionsCount} classes conducted)
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-primary tdc-slot-btn"
                    onClick={() => {
                      setForm((prev) => ({
                        ...prev,
                        department: activeClassCard.department,
                        year: activeClassCard.year,
                        section: activeClassCard.section,
                        subject: activeClassCard.subject,
                      }));
                      setActiveTab('attendance');
                    }}
                  >
                    <Play size={14} /> Mark Attendance
                  </button>
                </div>

                <div className="tdc-roster-controls">
                  <div className="tdc-search-box">
                    <Search size={14} className="tdc-search-ico" />
                    <input
                      type="text"
                      className="input-field tdc-search-in"
                      placeholder="Search student by name or roll no..."
                      value={analyticsSearch}
                      onChange={(e) => setAnalyticsSearch(e.target.value)}
                    />
                  </div>
                  <div className="tdc-filter-row">
                    {[
                      { id: 'all', label: `All (${activeClassCard.studentRoster.length})` },
                      {
                        id: 'risk',
                        label: `At Risk <75% (${activeClassCard.studentRoster.filter((s) => s.percentage !== null && s.percentage < 75).length})`,
                      },
                      {
                        id: 'critical',
                        label: `Critical <50% (${activeClassCard.studentRoster.filter((s) => s.percentage !== null && s.percentage < 50).length})`,
                      },
                      {
                        id: 'good',
                        label: `On Track ≥75% (${activeClassCard.studentRoster.filter((s) => s.percentage !== null && s.percentage >= 75).length})`,
                      },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`tdc-filter-chip ${analyticsFilter === f.id ? 'active' : ''}`}
                        onClick={() => setAnalyticsFilter(f.id)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredClassStudents.length === 0 ? (
                  <div className="tdc-empty">
                    <Users size={26} className="tdc-empty-icon" />
                    <p>No students match this filter in {activeClassCard.section} ({activeClassCard.year}).</p>
                  </div>
                ) : (
                  <div className="tdc-roster-table-wrap">
                    <table className="tdc-roster-table">
                      <thead>
                        <tr>
                          <th>Roll Number</th>
                          <th>Student</th>
                          <th>Attended</th>
                          <th>Rate</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredClassStudents.map((st) => {
                          const pct = st.percentage;
                          const isCrit = pct !== null && pct < 50;
                          const isRisk = pct !== null && pct >= 50 && pct < 75;
                          const isGood = pct !== null && pct >= 75;
                          return (
                            <tr key={st.id}>
                              <td>
                                <span className="tdc-roll-tag">{st.rollNo || st.collegeId || '—'}</span>
                              </td>
                              <td className="tdc-stu-name">{st.name || 'Student'}</td>
                              <td>
                                {pct !== null
                                  ? `${st.presentClasses} / ${st.totalClasses}`
                                  : '0 classes'}
                              </td>
                              <td>
                                {pct !== null ? (
                                  <div className="tdc-rate-cell">
                                    <span className={pct < 75 ? 'rate-low' : 'rate-good'}>
                                      {pct}%
                                    </span>
                                    <div className="tdc-mini-bar">
                                      <div
                                        className={pct < 75 ? 'fill-low' : 'fill-good'}
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                  </div>
                                ) : (
                                  <span className="tdc-muted">—</span>
                                )}
                              </td>
                              <td>
                                {isCrit ? (
                                  <span className="tdc-status-tag crit">
                                    <AlertTriangle size={11} /> Critical
                                  </span>
                                ) : isRisk ? (
                                  <span className="tdc-status-tag risk">At Risk</span>
                                ) : isGood ? (
                                  <span className="tdc-status-tag good">On Track</span>
                                ) : (
                                  <span className="tdc-status-tag base">Baseline</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* MANUAL MARK ATTENDANCE TAB */}
        {activeTab === 'attendance' && (
          <div className="tdc-tab-content">
            <div className="tdc-form-card glass-card">
              <div className="tdc-form-header">
                <h2 className="tdc-form-title">Configure Session</h2>
                <p className="tdc-form-desc">Set session parameters before marking attendance.</p>
              </div>

              <div className="tdc-form-grid">
                <div className="tdc-form-group">
                  <label className="tdc-label">Department</label>
                  <input
                    name="department"
                    value={effectiveFormDepartment}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="e.g. CSE"
                  />
                </div>
                <div className="tdc-form-group">
                  <label className="tdc-label">Year</label>
                  <select name="year" value={effectiveFormYear} onChange={handleChange} className="input-field">
                    {effectiveFormYears.map((y) => (
                      <option key={y}>{y}</option>
                    ))}
                  </select>
                </div>
                <div className="tdc-form-group">
                  <label className="tdc-label">Section</label>
                  <select
                    name="section"
                    value={effectiveFormSection}
                    onChange={handleChange}
                    className="input-field"
                    disabled={effectiveFormSections.length === 0}
                  >
                    {effectiveFormSections.length === 0 ? (
                      <option value="">No scheduled sections</option>
                    ) : (
                      effectiveFormSections.map((s) => (
                        <option key={s} value={s}>
                          {s.includes('-') ? s : `Section ${s}`}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div className="tdc-form-group">
                  <label className="tdc-label">Subject</label>
                  <select
                    name="subject"
                    value={effectiveFormSubject}
                    onChange={handleChange}
                    className="input-field"
                    disabled={effectiveFormSubjects.length === 0}
                  >
                    {effectiveFormSubjects.length === 0 ? (
                      <option value="">No scheduled subjects</option>
                    ) : (
                      effectiveFormSubjects.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div className="tdc-form-group">
                  <label className="tdc-label">Session / Period</label>
                  <select
                    name="session"
                    value={form.session}
                    onChange={handleChange}
                    className="input-field"
                  >
                    {SESSION_OPTIONS.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div className="tdc-form-group">
                  <label className="tdc-label">Date</label>
                  <input
                    type="date"
                    name="date"
                    value={form.date}
                    onChange={handleChange}
                    className="input-field"
                  />
                </div>
              </div>

              <div className="tdc-form-preview">
                <span className="tdc-preview-chip">
                  <BookOpen size={13} /> {effectiveFormSubject || '—'}
                </span>
                <span className="tdc-preview-chip">
                  <Building2 size={13} /> Sec {effectiveFormSection || '—'} • {effectiveFormYear}
                </span>
                <span className="tdc-preview-chip">
                  <Users size={13} /> {effectiveFormDepartment}
                </span>
                <span className="tdc-preview-chip">
                  <Calendar size={13} /> {form.date}
                </span>
              </div>

              {!manualMatchAccess.allowed && (
                <div className="tdc-lock-banner">
                  <Lock size={15} />
                  <span>
                    {manualMatchAccess.message ||
                      `Faculty attendance opens at class start time and closes at ${FACULTY_CUTOFF_LABEL}. Only an Admin can modify closed records.`}
                  </span>
                </div>
              )}

              {manualMatchSession && manualMatchAccess.allowed && (
                <div className="tdc-window-banner">
                  <Clock size={15} />
                  <span>
                    Existing session found — edits allowed for{' '}
                    <strong>{formatRemainingEditTime(manualMatchAccess.remainingMs)}</strong> (until {FACULTY_CUTOFF_LABEL}).
                  </span>
                </div>
              )}

              <button
                type="button"
                id="start-attendance-btn"
                className="btn-primary tdc-start-btn"
                onClick={handleStart}
                disabled={!manualMatchAccess.allowed}
              >
                {!manualMatchAccess.allowed ? (
                  <>
                    <Lock size={15} />
                    <span>
                      {manualMatchAccess.reason === 'before_class_time'
                        ? `Opens at ${manualMatchAccess.opensLabel}`
                        : `Closed at ${FACULTY_CUTOFF_LABEL} — Contact Admin`}
                    </span>
                  </>
                ) : manualMatchSession ? (
                  <>
                    <Pencil size={15} />
                    <span>
                      Edit Attendance — {form.subject || 'Select Subject'} (Sec {form.section})
                    </span>
                  </>
                ) : (
                  <>
                    <Play size={15} />
                    <span>
                      Launch Attendance — {form.subject || 'Select Subject'} (Sec {form.section})
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* CAMPUS TOOLS TAB */}
        {activeTab === 'campus' && (
          <div className="tdc-tab-content">
            <WebCampusTools
              activeTool={campusTool}
              onSelectTool={setCampusTool}
              collegeCode={collegeCode}
              teacher={user}
              classCards={classAnalyticsCards}
              assignments={liveAssignments}
              submissions={liveSubmissions}
              circulars={liveCirculars}
              outings={liveOutings}
              opportunities={liveOpportunities}
              applications={liveApplications}
              aiEvents={liveAiEvents}
              aiRegistrations={liveAiRegistrations}
              feedbacks={liveFeedbacks}
            />
          </div>
        )}

        {/* SESSIONS TAB */}
        {activeTab === 'sessions' && (
          <div className="tdc-tab-content">
            {allSessions.length === 0 ? (
              <div className="tdc-empty glass-card">
                <Inbox size={28} className="tdc-empty-icon" />
                <p>No sessions submitted yet.</p>
                <p className="tdc-empty-sub">
                  Start marking attendance from the Timetable or Mark Attendance tab.
                </p>
              </div>
            ) : (
              <div className="tdc-sessions-list">
                {allSessions.map((sess) => renderSessionCard(sess, true))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default TeacherDashboard;
