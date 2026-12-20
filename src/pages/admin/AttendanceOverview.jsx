import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart3,
  Download,
  ClipboardList,
  CheckCircle2,
  XCircle,
  TrendingUp,
  Calendar,
  User,
  Clock,
  Pencil,
  Lock,
  Search,
  CheckCheck,
  Save,
  X,
  Building2,
} from 'lucide-react';
import { db, collection, query, where, getDocs, onSnapshot } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useAttendance } from '../../context/AttendanceContext';
import {
  FACULTY_CUTOFF_LABEL,
  canEditAttendanceSession,
  formatRemainingEditTime,
  getSessionSubmittedAtMs,
} from '../../utils/attendancePolicy';
import './AttendanceOverview.css';

const normalizeSecCode = (v) =>
  String(v || 'A')
    .replace(/.*-/, '')
    .toUpperCase()
    .trim();

const resolveRecordDepartment = (rec, sections = []) => {
  const explicit = String(rec?.department || '').toUpperCase().trim();
  if (explicit) return explicit;
  const matchedSec = sections.find(
    (s) => s.displayName === rec?.section || s.sectionLetter === rec?.section
  );
  if (matchedSec?.department) return String(matchedSec.department).toUpperCase().trim();
  const secStr = String(rec?.section || '').toUpperCase().trim();
  if (secStr.includes('-')) return secStr.split('-')[0].trim();
  return 'GENERAL';
};

const toLocalYMD = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const formatDisplayDate = (ymd) => {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}/.test(String(ymd))) return ymd || '—';
  const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return ymd;
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const matchesDatePreset = (recDate, preset, customDate, nowMs) => {
  if (!preset || preset === 'all') return true;
  if (preset === 'custom') return !customDate || recDate === customDate;
  if (!recDate) return false;

  const base = new Date(nowMs);
  base.setHours(0, 0, 0, 0);
  const todayStr = toLocalYMD(base);

  if (preset === 'today') return recDate === todayStr;

  if (preset === 'yesterday') {
    const yest = new Date(base);
    yest.setDate(base.getDate() - 1);
    return recDate === toLocalYMD(yest);
  }

  const mondayOffset = (base.getDay() + 6) % 7;
  const startOfThisWeek = new Date(base);
  startOfThisWeek.setDate(base.getDate() - mondayOffset);

  if (preset === 'this_week') {
    return recDate >= toLocalYMD(startOfThisWeek) && recDate <= todayStr;
  }

  if (preset === 'last_week') {
    const startOfLastWeek = new Date(startOfThisWeek);
    startOfLastWeek.setDate(startOfThisWeek.getDate() - 7);
    const endOfLastWeek = new Date(startOfThisWeek);
    endOfLastWeek.setDate(startOfThisWeek.getDate() - 1);
    return recDate >= toLocalYMD(startOfLastWeek) && recDate <= toLocalYMD(endOfLastWeek);
  }

  if (preset === 'this_month') {
    const startOfThisMonth = new Date(base.getFullYear(), base.getMonth(), 1);
    return recDate >= toLocalYMD(startOfThisMonth) && recDate <= todayStr;
  }

  if (preset === 'last_month') {
    const startOfLastMonth = new Date(base.getFullYear(), base.getMonth() - 1, 1);
    const endOfLastMonth = new Date(base.getFullYear(), base.getMonth(), 0);
    return recDate >= toLocalYMD(startOfLastMonth) && recDate <= toLocalYMD(endOfLastMonth);
  }

  return true;
};

const DATE_PRESET_OPTIONS = [
  { id: 'all', label: 'All Dates' },
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'this_week', label: 'This Week' },
  { id: 'last_week', label: 'Last Week' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'custom', label: 'Custom Date' },
];

const getSessionStartMinutes = (record) => {
  const slotText = String(record?.time || record?.session || '').trim();
  const timeMatch = slotText.match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
  if (timeMatch) {
    let h = parseInt(timeMatch[1], 10);
    const m = parseInt(timeMatch[2], 10);
    const ampm = timeMatch[3] ? timeMatch[3].toUpperCase() : '';
    if (ampm === 'PM' && h < 12) h += 12;
    else if (ampm === 'AM' && h === 12) h = 0;
    else if (!ampm && h >= 1 && h <= 6) h += 12;
    return h * 60 + m;
  }
  const numMatch = slotText.match(/(?:Period|Session)\s*(\d+)/i);
  if (numMatch) {
    return (8 + parseInt(numMatch[1], 10)) * 60;
  }
  return Number.MAX_SAFE_INTEGER;
};

