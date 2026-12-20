import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart3,
  FileText,
  Megaphone,
  Footprints,
  Sparkles,
  Briefcase,
  Star,
  CheckCircle2,
  Trash2,
  ExternalLink,
  Save,
  Send,
  XCircle,
  ImagePlus,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  subscribeSubjectMidMarks,
  saveMidMarksBatch,
  createAssignment,
  reviewAssignmentSubmission,
  publishCircular,
  compressCircularImage,
  reviewOutingPass,
  publishOpportunity,
  createAiEvent,
  deleteCampusDoc,
  pushCampusNotification,
  computeWeightedInternal,
  formatShortDate,
} from '../utils/campusService';
import './WebCampusTools.css';

const TOOL_BUTTONS = [
  { id: 'midMarks', label: 'Mid Marks', Icon: BarChart3, tone: 'amber' },
  { id: 'assignments', label: 'Assignments', Icon: FileText, tone: 'red' },
  { id: 'circulars', label: 'Circulars', Icon: Megaphone, tone: 'blue' },
  { id: 'outings', label: 'Outings', Icon: Footprints, tone: 'green' },
  { id: 'aiAwareness', label: 'AI Awareness', Icon: Sparkles, tone: 'purple' },
  { id: 'careers', label: 'Internships & Jobs', Icon: Briefcase, tone: 'cyan' },
  { id: 'feedback', label: 'Feedback', Icon: Star, tone: 'amber' },
];

