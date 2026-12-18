import React, { useState, useMemo, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  FileSpreadsheet,
  Upload,
  Download,
  X,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Users,
  RefreshCw,
} from 'lucide-react';
import { db, doc, writeBatch } from '../firebase';
import {
  STANDARD_DEPT_OPTIONS,
  STANDARD_YEAR_OPTIONS,
  detectStudentColumns,
  buildBulkImportPlan,
  parseSpreadsheetBuffer,
  downloadStudentTemplateCsv,
  downloadStudentTemplateXlsx,
} from '../utils/studentImport';
import './StudentBulkImportModal.css';

const SECTION_LETTER_FALLBACKS = ['A', 'B', 'C', 'D', 'E', 'F'];

const normalizeInitialLetter = (rawSec) => {
  const clean = String(rawSec || '').toUpperCase().trim().replace(/^SECTION[\s:-]*/i, '');
  if (!clean) return 'A';
  return clean.includes('-') ? clean.split('-').pop().trim() || 'A' : clean;
};

const StudentBulkImportModal = ({
  isOpen,
  onClose,
  adminCollegeCode,
  lockedDepartment = '',
  initialSection = '',
  initialYear = '',
  sections = [],
  existingStudents = [],
  onImported,
}) => {
  const scopedDept = lockedDepartment ? lockedDepartment.toUpperCase().trim() : '';
  const fileInputRef = useRef(null);

  const [fileName, setFileName] = useState('');
  const [fileBuffer, setFileBuffer] = useState(null);
  const [sheetNames, setSheetNames] = useState([]);
  const [activeSheet, setActiveSheet] = useState('');
  const [headers, setHeaders] = useState([]);
  const [rawRows, setRawRows] = useState([]);
  const [parseError, setParseError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const [columnMap, setColumnMap] = useState({
    rollNo: '',
    name: '',
    department: '',
    section: '',
    year: '',
    password: '',
  });

  const [defaultDepartment, setDefaultDepartment] = useState(scopedDept || 'CSE');
  const [defaultSection, setDefaultSection] = useState(normalizeInitialLetter(initialSection));
  const [defaultYear, setDefaultYear] = useState(
    STANDARD_YEAR_OPTIONS.includes(initialYear) ? initialYear : '1st Year'
  );
  const [passwordMode, setPasswordMode] = useState('default'); // 'default' | 'rollNo'
  const [defaultPassword, setDefaultPassword] = useState('student123');
  const [duplicateMode, setDuplicateMode] = useState('skip'); // 'skip' | 'update'
  const [deptPolicy, setDeptPolicy] = useState('skip_other_dept'); // 'skip_other_dept' | 'assign_to_dept'
  const [autoCreateSections, setAutoCreateSections] = useState(true);
  const [importing, setImporting] = useState(false);

  const resetFileState = () => {
    setFileName('');
    setFileBuffer(null);
    setSheetNames([]);
    setActiveSheet('');
    setHeaders([]);
    setRawRows([]);
    setParseError('');
    setColumnMap({ rollNo: '', name: '', department: '', section: '', year: '', password: '' });
  };

  const loadSheetFromBuffer = async (buffer, targetSheet = '') => {
    const parsed = await parseSpreadsheetBuffer(buffer, targetSheet);
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      throw new Error('No student rows found. Make sure row 1 has column headers like Roll Number, Name, Section, Year.');
    }
    setSheetNames(parsed.sheetNames);
    setActiveSheet(parsed.activeSheet);
    setHeaders(parsed.headers);
    setRawRows(parsed.rows);
    setColumnMap(detectStudentColumns(parsed.headers));
  };

  const handleFilePicked = async (file) => {
    if (!file) return;
    setParseError('');
    const lowerName = file.name.toLowerCase();
    if (!/\.(csv|xlsx|xls)$/.test(lowerName)) {
      setParseError('Unsupported file format. Please upload a .csv, .xlsx, or .xls spreadsheet.');
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      setFileName(file.name);
      setFileBuffer(buffer);
      await loadSheetFromBuffer(buffer);
    } catch (err) {
      resetFileState();
      setParseError(err.message || 'Could not read the spreadsheet.');
    }
  };

  const handleSheetSwitch = async (nextSheet) => {
    if (!fileBuffer || !nextSheet) return;
    setParseError('');
    try {
      await loadSheetFromBuffer(fileBuffer, nextSheet);
    } catch (err) {
      setParseError(err.message || 'Could not parse the selected sheet.');
    }
  };

  const importPlan = useMemo(() => {
    if (rawRows.length === 0) return [];
    return buildBulkImportPlan({
      rows: rawRows,
      columnMap,
      sections,
      existingStudents,
      collegeCode: adminCollegeCode,
      lockedDepartment: scopedDept,
      deptPolicy,
      defaultDepartment: scopedDept || defaultDepartment,
      defaultSection,
      defaultYear,
      passwordMode,
      defaultPassword,
      duplicateMode,
    });
  }, [
    rawRows,
    columnMap,
    sections,
    existingStudents,
    adminCollegeCode,
    scopedDept,
    deptPolicy,
    defaultDepartment,
    defaultSection,
    defaultYear,
    passwordMode,
    defaultPassword,
    duplicateMode,
  ]);

  const summary = useMemo(() => {
    const counts = {
      total: importPlan.length,
      ready: 0,
      update: 0,
      skipExisting: 0,
      otherDept: 0,
      invalid: 0,
      duplicateFile: 0,
    };
    const sectionBuckets = new Map();
    const missingSectionsMap = new Map();

    importPlan.forEach((item) => {
      if (item.status === 'ready') counts.ready += 1;
      else if (item.status === 'update') counts.update += 1;
      else if (item.status === 'skip_existing') counts.skipExisting += 1;
      else if (item.status === 'other_dept') counts.otherDept += 1;
      else if (item.status === 'duplicate_file') counts.duplicateFile += 1;
      else counts.invalid += 1;

      if (item.status === 'ready' || item.status === 'update') {
        const key = `${item.section}||${item.year}`;
        const prev = sectionBuckets.get(key) || {
          section: item.section,
          year: item.year,
          department: item.department,
          sectionLetter: item.sectionLetter,
          sectionId: item.sectionId,
          sectionExists: item.sectionExists,
          count: 0,
        };
        prev.count += 1;
        sectionBuckets.set(key, prev);

        if (!item.sectionExists) {
          missingSectionsMap.set(item.sectionId, prev);
        }
      }
    });

    return {
      ...counts,
      actionable: counts.ready + counts.update,
      buckets: Array.from(sectionBuckets.values()),
      missingSections: Array.from(missingSectionsMap.values()),
    };
  }, [importPlan]);

  if (!isOpen) return null;

  const commitBatchQueue = async (operations) => {
    const MAX_OPS = 350;
    for (let i = 0; i < operations.length; i += MAX_OPS) {
      const batch = writeBatch(db);
      operations.slice(i, i + MAX_OPS).forEach((op) => {
        if (op.type === 'set') {
          if (op.options) batch.set(op.ref, op.data, op.options);
          else batch.set(op.ref, op.data);
        } else if (op.type === 'update') {
          batch.update(op.ref, op.data);
        }
      });
      await batch.commit();
    }
  };

  const handleConfirmImport = async () => {
    if (!adminCollegeCode) {
      setParseError('Missing college code for enrollment.');
      return;
    }
    if (summary.actionable === 0) {
      setParseError('There are no valid rows ready to enroll.');
      return;
    }

    setImporting(true);
    setParseError('');

    try {
      const ops = [];
      const baseTs = Date.now().toString().slice(-6);
      const nowIso = new Date().toISOString();

      // 1. Auto-create any missing sections first so counts and timetables link immediately
      if (autoCreateSections && summary.missingSections.length > 0) {
        summary.missingSections.forEach((sec) => {
          ops.push({
            type: 'set',
            ref: doc(db, 'sections', sec.sectionId),
            data: {
              collegeCode: adminCollegeCode,
              department: sec.department,
              sectionLetter: sec.sectionLetter,
              year: sec.year,
              displayName: sec.section,
              fullLabel: `${sec.section} — ${sec.year}`,
              studentCount: 0,
              createdAt: nowIso,
            },
            options: { merge: true },
          });
        });
      }

      // 2. Enroll new students & update existing ones in /users + /students
      let enrolledCount = 0;
      let updatedCount = 0;

      importPlan.forEach((item, idx) => {
        if (item.status === 'ready') {
          const studentId = `S_${baseTs}_${String(idx + 1).padStart(3, '0')}`;
          ops.push({
            type: 'set',
            ref: doc(db, 'users', studentId),
            data: {
              collegeId: item.rollNo,
              rollNo: item.rollNo,
              password: item.password,
              name: item.name,
              role: 'student',
              department: item.department,
              section: item.section,
              year: item.year,
              collegeCode: adminCollegeCode,
              createdAt: nowIso,
            },
          });
          ops.push({
            type: 'set',
            ref: doc(db, 'students', studentId),
            data: {
              name: item.name,
              rollNo: item.rollNo,
              department: item.department,
              section: item.section,
              year: item.year,
              collegeCode: adminCollegeCode,
            },
          });
          enrolledCount += 1;
        } else if (item.status === 'update' && item.existingId) {
          ops.push({
            type: 'update',
            ref: doc(db, 'users', item.existingId),
            data: {
              name: item.name,
              department: item.department,
              section: item.section,
              year: item.year,
            },
          });
          ops.push({
            type: 'set',
            ref: doc(db, 'students', item.existingId),
            data: {
              name: item.name,
              rollNo: item.rollNo,
              department: item.department,
              section: item.section,
              year: item.year,
              collegeCode: adminCollegeCode,
            },
            options: { merge: true },
          });
          updatedCount += 1;
        }
      });

      await commitBatchQueue(ops);

      const createdSectionsCount = autoCreateSections ? summary.missingSections.length : 0;
      if (onImported) {
        onImported({ enrolledCount, updatedCount, createdSectionsCount });
      }
      resetFileState();
      onClose();
    } catch (err) {
      setParseError('Import failed: ' + err.message);
    } finally {
      setImporting(false);
    }
  };

  const statusBadgeMeta = (status) => {
    switch (status) {
      case 'ready':
        return { label: 'Enroll', cls: 'bulk-status-ready' };
      case 'update':
        return { label: 'Update', cls: 'bulk-status-update' };
      case 'skip_existing':
        return { label: 'Exists (Skip)', cls: 'bulk-status-skip' };
      case 'other_dept':
        return { label: 'Other Dept', cls: 'bulk-status-warn' };
      case 'duplicate_file':
        return { label: 'Dup in File', cls: 'bulk-status-warn' };
      default:
        return { label: 'Invalid', cls: 'bulk-status-error' };
    }
  };

  return (
    <div className="modal-overlay bulk-import-overlay" onClick={onClose}>
      <motion.div
        className="modal-content bulk-import-modal"
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.94, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>
            <FileSpreadsheet size={18} />
            <span>Import Students (CSV / Excel)</span>
            {scopedDept && <span className="bulk-dept-pill">{scopedDept} Dept</span>}
          </h2>
          <button className="close-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="bulk-body">
          {/* Template downloads + Dropzone */}
          <div className="bulk-template-bar">
            <span className="bulk-template-hint">
              Upload `.xlsx`, `.xls`, or `.csv` with Roll Number, Name, Section, Year{!scopedDept ? ', Department' : ''}:
            </span>
            <div className="bulk-template-btns">
              <button
                type="button"
                className="bulk-template-btn"
                onClick={() =>
                  downloadStudentTemplateXlsx({
                    department: scopedDept || defaultDepartment,
                    sectionLetter: defaultSection,
                    year: defaultYear,
                  })
                }
              >
                <Download size={13} /> Sample Excel (.xlsx)
              </button>
              <button
                type="button"
                className="bulk-template-btn"
                onClick={() =>
                  downloadStudentTemplateCsv({
                    department: scopedDept || defaultDepartment,
                    sectionLetter: defaultSection,
                    year: defaultYear,
                  })
                }
              >
                <Download size={13} /> Sample CSV
              </button>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFilePicked(f);
              e.target.value = '';
            }}
          />

          <div
            className={`bulk-dropzone ${isDragging ? 'dragging' : ''} ${fileName ? 'has-file' : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleFilePicked(f);
            }}
          >
            <Upload size={22} className="bulk-drop-icon" />
            <div className="bulk-drop-copy">
              <strong>{fileName || 'Click to choose CSV or Excel file, or drag & drop'}</strong>
              <span>
                {fileName
                  ? `${rawRows.length} data row(s) detected • Click to replace file`
                  : 'Students are automatically assigned to matching Section & Year from sheet columns'}
              </span>
            </div>
            {fileName && (
              <button
                type="button"
                className="bulk-clear-file"
                onClick={(e) => {
                  e.stopPropagation();
                  resetFileState();
                }}
              >
                Clear
              </button>
            )}
          </div>

          {parseError && (
            <div className="bulk-alert error" role="alert">
              <AlertTriangle size={15} />
              <span>{parseError}</span>
            </div>
          )}

          {rawRows.length > 0 && (
            <>
              {/* Column Mapping & Worksheet Selector */}
              <div className="bulk-panel">
                <div className="bulk-panel-head">
                  <h3>Column Mapping</h3>
                  {sheetNames.length > 1 && (
                    <div className="bulk-sheet-picker">
                      <label htmlFor="bulk-sheet-select">Worksheet:</label>
                      <select
                        id="bulk-sheet-select"
                        className="modal-select"
                        value={activeSheet}
                        onChange={(e) => handleSheetSwitch(e.target.value)}
                      >
                        {sheetNames.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="bulk-map-grid">
                  {[
                    { key: 'rollNo', label: 'Roll Number *' },
                    { key: 'name', label: 'Student Name *' },
                    { key: 'section', label: 'Section' },
                    { key: 'year', label: 'Academic Year' },
                    { key: 'department', label: 'Department' },
                    { key: 'password', label: 'Password' },
                  ].map((col) => (
                    <div key={col.key} className="bulk-map-field">
                      <label>{col.label}</label>
                      <select
                        className="modal-select"
                        value={columnMap[col.key] || ''}
                        onChange={(e) =>
                          setColumnMap((prev) => ({ ...prev, [col.key]: e.target.value }))
                        }
                      >
                        <option value="">— Not in file (use default) —</option>
                        {headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Assignment Rules & Defaults */}
              <div className="bulk-panel">
                <div className="bulk-panel-head">
                  <h3>Assignment &amp; Fallback Rules</h3>
                  <span className="bulk-sub-note">Used when a row omits Section, Year, or Password</span>
                </div>

                <div className="bulk-defaults-grid">
                  {!scopedDept && (
                    <div className="bulk-map-field">
                      <label>Fallback Department</label>
                      <select
                        className="modal-select"
                        value={defaultDepartment}
                        onChange={(e) => setDefaultDepartment(e.target.value)}
                      >
                        {STANDARD_DEPT_OPTIONS.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="bulk-map-field">
                    <label>Fallback Section</label>
                    <select
                      className="modal-select"
                      value={defaultSection}
                      onChange={(e) => setDefaultSection(e.target.value)}
                    >
                      {SECTION_LETTER_FALLBACKS.map((l) => (
                        <option key={l} value={l}>Section {l}</option>
                      ))}
                    </select>
                  </div>

                  <div className="bulk-map-field">
                    <label>Fallback Year</label>
                    <select
                      className="modal-select"
                      value={defaultYear}
                      onChange={(e) => setDefaultYear(e.target.value)}
                    >
                      {STANDARD_YEAR_OPTIONS.map((y) => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>

                  <div className="bulk-map-field">
                    <label>Default Password</label>
                    <select
                      className="modal-select"
                      value={passwordMode}
                      onChange={(e) => setPasswordMode(e.target.value)}
                    >
                      <option value="default">Custom ({defaultPassword || 'student123'})</option>
                      <option value="rollNo">Same as Roll Number</option>
                    </select>
                  </div>

                  {passwordMode === 'default' && (
                    <div className="bulk-map-field">
                      <label>Custom Default Password</label>
                      <input
                        type="text"
                        className="modal-text-input"
                        value={defaultPassword}
                        onChange={(e) => setDefaultPassword(e.target.value)}
                        placeholder="student123"
                      />
                    </div>
                  )}

                  <div className="bulk-map-field">
                    <label>If Roll No Already Exists</label>
                    <select
                      className="modal-select"
                      value={duplicateMode}
                      onChange={(e) => setDuplicateMode(e.target.value)}
                    >
                      <option value="skip">Skip existing student</option>
                      <option value="update">Update Section / Year / Dept</option>
                    </select>
                  </div>

                  {scopedDept && summary.otherDept > 0 && (
                    <div className="bulk-map-field">
                      <label>Rows with Other Dept</label>
                      <select
                        className="modal-select"
                        value={deptPolicy}
                        onChange={(e) => setDeptPolicy(e.target.value)}
                      >
                        <option value="skip_other_dept">Skip non-{scopedDept} rows</option>
                        <option value="assign_to_dept">Reassign all into {scopedDept}</option>
                      </select>
                    </div>
                  )}
                </div>

                <label className="bulk-checkbox-row">
                  <input
                    type="checkbox"
                    checked={autoCreateSections}
                    onChange={(e) => setAutoCreateSections(e.target.checked)}
                  />
                  <span>
                    Auto-create missing Sections in {scopedDept || 'college'} if a section in the file does not exist yet
                  </span>
                </label>
              </div>

              {/* Section Assignment Summary */}
              {summary.buckets.length > 0 && (
                <div className="bulk-buckets-wrap">
                  <div className="bulk-buckets-title">
                    <Sparkles size={14} />
                    <span>Auto-Assignment Breakdown</span>
                  </div>
                  <div className="bulk-buckets-pills">
                    {summary.buckets.map((b) => (
                      <div
                        key={`${b.section}-${b.year}`}
                        className={`bulk-bucket-pill ${b.sectionExists ? '' : 'is-new'}`}
                      >
                        <strong>{b.section}</strong>
                        <span>{b.year}</span>
                        <span className="bulk-bucket-count">{b.count}</span>
                        {!b.sectionExists && (
                          <span className="bulk-bucket-new">
                            {autoCreateSections ? 'New Section' : 'Uncreated'}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Status Counters + Preview Table */}
              <div className="bulk-summary-strip">
                <span className="bulk-kpi ready">
                  <CheckCircle2 size={14} /> {summary.ready} New
                </span>
                {summary.update > 0 && (
                  <span className="bulk-kpi update">
                    <RefreshCw size={14} /> {summary.update} Update
                  </span>
                )}
                {summary.skipExisting > 0 && (
                  <span className="bulk-kpi muted">{summary.skipExisting} Already Enrolled</span>
                )}
                {summary.otherDept > 0 && (
                  <span className="bulk-kpi warn">{summary.otherDept} Other Dept</span>
                )}
                {(summary.invalid + summary.duplicateFile) > 0 && (
                  <span className="bulk-kpi error">
                    {summary.invalid + summary.duplicateFile} Invalid / Duplicate
                  </span>
                )}
              </div>

              <div className="bulk-preview-table-wrap">
                <table className="bulk-preview-table">
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Status</th>
                      <th>Roll No</th>
                      <th>Name</th>
                      <th>Dept</th>
                      <th>Assigned Section</th>
                      <th>Year</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importPlan.slice(0, 120).map((item) => {
                      const meta = statusBadgeMeta(item.status);
                      return (
                        <tr key={`${item.rowNum}-${item.rollNo}`}>
                          <td>{item.rowNum}</td>
                          <td>
                            <span className={`bulk-status-pill ${meta.cls}`} title={item.statusReason}>
                              {meta.label}
                            </span>
                          </td>
                          <td className="mono">{item.rollNo || '—'}</td>
                          <td>{item.name || '—'}</td>
                          <td>{item.department}</td>
                          <td><strong>{item.section}</strong></td>
                          <td>{item.year}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {importPlan.length > 120 && (
                  <div className="bulk-preview-more">
                    Showing first 120 of {importPlan.length} rows — all {summary.actionable} valid rows will be processed.
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-cancel" onClick={onClose} disabled={importing}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-submit"
            onClick={handleConfirmImport}
            disabled={importing || summary.actionable === 0}
          >
            <Users size={15} />
            <span>
              {importing
                ? 'Importing Students...'
                : summary.actionable > 0
                ? `Import & Assign ${summary.actionable} Student${summary.actionable === 1 ? '' : 's'}`
                : 'Select File to Import'}
            </span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default StudentBulkImportModal;