const AttendanceOverview = ({
  adminCollegeCode,
  sections = [],
  canEdit = false,
  lockedDepartment = '',
  initialDeptFilter = 'ALL',
}) => {
  const { user } = useAuth();
  const { submitAttendance } = useAttendance();
  const scopedDept = lockedDepartment ? lockedDepartment.toUpperCase().trim() : '';

  const [sessionDocs, setSessionDocs] = useState([]);
  const [legacyAggregateDocs, setLegacyAggregateDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedDept, setSelectedDept] = useState(initialDeptFilter || 'ALL');
  const [selectedSection, setSelectedSection] = useState('ALL');

  useEffect(() => {
    if (!scopedDept && initialDeptFilter) {
      setSelectedDept(initialDeptFilter);
    }
  }, [initialDeptFilter, scopedDept]);
  const [datePreset, setDatePreset] = useState('all');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('ALL');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Admin Edit Modal state
  const [editingRecord, setEditingRecord] = useState(null);
  const [editStudents, setEditStudents] = useState([]);
  const [editMap, setEditMap] = useState({});
  const [editSearch, setEditSearch] = useState('');
  const [loadingEditRows, setLoadingEditRows] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [saveToast, setSaveToast] = useState('');
  const [expandedCards, setExpandedCards] = useState({});
  const [adminViewMode, setAdminViewMode] = useState('dept'); // 'dept' | 'sessions'

  const isAdminUser = canEdit && String(user?.role || '').toLowerCase() === 'admin';
  const isHodSectionDaily = Boolean(scopedDept) && !canEdit;
  const isPrincipalDeptView = isAdminUser && adminViewMode === 'dept';

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!adminCollegeCode) return;
    setLoading(true);
    const targetCode = adminCollegeCode.toUpperCase().trim();

    const sessQ = query(collection(db, 'sessions'));
    const unsubSess = onSnapshot(
      sessQ,
      (snap) => {
        const docs = snap.docs
          .map((d) => ({ id: d.id, _source: 'sessions', ...d.data() }))
          .filter((s) => {
            if (s.collegeCode) return s.collegeCode.toUpperCase().trim() === targetCode;
            return false;
          });
        setSessionDocs(docs);
        setLoading(false);
      },
      (err) => {
        console.warn('Sessions listener error:', err.message);
        setLoading(false);
      }
    );

    const legacyQ = query(
      collection(db, 'attendance'),
      where('collegeCode', '==', adminCollegeCode)
    );
    const unsubLegacy = onSnapshot(
      legacyQ,
      (snap) => {
        const agg = snap.docs
          .map((d) => ({ id: d.id, _source: 'attendance', ...d.data() }))
          .filter((r) => Array.isArray(r.students) && r.students.length > 0);
        setLegacyAggregateDocs(agg);
      },
      () => { }
    );

    return () => {
      unsubSess();
      unsubLegacy();
    };
  }, [adminCollegeCode]);

  const attendanceRecords = useMemo(() => {
    const map = new Map();
    legacyAggregateDocs.forEach((docItem) => map.set(docItem.id, docItem));
    sessionDocs.forEach((docItem) => map.set(docItem.id, docItem));
    return Array.from(map.values()).sort((a, b) => {
      const ta = getSessionSubmittedAtMs(a) || 0;
      const tb = getSessionSubmittedAtMs(b) || 0;
      if (tb !== ta) return tb - ta;
      return (b.date || '').localeCompare(a.date || '');
    });
  }, [sessionDocs, legacyAggregateDocs]);

  const subjects = useMemo(() => {
    const set = new Set();
    attendanceRecords.forEach((r) => r.subject && set.add(r.subject));
    return Array.from(set);
  }, [attendanceRecords]);

  const deptOptions = useMemo(() => {
    const set = new Set(['ALL']);
    sections.forEach((s) => s.department && set.add(s.department.toUpperCase().trim()));
    attendanceRecords.forEach((r) => {
      if (r.department) set.add(r.department.toUpperCase().trim());
      else if (String(r.section || '').includes('-')) {
        set.add(String(r.section).split('-')[0].toUpperCase().trim());
      }
    });
    return Array.from(set);
  }, [sections, attendanceRecords]);

  // Filter records
  const filteredRecords = useMemo(() => {
    const effectiveDept = scopedDept || (selectedDept !== 'ALL' ? selectedDept.toUpperCase().trim() : '');
    return attendanceRecords.filter((r) => {
      if (effectiveDept) {
        const recDept = (r.department || '').toUpperCase().trim();
        const recSec = String(r.section || '').toUpperCase().trim();
        const belongsToDept =
          recDept === effectiveDept ||
          recSec.startsWith(`${effectiveDept}-`) ||
          sections.some(
            (sec) =>
              (sec.department || '').toUpperCase().trim() === effectiveDept &&
              (sec.displayName === r.section || sec.sectionLetter === r.section)
          );
        if (!belongsToDept) return false;
      }
      const rSecNorm = normalizeSecCode(r.section || '');
      const selNorm = normalizeSecCode(selectedSection);
      const matchSection =
        isPrincipalDeptView ||
        selectedSection === 'ALL' ||
        r.section === selectedSection ||
        rSecNorm === selNorm;
      const matchDate = matchesDatePreset(r.date, datePreset, selectedDate, nowMs);
      const matchSubject =
        isHodSectionDaily ||
        isPrincipalDeptView ||
        selectedSubject === 'ALL' ||
        r.subject === selectedSubject;
      return matchSection && matchDate && matchSubject;
    });
  }, [
    attendanceRecords,
    selectedSection,
    datePreset,
    selectedDate,
    nowMs,
    selectedSubject,
    scopedDept,
    selectedDept,
    sections,
    isHodSectionDaily,
    isPrincipalDeptView,
  ]);

  // First-class daily deduplication per (section, date) used by both HOD section-wise and Principal dept-wise views
  const sectionDailyRecords = useMemo(() => {
    const firstBySectionDate = new Map();
    filteredRecords.forEach((rec) => {
      const deptKey = resolveRecordDepartment(rec, sections);
      const secKey = normalizeSecCode(rec.section || '');
      const dateKey = rec.date || 'unknown';
      const groupKey = `${deptKey}__${secKey}__${dateKey}`;
      const existing = firstBySectionDate.get(groupKey);
      if (!existing) {
        firstBySectionDate.set(groupKey, rec);
        return;
      }
      const recStart = getSessionStartMinutes(rec);
      const exStart = getSessionStartMinutes(existing);
      if (recStart < exStart) {
        firstBySectionDate.set(groupKey, rec);
      } else if (recStart === exStart) {
        const recSub = getSessionSubmittedAtMs(rec) || Number.MAX_SAFE_INTEGER;
        const exSub = getSessionSubmittedAtMs(existing) || Number.MAX_SAFE_INTEGER;
        if (recSub < exSub) {
          firstBySectionDate.set(groupKey, rec);
        }
      }
    });

    return Array.from(firstBySectionDate.values()).sort((a, b) => {
      const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
      if (dateCmp !== 0) return dateCmp;
      return String(a.section || '').localeCompare(String(b.section || ''), undefined, {
        numeric: true,
        sensitivity: 'base',
      });
    });
  }, [filteredRecords, sections]);

  // Principal Department-wise aggregation from first-class daily section attendance
  const deptDailyGroups = useMemo(() => {
    if (!isPrincipalDeptView) return [];
    const byDeptDate = new Map();
    sectionDailyRecords.forEach((rec) => {
      const dept = resolveRecordDepartment(rec, sections);
      const date = rec.date || 'unknown';
      const key = `${dept}__${date}`;
      const students = rec.students || rec.attendance || [];
      const present =
        students.length > 0
          ? students.filter((s) => s.status === 'present').length
          : rec.presentCount || 0;
      const total = students.length > 0 ? students.length : rec.totalCount || 0;
      const curr = byDeptDate.get(key) || {
        id: key,
        department: dept,
        date,
        sectionNames: new Set(),
        present: 0,
        total: 0,
      };
      if (rec.section) curr.sectionNames.add(rec.section);
      curr.present += present;
      curr.total += total;
      byDeptDate.set(key, curr);
    });

    return Array.from(byDeptDate.values())
      .map((g) => ({
        ...g,
        sectionsList: Array.from(g.sectionNames).sort(),
        absent: Math.max(0, g.total - g.present),
        rate: g.total > 0 ? Math.round((g.present / g.total) * 100) : 0,
      }))
      .sort((a, b) => {
        const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
        if (dateCmp !== 0) return dateCmp;
        return a.department.localeCompare(b.department);
      });
  }, [isPrincipalDeptView, sectionDailyRecords, sections]);

  const displayRecords = isHodSectionDaily ? sectionDailyRecords : filteredRecords;

  const stats = useMemo(() => {
    let totalStudents = 0;
    let presentCount = 0;
    if (isPrincipalDeptView) {
      deptDailyGroups.forEach((g) => {
        totalStudents += g.total;
        presentCount += g.present;
      });
    } else {
      displayRecords.forEach((r) => {
        const list = r.students || r.attendance || [];
        if (list.length > 0) {
          totalStudents += list.length;
          presentCount += list.filter((s) => s.status === 'present').length;
        } else if (typeof r.totalCount === 'number') {
          totalStudents += r.totalCount;
          presentCount += r.presentCount || 0;
        }
      });
    }
    const absent = Math.max(0, totalStudents - presentCount);
    const rate = totalStudents > 0 ? Math.round((presentCount / totalStudents) * 100) : 0;
    return { total: totalStudents, present: presentCount, absent, rate };
  }, [isPrincipalDeptView, deptDailyGroups, displayRecords]);

  const handleOpenEditModal = async (record) => {
    if (!isAdminUser) return;
    setEditingRecord(record);
    setEditSearch('');
    setLoadingEditRows(true);

    try {
      let existingRows =
        Array.isArray(record.students) && record.students.length > 0
          ? record.students
          : Array.isArray(record.attendance) && record.attendance.length > 0
            ? record.attendance
            : [];

      if (existingRows.length === 0 && record.id) {
        const rowsSnap = await getDocs(
          query(collection(db, 'attendance'), where('sessionId', '==', record.id))
        );
        existingRows = rowsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      }

      // Fetch roster from college students in this section to complement rows
      const targetSec = normalizeSecCode(record.section || 'A');
      const rosterSnap = await getDocs(
        query(collection(db, 'users'), where('role', '==', 'student'))
      );
      const sectionRoster = rosterSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((st) => {
          const code = st.selectedCollegeCode || st.collegeCode || st.collegeId;
          const matchesCollege =
            !adminCollegeCode ||
            !code ||
            String(code).toUpperCase().startsWith(adminCollegeCode.toUpperCase()) ||
            String(code).toUpperCase() === adminCollegeCode.toUpperCase();
          return matchesCollege && normalizeSecCode(st.section || 'A') === targetSec;
        });

      const mergedByKey = new Map();
      const statusMap = {};

      existingRows.forEach((r) => {
        const sid = r.studentId || r.id || r.rollNo;
        const key = String(r.rollNo || sid || r.name).toUpperCase();
        mergedByKey.set(key, {
          id: r.studentId || r.id || key,
          studentId: r.studentId || r.id || key,
          rollNo: r.rollNo || '',
          name: r.name || 'Student',
        });
        statusMap[r.studentId || r.id || key] = r.status === 'absent' ? 'absent' : 'present';
        if (r.rollNo) statusMap[String(r.rollNo).toUpperCase()] = r.status === 'absent' ? 'absent' : 'present';
      });

      sectionRoster.forEach((st) => {
        const key = String(st.rollNo || st.collegeId || st.id).toUpperCase();
        if (!mergedByKey.has(key)) {
          mergedByKey.set(key, {
            id: st.id,
            studentId: st.id,
            rollNo: st.rollNo || st.collegeId || '',
            name: st.name || 'Student',
          });
        } else {
          const curr = mergedByKey.get(key);
          mergedByKey.set(key, { ...curr, id: st.id, studentId: st.id });
        }
        const matchedStatus =
          statusMap[st.id] ||
          statusMap[key] ||
          statusMap[String(st.rollNo || '').toUpperCase()];
        statusMap[st.id] = matchedStatus || 'present';
      });

      const finalStudents = Array.from(mergedByKey.values()).sort((a, b) =>
        (a.rollNo || a.name).localeCompare(b.rollNo || b.name)
      );
      const normalizedStatus = {};
      finalStudents.forEach((st) => {
        normalizedStatus[st.id] =
          statusMap[st.id] ||
          statusMap[String(st.rollNo || '').toUpperCase()] ||
          'present';
      });

      setEditStudents(finalStudents);
      setEditMap(normalizedStatus);
    } catch (err) {
      console.warn('Error opening edit modal:', err.message);
    } finally {
      setLoadingEditRows(false);
    }
  };

  const handleSaveAdminEdit = async () => {
    if (!editingRecord || !isAdminUser) return;
    setSavingEdit(true);
    try {
      const updatedList = editStudents.map((st) => ({
        studentId: st.studentId || st.id,
        id: st.studentId || st.id,
        rollNo: st.rollNo || '',
        name: st.name || '',
        status: editMap[st.id] === 'absent' ? 'absent' : 'present',
      }));

      await submitAttendance(
        {
          existingSessionId: editingRecord.id,
          id: editingRecord.id,
          subject: editingRecord.subject,
          section: editingRecord.section,
          year: editingRecord.year || '',
          department: editingRecord.department || 'CSE',
          collegeCode: editingRecord.collegeCode || adminCollegeCode,
          session: editingRecord.session || editingRecord.time || 'Session',
          date: editingRecord.date,
          teacherId: editingRecord.teacherId,
          teacherName: editingRecord.teacherName,
          firstSubmittedAt: editingRecord.firstSubmittedAt || editingRecord.submittedAt,
          firstSubmittedAtMs: getSessionSubmittedAtMs(editingRecord),
          submittedAt: editingRecord.submittedAt,
          editedByRole: 'admin',
          editedByName: user?.name || 'College Admin',
          isEdit: true,
        },
        updatedList
      );

      setEditingRecord(null);
      setSaveToast('Attendance updated by Admin');
      setTimeout(() => setSaveToast(''), 3000);
    } catch (err) {
      console.warn('Failed saving admin attendance edit:', err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  // Export to CSV
  const exportToCSV = () => {
    if (isPrincipalDeptView) {
      const rows = [['Date', 'Department', 'Sections', 'Present', 'Absent', 'Total', 'Rate (%)']];
      deptDailyGroups.forEach((g) => {
        rows.push([
          g.date || '—',
          g.department || '—',
          g.sectionsList.join(' | ') || '—',
          g.present,
          g.absent,
          g.total,
          g.rate,
        ]);
      });
      const csvContent = rows.map((r) => r.map((cell) => `"${cell}"`).join(',')).join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `attendance_dept_${adminCollegeCode}_${selectedDate || datePreset}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      return;
    }

    const rows = isHodSectionDaily
      ? [['Date', 'Section', 'Student Name', 'Roll No', 'Status']]
      : [['Date', 'Section', 'Subject', 'Teacher', 'Student Name', 'Roll No', 'Status']];

    displayRecords.forEach((record) => {
      (record.students || record.attendance || []).forEach((student) => {
        if (isHodSectionDaily) {
          rows.push([
            record.date || '—',
            record.section || '—',
            student.name || '—',
            student.rollNo || student.collegeId || '—',
            student.status || 'absent',
          ]);
        } else {
          rows.push([
            record.date || '—',
            record.section || '—',
            record.subject || '—',
            record.teacherName || '—',
            student.name || '—',
            student.rollNo || student.collegeId || '—',
            student.status || 'absent',
          ]);
        }
      });
    });

    const csvContent = rows.map((r) => r.map((cell) => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `attendance_${adminCollegeCode}_${selectedDate || 'all'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const uniqueSections = ['ALL', ...new Set(sections.map((s) => s.displayName))];

  const getStatusColor = (rate) => {
    if (rate >= 75) return '#10b981';
    if (rate >= 60) return '#f59e0b';
    return '#ef4444';
  };

  const filteredEditStudents = editStudents.filter((s) => {
    const q = editSearch.toLowerCase().trim();
    if (!q) return true;
    return (
      (s.name || '').toLowerCase().includes(q) ||
      (s.rollNo || '').toLowerCase().includes(q)
    );
  });

  const editPresentCount = Object.values(editMap).filter((v) => v === 'present').length;
  const editAbsentCount = Math.max(0, editStudents.length - editPresentCount);

  return (
    <div className="attendance-overview">
      {saveToast && (
        <div className="ao-toast">
          <CheckCircle2 size={15} />
          <span>{saveToast}</span>
        </div>
      )}

      {/* Header */}
      <div className="ao-header">
        <div>
          <h2 className="ao-title">
            <BarChart3 size={20} />
            <span>Attendance Overview</span>
          </h2>
          <p className="ao-sub">
            {isPrincipalDeptView
              ? 'Department-wise daily attendance aggregated from each section’s first class'
              : isAdminUser
              ? `Audit & edit individual sessions (Admin override after ${FACULTY_CUTOFF_LABEL} faculty lock)`
              : isHodSectionDaily
              ? `Section-wise daily attendance (${scopedDept}) based on each section's first class of the day`
              : 'Monitor attendance across all sections — filter by section, date, and subject'}
          </p>
        </div>
        <div className="ao-header-actions">
          {isAdminUser && (
            <div className="ao-mode-switch" role="group" aria-label="Principal attendance view mode">
              <button
                type="button"
                className={`ao-mode-btn ${adminViewMode === 'dept' ? 'active' : ''}`}
                onClick={() => setAdminViewMode('dept')}
              >
                <Building2 size={14} />
                <span>Department Wise</span>
              </button>
              <button
                type="button"
                className={`ao-mode-btn ${adminViewMode === 'sessions' ? 'active' : ''}`}
                onClick={() => setAdminViewMode('sessions')}
              >
                <Pencil size={14} />
                <span>Session Override</span>
              </button>
            </div>
          )}
          <button
            className="btn-export-csv"
            onClick={exportToCSV}
            disabled={isPrincipalDeptView ? deptDailyGroups.length === 0 : displayRecords.length === 0}
          >
            <Download size={15} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="ao-stats-grid">
        <div className="ao-stat-card" style={{ '--accent': 'var(--accent-blue)' }}>
          <div className="ao-stat-icon"><ClipboardList size={18} /></div>
          <div className="ao-stat-value">
            {isPrincipalDeptView ? deptDailyGroups.length : displayRecords.length}
          </div>
          <div className="ao-stat-label">
            {isPrincipalDeptView
              ? 'Department Reports'
              : isHodSectionDaily
              ? 'Sections Reported'
              : 'Classes Recorded'}
          </div>
        </div>
        <div className="ao-stat-card" style={{ '--accent': 'var(--present-color)' }}>
          <div className="ao-stat-icon"><CheckCircle2 size={18} /></div>
          <div className="ao-stat-value">{stats.present}</div>
          <div className="ao-stat-label">Present</div>
        </div>
        <div className="ao-stat-card" style={{ '--accent': 'var(--absent-color)' }}>
          <div className="ao-stat-icon"><XCircle size={18} /></div>
          <div className="ao-stat-value">{stats.absent}</div>
          <div className="ao-stat-label">Absent</div>
        </div>
        <div className="ao-stat-card" style={{ '--accent': getStatusColor(stats.rate) }}>
          <div className="ao-stat-icon"><TrendingUp size={18} /></div>
          <div className="ao-stat-value" style={{ color: getStatusColor(stats.rate) }}>{stats.rate}%</div>
          <div className="ao-stat-label">Attendance Rate</div>
        </div>
      </div>

      {/* Filters */}
      <div className="ao-filters">
        {!scopedDept && deptOptions.length > 2 && (
          <div className="ao-filter-group">
            <label>Department</label>
            <select
              className="ao-select"
              value={selectedDept}
              onChange={(e) => {
                setSelectedDept(e.target.value);
                setSelectedSection('ALL');
              }}
            >
              {deptOptions.map((d) => (
                <option key={d} value={d}>
                  {d === 'ALL' ? 'All Departments' : d}
                </option>
              ))}
            </select>
          </div>
        )}
        {!isPrincipalDeptView && (
          <div className="ao-filter-group">
            <label>Section</label>
            <select
              className="ao-select"
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
            >
              {uniqueSections.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        )}
        {!isHodSectionDaily && !isPrincipalDeptView && (
          <div className="ao-filter-group">
            <label>Subject</label>
            <select
              className="ao-select"
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
            >
              <option value="ALL">All Subjects</option>
              {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        )}
        <div className="ao-filter-group">
          <label>Period</label>
          <select
            className="ao-select"
            value={datePreset}
            onChange={(e) => {
              const next = e.target.value;
              setDatePreset(next);
              if (next !== 'custom') setSelectedDate('');
            }}
          >
            {DATE_PRESET_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        {datePreset === 'custom' && (
          <div className="ao-filter-group">
            <label>Select Date</label>
            <input
              type="date"
              className="ao-select"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>
        )}
        {datePreset !== 'all' && (
          <button
            type="button"
            className="btn-clear-date"
            onClick={() => {
              setDatePreset('all');
              setSelectedDate('');
            }}
          >
            <X size={13} /> Reset Filter
          </button>
        )}
      </div>

      {/* Records List */}
      {loading ? (
        <div className="ao-loading">Loading attendance records...</div>
      ) : (isPrincipalDeptView ? deptDailyGroups.length === 0 : displayRecords.length === 0) ? (
        <div className="ao-empty">
          <div className="ao-empty-icon"><BarChart3 size={34} /></div>
          <h3>No Attendance Records Found</h3>
          <p>Attendance records will appear here once faculty mark attendance.</p>
        </div>
      ) : isPrincipalDeptView ? (
        <div className="ao-hod-grid">
          {deptDailyGroups.map((group) => {
            const toneColor = getStatusColor(group.rate);
            return (
              <motion.div
                key={group.id}
                className="ao-hod-card"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="ao-hod-top">
                  <div className="ao-hod-ident">
                    <div className="ao-hod-badges">
                      <span className="ao-section-badge">{group.department}</span>
                      <span className="ao-hod-year">
                        {group.sectionsList.length}{' '}
                        {group.sectionsList.length === 1 ? 'Section' : 'Sections'}
                      </span>
                    </div>
                    <div className="ao-hod-date">
                      <Calendar size={12} />
                      <span>{formatDisplayDate(group.date)}</span>
                    </div>
                  </div>
                  <div
                    className="ao-hod-pct-pill"
                    style={{
                      color: toneColor,
                      borderColor: toneColor,
                      backgroundColor: `color-mix(in srgb, ${toneColor} 12%, transparent)`,
                    }}
                  >
                    {group.rate}%
                  </div>
                </div>

                <div className="ao-hod-track">
                  <div
                    className="ao-hod-fill"
                    style={{ width: `${group.rate}%`, backgroundColor: toneColor }}
                  />
                </div>

                <div className="ao-hod-metrics">
                  <div className="ao-hod-metric">
                    <span className="ao-hod-m-val present">{group.present}</span>
                    <span className="ao-hod-m-lbl">Present</span>
                  </div>
                  <div className="ao-hod-m-div" />
                  <div className="ao-hod-metric">
                    <span className="ao-hod-m-val absent">{group.absent}</span>
                    <span className="ao-hod-m-lbl">Absent</span>
                  </div>
                  <div className="ao-hod-m-div" />
                  <div className="ao-hod-metric">
                    <span className="ao-hod-m-val">{group.total}</span>
                    <span className="ao-hod-m-lbl">Total</span>
                  </div>
                </div>

                <div className="ao-dept-foot">
                  <span className="ao-dept-secs">
                    {group.sectionsList.join(' • ') || group.department}
                  </span>
                  <button
                    type="button"
                    className="ao-dept-override-btn"
                    onClick={() => {
                      setSelectedDept(group.department);
                      setDatePreset('custom');
                      setSelectedDate(group.date);
                      setAdminViewMode('sessions');
                    }}
                  >
                    <Pencil size={12} />
                    <span>Sessions &amp; Edit</span>
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      ) : isHodSectionDaily ? (
        <div className="ao-hod-grid">
          {displayRecords.map((record) => {
            const students = record.students || record.attendance || [];
            const present =
              students.length > 0
                ? students.filter((s) => s.status === 'present').length
                : record.presentCount || 0;
            const total =
              students.length > 0 ? students.length : record.totalCount || 0;
            const absent = Math.max(0, total - present);
            const rate = total > 0 ? Math.round((present / total) * 100) : 0;
            const toneColor = getStatusColor(rate);

            return (
              <motion.div
                key={record.id}
                className="ao-hod-card"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="ao-hod-top">
                  <div className="ao-hod-ident">
                    <div className="ao-hod-badges">
                      <span className="ao-section-badge">{record.section}</span>
                      {record.year ? <span className="ao-hod-year">{record.year}</span> : null}
                    </div>
                    <div className="ao-hod-date">
                      <Calendar size={12} />
                      <span>{formatDisplayDate(record.date)}</span>
                    </div>
                  </div>
                  <div
                    className="ao-hod-pct-pill"
                    style={{
                      color: toneColor,
                      borderColor: toneColor,
                      backgroundColor: `color-mix(in srgb, ${toneColor} 12%, transparent)`,
                    }}
                  >
                    {rate}%
                  </div>
                </div>

                <div className="ao-hod-track">
                  <div
                    className="ao-hod-fill"
                    style={{ width: `${rate}%`, backgroundColor: toneColor }}
                  />
                </div>

                <div className="ao-hod-metrics">
                  <div className="ao-hod-metric">
                    <span className="ao-hod-m-val present">{present}</span>
                    <span className="ao-hod-m-lbl">Present</span>
                  </div>
                  <div className="ao-hod-m-div" />
                  <div className="ao-hod-metric">
                    <span className="ao-hod-m-val absent">{absent}</span>
                    <span className="ao-hod-m-lbl">Absent</span>
                  </div>
                  <div className="ao-hod-m-div" />
                  <div className="ao-hod-metric">
                    <span className="ao-hod-m-val">{total}</span>
                    <span className="ao-hod-m-lbl">Total</span>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      ) : (
        <div className="ao-records-list">
          {displayRecords.map((record) => {
            const students = record.students || record.attendance || [];
            const present =
              students.length > 0
                ? students.filter((s) => s.status === 'present').length
                : record.presentCount || 0;
            const total =
              students.length > 0 ? students.length : record.totalCount || 0;
            const absent = Math.max(0, total - present);
            const rate = total > 0 ? Math.round((present / total) * 100) : 0;
            const teacherWindow = canEditAttendanceSession({
              session: record,
              role: 'teacher',
              nowMs,
            });
            const isExpanded = Boolean(expandedCards[record.id]);
            const visibleChips = isExpanded ? students : students.slice(0, 12);

            return (
              <motion.div
                key={record.id}
                className="ao-record-card"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="ao-record-top">
                  <div className="ao-record-info">
                    <div className="ao-record-main">
                      <span className="ao-section-badge">{record.section}</span>
                      <span className="ao-subject-name">{record.subject || 'No Subject'}</span>
                      <span
                        className={`ao-lock-badge ${teacherWindow.allowed ? 'open' : 'locked'}`}
                      >
                        {teacherWindow.allowed ? (
                          <>
                            <Clock size={11} />
                            <span>Faculty Edit: {formatRemainingEditTime(teacherWindow.remainingMs)}</span>
                          </>
                        ) : (
                          <>
                            <Lock size={11} />
                            <span>Faculty Locked ({FACULTY_CUTOFF_LABEL})</span>
                          </>
                        )}
                      </span>
                      {record.lastEditedByRole === 'admin' && (
                        <span className="ao-admin-edited-badge">Edited by Admin</span>
                      )}
                    </div>
                    <div className="ao-record-meta">
                      <span><Calendar size={12} /> {record.date || '—'}</span>
                      <span><User size={12} /> {record.teacherName || '—'}</span>
                      <span><Clock size={12} /> {record.time || record.session || '—'}</span>
                    </div>
                  </div>
                  <div className="ao-record-right">
                    <div className="ao-record-rate">
                      <div
                        className="ao-rate-circle"
                        style={{ '--rate-color': getStatusColor(rate) }}
                      >
                        <span className="ao-rate-value">{rate}%</span>
                      </div>
                      <div className="ao-rate-counts">
                        <span className="ao-present-count"><CheckCircle2 size={12} /> {present}</span>
                        <span className="ao-absent-count"><XCircle size={12} /> {absent}</span>
                      </div>
                    </div>
                    {isAdminUser && (
                      <button
                        type="button"
                        className="btn-ao-edit"
                        onClick={() => handleOpenEditModal(record)}
                      >
                        <Pencil size={13} />
                        <span>Edit Attendance</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Student list */}
                {students.length > 0 && (
                  <div className="ao-student-chips">
                    {visibleChips.map((s, i) => (
                      <span
                        key={i}
                        className={`ao-student-chip ${s.status === 'present' ? 'present' : 'absent'}`}
                        title={s.name}
                      >
                        {s.rollNo || s.name?.split(' ')[0] || `S${i + 1}`}
                      </span>
                    ))}
                    {students.length > 12 && (
                      <button
                        type="button"
                        className="ao-student-chip more"
                        style={{ cursor: 'pointer', border: 'none', fontFamily: 'inherit' }}
                        onClick={() =>
                          setExpandedCards((prev) => ({ ...prev, [record.id]: !isExpanded }))
                        }
                      >
                        {isExpanded ? 'Show less' : `+${students.length - 12}`}
                      </button>
                    )}
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      )}

      {/* ADMIN EDIT ATTENDANCE MODAL */}
      {editingRecord && isAdminUser && (
        <div className="ao-modal-overlay" onClick={() => !savingEdit && setEditingRecord(null)}>
          <div className="ao-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="ao-modal-header">
              <div>
                <h3 className="ao-modal-title">
                  Admin Attendance Override — {editingRecord.subject}
                </h3>
                <p className="ao-modal-sub">
                  Sec {editingRecord.section} • {editingRecord.date} •{' '}
                  {editingRecord.time || editingRecord.session || 'Session'} • Faculty:{' '}
                  {editingRecord.teacherName || '—'}
                </p>
              </div>
              <button
                type="button"
                className="ao-modal-close"
                onClick={() => !savingEdit && setEditingRecord(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="ao-modal-controls">
              <div className="ao-modal-search">
                <Search size={14} />
                <input
                  type="text"
                  placeholder="Search student or roll no..."
                  value={editSearch}
                  onChange={(e) => setEditSearch(e.target.value)}
                />
              </div>
              <div className="ao-modal-bulk">
                <button
                  type="button"
                  className="ao-bulk-btn present"
                  onClick={() => {
                    const next = {};
                    editStudents.forEach((s) => {
                      next[s.id] = 'present';
                    });
                    setEditMap(next);
                  }}
                >
                  <CheckCheck size={14} /> All Present
                </button>
                <button
                  type="button"
                  className="ao-bulk-btn absent"
                  onClick={() => {
                    const next = {};
                    editStudents.forEach((s) => {
                      next[s.id] = 'absent';
                    });
                    setEditMap(next);
                  }}
                >
                  <XCircle size={14} /> All Absent
                </button>
              </div>
            </div>

            <div className="ao-modal-summary">
              <span className="ao-present-count">
                <CheckCircle2 size={13} /> {editPresentCount} Present
              </span>
              <span className="ao-absent-count">
                <XCircle size={13} /> {editAbsentCount} Absent
              </span>
              <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                Total: {editStudents.length}
              </span>
            </div>

            <div className="ao-modal-list">
              {loadingEditRows ? (
                <div className="ao-loading">Loading student roster...</div>
              ) : filteredEditStudents.length === 0 ? (
                <div className="ao-loading">No matching students found.</div>
              ) : (
                filteredEditStudents.map((st, idx) => {
                  const isPresent = editMap[st.id] !== 'absent';
                  return (
                    <button
                      type="button"
                      key={st.id}
                      className={`ao-edit-row ${isPresent ? 'present' : 'absent'}`}
                      onClick={() =>
                        setEditMap((prev) => ({
                          ...prev,
                          [st.id]: prev[st.id] === 'absent' ? 'present' : 'absent',
                        }))
                      }
                    >
                      <span className="ao-edit-sl">{idx + 1}</span>
                      <span className="ao-edit-roll">{st.rollNo || '—'}</span>
                      <span className="ao-edit-name">{st.name}</span>
                      <span className={`ao-edit-pill ${isPresent ? 'present' : 'absent'}`}>
                        {isPresent ? 'Present' : 'Absent'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="ao-modal-footer">
              <button
                type="button"
                className="ao-btn-cancel"
                onClick={() => setEditingRecord(null)}
                disabled={savingEdit}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ao-btn-save"
                onClick={handleSaveAdminEdit}
                disabled={savingEdit || loadingEditRows || editStudents.length === 0}
              >
                <Save size={14} />
                <span>{savingEdit ? 'Saving...' : 'Save Attendance Changes'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AttendanceOverview;