const WebCampusTools = ({
  activeTool = 'midMarks',
  onSelectTool,
  hideNavStrip = false,
  actorRole = 'teacher',
  actorFallbackName = 'Faculty',
  collegeCode,
  teacher,
  classCards = [],
  assignments = [],
  submissions = [],
  circulars = [],
  outings = [],
  opportunities = [],
  applications = [],
  aiEvents = [],
  aiRegistrations = [],
  feedbacks = [],
}) => {
  const [selectedClassKey, setSelectedClassKey] = useState('');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);

  // Mid Marks
  const [midRows, setMidRows] = useState([]);
  const [midEdits, setMidEdits] = useState({});
  const [midSemester, setMidSemester] = useState('Sem 1');

  // Assignments
  const [assignTitle, setAssignTitle] = useState('');
  const [assignDue, setAssignDue] = useState('');
  const [assignDesc, setAssignDesc] = useState('');
  const [scoreMap, setScoreMap] = useState({});

  // Circulars
  const [circCat, setCircCat] = useState('Academic');
  const [circTitle, setCircTitle] = useState('');
  const [circBody, setCircBody] = useState('');
  const [circImageUrl, setCircImageUrl] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [imgError, setImgError] = useState('');
  const [previewCircular, setPreviewCircular] = useState(null);

  // Careers
  const [oppType, setOppType] = useState('internship');
  const [oppOrg, setOppOrg] = useState('');
  const [oppRole, setOppRole] = useState('');
  const [oppMeta, setOppMeta] = useState('');
  const [oppMinAtt, setOppMinAtt] = useState('75');
  const [oppMinCgpa, setOppMinCgpa] = useState('0');

  // AI Awareness
  const [aiTag, setAiTag] = useState('Workshop');
  const [aiTitle, setAiTitle] = useState('');
  const [aiSub, setAiSub] = useState('');
  const [aiDate, setAiDate] = useState('');
  const [aiVenue, setAiVenue] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const activeClass = useMemo(() => {
    if (classCards.length === 0) return null;
    return classCards.find((c) => c.key === selectedClassKey) || classCards[0];
  }, [classCards, selectedClassKey]);

  useEffect(() => {
    if (activeTool !== 'midMarks' || !collegeCode || !activeClass) {
      return undefined;
    }
    return subscribeSubjectMidMarks(
      collegeCode,
      activeClass.subject,
      activeClass.section,
      setMidRows,
      midSemester,
      activeClass.year
    );
  }, [activeTool, collegeCode, activeClass, midSemester]);

  const midByRoll = useMemo(() => {
    const map = {};
    midRows.forEach((m) => {
      const r = String(m.rollNo || m.studentId || '').toUpperCase().trim();
      if (r) map[r] = m;
    });
    return map;
  }, [midRows]);

  const pendingOutingsCount = outings.filter((o) => o.status === 'Pending').length;
  const classAssignments = useMemo(() => {
    if (!activeClass) return assignments;
    return assignments.filter(
      (a) =>
        String(a.subject || '').toLowerCase().trim() ===
        activeClass.subject.toLowerCase().trim()
    );
  }, [assignments, activeClass]);

  const avgRating = useMemo(() => {
    if (feedbacks.length === 0) return '—';
    const avg = feedbacks.reduce((s, f) => s + (Number(f.rating) || 0), 0) / feedbacks.length;
    return `${avg.toFixed(1)} / 5`;
  }, [feedbacks]);

  const updateMidEdit = (roll, field, val) => {
    const clean = val.replace(/[^0-9.]/g, '');
    setMidEdits((prev) => ({
      ...prev,
      [roll]: { ...(prev[roll] || {}), [field]: clean },
    }));
  };

  const handleSaveMids = async () => {
    if (!collegeCode || !activeClass || !activeClass.studentRoster?.length) return;
    setBusy(true);
    try {
      const entries = activeClass.studentRoster.map((st) => {
        const roll = String(st.rollNo || st.collegeId || st.id).toUpperCase().trim();
        const existing = midByRoll[roll] || {};
        const edited = midEdits[roll] || {};
        return {
          rollNo: roll,
          studentId: st.id || roll,
          studentName: st.name || 'Student',
          mid1: edited.mid1 !== undefined ? edited.mid1 : existing.mid1 ?? '',
          mid2: edited.mid2 !== undefined ? edited.mid2 : existing.mid2 ?? '',
        };
      });

      await saveMidMarksBatch({
        collegeCode,
        subject: activeClass.subject,
        section: activeClass.section,
        year: activeClass.year,
        semester: midSemester,
        teacherId: teacher?.collegeId || teacher?.uid || '',
        teacherName: teacher?.name || 'Faculty',
        entries,
      });

      setMidEdits({});
      showToast(`Saved Mid Marks for Sec ${activeClass.section} (${activeClass.year} • ${midSemester})`);
    } finally {
      setBusy(false);
    }
  };

  const handlePostAssignment = async (e) => {
    e.preventDefault();
    if (!collegeCode || !activeClass || !assignTitle.trim()) return;
    setBusy(true);
    try {
      await createAssignment({
        collegeCode,
        department: activeClass.department || teacher?.department || 'CSE',
        year: activeClass.year,
        section: activeClass.section,
        subject: activeClass.subject,
        title: assignTitle,
        description: assignDesc,
        dueDate: assignDue.trim() || 'Upcoming',
        teacherId: teacher?.collegeId || teacher?.uid || '',
        teacherName: teacher?.name || 'Faculty',
      });
      await pushCampusNotification({
        collegeCode,
        recipientRole: 'student',
        title: `New Assignment • ${activeClass.subject}`,
        message: `${assignTitle.trim()} (Sec ${activeClass.section}) • Due: ${assignDue.trim() || 'Upcoming'}`,
        type: 'info',
        subject: activeClass.subject,
        section: activeClass.section,
      });
      setAssignTitle('');
      setAssignDue('');
      setAssignDesc('');
      showToast(`Assignment posted to Sec ${activeClass.section}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCircularFileChange = async (file) => {
    if (!file) return;
    setImgError('');
    setUploadingImg(true);
    try {
      const compressed = await compressCircularImage(file);
      setCircImageUrl(compressed);
      if (!circTitle.trim() && file.name) {
        const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        if (cleanName) setCircTitle(cleanName.slice(0, 60));
      }
    } catch (err) {
      setImgError(err?.message || 'Unable to process image.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handlePublishCircular = async (e) => {
    e.preventDefault();
    if (!collegeCode || (!circTitle.trim() && !circImageUrl)) return;
    setBusy(true);
    try {
      await publishCircular({
        collegeCode,
        title: circTitle,
        body: circBody,
        imageUrl: circImageUrl,
        category: circCat,
        postedBy: teacher?.name || actorFallbackName,
        postedByRole: actorRole,
      });
      setCircTitle('');
      setCircBody('');
      setCircImageUrl('');
      setImgError('');
      showToast('Circular published live to students');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishOpportunity = async (e) => {
    e.preventDefault();
    if (!collegeCode || !oppOrg.trim() || !oppRole.trim()) return;
    setBusy(true);
    try {
      await publishOpportunity({
        collegeCode,
        type: oppType,
        org: oppOrg,
        role: oppRole,
        meta: oppMeta,
        minAttendance: parseFloat(oppMinAtt) || 0,
        minCgpa: parseFloat(oppMinCgpa) || 0,
        postedBy: teacher?.name || actorFallbackName,
      });
      setOppOrg('');
      setOppRole('');
      setOppMeta('');
      showToast(`${oppType === 'internship' ? 'Internship' : 'Job Drive'} published`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAiEvent = async (e) => {
    e.preventDefault();
    if (!collegeCode || !aiTitle.trim()) return;
    setBusy(true);
    try {
      await createAiEvent({
        collegeCode,
        title: aiTitle,
        sub: aiSub,
        tag: aiTag,
        date: aiDate,
        venue: aiVenue,
        postedBy: teacher?.name || actorFallbackName,
      });
      setAiTitle('');
      setAiSub('');
      setAiDate('');
      setAiVenue('');
      showToast('AI workshop scheduled live');
    } finally {
      setBusy(false);
    }
  };

  const renderClassPills = () => {
    if (classCards.length === 0) {
      return (
        <div className="wct-empty glass-card">
          No active classes scheduled for your account. Ask your HOD to assign slots in Timetable Builder.
        </div>
      );
    }
    return (
      <div className="wct-class-pills">
        {classCards.map((c) => {
          const isSel = activeClass?.key === c.key;
          return (
            <button
              key={c.key}
              type="button"
              className={`wct-pill ${isSel ? 'active' : ''}`}
              onClick={() => {
                setSelectedClassKey(c.key);
                setMidEdits({});
              }}
            >
              Sec {c.section} ({c.year}) • {c.subject}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="wct-wrap">
      {toast ? (
        <div className="wct-toast">
          <CheckCircle2 size={16} />
          <span>{toast}</span>
        </div>
      ) : null}

      {!hideNavStrip && (
        <div className="wct-nav-strip glass-card">
          {TOOL_BUTTONS.map(({ id, label, Icon, tone }) => {
            const isActive = activeTool === id;
            const badge =
              id === 'outings' && pendingOutingsCount > 0
                ? pendingOutingsCount
                : id === 'assignments' && assignments.length > 0
                ? assignments.length
                : id === 'circulars' && circulars.length > 0
                ? circulars.length
                : 0;
            return (
              <button
                key={id}
                type="button"
                className={`wct-nav-btn ${isActive ? 'active' : ''}`}
                onClick={() => onSelectTool?.(id)}
              >
                <span className={`wct-nav-icon tone-${tone}`}>
                  <Icon size={15} />
                </span>
                <span>{label}</span>
                {badge > 0 ? <span className="wct-nav-badge">{badge}</span> : null}
              </button>
            );
          })}
        </div>
      )}

      {/* 1. MID MARKS */}
      {activeTool === 'midMarks' && (
        <div className="wct-panel">
          {renderClassPills()}
          {activeClass && (
            <div className="wct-card glass-card">
              <div className="wct-card-head">
                <div>
                  <h3>
                    Mid Marks Entry — Sec {activeClass.section} ({activeClass.year} • {midSemester})
                  </h3>
                  <p>
                    {activeClass.subject} — Enter Mid 1 &amp; Mid 2 marks out of 30 cleanly by Year &amp; Semester.
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <select
                    className="input-field"
                    style={{ width: 'auto', minWidth: 115, padding: '8px 34px 8px 12px', fontSize: '0.82rem' }}
                    value={midSemester}
                    onChange={(e) => {
                      setMidSemester(e.target.value);
                      setMidEdits({});
                    }}
                    aria-label="Semester"
                  >
                    <option value="Sem 1">Sem 1</option>
                    <option value="Sem 2">Sem 2</option>
                  </select>
                  <button
                    type="button"
                    className="btn-primary wct-primary-btn"
                    onClick={handleSaveMids}
                    disabled={busy || activeClass.studentRoster.length === 0}
                  >
                    <Save size={15} />
                    <span>{busy ? 'Saving...' : 'Save Mid Marks'}</span>
                  </button>
                </div>
              </div>

              {activeClass.studentRoster.length === 0 ? (
                <div className="wct-empty">No students found in Section {activeClass.section}.</div>
              ) : (
                <div className="tdc-roster-table-wrap">
                  <table className="tdc-roster-table">
                    <thead>
                      <tr>
                        <th>Roll No</th>
                        <th>Student Name</th>
                        <th>Mid 1 (/30)</th>
                        <th>Mid 2 (/30)</th>
                        <th>Internal (80/20)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeClass.studentRoster.map((st) => {
                        const roll = String(st.rollNo || st.collegeId || st.id).toUpperCase().trim();
                        const ex = midByRoll[roll] || {};
                        const ed = midEdits[roll] || {};
                        const v1 = ed.mid1 !== undefined ? ed.mid1 : ex.mid1 ?? '';
                        const v2 = ed.mid2 !== undefined ? ed.mid2 : ex.mid2 ?? '';
                        const internal = computeWeightedInternal(v1, v2, 30);
                        return (
                          <tr key={roll}>
                            <td>
                              <span className="tdc-roll-tag">{roll}</span>
                            </td>
                            <td className="tdc-stu-name">{st.name}</td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                max="30"
                                className="input-field wct-score-input"
                                placeholder="—"
                                value={v1}
                                onChange={(e) => updateMidEdit(roll, 'mid1', e.target.value)}
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                max="30"
                                className="input-field wct-score-input"
                                placeholder="—"
                                value={v2}
                                onChange={(e) => updateMidEdit(roll, 'mid2', e.target.value)}
                              />
                            </td>
                            <td>
                              <span
                                className={`tdc-status-tag ${
                                  internal === null ? 'base' : internal >= 18 ? 'good' : 'risk'
                                }`}
                              >
                                {internal !== null ? `${internal} / 30` : 'Pending'}
                              </span>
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

      {/* 2. ASSIGNMENTS */}
      {activeTool === 'assignments' && (
        <div className="wct-panel">
          {renderClassPills()}
          <div className="wct-two-col">
            {activeClass && (
              <form className="wct-card glass-card wct-form" onSubmit={handlePostAssignment}>
                <h3>Post Assignment • Sec {activeClass.section}</h3>
                <p>Publishes directly to {activeClass.subject} students and triggers an alert.</p>
                <label className="wct-label">Title</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="e.g. Lab Record 3: Deadlocks"
                  value={assignTitle}
                  onChange={(e) => setAssignTitle(e.target.value)}
                  required
                />
                <label className="wct-label">Due Date</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="e.g. Friday, 5:00 PM"
                  value={assignDue}
                  onChange={(e) => setAssignDue(e.target.value)}
                />
                <label className="wct-label">Instructions</label>
                <textarea
                  rows={3}
                  className="input-field wct-textarea"
                  placeholder="Assignment details or rubric..."
                  value={assignDesc}
                  onChange={(e) => setAssignDesc(e.target.value)}
                />
                <button
                  type="submit"
                  className="btn-primary wct-primary-btn"
                  disabled={busy || !assignTitle.trim()}
                >
                  <Send size={15} />
                  <span>{busy ? 'Publishing...' : 'Publish Assignment'}</span>
                </button>
              </form>
            )}

            <div className="wct-list-col">
              {classAssignments.length === 0 ? (
                <div className="wct-card glass-card wct-empty">
                  No assignments posted yet for this subject.
                </div>
              ) : (
                classAssignments.map((a) => {
                  const aSubs = submissions.filter((s) => s.assignmentId === a.id);
                  return (
                    <div key={a.id} className="wct-card glass-card">
                      <div className="wct-item-top">
                        <div>
                          <div className="wct-item-tag">
                            {a.subject} • Sec {a.section} • Due {a.dueDate || 'Upcoming'}
                          </div>
                          <h4 className="wct-item-title">{a.title}</h4>
                          {a.description ? <p className="wct-item-body">{a.description}</p> : null}
                        </div>
                        <button
                          type="button"
                          className="wct-icon-del"
                          onClick={() => deleteCampusDoc('campus_assignments', a.id)}
                          title="Delete Assignment"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      <div className="wct-sub-header">
                        {aSubs.length} Student Submission{aSubs.length === 1 ? '' : 's'}
                      </div>
                      {aSubs.map((s) => (
                        <div key={s.id} className="wct-sub-row">
                          <div className="wct-sub-info">
                            <strong>
                              {s.studentName} ({s.rollNo})
                            </strong>
                            {s.note ? <span>{s.note}</span> : null}
                            {s.link ? (
                              <a href={s.link} target="_blank" rel="noreferrer" className="wct-link">
                                <ExternalLink size={12} /> Open Attachment
                              </a>
                            ) : null}
                          </div>
                          {s.status === 'Reviewed' ? (
                            <span className="tdc-status-tag good">
                              Reviewed{s.score ? ` (${s.score})` : ''}
                            </span>
                          ) : (
                            <div className="wct-review-actions">
                              <input
                                type="text"
                                className="input-field wct-grade-in"
                                placeholder="Marks e.g. 10/10"
                                value={scoreMap[s.id] || ''}
                                onChange={(e) =>
                                  setScoreMap((prev) => ({ ...prev, [s.id]: e.target.value }))
                                }
                              />
                              <button
                                type="button"
                                className="wct-approve-btn"
                                onClick={() =>
                                  reviewAssignmentSubmission(s.id, 'Reviewed', scoreMap[s.id] || '')
                                }
                              >
                                <CheckCircle2 size={14} /> Mark Reviewed
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. CIRCULARS */}
      {activeTool === 'circulars' && (
        <div className="wct-two-col">
          <form className="wct-card glass-card wct-form" onSubmit={handlePublishCircular}>
            <h3>Post Circular Image / Notice</h3>
            <p>Upload a notice photo or scan — appears instantly in Student Mobile Circulars.</p>
            <div className="wct-chip-row">
              {['Academic', 'Exam', 'Urgent', 'Event'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`tdc-filter-chip ${circCat === cat ? 'active' : ''}`}
                  onClick={() => setCircCat(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>

            <label className="wct-label">Circular Image (Photo / Scan)</label>
            {circImageUrl ? (
              <div className="wct-upload-preview">
                <img src={circImageUrl} alt="Circular preview" className="wct-upload-thumb" />
                <button
                  type="button"
                  className="wct-upload-remove"
                  onClick={() => setCircImageUrl('')}
                  title="Remove image"
                >
                  <X size={14} /> Remove
                </button>
              </div>
            ) : (
              <label
                className="wct-upload-zone"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer?.files?.[0];
                  if (f) handleCircularFileChange(f);
                }}
              >
                <input
                  type="file"
                  accept="image/*"
                  className="wct-file-hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleCircularFileChange(f);
                    e.target.value = '';
                  }}
                />
                <ImagePlus size={24} className="wct-upload-ico" />
                <span className="wct-upload-title">
                  {uploadingImg ? 'Preparing image...' : 'Click or drop circular image here'}
                </span>
                <span className="wct-upload-sub">JPG, PNG, WebP • Auto-resized for fast load</span>
              </label>
            )}

            {imgError ? <div className="wct-img-error">{imgError}</div> : null}

            <label className="wct-label">Caption / Title (Optional)</label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g. Exam Fee Notification"
              value={circTitle}
              onChange={(e) => setCircTitle(e.target.value)}
            />
            <label className="wct-label">Note (Optional)</label>
            <textarea
              rows={2}
              className="input-field wct-textarea"
              placeholder="Optional short note..."
              value={circBody}
              onChange={(e) => setCircBody(e.target.value)}
            />
            <button
              type="submit"
              className="btn-primary wct-primary-btn"
              disabled={busy || uploadingImg || (!circTitle.trim() && !circImageUrl)}
            >
              <Megaphone size={15} />
              <span>{busy ? 'Publishing...' : 'Publish Circular'}</span>
            </button>
          </form>

          <div className="wct-list-col">
            {circulars.length === 0 ? (
              <div className="wct-card glass-card wct-empty">No circulars published yet.</div>
            ) : (
              circulars.map((c) => (
                <div key={c.id} className="wct-card glass-card">
                  <div className="wct-item-top">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="wct-item-tag">
                        {c.category || 'Academic'} • {formatShortDate(c.createdAtMs)} • By {c.postedBy || 'Faculty'}
                      </div>
                      <h4 className="wct-item-title">{c.title}</h4>
                      {c.body ? <p className="wct-item-body">{c.body}</p> : null}
                    </div>
                    <button
                      type="button"
                      className="wct-icon-del"
                      onClick={() => deleteCampusDoc('campus_circulars', c.id)}
                      title="Delete Circular"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  {c.imageUrl ? (
                    <button
                      type="button"
                      className="wct-circ-img-btn"
                      onClick={() => setPreviewCircular(c)}
                    >
                      <img src={c.imageUrl} alt={c.title} className="wct-circ-img" />
                      <span className="wct-circ-zoom">
                        <ZoomIn size={13} /> View Full Circular
                      </span>
                    </button>
                  ) : null}
                </div>
              ))
            )}
          </div>

          {previewCircular && (
            <div className="wct-lightbox" onClick={() => setPreviewCircular(null)}>
              <div className="wct-lightbox-card" onClick={(e) => e.stopPropagation()}>
                <div className="wct-lightbox-head">
                  <div>
                    <div className="wct-item-tag">
                      {previewCircular.category || 'Academic'} • By {previewCircular.postedBy || 'College Admin'}
                    </div>
                    <h4 className="wct-item-title">{previewCircular.title}</h4>
                  </div>
                  <button
                    type="button"
                    className="wct-lightbox-close"
                    onClick={() => setPreviewCircular(null)}
                    aria-label="Close preview"
                  >
                    <X size={16} />
                  </button>
                </div>
                <img
                  src={previewCircular.imageUrl}
                  alt={previewCircular.title}
                  className="wct-lightbox-img"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. OUTINGS */}
      {activeTool === 'outings' && (
        <div className="wct-list-col">
          {outings.length === 0 ? (
            <div className="wct-card glass-card wct-empty">
              No student outing / gate pass requests submitted yet.
            </div>
          ) : (
            outings.map((o) => (
              <div key={o.id} className="wct-card glass-card">
                <div className="wct-outing-row">
                  <div>
                    <div className="wct-item-tag">
                      Pass {o.passCode} • {o.date} • {o.slot}
                    </div>
                    <h4 className="wct-item-title">
                      {o.studentName} ({o.rollNo})
                    </h4>
                    <p className="wct-item-body">{o.reason}</p>
                  </div>

                  <div className="wct-outing-actions">
                    <span
                      className={`tdc-status-tag ${
                        o.status === 'Approved' ? 'good' : o.status === 'Rejected' ? 'crit' : 'risk'
                      }`}
                    >
                      {o.status}
                    </span>
                    {o.status === 'Pending' && (
                      <>
                        <button
                          type="button"
                          className="wct-reject-btn"
                          onClick={() => {
                            reviewOutingPass({
                              outing: o,
                              status: 'Rejected',
                              reviewerName: teacher?.name || 'Faculty',
                            });
                            showToast(`Rejected outing for ${o.studentName}`);
                          }}
                        >
                          <XCircle size={14} /> Reject
                        </button>
                        <button
                          type="button"
                          className="wct-approve-btn"
                          onClick={() => {
                            reviewOutingPass({
                              outing: o,
                              status: 'Approved',
                              reviewerName: teacher?.name || 'Faculty',
                            });
                            showToast(`Approved outing pass for ${o.studentName}`);
                          }}
                        >
                          <CheckCircle2 size={14} /> Approve Pass
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 5. AI AWARENESS */}
      {activeTool === 'aiAwareness' && (
        <div className="wct-two-col">
          <form className="wct-card glass-card wct-form" onSubmit={handleCreateAiEvent}>
            <h3>Schedule AI Workshop / Session</h3>
            <p>Students can RSVP with 1 tap right inside Mobile AI Awareness.</p>
            <div className="wct-chip-row">
              {['Workshop', 'Seminar', 'Bootcamp'].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className={`tdc-filter-chip ${aiTag === tag ? 'active' : ''}`}
                  onClick={() => setAiTag(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
            <label className="wct-label">Session Title</label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g. Prompt Engineering & RAG Lab"
              value={aiTitle}
              onChange={(e) => setAiTitle(e.target.value)}
              required
            />
            <label className="wct-label">Topic Summary</label>
            <input
              type="text"
              className="input-field"
              placeholder="Hands-on LLM workflow session..."
              value={aiSub}
              onChange={(e) => setAiSub(e.target.value)}
            />
            <div className="wct-grid-2">
              <div>
                <label className="wct-label">Date &amp; Time</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="Saturday, 10 AM"
                  value={aiDate}
                  onChange={(e) => setAiDate(e.target.value)}
                />
              </div>
              <div>
                <label className="wct-label">Venue / Lab</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="CS Seminar Hall"
                  value={aiVenue}
                  onChange={(e) => setAiVenue(e.target.value)}
                />
              </div>
            </div>
            <button
              type="submit"
              className="btn-primary wct-primary-btn"
              disabled={busy || !aiTitle.trim()}
            >
              <Sparkles size={15} />
              <span>{busy ? 'Scheduling...' : 'Publish AI Session'}</span>
            </button>
          </form>

          <div className="wct-list-col">
            {aiEvents.length === 0 ? (
              <div className="wct-card glass-card wct-empty">No AI sessions scheduled yet.</div>
            ) : (
              aiEvents.map((ev) => {
                const count = aiRegistrations.filter((r) => r.eventId === ev.id).length;
                return (
                  <div key={ev.id} className="wct-card glass-card">
                    <div className="wct-item-top">
                      <div>
                        <div className="wct-item-tag">
                          {ev.tag} • {count} RSVP{count === 1 ? '' : 's'}
                        </div>
                        <h4 className="wct-item-title">{ev.title}</h4>
                        {ev.sub ? <p className="wct-item-body">{ev.sub}</p> : null}
                        {ev.date || ev.venue ? (
                          <div className="wct-meta-line">
                            {[ev.date, ev.venue].filter(Boolean).join(' • ')}
                          </div>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        className="wct-icon-del"
                        onClick={() => deleteCampusDoc('campus_ai_events', ev.id)}
                        title="Delete Event"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 6. INTERNSHIPS & JOBS */}
      {activeTool === 'careers' && (
        <div className="wct-two-col">
          <form className="wct-card glass-card wct-form" onSubmit={handlePublishOpportunity}>
            <h3>Post Internship / Placement Drive</h3>
            <p>Eligibility filters are checked live against student attendance and CGPA.</p>
            <div className="wct-chip-row">
              {[
                { id: 'internship', label: 'Internship' },
                { id: 'job', label: 'Placement Job' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`tdc-filter-chip ${oppType === t.id ? 'active' : ''}`}
                  onClick={() => setOppType(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <label className="wct-label">Company / Organization</label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g. Infosys / Razorpay"
              value={oppOrg}
              onChange={(e) => setOppOrg(e.target.value)}
              required
            />
            <label className="wct-label">Role</label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g. Full-Stack Engineering Intern"
              value={oppRole}
              onChange={(e) => setOppRole(e.target.value)}
              required
            />
            <label className="wct-label">Package / Stipend &amp; Location</label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g. ₹25,000/mo • Hyderabad / Remote"
              value={oppMeta}
              onChange={(e) => setOppMeta(e.target.value)}
            />
            <div className="wct-grid-2">
              <div>
                <label className="wct-label">Min Attendance %</label>
                <input
                  type="number"
                  className="input-field"
                  value={oppMinAtt}
                  onChange={(e) => setOppMinAtt(e.target.value)}
                />
              </div>
              <div>
                <label className="wct-label">Min CGPA</label>
                <input
                  type="number"
                  step="0.1"
                  className="input-field"
                  value={oppMinCgpa}
                  onChange={(e) => setOppMinCgpa(e.target.value)}
                />
              </div>
            </div>
            <button
              type="submit"
              className="btn-primary wct-primary-btn"
              disabled={busy || !oppOrg.trim() || !oppRole.trim()}
            >
              <Briefcase size={15} />
              <span>{busy ? 'Publishing...' : 'Publish Drive'}</span>
            </button>
          </form>

          <div className="wct-list-col">
            {opportunities.length === 0 ? (
              <div className="wct-card glass-card wct-empty">No internships or jobs posted yet.</div>
            ) : (
              opportunities.map((o) => {
                const oApps = applications.filter((a) => a.opportunityId === o.id);
                return (
                  <div key={o.id} className="wct-card glass-card">
                    <div className="wct-item-top">
                      <div>
                        <div className="wct-item-tag">
                          {o.type === 'job' ? 'Placement Job' : 'Internship'} • {o.org} • {oApps.length} applicant{oApps.length === 1 ? '' : 's'}
                        </div>
                        <h4 className="wct-item-title">{o.role}</h4>
                        {o.meta ? <p className="wct-item-body">{o.meta}</p> : null}
                        <div className="wct-meta-line">
                          Criteria: Min Att {o.minAttendance || 0}% • Min CGPA {o.minCgpa || 0}
                          {o.postedBy ? ` • Posted by ${o.postedBy}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="wct-icon-del"
                        onClick={() => deleteCampusDoc('campus_opportunities', o.id)}
                        title="Delete Drive"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    {oApps.length > 0 && (
                      <>
                        <div className="wct-sub-header">Applicants ({oApps.length})</div>
                        {oApps.map((app) => (
                          <div key={app.id} className="wct-sub-row">
                            <div className="wct-sub-info">
                              <strong>
                                {app.studentName} ({app.rollNo})
                              </strong>
                              <span>
                                {[
                                  app.department,
                                  app.section ? `Sec ${app.section}` : '',
                                  app.attendancePct !== undefined ? `Att ${app.attendancePct}%` : '',
                                  app.cgpa && app.cgpa !== '—' ? `CGPA ${app.cgpa}` : '',
                                ]
                                  .filter(Boolean)
                                  .join(' • ')}
                              </span>
                              {app.note ? <span>Note: {app.note}</span> : null}
                            </div>
                            <span className="tdc-status-tag good">{app.status || 'Applied'}</span>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 7. FEEDBACK */}
      {activeTool === 'feedback' && (
        <div className="wct-panel">
          <div className="wct-card glass-card wct-feedback-summary">
            <div>
              <div className="wct-item-tag">Student Feedback Average</div>
              <div className="wct-rating-big">{avgRating}</div>
            </div>
            <span className="tdc-status-tag good">
              {feedbacks.length} review{feedbacks.length === 1 ? '' : 's'} submitted
            </span>
          </div>

          {feedbacks.length === 0 ? (
            <div className="wct-card glass-card wct-empty">No student feedback submitted yet.</div>
          ) : (
            <div className="wct-feedback-grid">
              {feedbacks.map((f) => (
                <div key={f.id} className="wct-card glass-card">
                  <div className="wct-item-top">
                    <div className="wct-item-tag">
                      {f.category}
                      {f.subject ? ` • ${f.subject}` : ''}
                    </div>
                    <span className="wct-star-pill">{f.rating}/5 ★</span>
                  </div>
                  {f.comment ? <p className="wct-item-body">{f.comment}</p> : null}
                  <div className="wct-meta-line">
                    {f.studentName} • {formatShortDate(f.createdAtMs)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default WebCampusTools;
