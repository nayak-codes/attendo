import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BookOpen,
  GraduationCap,
  BarChart3,
  Building2,
  Search,
  Plus,
  Trash2,
  Pencil,
  Sliders,
  X,
  Eye,
  Calendar,
  Check,
  LayoutGrid,
  List,
  LayoutDashboard,
  Upload,
  Megaphone,
  Briefcase,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  db,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
} from '../firebase';
import DepartmentOverview from './admin/DepartmentOverview';
import SectionManager from './admin/SectionManager';
import TimetableBuilder from './admin/TimetableBuilder';
import AttendanceOverview from './admin/AttendanceOverview';
import FacultySectionAllocator from '../components/FacultySectionAllocator';
import FacultyProfileModal from '../components/FacultyProfileModal';
import StudentBulkImportModal from '../components/StudentBulkImportModal';
import WebCampusTools from '../components/WebCampusTools';
import {
  subscribeCirculars,
  subscribeOpportunities,
  subscribeOpportunityApplications,
} from '../utils/campusService';
import { buildTeacherAllocationPayload } from '../utils/sectionAllocations';
import './CollegeAdminDashboard.css';
import './CoordinatorDashboard.css';

const DEFAULT_SUBJECTS = [
  'Operating Systems', 'DBMS', 'Machine Learning', 'Computer Networks',
  'Data Structures', 'Web Development', 'Python Programming', 'Software Engineering',
];

function isUserBelongingToCollege(userDoc, targetCollegeCode) {
  if (!userDoc || !targetCollegeCode) return false;
  const target = targetCollegeCode.toUpperCase().trim();
  if (userDoc.collegeCode) return userDoc.collegeCode.toUpperCase().trim() === target;
  if (userDoc.selectedCollegeCode) return userDoc.selectedCollegeCode.toUpperCase().trim() === target;
  const idStr = String(userDoc.collegeId || userDoc.rollNo || userDoc.id || '').toUpperCase();
  if (idStr.startsWith(target) || idStr.includes(`${target}-`)) return true;
  return false;
}

const TABS = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'sections', label: 'Sections', Icon: Building2 },
  { id: 'timetable', label: 'Timetable', Icon: Calendar },
  { id: 'teachers', label: 'Faculty', Icon: BookOpen },
  { id: 'students', label: 'Students', Icon: GraduationCap },
  { id: 'attendance', label: 'Attendance', Icon: BarChart3 },
  { id: 'circulars', label: 'Circulars', Icon: Megaphone },
  { id: 'careers', label: 'Internships & Drives', Icon: Briefcase },
];

const EMPTY_LIST = [];

const CoordinatorDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);
  const [sections, setSections] = useState([]);
  const [circulars, setCirculars] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [applications, setApplications] = useState([]);
  const [selectedSectionForTT, setSelectedSectionForTT] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [studentViewMode, setStudentViewMode] = useState('table');
  const [toastMsg, setToastMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Department & College Code
  const dept = (user?.department || 'CSE').toUpperCase();
  const adminCollegeCode = user?.selectedCollegeCode || user?.collegeCode || '';

  // Modals
  const [showAddTeacherModal, setShowAddTeacherModal] = useState(false);
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [showBulkImportModal, setShowBulkImportModal] = useState(false);
  const [assignModalTeacher, setAssignModalTeacher] = useState(null);
  const [profileTeacher, setProfileTeacher] = useState(null);
  const [editStudentModal, setEditStudentModal] = useState(null);

  // Form: Add Teacher
  const [newTeacher, setNewTeacher] = useState({
    name: '', collegeId: '', password: 'teacher123',
  });
  const [tAllocations, setTAllocations] = useState([]);

  // Form: Add Student
  const [newStudent, setNewStudent] = useState({
    name: '', rollNo: '', section: 'A', year: '3rd Year', password: 'student123',
  });

  // Allocation Modal
  const [modalAllocations, setModalAllocations] = useState([]);

  // Real-time Firestore listeners (strictly scoped to college & HOD's department)
  useEffect(() => {
    const qTeachers = query(collection(db, 'users'), where('role', '==', 'teacher'));
    const unsubTeachers = onSnapshot(qTeachers, (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      const deptTeachers = list.filter(t =>
        isUserBelongingToCollege(t, adminCollegeCode) &&
        (t.department?.toUpperCase() === dept || !t.department)
      );
      setTeachers(deptTeachers);
    }, err => console.warn('Teachers listener:', err.message));

    const qStudents = query(collection(db, 'users'), where('role', '==', 'student'));
    const unsubStudents = onSnapshot(qStudents, (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      const deptStudents = list.filter(s =>
        isUserBelongingToCollege(s, adminCollegeCode) &&
        (s.department?.toUpperCase() === dept || !s.department)
      );
      setStudents(deptStudents);
    }, err => console.warn('Students listener:', err.message));

    const qSections = query(collection(db, 'sections'), where('collegeCode', '==', adminCollegeCode));
    const unsubSections = onSnapshot(qSections, (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      const deptSections = list.filter(sec => !sec.department || sec.department.toUpperCase() === dept);
      deptSections.sort((a, b) => {
        if ((a.year || '') !== (b.year || '')) return (a.year || '').localeCompare(b.year || '');
        return (a.sectionLetter || '').localeCompare(b.sectionLetter || '');
      });
      setSections(deptSections);
    }, err => console.warn('Sections listener:', err.message));

    const unsubCirc = subscribeCirculars(adminCollegeCode, setCirculars);
    const unsubOpp = subscribeOpportunities(adminCollegeCode, setOpportunities);
    const unsubApp = subscribeOpportunityApplications(adminCollegeCode, setApplications);

    return () => {
      unsubTeachers();
      unsubStudents();
      unsubSections();
      unsubCirc?.();
      unsubOpp?.();
      unsubApp?.();
    };
  }, [adminCollegeCode, dept]);

  const liveCirculars = adminCollegeCode ? circulars : EMPTY_LIST;
  const liveOpportunities = adminCollegeCode ? opportunities : EMPTY_LIST;
  const liveApplications = adminCollegeCode ? applications : EMPTY_LIST;

  const triggerToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  const sectionOptions = sections.length > 0
    ? [...new Set(sections.map(s => s.displayName))]
    : ['A', 'B', 'C'];

  const allSectionOptions = [
    ...new Set([
      ...sections.map(s => s.displayName),
      ...students.map(s => s.section).filter(Boolean),
    ]),
  ];

  // Add Teacher Submit
  const handleAddTeacherSubmit = async (e) => {
    e.preventDefault();
    if (!newTeacher.name.trim() || !newTeacher.collegeId.trim()) {
      alert('Please fill out Teacher Name and College ID');
      return;
    }
    const invalidAlloc = tAllocations.find(a => !a.subjects || a.subjects.length === 0);
    if (invalidAlloc) {
      alert(`Please select at least 1 subject for ${invalidAlloc.section} (${invalidAlloc.year})`);
      return;
    }
    setIsSubmitting(true);
    const teacherId = `T_${Date.now().toString().slice(-6)}`;
    const allocPayload = buildTeacherAllocationPayload(tAllocations, []);
    const payload = {
      collegeId: newTeacher.collegeId.trim(),
      password: newTeacher.password.trim() || 'teacher123',
      name: newTeacher.name.trim(),
      role: 'teacher',
      department: dept,
      collegeCode: adminCollegeCode,
      ...allocPayload,
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'users', teacherId), payload);
      triggerToast(`Faculty "${payload.name}" registered in ${dept} Department`);
      setShowAddTeacherModal(false);
      setNewTeacher({ name: '', collegeId: '', password: 'teacher123' });
      setTAllocations([]);
    } catch (err) {
      alert('Failed to add teacher: ' + err.message);
    }
    setIsSubmitting(false);
  };

  // Add Student Submit
  const handleAddStudentSubmit = async (e) => {
    e.preventDefault();
    if (!newStudent.name.trim() || !newStudent.rollNo.trim()) {
      alert('Please fill out Student Name and Roll Number');
      return;
    }
    setIsSubmitting(true);
    const studentId = `S_${Date.now().toString().slice(-6)}`;
    const payload = {
      collegeId: newStudent.rollNo.trim(),
      rollNo: newStudent.rollNo.trim(),
      password: newStudent.password.trim() || 'student123',
      name: newStudent.name.trim(),
      role: 'student',
      department: dept,
      section: newStudent.section || sectionOptions[0] || 'A',
      year: newStudent.year || '3rd Year',
      collegeCode: adminCollegeCode,
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'users', studentId), payload);
      await setDoc(doc(db, 'students', studentId), {
        name: payload.name,
        rollNo: payload.rollNo,
        department: payload.department,
        section: payload.section,
        year: payload.year,
        collegeCode: adminCollegeCode,
      });
      triggerToast(`Student "${payload.name}" enrolled in ${dept} Department`);
      setShowAddStudentModal(false);
      setNewStudent({ name: '', rollNo: '', section: sectionOptions[0] || 'A', year: '3rd Year', password: 'student123' });
    } catch (err) {
      alert('Failed to add student: ' + err.message);
    }
    setIsSubmitting(false);
  };

  // Edit Student Submit
  const handleEditStudentSubmit = async () => {
    if (!editStudentModal) return;
    setIsSubmitting(true);
    try {
      await updateDoc(doc(db, 'users', editStudentModal.id), {
        section: editStudentModal.section,
        year: editStudentModal.year,
        department: dept,
      });
      try {
        await updateDoc(doc(db, 'students', editStudentModal.id), {
          section: editStudentModal.section,
          year: editStudentModal.year,
          department: dept,
        });
      } catch (_) {}
      triggerToast(`${editStudentModal.name}'s details updated`);
      setEditStudentModal(null);
    } catch (err) {
      alert('Failed to update student: ' + err.message);
    }
    setIsSubmitting(false);
  };

  // Delete User
  const handleDeleteUser = async (id, name, userRole) => {
    if (window.confirm(`Are you sure you want to remove "${name}" from ${dept} department?`)) {
      try {
        await deleteDoc(doc(db, 'users', id));
        if (userRole === 'student') {
          try { await deleteDoc(doc(db, 'students', id)); } catch (e) {}
        }
        triggerToast(`Removed ${name}`);
      } catch (err) {
        alert('Failed to delete: ' + err.message);
      }
    }
  };

  // Assign Modal
  const handleOpenAssignModal = (teacher) => {
    setAssignModalTeacher(teacher);
    if (Array.isArray(teacher.sectionAllocations)) {
      setModalAllocations(
        teacher.sectionAllocations.map(a => ({ ...a, subjects: [...(a.subjects || [])] }))
      );
      return;
    }
    const matched = [];
    if (Array.isArray(teacher.assignedSectionIds) && teacher.assignedSectionIds.length > 0) {
      teacher.assignedSectionIds.forEach(secId => {
        const secObj = sections.find(s => s.id === secId);
        if (secObj) {
          matched.push({
            sectionId: secObj.id,
            section: secObj.displayName,
            year: secObj.year,
            department: secObj.department,
            subjects: teacher.assignedSubjects?.length ? [...teacher.assignedSubjects] : [teacher.subject || 'Operating Systems'],
          });
        }
      });
    }
    setModalAllocations(matched);
  };

  const handleSaveAllocations = async () => {
    if (!assignModalTeacher) return;
    const invalidAlloc = modalAllocations.find(a => !a.subjects || a.subjects.length === 0);
    if (invalidAlloc) {
      alert(`Please select at least 1 subject for ${invalidAlloc.section} (${invalidAlloc.year})`);
      return;
    }
    setIsSubmitting(true);
    try {
      const allocPayload = buildTeacherAllocationPayload(
        modalAllocations,
        assignModalTeacher.assignedSubjects || []
      );
      await updateDoc(doc(db, 'users', assignModalTeacher.id), allocPayload);
      triggerToast(`Updated allocations for ${assignModalTeacher.name}`);
      setAssignModalTeacher(null);
    } catch (err) {
      alert('Failed to update allocations: ' + err.message);
    }
    setIsSubmitting(false);
  };

  // Filtered lists
  const filteredTeachers = teachers.filter(t =>
    (t.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (t.collegeId || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredStudents = students.filter(s => {
    const matchesSearch =
      (s.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.rollNo || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.collegeId || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesSec = sectionFilter === 'ALL' || s.section === sectionFilter;
    return matchesSearch && matchesSec;
  });

  const tabCounts = {
    sections: sections.length,
    timetable: sections.length,
    teachers: teachers.length,
    students: students.length,
    circulars: liveCirculars.length,
    careers: liveOpportunities.length,
  };

  const activeTabMeta = {
    overview: {
      title: `${dept} Department Overview`,
      subtitle: `Live status across every ${dept} section, today's schedule completion & faculty activity.`,
    },
    sections: {
      title: `${dept} Academic Sections`,
      subtitle: `Create ${dept} sections, manage year groups, and inspect attendance & faculty.`,
    },
    timetable: {
      title: `${dept} Timetable Builder`,
      subtitle: `Assign weekly faculty & subjects for ${dept} sections.`,
    },
    teachers: {
      title: `${dept} Faculty Directory`,
      subtitle: `Register ${dept} teachers, open portal profiles, and assign subjects per section.`,
    },
    students: {
      title: `${dept} Student Directory`,
      subtitle: `Enroll students into ${dept} sections and manage roll numbers & academic years.`,
    },
    attendance: {
      title: `${dept} Attendance Overview`,
      subtitle: `Track live ${dept} attendance sessions and export CSV reports.`,
    },
    circulars: {
      title: `${dept} & Campus Circulars`,
      subtitle: `Publish department or college notices synced live to Student Home & Mobile app.`,
    },
    careers: {
      title: 'Internships & Placement Drives',
      subtitle: `Share internships & job drives for ${dept} & campus students and track applicants.`,
    },
  }[activeTab] || { title: `${dept} HOD Console`, subtitle: '' };

  return (
    <div className="admin-web-page">
      <div className="admin-workspace">
        {/* Left Navigation Rail (Matches College Admin Workspace) */}
        <aside className="admin-sidebar" aria-label={`${dept} HOD navigation`}>
          <div className="admin-rail-header">
            <div className="admin-rail-code">{adminCollegeCode} • {dept}</div>
            <div className="admin-rail-title">HOD Console</div>
          </div>

          <nav className="admin-rail-nav">
            {TABS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                className={`rail-nav-btn ${activeTab === id ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab(id);
                  setSearchTerm('');
                  setSectionFilter('ALL');
                }}
              >
                <span className="rail-nav-left">
                  <Icon size={16} />
                  <span>{label}</span>
                </span>
                {tabCounts[id] !== undefined && (
                  <span className="rail-nav-count">{tabCounts[id]}</span>
                )}
              </button>
            ))}
          </nav>
        </aside>

        {/* Main Workspace */}
        <main className="admin-main">
          {/* Compact Top Utility Header */}
          <header className="admin-workspace-header">
            <div>
              <h1 className="admin-web-title">{activeTabMeta.title}</h1>
              <p className="admin-web-subtitle">{activeTabMeta.subtitle}</p>
            </div>
            <div className="admin-header-actions">
              {activeTab === 'teachers' && (
                <button
                  type="button"
                  className="btn-primary-add teacher-btn"
                  onClick={() => setShowAddTeacherModal(true)}
                >
                  <Plus size={15} /> Register {dept} Faculty
                </button>
              )}
              {activeTab === 'students' && (
                <>
                  <button
                    type="button"
                    className="btn-secondary-add"
                    onClick={() => setShowBulkImportModal(true)}
                  >
                    <Upload size={15} /> Import CSV / Excel
                  </button>
                  <button
                    type="button"
                    className="btn-primary-add student-btn"
                    onClick={() => {
                      setNewStudent(prev => ({
                        ...prev,
                        section: sectionOptions[0] || prev.section || 'A',
                      }));
                      setShowAddStudentModal(true);
                    }}
                  >
                    <Plus size={15} /> Enroll {dept} Student
                  </button>
                </>
              )}
            </div>
          </header>

          {/* Compact 4-Card KPI Summary Strip (shown on operational tabs) */}
          {!['overview', 'circulars', 'careers'].includes(activeTab) && (
            <div className="admin-metrics-grid">
            <button type="button" className="admin-metric-card" onClick={() => setActiveTab('sections')}>
              <div className="admin-metric-top">
                <span className="admin-metric-label">{dept} Sections</span>
                <span className="admin-metric-badge green"><Building2 size={14} /></span>
              </div>
              <div className="admin-metric-value">{sections.length}</div>
            </button>
            <button type="button" className="admin-metric-card" onClick={() => setActiveTab('teachers')}>
              <div className="admin-metric-top">
                <span className="admin-metric-label">{dept} Faculty</span>
                <span className="admin-metric-badge blue"><BookOpen size={14} /></span>
              </div>
              <div className="admin-metric-value">{teachers.length}</div>
            </button>
            <button type="button" className="admin-metric-card" onClick={() => setActiveTab('students')}>
              <div className="admin-metric-top">
                <span className="admin-metric-label">Enrolled Students</span>
                <span className="admin-metric-badge purple"><GraduationCap size={14} /></span>
              </div>
              <div className="admin-metric-value">{students.length}</div>
            </button>
            <button type="button" className="admin-metric-card" onClick={() => setActiveTab('attendance')}>
              <div className="admin-metric-top">
                <span className="admin-metric-label">{dept} Attendance</span>
                <span className="admin-metric-badge amber"><BarChart3 size={14} /></span>
              </div>
              <div className="admin-metric-value">Reports</div>
            </button>
          </div>
          )}

          {/* Toast */}
          <AnimatePresence>
            {toastMsg && (
              <motion.div
                className="toast-banner-web"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
              >
                <Check size={15} />
                <span>{toastMsg}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Search & Filter Toolbar (Faculty / Students) */}
          {(activeTab === 'teachers' || activeTab === 'students') && (
            <div className="admin-toolbar-row">
              <div className="search-filter-group">
                <div className="search-input-wrapper">
                  <Search size={15} className="search-icon" />
                  <input
                    type="text"
                    className="admin-search-input"
                    placeholder={`Search ${dept} ${activeTab === 'teachers' ? 'faculty' : 'students'} by name or ID...`}
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                  />
                </div>
                {activeTab === 'students' && (
                  <div className="admin-student-tools">
                    <div className="section-select-wrapper">
                      <span className="filter-label">Section:</span>
                      {['ALL', ...allSectionOptions].map(sec => (
                        <button
                          key={sec}
                          type="button"
                          className={`sec-filter-btn ${sectionFilter === sec ? 'active' : ''}`}
                          onClick={() => setSectionFilter(sec)}
                        >
                          {sec}
                        </button>
                      ))}
                    </div>
                    <div className="admin-view-toggle" role="group" aria-label="View mode">
                      <button
                        type="button"
                        className={`admin-view-btn ${studentViewMode === 'table' ? 'active' : ''}`}
                        onClick={() => setStudentViewMode('table')}
                        title="Table view"
                        aria-label="Table view"
                      >
                        <List size={15} />
                      </button>
                      <button
                        type="button"
                        className={`admin-view-btn ${studentViewMode === 'grid' ? 'active' : ''}`}
                        onClick={() => setStudentViewMode('grid')}
                        title="Card view"
                        aria-label="Card view"
                      >
                        <LayoutGrid size={15} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: OVERVIEW (HOD SECTION PULSE) */}
          {activeTab === 'overview' && (
            <DepartmentOverview
              adminCollegeCode={adminCollegeCode}
              department={dept}
              sections={sections}
              teachers={teachers}
              students={students}
              onEditTeacherAllocations={handleOpenAssignModal}
              onNavigateTab={(tabId, targetSec) => {
                setActiveTab(tabId);
                if (targetSec) {
                  setSelectedSectionForTT(targetSec);
                  setSectionFilter(typeof targetSec === 'object' ? targetSec.displayName : targetSec);
                }
              }}
            />
          )}

          {/* TAB: SECTIONS */}
          {activeTab === 'sections' && (
            <SectionManager
              adminCollegeCode={adminCollegeCode}
              lockedDepartment={dept}
              students={students}
              teachers={teachers}
              onSectionsChange={setSections}
              onEditTeacherAllocations={handleOpenAssignModal}
              onNavigateTab={(tabId, targetSec) => {
                setActiveTab(tabId);
                if (targetSec) {
                  setSelectedSectionForTT(targetSec);
                  setSectionFilter(typeof targetSec === 'object' ? targetSec.displayName : targetSec);
                }
              }}
            />
          )}

          {/* TAB: TIMETABLE */}
          {activeTab === 'timetable' && (
            <TimetableBuilder
              adminCollegeCode={adminCollegeCode}
              sections={sections}
              teachers={teachers}
              initialSection={selectedSectionForTT}
              lockedDepartment={dept}
              allowConfigEdit={true}
            />
          )}

          {/* TAB: FACULTY */}
          {activeTab === 'teachers' && (
            <div className="roster-grid">
              {filteredTeachers.length === 0 ? (
                <div className="empty-state">
                  No {dept} faculty found. Click &ldquo;Register {dept} Faculty&rdquo; above to add teachers.
                </div>
              ) : (
                filteredTeachers.map(t => {
                  const allocs = Array.isArray(t.sectionAllocations) ? t.sectionAllocations : [];
                  return (
                    <div key={t.id} className="faculty-card">
                      <div className="faculty-card-top">
                        <button
                          type="button"
                          className="faculty-identity-btn"
                          onClick={() => setProfileTeacher(t)}
                          title="Open Faculty Profile"
                        >
                          <div className="faculty-avatar">{(t.name || 'T').trim().charAt(0).toUpperCase()}</div>
                          <div className="faculty-info">
                            <h3 className="faculty-name">{t.name}</h3>
                            <p className="faculty-sub">
                              ID: <span className="highlight-txt">{t.collegeId || t.id}</span> • {t.department || dept}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          className="btn-icon-delete"
                          onClick={() => handleDeleteUser(t.id, t.name, 'teacher')}
                          title="Remove Faculty"
                          aria-label="Remove Faculty"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div className="allocation-box">
                        <div className="box-title">Year &amp; Section Allocations</div>
                        {allocs.length > 0 ? (
                          <div className="badges-row">
                            {allocs.map((a, idx) => (
                              <span key={a.sectionId || `${a.section}_${a.year}_${idx}`} className="subj-badge">
                                <Building2 size={11} /> {a.section} ({a.year}) • {(a.subjects || []).join(', ') || 'No subjects'}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '0 0 10px 0' }}>
                            No section/year assigned yet (0 sections)
                          </p>
                        )}
                        <div className="admin-faculty-actions">
                          <button type="button" className="btn-admin-profile" onClick={() => setProfileTeacher(t)}>
                            <Eye size={13} /> Profile
                          </button>
                          <button type="button" className="btn-assign-gear" onClick={() => handleOpenAssignModal(t)}>
                            <Sliders size={13} /> Edit Allocations
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB: STUDENTS */}
          {activeTab === 'students' && (
            filteredStudents.length === 0 ? (
              <div className="empty-state">
                <div>
                  No {dept} students found. Enroll a single student manually or upload a CSV / Excel sheet.
                </div>
                <div className="empty-state-actions">
                  <button
                    type="button"
                    className="btn-secondary-add"
                    onClick={() => setShowBulkImportModal(true)}
                  >
                    <Upload size={15} /> Import CSV / Excel
                  </button>
                  <button
                    type="button"
                    className="btn-primary-add student-btn"
                    onClick={() => {
                      setNewStudent(prev => ({
                        ...prev,
                        section: sectionOptions[0] || prev.section || 'A',
                      }));
                      setShowAddStudentModal(true);
                    }}
                  >
                    <Plus size={15} /> Enroll {dept} Student
                  </button>
                </div>
              </div>
            ) : studentViewMode === 'table' ? (
              <div className="admin-table-card">
                <div className="admin-table-scroll">
                  <table className="admin-data-table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Roll Number</th>
                        <th>Section</th>
                        <th>Department</th>
                        <th>Academic Year</th>
                        <th className="th-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStudents.map(s => {
                        const initial = (s.name || 'S').trim().charAt(0).toUpperCase();
                        return (
                          <tr key={s.id}>
                            <td>
                              <div className="td-student-cell">
                                <span className="admin-student-avatar sm">{initial}</span>
                                <span className="td-student-name">{s.name || 'Student'}</span>
                              </div>
                            </td>
                            <td>
                              <span className="td-roll-chip">{s.rollNo || s.collegeId || '—'}</span>
                            </td>
                            <td>
                              <span className="td-sec-badge">{s.section || '—'}</span>
                            </td>
                            <td>
                              <span className="td-dept-text">{s.department || dept}</span>
                            </td>
                            <td>
                              <span className="td-year-pill">{s.year || '3rd Year'}</span>
                            </td>
                            <td>
                              <div className="td-row-actions">
                                <button
                                  type="button"
                                  className="admin-action-btn edit"
                                  onClick={() => setEditStudentModal({ ...s })}
                                  title="Edit Student"
                                  aria-label={`Edit ${s.name}`}
                                >
                                  <Pencil size={13} />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  className="admin-action-btn delete"
                                  onClick={() => handleDeleteUser(s.id, s.name, 'student')}
                                  title="Delete Student"
                                  aria-label={`Delete ${s.name}`}
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="admin-table-footer">
                  Showing {filteredStudents.length} of {students.length} enrolled {dept} {students.length === 1 ? 'student' : 'students'}
                </div>
              </div>
            ) : (
              <div className="roster-grid">
                {filteredStudents.map(s => {
                  const initial = (s.name || 'S').trim().charAt(0).toUpperCase();
                  return (
                    <div key={s.id} className="admin-student-card">
                      <div className="admin-student-left">
                        <div className="admin-student-avatar">{initial}</div>
                        <div className="admin-student-info">
                          <h4 className="admin-student-name">{s.name || 'Student'}</h4>
                          <div className="admin-student-meta-row">
                            <span className="td-roll-chip">{s.rollNo || s.collegeId || '—'}</span>
                            <span className="td-sec-badge">{s.section || '—'}</span>
                          </div>
                          <p className="admin-student-sub">{s.department || dept} • {s.year || '3rd Year'}</p>
                        </div>
                      </div>
                      <div className="admin-student-actions">
                        <button
                          type="button"
                          className="admin-icon-btn edit"
                          onClick={() => setEditStudentModal({ ...s })}
                          title="Edit Student"
                          aria-label={`Edit ${s.name}`}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="admin-icon-btn delete"
                          onClick={() => handleDeleteUser(s.id, s.name, 'student')}
                          title="Delete Student"
                          aria-label={`Delete ${s.name}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {/* TAB: ATTENDANCE */}
          {activeTab === 'attendance' && (
            <AttendanceOverview
              adminCollegeCode={adminCollegeCode}
              sections={sections}
              canEdit={false}
              lockedDepartment={dept}
            />
          )}

          {/* TAB: CIRCULARS & INTERNSHIPS / DRIVES */}
          {(activeTab === 'circulars' || activeTab === 'careers') && (
            <WebCampusTools
              activeTool={activeTab === 'careers' ? 'careers' : 'circulars'}
              hideNavStrip={true}
              actorRole="coordinator"
              actorFallbackName={user?.name || `${dept} HOD`}
              collegeCode={adminCollegeCode}
              teacher={user}
              circulars={liveCirculars}
              opportunities={liveOpportunities}
              applications={liveApplications}
            />
          )}
        </main>
      </div>

      {/* ── MODALS ── */}

      {/* ADD TEACHER MODAL */}
      <AnimatePresence>
        {showAddTeacherModal && (
          <div className="modal-overlay" onClick={() => setShowAddTeacherModal(false)}>
            <motion.div
              className="modal-content wide-modal"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={e => e.stopPropagation()}
            >
              <div className="modal-header">
                <h2><BookOpen size={17} /> Register New {dept} Faculty</h2>
                <button className="close-btn" onClick={() => setShowAddTeacherModal(false)} aria-label="Close">
                  <X size={16} />
                </button>
              </div>
              <form onSubmit={handleAddTeacherSubmit} className="modal-form">
                <div className="form-group">
                  <label>Faculty Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dr. Rajesh Kumar"
                    value={newTeacher.name}
                    onChange={e => setNewTeacher({ ...newTeacher, name: e.target.value })}
                  />
                </div>

                <div className="form-row-2">
                  <div className="form-group">
                    <label>Faculty / Employee ID</label>
                    <input
                      type="text"
                      required
                      placeholder={`e.g. ${adminCollegeCode}-T-001`}
                      value={newTeacher.collegeId}
                      onChange={e => setNewTeacher({ ...newTeacher, collegeId: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Department</label>
                    <input type="text" value={dept} disabled style={{ opacity: 0.7, cursor: 'not-allowed' }} />
                  </div>
                </div>

                <div className="form-group">
                  <label>Password</label>
                  <input
                    type="text"
                    required
                    value={newTeacher.password}
                    onChange={e => setNewTeacher({ ...newTeacher, password: e.target.value })}
                  />
                </div>

                <FacultySectionAllocator
                  sections={sections}
                  allocations={tAllocations}
                  onChange={setTAllocations}
                  subjectOptions={DEFAULT_SUBJECTS}
                />

                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn-cancel"
                    onClick={() => setShowAddTeacherModal(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Registering...' : 'Register Faculty'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* BULK STUDENT CSV / EXCEL IMPORT MODAL */}
      <AnimatePresence>
        {showBulkImportModal && (
          <StudentBulkImportModal
            isOpen={showBulkImportModal}
            onClose={() => setShowBulkImportModal(false)}
            adminCollegeCode={adminCollegeCode}
            lockedDepartment={dept}
            sections={sections}
            existingStudents={students}
            onImported={({ enrolledCount, updatedCount, createdSectionsCount }) => {
              const parts = [];
              if (enrolledCount > 0) parts.push(`enrolled ${enrolledCount}`);
              if (updatedCount > 0) parts.push(`updated ${updatedCount}`);
              const secNote =
                createdSectionsCount > 0
                  ? ` and created ${createdSectionsCount} section(s)`
                  : '';
              triggerToast(
                `${dept}: ${parts.join(', ')} student(s)${secNote}`
              );
            }}
          />
        )}
      </AnimatePresence>

      {/* ADD STUDENT MODAL */}
      <AnimatePresence>
        {showAddStudentModal && (
          <div className="modal-overlay" onClick={() => setShowAddStudentModal(false)}>
            <motion.div
              className="modal-content"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={e => e.stopPropagation()}
            >
              <div className="modal-header">
                <h2><GraduationCap size={17} /> Enroll {dept} Students</h2>
                <button className="close-btn" onClick={() => setShowAddStudentModal(false)} aria-label="Close">
                  <X size={16} />
                </button>
              </div>
              <div className="student-modal-mode-bar" role="tablist">
                <button type="button" className="student-mode-tab active">
                  <Plus size={14} /> Manual (Single)
                </button>
                <button
                  type="button"
                  className="student-mode-tab"
                  onClick={() => {
                    setShowAddStudentModal(false);
                    setShowBulkImportModal(true);
                  }}
                >
                  <Upload size={14} /> Upload CSV / Excel
                </button>
              </div>
              <form onSubmit={handleAddStudentSubmit} className="modal-form">
                <div className="form-group">
                  <label>Student Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ananya Sharma"
                    value={newStudent.name}
                    onChange={e => setNewStudent({ ...newStudent, name: e.target.value })}
                  />
                </div>

                <div className="form-row-2">
                  <div className="form-group">
                    <label>Roll Number / ID</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 24J41A0501"
                      value={newStudent.rollNo}
                      onChange={e => setNewStudent({ ...newStudent, rollNo: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Department</label>
                    <input type="text" value={dept} disabled style={{ opacity: 0.7, cursor: 'not-allowed' }} />
                  </div>
                </div>

                <div className="form-row-2">
                  <div className="form-group">
                    <label>Assign Section</label>
                    <select
                      className="modal-select"
                      value={newStudent.section}
                      onChange={e => setNewStudent({ ...newStudent, section: e.target.value })}
                    >
                      {sectionOptions.map(sec => (
                        <option key={sec} value={sec}>{sec.includes('-') ? sec : `Section ${sec}`}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Year of Study</label>
                    <select
                      className="modal-select"
                      value={newStudent.year}
                      onChange={e => setNewStudent({ ...newStudent, year: e.target.value })}
                    >
                      <option value="1st Year">1st Year</option>
                      <option value="2nd Year">2nd Year</option>
                      <option value="3rd Year">3rd Year</option>
                      <option value="4th Year">4th Year</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label>Password</label>
                  <input
                    type="text"
                    required
                    value={newStudent.password}
                    onChange={e => setNewStudent({ ...newStudent, password: e.target.value })}
                  />
                </div>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn-cancel"
                    onClick={() => setShowAddStudentModal(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Enrolling...' : 'Enroll Student'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* EDIT STUDENT MODAL */}
      <AnimatePresence>
        {editStudentModal && (
          <div className="modal-overlay" onClick={() => setEditStudentModal(null)}>
            <motion.div
              className="modal-content"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={e => e.stopPropagation()}
            >
              <div className="modal-header">
                <h2><Pencil size={17} /> Edit Student — {editStudentModal.name}</h2>
                <button className="close-btn" onClick={() => setEditStudentModal(null)} aria-label="Close">
                  <X size={16} />
                </button>
              </div>
              <div className="modal-form">
                <div className="form-group">
                  <label>Roll Number</label>
                  <input
                    type="text"
                    value={editStudentModal.rollNo || editStudentModal.collegeId}
                    disabled
                    style={{ opacity: 0.7 }}
                  />
                </div>
                <div className="form-row-2">
                  <div className="form-group">
                    <label>Section</label>
                    <select
                      className="modal-select"
                      value={editStudentModal.section || 'A'}
                      onChange={e => setEditStudentModal({ ...editStudentModal, section: e.target.value })}
                    >
                      {sectionOptions.map(sec => (
                        <option key={sec} value={sec}>{sec.includes('-') ? sec : `Section ${sec}`}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Academic Year</label>
                    <select
                      className="modal-select"
                      value={editStudentModal.year || '3rd Year'}
                      onChange={e => setEditStudentModal({ ...editStudentModal, year: e.target.value })}
                    >
                      <option value="1st Year">1st Year</option>
                      <option value="2nd Year">2nd Year</option>
                      <option value="3rd Year">3rd Year</option>
                      <option value="4th Year">4th Year</option>
                    </select>
                  </div>
                </div>

                <div className="modal-actions">
                  <button type="button" className="btn-cancel" onClick={() => setEditStudentModal(null)}>
                    Cancel
                  </button>
                  <button type="button" className="btn-submit" onClick={handleEditStudentSubmit} disabled={isSubmitting}>
                    {isSubmitting ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MANAGE ALLOCATIONS MODAL */}
      <AnimatePresence>
        {assignModalTeacher && (
          <div className="modal-overlay" onClick={() => setAssignModalTeacher(null)}>
            <motion.div
              className="modal-content wide-modal"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={e => e.stopPropagation()}
            >
              <div className="modal-header">
                <h2><Sliders size={17} /> Manage Allocations for {assignModalTeacher.name}</h2>
                <button className="close-btn" onClick={() => setAssignModalTeacher(null)} aria-label="Close">
                  <X size={16} />
                </button>
              </div>

              <div className="modal-form">
                <FacultySectionAllocator
                  sections={sections}
                  allocations={modalAllocations}
                  onChange={setModalAllocations}
                  subjectOptions={DEFAULT_SUBJECTS}
                  legacyAssignedSections={!Array.isArray(assignModalTeacher.sectionAllocations) ? assignModalTeacher.assignedSections : null}
                />

                <div className="modal-actions">
                  <button type="button" className="btn-cancel" onClick={() => setAssignModalTeacher(null)}>
                    Cancel
                  </button>
                  <button type="button" className="btn-submit" onClick={handleSaveAllocations} disabled={isSubmitting}>
                    {isSubmitting ? 'Saving...' : 'Save Allocations'}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {profileTeacher && (
        <FacultyProfileModal
          teacher={profileTeacher}
          adminCollegeCode={adminCollegeCode}
          onClose={() => setProfileTeacher(null)}
          onEditAllocations={(t) => {
            setProfileTeacher(null);
            handleOpenAssignModal(t);
          }}
        />
      )}
    </div>
  );
};

export default CoordinatorDashboard;
