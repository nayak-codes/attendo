import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2,
  Plus,
  X,
  Users,
  BarChart3,
  Calendar,
  AlertTriangle,
  Trash2,
  Check,
  GraduationCap,
} from 'lucide-react';
import {
  db, collection, doc, setDoc, deleteDoc, onSnapshot, query, where
} from '../../firebase';
import {
  studentMatchesSection,
  getTeacherSectionAllocation,
} from '../../utils/sectionAllocations';
import SectionAnalytics from './SectionAnalytics';
import FacultyProfileModal from '../../components/FacultyProfileModal';
import './SectionManager.css';

const DEPARTMENTS = ['CSE', 'CSD', 'CSM', 'ECE', 'EEE', 'MECH', 'CIVIL', 'IT'];
const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];
const SECTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const SectionManager = ({
  adminCollegeCode,
  lockedDepartment = '',
  initialDeptFilter = 'ALL',
  students = [],
  teachers = [],
  onSectionsChange,
  onNavigateTab,
  onEditTeacherAllocations,
}) => {
  const scopedDept = lockedDepartment ? lockedDepartment.toUpperCase().trim() : '';
  const [sections, setSections] = useState([]);
  const [timetablesMap, setTimetablesMap] = useState({});
  const [showAddModal, setShowAddModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(null);
  const [selectedAnalyticsSection, setSelectedAnalyticsSection] = useState(null);
  const [analyticsInitialTab, setAnalyticsInitialTab] = useState('overview');
  const [selectedFacultyProfile, setSelectedFacultyProfile] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [filterDept, setFilterDept] = useState(initialDeptFilter || 'ALL');
  const [filterYear, setFilterYear] = useState('ALL');

  useEffect(() => {
    if (!scopedDept && initialDeptFilter) {
      setFilterDept(initialDeptFilter);
    }
  }, [initialDeptFilter, scopedDept]);

  const getSectionStudentCount = (sec) => {
    if (!students || students.length === 0) return sec.studentCount || 0;
    return students.filter(st => studentMatchesSection(st, sec)).length;
  };

  const getSectionAssignedTeachers = (sec) => {
    const yearClean = (sec.year || '').replace(/\s/g, '');
    const ttKey = sec.id || `${adminCollegeCode}_${sec.department}_${yearClean}_${sec.sectionLetter}`;
    const ttSchedule = timetablesMap[ttKey] || timetablesMap[sec.id] || null;
    return teachers.filter(t => getTeacherSectionAllocation(t, sec, ttSchedule).assigned);
  };

  const handleOpenSectionAnalytics = (sec, initialTab = 'overview') => {
    setAnalyticsInitialTab(initialTab);
    setSelectedAnalyticsSection(sec);
  };

  const handleSectionFacultyClick = (e, sec, assignedFaculty) => {
    e.stopPropagation();
    if (assignedFaculty.length === 1) {
      setSelectedFacultyProfile(assignedFaculty[0]);
      return;
    }
    handleOpenSectionAnalytics(sec, 'faculty');
  };

  const [newSection, setNewSection] = useState({
    department: scopedDept || 'CSE',
    sectionLetter: 'A',
    year: '3rd Year',
  });

  const triggerToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  // Real-time Firestore listener for sections
  useEffect(() => {
    if (!adminCollegeCode) return;
    const q = query(
      collection(db, 'sections'),
      where('collegeCode', '==', adminCollegeCode)
    );
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .filter(s => !scopedDept || (s.department || '').toUpperCase().trim() === scopedDept);
      list.sort((a, b) => {
        if (a.department !== b.department) return a.department.localeCompare(b.department);
        if (a.year !== b.year) return a.year.localeCompare(b.year);
        return a.sectionLetter.localeCompare(b.sectionLetter);
      });
      setSections(list);
      if (onSectionsChange) onSectionsChange(list);
    }, err => {
      console.warn('Sections listener error:', err.message);
    });
    return () => unsub();
  }, [adminCollegeCode, scopedDept]);

  // Real-time Firestore listener for timetables (to reflect timetable-assigned faculty counts)
  useEffect(() => {
    if (!adminCollegeCode) return;
    const q = query(
      collection(db, 'timetables'),
      where('collegeCode', '==', adminCollegeCode)
    );
    const unsub = onSnapshot(q, (snap) => {
      const nextMap = {};
      snap.docs.forEach(d => {
        const data = d.data();
        if (data?.schedule) {
          nextMap[d.id] = data.schedule;
          if (data.sectionId) nextMap[data.sectionId] = data.schedule;
        }
      });
      setTimetablesMap(nextMap);
    }, () => {});
    return () => unsub();
  }, [adminCollegeCode]);

  const handleAddSection = async (e) => {
    e.preventDefault();
    const targetDept = scopedDept || newSection.department;
    const displayName = `${targetDept}-${newSection.sectionLetter}`;
    const sectionId = `${adminCollegeCode}_${targetDept}_${newSection.year.replace(/\s/g, '')}_${newSection.sectionLetter}`;

    // Check duplicate
    const exists = sections.find(
      s => s.department === targetDept &&
           s.sectionLetter === newSection.sectionLetter &&
           s.year === newSection.year
    );
    if (exists) {
      alert(`Section ${displayName} for ${newSection.year} already exists!`);
      return;
    }

    setIsSubmitting(true);
    try {
      await setDoc(doc(db, 'sections', sectionId), {
        collegeCode: adminCollegeCode,
        department: targetDept,
        sectionLetter: newSection.sectionLetter,
        year: newSection.year,
        displayName,
        fullLabel: `${displayName} — ${newSection.year}`,
        studentCount: 0,
        createdAt: new Date().toISOString(),
      });
      triggerToast(`Section ${displayName} (${newSection.year}) created`);
      setShowAddModal(false);
      setNewSection({ department: scopedDept || 'CSE', sectionLetter: 'A', year: '3rd Year' });
    } catch (err) {
      alert('Failed to create section: ' + err.message);
    }
    setIsSubmitting(false);
  };

  const handleDeleteSection = async (section) => {
    try {
      await deleteDoc(doc(db, 'sections', section.id));
      triggerToast(`Section ${section.displayName} deleted`);
      setShowDeleteConfirm(null);
    } catch (err) {
      alert('Failed to delete: ' + err.message);
    }
  };

  // Group sections by department
  const filteredSections = sections.filter(s => {
    const matchDept = scopedDept
      ? (s.department || '').toUpperCase().trim() === scopedDept
      : (filterDept === 'ALL' || s.department === filterDept);
    const matchYear = filterYear === 'ALL' || s.year === filterYear;
    return matchDept && matchYear;
  });

  const groupedByDept = filteredSections.reduce((acc, sec) => {
    if (!acc[sec.department]) acc[sec.department] = [];
    acc[sec.department].push(sec);
    return acc;
  }, {});

  const deptColors = {
    CSE: '#3b82f6', CSD: '#8b5cf6', CSM: '#06b6d4',
    ECE: '#f59e0b', EEE: '#10b981', MECH: '#ef4444',
    CIVIL: '#84cc16', IT: '#f97316'
  };

  return (
    <div className="section-manager">
      {/* Toast */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div className="sec-toast" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filters & Action Bar */}
      <div className="sec-filters-toolbar">
        <div className="sec-filters-left">
          {scopedDept ? (
            <div className="sec-filter-group">
              <span className="sec-dept-lock-pill">{scopedDept} Department Scope</span>
            </div>
          ) : (
            <div className="sec-filter-group">
              <span className="sec-filter-label">Dept:</span>
              {['ALL', ...DEPARTMENTS].map(d => (
                <button
                  key={d}
                  type="button"
                  className={`sec-filter-chip ${filterDept === d ? 'active' : ''}`}
                  onClick={() => setFilterDept(d)}
                >{d}</button>
              ))}
            </div>
          )}
          <div className="sec-filter-group">
            <span className="sec-filter-label">Year:</span>
            {['ALL', ...YEARS].map(y => (
              <button
                key={y}
                type="button"
                className={`sec-filter-chip ${filterYear === y ? 'active' : ''}`}
                onClick={() => setFilterYear(y)}
              >{y === 'ALL' ? 'ALL' : y.replace(' Year', 'Y')}</button>
            ))}
          </div>
        </div>
        <button type="button" className="btn-create-section" onClick={() => setShowAddModal(true)}>
          <Plus size={15} />
          <span>Create Section</span>
        </button>
      </div>

      {/* Sections Grid — Grouped by Department */}
      {Object.keys(groupedByDept).length === 0 ? (
        <div className="sec-empty-state">
          <div className="sec-empty-icon"><Building2 size={34} /></div>
          <h3>No Sections Created Yet</h3>
          <p>Click "Create Section" to add your first section (e.g., CSE-A for 3rd Year)</p>
        </div>
      ) : (
        <div className="dept-groups-container">
          {Object.entries(groupedByDept).map(([dept, deptSections]) => (
            <div key={dept} className="dept-group">
              <div className="dept-group-header">
                <span className="dept-badge" style={{ background: deptColors[dept] + '22', borderColor: deptColors[dept] + '55', color: deptColors[dept] }}>
                  {dept}
                </span>
                <span className="dept-count">{deptSections.length} section{deptSections.length !== 1 ? 's' : ''}</span>
              </div>

              <div className="sections-row">
                {deptSections.map(sec => {
                  const studentCount = getSectionStudentCount(sec);
                  const assignedFaculty = getSectionAssignedTeachers(sec);
                  const facultyCount = assignedFaculty.length;
                  return (
                    <motion.div
                      key={sec.id}
                      className="section-card"
                      style={{ '--dept-color': deptColors[sec.department] || '#3b82f6' }}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                      onClick={() => handleOpenSectionAnalytics(sec, 'overview')}
                    >
                      <div className="section-card-top">
                        <div className="section-title-group">
                          <span className="section-name-badge">{sec.displayName}</span>
                          <span className="section-year-tag">{sec.year}</span>
                        </div>
                        <div className="section-top-right">
                          <span className="section-dept-tag">{sec.department}</span>
                          <button
                            type="button"
                            className="sec-delete-btn"
                            onClick={(e) => { e.stopPropagation(); setShowDeleteConfirm(sec); }}
                            title="Delete section"
                            aria-label="Delete section"
                          ><Trash2 size={13} /></button>
                        </div>
                      </div>

                      <div className="section-mini-metrics">
                        <div className="sec-mini-cell">
                          <Users size={13} className="sec-mini-icon" />
                          <span className="sec-mini-val">{studentCount}</span>
                          <span className="sec-mini-lbl">Student{studentCount === 1 ? '' : 's'}</span>
                        </div>
                        <div className="sec-mini-divider" />
                        <div className="sec-mini-cell">
                          <GraduationCap size={13} className="sec-mini-icon" />
                          <span className="sec-mini-val">{facultyCount}</span>
                          <span className="sec-mini-lbl">Faculty</span>
                        </div>
                      </div>

                      <div className="sec-action-bar">
                        <button
                          type="button"
                          className="btn-sec-action btn-sec-analysis"
                          onClick={(e) => { e.stopPropagation(); handleOpenSectionAnalytics(sec, 'overview'); }}
                          title="View Section Analysis"
                        >
                          <BarChart3 size={13} />
                          <span>Analysis</span>
                        </button>
                        <button
                          type="button"
                          className="btn-sec-action btn-sec-tt"
                          onClick={(e) => { e.stopPropagation(); onNavigateTab && onNavigateTab('timetable', sec); }}
                          title="Setup Timetable"
                        >
                          <Calendar size={13} />
                          <span>Timetable</span>
                        </button>
                        <button
                          type="button"
                          className="btn-sec-action btn-sec-fac"
                          onClick={(e) => handleSectionFacultyClick(e, sec, assignedFaculty)}
                          title={facultyCount === 1 ? `Open ${assignedFaculty[0].name}'s Profile` : 'View Section Faculty'}
                        >
                          <GraduationCap size={13} />
                          <span>Faculty</span>
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SECTION ANALYTICS MODAL */}
      {selectedAnalyticsSection && (
        <SectionAnalytics
          key={`${selectedAnalyticsSection.id}_${analyticsInitialTab}`}
          section={selectedAnalyticsSection}
          initialTab={analyticsInitialTab}
          adminCollegeCode={adminCollegeCode}
          onClose={() => setSelectedAnalyticsSection(null)}
          onNavigateTab={onNavigateTab}
          onEditTeacherAllocations={onEditTeacherAllocations}
        />
      )}

      {/* FACULTY PROFILE MODAL */}
      {selectedFacultyProfile && (
        <FacultyProfileModal
          teacher={selectedFacultyProfile}
          adminCollegeCode={adminCollegeCode}
          onClose={() => setSelectedFacultyProfile(null)}
          onEditAllocations={
            onEditTeacherAllocations
              ? (t) => {
                  setSelectedFacultyProfile(null);
                  onEditTeacherAllocations(t);
                }
              : undefined
          }
        />
      )}

      {/* ADD SECTION MODAL */}
      <AnimatePresence>
        {showAddModal && (
          <div className="modal-overlay">
            <motion.div
              className="sec-modal-content"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
            >
              <div className="modal-header">
                <h2>
                  <Building2 size={18} />
                  <span>Create New Section</span>
                </h2>
                <button className="close-btn" onClick={() => setShowAddModal(false)} aria-label="Close">
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleAddSection} className="modal-form">
                {/* Preview */}
                <div className="section-preview-box">
                  <span className="preview-label">SECTION PREVIEW:</span>
                  <div className="preview-name">
                    {scopedDept || newSection.department}-{newSection.sectionLetter}
                    <span className="preview-year"> — {newSection.year}</span>
                  </div>
                </div>

                <div className="form-row-2">
                  <div className="form-group">
                    <label>Department *</label>
                    <select
                      className="modal-select"
                      value={scopedDept || newSection.department}
                      disabled={Boolean(scopedDept)}
                      onChange={e => setNewSection({ ...newSection, department: e.target.value })}
                    >
                      {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Section Letter *</label>
                    <select
                      className="modal-select"
                      value={newSection.sectionLetter}
                      onChange={e => setNewSection({ ...newSection, sectionLetter: e.target.value })}
                    >
                      {SECTION_LETTERS.map(l => <option key={l} value={l}>Section {l}</option>)}
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label>Academic Year *</label>
                  <div className="year-chips">
                    {YEARS.map(y => (
                      <button
                        key={y}
                        type="button"
                        className={`chip-toggle ${newSection.year === y ? 'sec-selected' : ''}`}
                        onClick={() => setNewSection({ ...newSection, year: y })}
                      >{y}</button>
                    ))}
                  </div>
                </div>

                <div className="modal-actions">
                  <button type="button" className="btn-cancel" onClick={() => setShowAddModal(false)}>Cancel</button>
                  <button type="submit" className="btn-submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Creating...' : (
                      <>
                        <Check size={15} /> Create Section
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DELETE CONFIRM MODAL */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <div className="modal-overlay">
            <motion.div
              className="sec-modal-content confirm-modal"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
            >
              <div className="confirm-icon"><AlertTriangle size={34} color="var(--warning-color)" /></div>
              <h3>Delete Section {showDeleteConfirm.displayName}?</h3>
              <p>
                Students assigned to this section will NOT be deleted, but will lose their section assignment.
                This action cannot be undone.
              </p>
              <div className="modal-actions">
                <button className="btn-cancel" onClick={() => setShowDeleteConfirm(null)}>Cancel</button>
                <button className="btn-delete-confirm" onClick={() => handleDeleteSection(showDeleteConfirm)}>
                  <Trash2 size={14} /> Delete Section
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default SectionManager;
