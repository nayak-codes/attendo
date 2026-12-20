import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2,
  Calendar,
  UserCheck,
  BookOpen,
  GraduationCap,
  BarChart3,
  Search,
  Plus,
  Trash2,
  Pencil,
  Sliders,
  KeyRound,
  Save,
  X,
  Check,
  LayoutGrid,
  List,
  Eye,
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
import CollegeOverview from './admin/CollegeOverview';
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
import { FACULTY_CUTOFF_LABEL } from '../utils/attendancePolicy';
import './CollegeAdminDashboard.css';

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
  { id: 'coordinators', label: 'Dept. HODs', Icon: UserCheck },
  { id: 'sections', label: 'Sections', Icon: Building2 },
  { id: 'timetable', label: 'Timetable', Icon: Calendar },
  { id: 'teachers', label: 'Faculty', Icon: BookOpen },
  { id: 'students', label: 'Students', Icon: GraduationCap },
  { id: 'attendance', label: 'Attendance', Icon: BarChart3 },
  { id: 'circulars', label: 'Circulars', Icon: Megaphone },
  { id: 'careers', label: 'Internships & Drives', Icon: Briefcase },
];

const EMPTY_LIST = [];

const CollegeAdminDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);
  const [coordinators, setCoordinators] = useState([]);
  const [sections, setSections] = useState([]);
  const [circulars, setCirculars] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [applications, setApplications] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [deptFilterForTabs, setDeptFilterForTabs] = useState('ALL');
  const [studentViewMode, setStudentViewMode] = useState('table');
  const [selectedSectionForTT, setSelectedSectionForTT] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modals
  const [showAddTeacherModal, setShowAddTeacherModal] = useState(false);
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [showBulkImportModal, setShowBulkImportModal] = useState(false);
  const [showAddCoordModal, setShowAddCoordModal] = useState(false);
  const [assignModalTeacher, setAssignModalTeacher] = useState(null);
  const [profileTeacher, setProfileTeacher] = useState(null);
  const [editStudentModal, setEditStudentModal] = useState(null);

  // Form: Add Coordinator
  const [newCoord, setNewCoord] = useState({
    name: '', collegeId: '', department: 'CSE', password: 'admin123'
  });

  // Form: Add Teacher
  const [newTeacher, setNewTeacher] = useState({
    name: '', collegeId: '', department: 'CSE', subject: 'Operating Systems', password: 'teacher123',
  });
  const [tAllocations, setTAllocations] = useState([]);

  // Form: Add Student
  const [newStudent, setNewStudent] = useState({
    name: '', rollNo: '', department: 'CSE', section: '', year: '3rd Year', password: 'student123',
  });

  // Allocation Modal
  const [modalAllocations, setModalAllocations] = useState([]);

  const adminCollegeCode = user?.selectedCollegeCode || user?.collegeCode || '';

  // Real-time Firestore listeners
  useEffect(() => {
    const qTeachers = query(collection(db, 'users'), where('role', '==', 'teacher'));
    const unsubTeachers = onSnapshot(qTeachers, (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setTeachers(list.filter(t => isUserBelongingToCollege(t, adminCollegeCode)));
    }, err => console.warn('Teachers listener:', err.message));

    const qStudents = query(collection(db, 'users'), where('role', '==', 'student'));
    const unsubStudents = onSnapshot(qStudents, (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setStudents(list.filter(s => isUserBelongingToCollege(s, adminCollegeCode)));
    }, err => console.warn('Students listener:', err.message));

    const qCoords = query(collection(db, 'users'), where('role', '==', 'coordinator'));
    const unsubCoords = onSnapshot(qCoords, (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setCoordinators(list.filter(c => isUserBelongingToCollege(c, adminCollegeCode)));
    }, err => console.warn('Coordinators listener:', err.message));

    const qSections = query(collection(db, 'sections'), where('collegeCode', '==', adminCollegeCode));
    const unsubSections = onSnapshot(qSections, (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => {
        if ((a.department || '') !== (b.department || '')) return (a.department || '').localeCompare(b.department || '');
        if ((a.year || '') !== (b.year || '')) return (a.year || '').localeCompare(b.year || '');
        return (a.sectionLetter || '').localeCompare(b.sectionLetter || '');
      });
      setSections(list);
    }, err => console.warn('Sections listener:', err.message));

    const unsubCirc = subscribeCirculars(adminCollegeCode, setCirculars);
    const unsubOpp = subscribeOpportunities(adminCollegeCode, setOpportunities);
    const unsubApp = subscribeOpportunityApplications(adminCollegeCode, setApplications);

    return () => {
      unsubTeachers();
      unsubStudents();
      unsubCoords();
      unsubSections();
      unsubCirc?.();
      unsubOpp?.();
      unsubApp?.();
    };
  }, [adminCollegeCode]);

  const liveCirculars = adminCollegeCode ? circulars : EMPTY_LIST;
  const liveOpportunities = adminCollegeCode ? opportunities : EMPTY_LIST;
  const liveApplications = adminCollegeCode ? applications : EMPTY_LIST;

  // Add Coordinator submit
  const handleAddCoordinatorSubmit = async (e) => {
    e.preventDefault();
    if (!newCoord.name.trim() || !newCoord.collegeId.trim()) {
      alert('Please fill out Coordinator Name and User ID');
      return;
    }
    setIsSubmitting(true);
    const coordId = `C_${Date.now().toString().slice(-6)}`;
    const payload = {
      collegeId: newCoord.collegeId.trim().toUpperCase(),
      password: newCoord.password.trim() || 'admin123',
      name: newCoord.name.trim(),
      role: 'coordinator',
      department: newCoord.department || 'CSE',
      collegeCode: adminCollegeCode,
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'users', coordId), payload);
      triggerToast(`Coordinator "${payload.name}" assigned to ${payload.department}`);
      setShowAddCoordModal(false);
      setNewCoord({ name: '', collegeId: '', department: 'CSE', password: 'admin123' });
    } catch (err) {
      alert('Failed to add coordinator: ' + err.message);
    }
    setIsSubmitting(false);
  };

  const triggerToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  // Compute section options from dynamic sections
  const sectionOptions = sections.map(s => s.displayName);

  // Add Teacher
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
      department: newTeacher.department || 'CSE',
      collegeCode: adminCollegeCode,
      ...allocPayload,
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'users', teacherId), payload);
      triggerToast(
        `Faculty "${payload.name}" registered (${allocPayload.sectionAllocations.length} section${allocPayload.sectionAllocations.length === 1 ? '' : 's'})`
      );
      setShowAddTeacherModal(false);
      setNewTeacher({ name: '', collegeId: '', department: 'CSE', subject: 'Operating Systems', password: 'teacher123' });
      setTAllocations([]);
    } catch (err) {
      alert('Failed to add teacher: ' + err.message);
    }
    setIsSubmitting(false);
  };

  // Add Student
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
      department: newStudent.department || 'CSE',
      section: newStudent.section || sectionOptions[0] || 'A',
      year: newStudent.year || '3rd Year',
      collegeCode: adminCollegeCode,
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'users', studentId), payload);
      await setDoc(doc(db, 'students', studentId), {
        name: payload.name, rollNo: payload.rollNo, department: payload.department,
        section: payload.section, year: payload.year, collegeCode: adminCollegeCode,
      });
      triggerToast(`Student "${payload.name}" enrolled and synced`);
      setShowAddStudentModal(false);
      setNewStudent({ name: '', rollNo: '', department: 'CSE', section: '', year: '3rd Year', password: 'student123' });
    } catch (err) {
      alert('Failed to add student: ' + err.message);
    }
    setIsSubmitting(false);
  };

  // Edit Student
  const handleEditStudentSubmit = async () => {
    if (!editStudentModal) return;
    setIsSubmitting(true);
    try {
      await updateDoc(doc(db, 'users', editStudentModal.id), {
        section: editStudentModal.section,
        year: editStudentModal.year,
        department: editStudentModal.department,
      });
      try {
        await updateDoc(doc(db, 'students', editStudentModal.id), {
          section: editStudentModal.section,
          year: editStudentModal.year,
          department: editStudentModal.department,
        });
      } catch (_) { }
      triggerToast(`${editStudentModal.name}'s details updated`);
      setEditStudentModal(null);
    } catch (err) {
      alert('Failed to update student: ' + err.message);
    }
    setIsSubmitting(false);
  };

  // Delete
  const handleDeleteUser = async (id, name, userRole) => {
    if (window.confirm(`Are you sure you want to remove "${name}"?`)) {
      try {
        await deleteDoc(doc(db, 'users', id));
        if (userRole === 'student') {
          try { await deleteDoc(doc(db, 'students', id)); } catch (e) { }
        }
        triggerToast(`Removed ${name}`);
      } catch (err) {
        alert('Failed to delete: ' + err.message);
      }
    }
  };

  // Assign modal
  const handleOpenAssignModal = (teacher) => {
    setAssignModalTeacher(teacher);
    if (Array.isArray(teacher.sectionAllocations)) {
      setModalAllocations(
        teacher.sectionAllocations.map(a => ({ ...a, subjects: [...(a.subjects || [])] }))
      );
      return;
    }
    // Pre-hydrate only if explicit sectionIds or year+section match exists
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

  const handleSaveAssignmentsSubmit = async () => {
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
      alert('Failed to update: ' + err.message);
    }
    setIsSubmitting(false);
  };

  // Filtering
  const filteredTeachers = teachers.filter(t =>
    (t.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (t.collegeId || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredStudents = students.filter(s => {
    const matchSearch = (s.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.rollNo || s.collegeId || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchSection = sectionFilter === 'ALL' || s.section === sectionFilter;
    return matchSearch && matchSection;
  });

  // All unique sections from dynamic sections + students
  const dynamicSectionLabels = sections.map(s => s.displayName);
  const studentSections = [...new Set(students.map(s => s.section).filter(Boolean))];
  const allSectionOptions = [...new Set([...dynamicSectionLabels, ...studentSections])];

  const tabCounts = {
    sections: sections.length,
    timetable: sections.length,
    coordinators: coordinators.length,
    teachers: teachers.length,
    students: students.length,
    circulars: liveCirculars.length,
    careers: liveOpportunities.length,
  };

  const activeTabMeta = {
    overview: {
      title: 'College Executive Overview',
      subtitle: 'Live campus-wide attendance, classes today, and status across CSE, ECE, EEE & all branches.',
    },
    sections: {
      title: 'All-Department Sections',
      subtitle: 'Institution-wide sections across all branches — managed by Dept. HODs or Principal.',
    },
    timetable: {
      title: 'College Bell & Timetables',
      subtitle: 'Configure institution period timings and review branch weekly schedules.',
    },
    coordinators: {
      title: 'Department HODs & Governance',
      subtitle: 'Appoint branch HODs to manage department sections, students, faculty & timetables.',
    },
    teachers: {
      title: 'College Faculty Directory',
      subtitle: 'Manage faculty credentials, profiles, and year-wise allocations across branches.',
    },
    students: {
      title: 'College Student Directory',
      subtitle: 'Search all enrolled students across departments, sections, and academic years.',
    },
    attendance: {
      title: 'Attendance Audit & Override',
      subtitle: `Monitor institution attendance and edit locked records (after ${FACULTY_CUTOFF_LABEL} faculty lock).`,
    },
    circulars: {
      title: 'Campus Circulars & Notices',
      subtitle: 'Publish official college-wide notices synced live to Student Home & Mobile Campus Services.',
    },
    careers: {
      title: 'Internships & Placement Drives',
      subtitle: 'Post campus internships and placement drives with eligibility filters and view student applicants.',
    },
  }[activeTab] || { title: 'Principal Console', subtitle: '' };

  return (
    <div className="admin-web-page">
      <div className="admin-workspace">
        {/* Left Navigation Rail */}
        <aside className="admin-sidebar" aria-label="Admin sections">
          <div className="admin-rail-header">
            <div className="admin-rail-code">{adminCollegeCode}</div>
            <div className="admin-rail-title">Principal Console</div>
          </div>

          <nav className="admin-rail-nav">
            {TABS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                className={`rail-nav-btn ${activeTab === id ? 'active' : ''}`}
                onClick={() => { setActiveTab(id); setSearchTerm(''); setSectionFilter('ALL'); }}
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
              {(activeTab === 'coordinators' || activeTab === 'overview') && (
                <button className="btn-primary-add teacher-btn" onClick={() => setShowAddCoordModal(true)}>
                  <Plus size={15} /> Appoint Dept. HOD
                </button>
              )}
              {activeTab === 'teachers' && (
                <button className="btn-primary-add teacher-btn" onClick={() => setShowAddTeacherModal(true)}>
                  <Plus size={15} /> Register Faculty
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
                    onClick={() => setShowAddStudentModal(true)}
                  >
                    <Plus size={15} /> Enroll Student
                  </button>
                </>
              )}
            </div>
          </header>

          {/* Compact KPI Summary Strip (shown on directory tabs) */}
          {!['overview', 'circulars', 'careers'].includes(activeTab) && (
            <div className="admin-metrics-grid">
            <button type="button" className="admin-metric-card" onClick={() => setActiveTab('sections')}>
              <div className="admin-metric-top">
                <span className="admin-metric-label">Active Sections</span>
                <span className="admin-metric-badge green"><Building2 size={14} /></span>
              </div>
              <div className="admin-metric-value">{sections.length}</div>
            </button>
            <button type="button" className="admin-metric-card" onClick={() => setActiveTab('teachers')}>
              <div className="admin-metric-top">
                <span className="admin-metric-label">Registered Faculty</span>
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
            <button type="button" className="admin-metric-card" onClick={() => setActiveTab('coordinators')}>
              <div className="admin-metric-top">
                <span className="admin-metric-label">Dept. HODs</span>
                <span className="admin-metric-badge amber"><UserCheck size={14} /></span>
              </div>
              <div className="admin-metric-value">{coordinators.length}</div>
            </button>
          </div>
          )}

          {/* Toast */}
          <AnimatePresence>
            {toastMsg && (
              <motion.div className="toast-banner-web" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <Check size={15} />
                <span>{toastMsg}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Search & Section Filter Bar (only for faculty/students) */}
          {(activeTab === 'teachers' || activeTab === 'students') && (
            <div className="admin-toolbar-row">
              <div className="search-filter-group">
                <div className="search-input-wrapper">
                  <Search size={15} className="search-icon" />
                  <input
                    type="text"
                    className="admin-search-input"
                    placeholder={`Search ${activeTab === 'teachers' ? 'faculty' : 'students'} by name or ID...`}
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
                        >{sec}</button>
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

          {/* TAB: COLLEGE OVERVIEW (PRINCIPAL PULSE) */}
          {activeTab === 'overview' && (
            <CollegeOverview
              adminCollegeCode={adminCollegeCode}
              sections={sections}
              teachers={teachers}
              students={students}
              coordinators={coordinators}
              onAppointHodForDept={(dept) => {
                setNewCoord({
                  name: '',
                  department: dept,
                  collegeId: `${dept}-HOD`,
                  password: 'admin123',
                });
                setShowAddCoordModal(true);
              }}
              onNavigateTab={(tabId, opts) => {
                if (opts?.dept) setDeptFilterForTabs(opts.dept);
                else setDeptFilterForTabs('ALL');
                setActiveTab(tabId);
              }}
            />
          )}

          {/* TAB: SECTIONS */}
          {activeTab === 'sections' && (
            <SectionManager
              adminCollegeCode={adminCollegeCode}
              initialDeptFilter={deptFilterForTabs}
              students={students}
              teachers={teachers}
              onSectionsChange={setSections}
              onEditTeacherAllocations={handleOpenAssignModal}
              onNavigateTab={(tabId, targetSection) => {
                setActiveTab(tabId);
                if (targetSection) {
                  setSectionFilter(targetSection);
                  setSelectedSectionForTT(targetSection);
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
            />
          )}

          {/* TAB: COORDINATORS (HODs) */}
          {activeTab === 'coordinators' && (
            <div>
              {coordinators.length === 0 ? (
                <div className="empty-state">No Department HODs appointed yet. Click &ldquo;Appoint Dept. HOD&rdquo; above so branch HODs can manage sections, timetables, and students.</div>
              ) : (
                <div className="roster-grid">
                  {coordinators.map(c => {
                    const cDept = (c.department || 'CSE').toUpperCase().trim();
                    const deptSectionsCount = sections.filter(s => (s.department || '').toUpperCase().trim() === cDept).length;
                    const deptTeachersCount = teachers.filter(t => (t.department || 'CSE').toUpperCase().trim() === cDept).length;
                    const deptStudentsCount = students.filter(s => (s.department || 'CSE').toUpperCase().trim() === cDept).length;

                    return (
                      <div key={c.id} className="faculty-card">
                        <div className="faculty-card-top">
                          <div className="faculty-avatar">
                            <UserCheck size={18} />
                          </div>
                          <div className="faculty-info">
                            <h3 className="faculty-name">{c.name}</h3>
                            <p className="faculty-sub">
                              ID: <span className="highlight-txt">{c.collegeId || c.id}</span> • {cDept} HOD
                            </p>
                          </div>
                          <button
                            className="btn-icon-delete"
                            onClick={() => handleDeleteUser(c.id, c.name, 'coordinator')}
                            title="Remove HOD"
                            aria-label="Remove HOD"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>

                        <div className="hod-stats-strip">
                          <div className="hod-stat-cell">
                            <span className="hod-stat-val">{deptSectionsCount}</span>
                            <span className="hod-stat-lbl">Sections</span>
                          </div>
                          <div className="hod-stat-divider" />
                          <div className="hod-stat-cell">
                            <span className="hod-stat-val">{deptTeachersCount}</span>
                            <span className="hod-stat-lbl">Faculty</span>
                          </div>
                          <div className="hod-stat-divider" />
                          <div className="hod-stat-cell">
                            <span className="hod-stat-val">{deptStudentsCount}</span>
                            <span className="hod-stat-lbl">Students</span>
                          </div>
                        </div>

                        <div className="allocation-box">
                          <div className="box-title">Department Ownership</div>
                          <div className="badges-row">
                            <span className="sec-badge">
                              <Building2 size={12} /> {cDept} Department
                            </span>
                            <span className="subj-badge">
                              <KeyRound size={11} /> Login: {c.collegeId}
                            </span>
                          </div>
                          <div className="admin-faculty-actions">
                            <button
                              type="button"
                              className="btn-admin-profile"
                              onClick={() => setActiveTab('sections')}
                            >
                              Sections
                            </button>
                            <button
                              type="button"
                              className="btn-assign-gear"
                              onClick={() => setActiveTab('attendance')}
                            >
                              Audit Attendance
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB: FACULTY ROSTER */}
          {activeTab === 'teachers' && (
            <div className="roster-grid">
              {filteredTeachers.length === 0 ? (
                <div className="empty-state">No faculty found. Click "Register Faculty" to add.</div>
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
                              ID: <span className="highlight-txt">{t.collegeId}</span> • {t.department || 'CSE'}
                            </p>
                          </div>
                        </button>
                        <button className="btn-icon-delete" onClick={() => handleDeleteUser(t.id, t.name, 'teacher')} aria-label="Delete faculty">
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

          {/* TAB: STUDENTS ROSTER */}
          {activeTab === 'students' && (
            filteredStudents.length === 0 ? (
              <div className="empty-state">
                <div>
                  No students found. Enroll a single student manually or upload a CSV / Excel sheet.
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
                    onClick={() => setShowAddStudentModal(true)}
                  >
                    <Plus size={15} /> Enroll Student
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
                              <span className="td-dept-text">{s.department || 'CSE'}</span>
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
                  Showing {filteredStudents.length} of {students.length} enrolled {students.length === 1 ? 'student' : 'students'}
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
                          <p className="admin-student-sub">{s.department || 'CSE'} • {s.year || '3rd Year'}</p>
                        </div>
                      </div>
                      <div className="admin-student-actions">
                        <button
                          type="button"
                          className="admin-icon-btn edit"
                          onClick={() => setEditStudentModal({ ...s })}
                          title="Edit Student"
                          aria-label={`Edit ${s.name}`}
                        ><Pencil size={14} /></button>
                        <button
                          type="button"
                          className="admin-icon-btn delete"
                          onClick={() => handleDeleteUser(s.id, s.name, 'student')}
                          title="Delete Student"
                          aria-label={`Delete ${s.name}`}
                        ><Trash2 size={14} /></button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {/* TAB: ATTENDANCE OVERVIEW */}
          {activeTab === 'attendance' && (
            <AttendanceOverview
              adminCollegeCode={adminCollegeCode}
              sections={sections}
              initialDeptFilter={deptFilterForTabs}
              canEdit={true}
            />
          )}

          {/* TAB: CIRCULARS & INTERNSHIPS / DRIVES */}
          {(activeTab === 'circulars' || activeTab === 'careers') && (
            <WebCampusTools
              activeTool={activeTab === 'careers' ? 'careers' : 'circulars'}
              hideNavStrip={true}
              actorRole="admin"
              actorFallbackName={user?.name || 'College Head'}
              collegeCode={adminCollegeCode}
              teacher={user}
              circulars={liveCirculars}
              opportunities={liveOpportunities}
              applications={liveApplications}
            />
          )}
        </main>
      </div>

      {/* ========== MODALS ========== */}

      {/* ADD TEACHER MODAL */}
      <AnimatePresence>
        {showAddTeacherModal && (
          <div className="modal-overlay">
            <motion.div className="modal-content wide-modal" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}>
              <div className="modal-header">
                <h2><BookOpen size={18} /> Register New Faculty</h2>
                <button className="close-btn" onClick={() => setShowAddTeacherModal(false)} aria-label="Close"><X size={16} /></button>
              </div>
              <form onSubmit={handleAddTeacherSubmit} className="modal-form">
                <div className="form-group">
                  <label>Faculty Full Name</label>
                  <input type="text" placeholder="e.g. Dr. Ramesh Kumar" value={newTeacher.name}
                    onChange={e => setNewTeacher({ ...newTeacher, name: e.target.value })} required />
                </div>
                <div className="form-row-2">
                  <div className="form-group">
                    <label>College Faculty ID</label>
                    <input type="text" placeholder={`e.g. ${adminCollegeCode || 'COL'}-T-003`} value={newTeacher.collegeId}
                      onChange={e => setNewTeacher({ ...newTeacher, collegeId: e.target.value })} required />
                  </div>
                  <div className="form-group">
                    <label>Department</label>
                    <input type="text" value={newTeacher.department}
                      onChange={e => setNewTeacher({ ...newTeacher, department: e.target.value })} />
                  </div>
                </div>

                <FacultySectionAllocator
                  sections={sections}
                  allocations={tAllocations}
                  onChange={setTAllocations}
                  subjectOptions={DEFAULT_SUBJECTS}
                />

                <div className="form-group">
                  <label>Password</label>
                  <input type="text" placeholder="Default: teacher123" value={newTeacher.password}
                    onChange={e => setNewTeacher({ ...newTeacher, password: e.target.value })} />
                </div>
                <div className="modal-actions">
                  <button type="button" className="btn-cancel" onClick={() => setShowAddTeacherModal(false)}>Cancel</button>
                  <button type="submit" className="btn-submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Registering...' : `Register & Sync (${tAllocations.length} Section${tAllocations.length === 1 ? '' : 's'})`}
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
            lockedDepartment=""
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
              triggerToast(`Successfully ${parts.join(', ')} student(s)${secNote}`);
            }}
          />
        )}
      </AnimatePresence>

      {/* ADD STUDENT MODAL */}
      <AnimatePresence>
        {showAddStudentModal && (
          <div className="modal-overlay">
            <motion.div className="modal-content" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}>
              <div className="modal-header">
                <h2><GraduationCap size={18} /> Enroll Students</h2>
                <button className="close-btn" onClick={() => setShowAddStudentModal(false)} aria-label="Close"><X size={16} /></button>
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
                  <input type="text" placeholder="e.g. Vikram Rao" value={newStudent.name}
                    onChange={e => setNewStudent({ ...newStudent, name: e.target.value })} required />
                </div>
                <div className="form-row-2">
                  <div className="form-group">
                    <label>Roll Number</label>
                    <input type="text" placeholder="e.g. CE21021" value={newStudent.rollNo}
                      onChange={e => setNewStudent({ ...newStudent, rollNo: e.target.value })} required />
                  </div>
                  <div className="form-group">
                    <label>Section</label>
                    <select className="modal-select" value={newStudent.section}
                      onChange={e => setNewStudent({ ...newStudent, section: e.target.value })}>
                      <option value="">— Select Section —</option>
                      {sectionOptions.map(s => <option key={s} value={s}>{s}</option>)}
                      {sectionOptions.length === 0 && (
                        <>
                          <option value="A">Section A</option>
                          <option value="B">Section B</option>
                          <option value="C">Section C</option>
                          <option value="D">Section D</option>
                        </>
                      )}
                    </select>
                  </div>
                </div>
                <div className="form-row-2">
                  <div className="form-group">
                    <label>Department</label>
                    <input type="text" value={newStudent.department}
                      onChange={e => setNewStudent({ ...newStudent, department: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Academic Year</label>
                    <select className="modal-select" value={newStudent.year}
                      onChange={e => setNewStudent({ ...newStudent, year: e.target.value })}>
                      <option>1st Year</option>
                      <option>2nd Year</option>
                      <option>3rd Year</option>
                      <option>4th Year</option>
                    </select>
                  </div>
                </div>
                <div className="form-group">
                  <label>Password</label>
                  <input type="text" placeholder="Default: student123" value={newStudent.password}
                    onChange={e => setNewStudent({ ...newStudent, password: e.target.value })} />
                </div>
                <div className="modal-actions">
                  <button type="button" className="btn-cancel" onClick={() => setShowAddStudentModal(false)}>Cancel</button>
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
          <div className="modal-overlay">
            <motion.div className="modal-content" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}>
              <div className="modal-header">
                <h2><Pencil size={17} /> Edit Student — {editStudentModal.name}</h2>
                <button className="close-btn" onClick={() => setEditStudentModal(null)} aria-label="Close"><X size={16} /></button>
              </div>
              <div className="modal-form" style={{ gap: 16, display: 'flex', flexDirection: 'column' }}>
                <div className="form-group">
                  <label>Move to Section</label>
                  <select className="modal-select" value={editStudentModal.section || ''}
                    onChange={e => setEditStudentModal({ ...editStudentModal, section: e.target.value })}>
                    <option value="">— Select Section —</option>
                    {allSectionOptions.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="form-row-2">
                  <div className="form-group">
                    <label>Department</label>
                    <input type="text" className="modal-text-input" value={editStudentModal.department || ''}
                      onChange={e => setEditStudentModal({ ...editStudentModal, department: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label>Academic Year</label>
                    <select className="modal-select" value={editStudentModal.year || ''}
                      onChange={e => setEditStudentModal({ ...editStudentModal, year: e.target.value })}>
                      <option>1st Year</option>
                      <option>2nd Year</option>
                      <option>3rd Year</option>
                      <option>4th Year</option>
                    </select>
                  </div>
                </div>
                <div className="modal-actions">
                  <button className="btn-cancel" onClick={() => setEditStudentModal(null)}>Cancel</button>
                  <button className="btn-save-green" onClick={handleEditStudentSubmit} disabled={isSubmitting}>
                    {isSubmitting ? 'Saving...' : <><Save size={14} /> Save Changes</>}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ASSIGN SECTIONS & SUBJECTS MODAL */}
      <AnimatePresence>
        {assignModalTeacher && (
          <div className="modal-overlay">
            <motion.div className="modal-content wide-modal" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}>
              <div className="modal-header">
                <h2><Sliders size={17} /> Assign Sections &amp; Subjects</h2>
                <button className="close-btn" onClick={() => setAssignModalTeacher(null)} aria-label="Close"><X size={16} /></button>
              </div>
              <div className="modal-body-content">
                <p className="modal-sub-txt">
                  Faculty: <strong className="txt-blue">{assignModalTeacher.name}</strong> ({assignModalTeacher.collegeId})
                </p>
                <FacultySectionAllocator
                  sections={sections}
                  allocations={modalAllocations}
                  onChange={setModalAllocations}
                  subjectOptions={DEFAULT_SUBJECTS}
                  legacyAssignedSections={!Array.isArray(assignModalTeacher.sectionAllocations) ? assignModalTeacher.assignedSections : null}
                />
                <div className="summary-box">
                  <span className="summary-lbl">ALLOCATION SUMMARY ({modalAllocations.length} Section{modalAllocations.length === 1 ? '' : 's'}):</span>
                  {modalAllocations.length === 0 ? (
                    <div>No sections assigned (shows 0 across all section cards).</div>
                  ) : (
                    modalAllocations.map((a, idx) => (
                      <div key={a.sectionId || idx}>
                        <strong className="txt-blue">{a.section} ({a.year}):</strong>{' '}
                        {(a.subjects || []).join(', ') || 'None'}
                      </div>
                    ))
                  )}
                </div>
                <div className="modal-actions">
                  <button type="button" className="btn-cancel" onClick={() => setAssignModalTeacher(null)}>Cancel</button>
                  <button type="button" className="btn-save-green" onClick={handleSaveAssignmentsSubmit} disabled={isSubmitting}>
                    {isSubmitting ? 'Saving...' : 'Save Allocations'}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ADD COORDINATOR MODAL */}
      <AnimatePresence>
        {showAddCoordModal && (
          <div className="modal-overlay" onClick={() => setShowAddCoordModal(false)}>
            <motion.div
              className="modal-content"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={e => e.stopPropagation()}
            >
              <div className="modal-header">
                <h2><UserCheck size={18} /> Appoint Department HOD</h2>
                <button className="close-btn" onClick={() => setShowAddCoordModal(false)} aria-label="Close"><X size={16} /></button>
              </div>
              <form onSubmit={handleAddCoordinatorSubmit} className="modal-form">
                <div className="form-group">
                  <label>HOD Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dr. K. Venkatesh (HOD)"
                    value={newCoord.name}
                    onChange={e => setNewCoord({ ...newCoord, name: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>User ID / Login Code</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CSE-COORD"
                    value={newCoord.collegeId}
                    onChange={e => setNewCoord({ ...newCoord, collegeId: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Assigned Department Branch</label>
                  <select
                    className="modal-select"
                    value={newCoord.department}
                    onChange={e => {
                      const d = e.target.value;
                      setNewCoord({
                        ...newCoord,
                        department: d,
                        collegeId: `${d}-COORD`
                      });
                    }}
                  >
                    <option value="CSE">CSE - Computer Science & Engineering</option>
                    <option value="ECE">ECE - Electronics & Communication</option>
                    <option value="CIVIL">CIVIL - Civil Engineering</option>
                    <option value="EEE">EEE - Electrical & Electronics</option>
                    <option value="MECH">MECH - Mechanical Engineering</option>
                    <option value="IT">IT - Information Technology</option>
                    <option value="AIML">AIML - AI & Machine Learning</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Portal Password</label>
                  <input
                    type="text"
                    required
                    value={newCoord.password}
                    onChange={e => setNewCoord({ ...newCoord, password: e.target.value })}
                  />
                </div>

                <div className="modal-actions">
                  <button type="button" className="btn-cancel" onClick={() => setShowAddCoordModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn-submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Assigning...' : 'Assign Coordinator'}
                  </button>
                </div>
              </form>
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

export default CollegeAdminDashboard;
