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
} from 'lucide-react';
import { db, collection, query, where, getDocs, onSnapshot } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useAttendance } from '../../context/AttendanceContext';
import {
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

  const isAdminUser = canEdit && String(user?.role || '').toLowerCase() === 'admin';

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
        selectedSection === 'ALL' || r.section === selectedSection || rSecNorm === selNorm;
      const matchDate = !selectedDate || r.date === selectedDate;
      const matchSubject = selectedSubject === 'ALL' || r.subject === selectedSubject;
      return matchSection && matchDate && matchSubject;
    });
  }, [attendanceRecords, selectedSection, selectedDate, selectedSubject, scopedDept, selectedDept, sections]);

  const stats = useMemo(() => {
    let totalStudents = 0;
    let presentCount = 0;
    filteredRecords.forEach((r) => {
      const list = r.students || r.attendance || [];
      if (list.length > 0) {
        totalStudents += list.length;
        presentCount += list.filter((s) => s.status === 'present').length;
      } else if (typeof r.totalCount === 'number') {
        totalStudents += r.totalCount;
        presentCount += r.presentCount || 0;
      }
    });
    const absent = Math.max(0, totalStudents - presentCount);
    const rate = totalStudents > 0 ? Math.round((presentCount / totalStudents) * 100) : 0;
    return { total: totalStudents, present: presentCount, absent, rate };
  }, [filteredRecords]);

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
    const rows = [['Date', 'Section', 'Subject', 'Teacher', 'Student Name', 'Roll No', 'Status']];

    filteredRecords.forEach((record) => {
      (record.students || record.attendance || []).forEach((student) => {
        rows.push([
          record.date || '—',
          record.section || '—',
          record.subject || '—',
          record.teacherName || '—',
          student.name || '—',
          student.rollNo || student.collegeId || '—',
          student.status || 'absent',
        ]);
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
            {isAdminUser
              ? 'Monitor all sections and edit attendance anytime (Admin privilege after 10h faculty lock)'
              : 'Monitor attendance across all sections — filter by section, date, and subject'}
          </p>
        </div>
        <button className="btn-export-csv" onClick={exportToCSV} disabled={filteredRecords.length === 0}>
          <Download size={15} />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Stats Cards */}
      <div className="ao-stats-grid">
        <div className="ao-stat-card" style={{ '--accent': 'var(--accent-blue)' }}>
          <div className="ao-stat-icon"><ClipboardList size={18} /></div>
          <div className="ao-stat-value">{filteredRecords.length}</div>
          <div className="ao-stat-label">Classes Recorded</div>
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
        <div className="ao-filter-group">
          <label>Date</label>
          <input
            type="date"
            className="ao-select"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </div>
        {selectedDate && (
          <button className="btn-clear-date" onClick={() => setSelectedDate('')}>
            <X size={13} /> Clear Date
          </button>
        )}
      </div>

      {/* Records List */}
      {loading ? (
        <div className="ao-loading">Loading attendance records...</div>
      ) : filteredRecords.length === 0 ? (
        <div className="ao-empty">
          <div className="ao-empty-icon"><BarChart3 size={34} /></div>
          <h3>No Attendance Records Found</h3>
          <p>Attendance records will appear here once faculty mark attendance.</p>
        </div>
      ) : (
        <div className="ao-records-list">
          {filteredRecords.map((record) => {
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
                        className={`ao-lock-badge ${teacherWindow.allowed ? 'open' : 'locked'
                          }`}
                      >
                        {teacherWindow.allowed ? (
                          <>
                            <Clock size={11} />
                            <span>Faculty Edit: {formatRemainingEditTime(teacherWindow.remainingMs)}</span>
                          </>
                        ) : (
                          <>
                            <Lock size={11} />
                            <span>Faculty Locked (10h+)</span>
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
                    {students.slice(0, 12).map((s, i) => (
                      <span
                        key={i}
                        className={`ao-student-chip ${s.status === 'present' ? 'present' : 'absent'}`}
                        title={s.name}
                      >
                        {s.rollNo || s.name?.split(' ')[0] || `S${i + 1}`}
                      </span>
                    ))}
                    {students.length > 12 && (
                      <span className="ao-student-chip more">+{students.length - 12}</span>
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
