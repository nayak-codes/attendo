import React, { useState, useEffect } from 'react';
import {
  Building2,
  GraduationCap,
  Users,
  Activity,
  Search,
  Plus,
  MapPin,
  Copy,
  Check,
  KeyRound,
  LayoutGrid,
  List,
  X,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Server,
  Trash2,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, doc, setDoc, onSnapshot, serverTimestamp } from '../firebase';
import './SuperAdminDashboard.css';

const INITIAL_COLLEGE_FORM = {
  name: '',
  code: '',
  city: '',
  adminId: '',
  adminPassword: '',
  studentsCount: '',
  teachersCount: '',
};

const getEndpointUrl = (college) =>
  `https://${college.serverUrl || `${(college.code || 'tenant').toLowerCase()}.smartattendance.edu`}`;

const getAdminId = (college) =>
  college.adminId || `${college.code || 'COLLEGE'}-ADMIN`;

const SuperAdminDashboard = () => {
  const { colleges, addCollege, deleteCollege } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCollege, setNewCollege] = useState(INITIAL_COLLEGE_FORM);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [healthModalCollege, setHealthModalCollege] = useState(null);
  const [credModalCollege, setCredModalCollege] = useState(null);
  const [showPassInModal, setShowPassInModal] = useState(false);

  const [showApkModal, setShowApkModal] = useState(false);
  const [apkForm, setApkForm] = useState({
    apkUrl: 'https://github.com/nayak-codes/attendo/releases/download/v1/knapsack-erp.apk',
    version: '1.0.2',
    notes: '',
  });
  const [savingApk, setSavingApk] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'platformConfig', 'mobileApp'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setApkForm({
            apkUrl: data.apkUrl || '',
            version: data.version || '1.0.2',
            notes: data.notes || '',
          });
        }
      },
      () => {}
    );
    return () => unsub();
  }, []);

  const handleSaveApkConfig = async (e) => {
    e.preventDefault();
    setSavingApk(true);
    try {
      await setDoc(
        doc(db, 'platformConfig', 'mobileApp'),
        {
          apkUrl: apkForm.apkUrl.trim(),
          version: apkForm.version.trim() || '1.0.2',
          notes: apkForm.notes.trim(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setShowApkModal(false);
      setToastMsg('Updated Android APK settings on Knapsack Web.');
      setTimeout(() => setToastMsg(''), 3500);
    } finally {
      setSavingApk(false);
    }
  };

  const filteredColleges = colleges.filter((c) => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return true;
    return (
      (c.name || '').toLowerCase().includes(q) ||
      (c.code || '').toLowerCase().includes(q) ||
      (c.city || '').toLowerCase().includes(q)
    );
  });

  const handleCopy = (text, key) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (
      !newCollege.name.trim() ||
      !newCollege.code.trim() ||
      !newCollege.city.trim() ||
      !newCollege.adminId.trim() ||
      !newCollege.adminPassword.trim()
    ) {
      setFormError('Please fill out all required fields before provisioning.');
      return;
    }
    setSubmitting(true);

    const codeUpper = newCollege.code.trim().toUpperCase();
    const collegePayload = {
      name: newCollege.name.trim(),
      code: codeUpper,
      city: newCollege.city.trim(),
      adminId: newCollege.adminId.trim(),
      adminPassword: newCollege.adminPassword,
      studentsCount: Number(newCollege.studentsCount) || 0,
      teachersCount: Number(newCollege.teachersCount) || 0,
      serverUrl: `${codeUpper.toLowerCase()}.smartattendance.edu`,
      createdAt: new Date().toISOString(),
    };

    const res = await addCollege(collegePayload);
    setSubmitting(false);
    if (res.success) {
      setShowAddModal(false);
      setNewCollege(INITIAL_COLLEGE_FORM);
      setToastMsg(`Provisioned ${collegePayload.name} (${collegePayload.code}) with Admin ID ${collegePayload.adminId}.`);
      setTimeout(() => setToastMsg(''), 4500);
    } else {
      setFormError(res.error || 'Failed to provision college server.');
    }
  };

  const handleDeleteCollege = async (college) => {
    if (!window.confirm(`Remove "${college.name}" (${college.code}) from provisioned institutions?`)) {
      return;
    }
    const res = await deleteCollege(college.id, college.code);
    if (res.success) {
      setToastMsg(`Removed ${college.name} (${college.code}).`);
      setTimeout(() => setToastMsg(''), 4000);
    } else {
      alert('Failed to remove college: ' + (res.error || 'Unknown error'));
    }
  };

  const totalStudents = colleges.reduce((acc, c) => acc + (Number(c.studentsCount) || 0), 0);
  const totalTeachers = colleges.reduce((acc, c) => acc + (Number(c.teachersCount) || 0), 0);

  return (
    <div className="sa-page">
      <div className="sa-container">
        <header className="sa-header">
          <div>
            <h1 className="sa-title">College Servers</h1>
            <p className="sa-subtitle">
              Provision and monitor dedicated campus attendance servers and administrator credentials.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowApkModal(true)}
            >
              <Smartphone size={16} />
              <span>App APK Link</span>
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setFormError('');
                setShowAddModal(true);
              }}
              id="add-college-btn"
            >
              <Plus size={16} />
              <span>Provision College</span>
            </button>
          </div>
        </header>

        {toastMsg && (
          <div className="sa-toast" role="status">
            <CheckCircle2 size={17} />
            <span>{toastMsg}</span>
            <button
              type="button"
              className="sa-toast-close"
              onClick={() => setToastMsg('')}
              aria-label="Dismiss notification"
            >
              <X size={15} />
            </button>
          </div>
        )}

        <section className="sa-metrics-grid" aria-label="Platform metrics">
          <div className="sa-metric-card">
            <div className="sa-metric-top">
              <span className="sa-metric-label">Onboarded Colleges</span>
              <span className="sa-metric-icon sa-icon-blue">
                <Building2 size={16} />
              </span>
            </div>
            <div className="sa-metric-value">{colleges.length}</div>
            <div className="sa-metric-hint">Active campus tenants</div>
          </div>

          <div className="sa-metric-card">
            <div className="sa-metric-top">
              <span className="sa-metric-label">Enrolled Students</span>
              <span className="sa-metric-icon sa-icon-indigo">
                <GraduationCap size={16} />
              </span>
            </div>
            <div className="sa-metric-value">{totalStudents.toLocaleString()}</div>
            <div className="sa-metric-hint">Across provisioned nodes</div>
          </div>

          <div className="sa-metric-card">
            <div className="sa-metric-top">
              <span className="sa-metric-label">Faculty Staff</span>
              <span className="sa-metric-icon sa-icon-cyan">
                <Users size={16} />
              </span>
            </div>
            <div className="sa-metric-value">{totalTeachers.toLocaleString()}</div>
            <div className="sa-metric-hint">Teaching & coordinator accounts</div>
          </div>

          <div className="sa-metric-card">
            <div className="sa-metric-top">
              <span className="sa-metric-label">Cloud Status</span>
              <span className="sa-metric-icon sa-icon-green">
                <Activity size={16} />
              </span>
            </div>
            <div className="sa-metric-value">Active</div>
            <div className="sa-metric-hint">Multi-tenant ERP operational</div>
          </div>
        </section>

        <div className="sa-toolbar">
          <div className="sa-search-wrap">
            <Search size={16} className="sa-search-icon" />
            <input
              type="text"
              placeholder="Search by college name, code, or city..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="sa-search-input"
            />
            {searchTerm && (
              <button
                type="button"
                className="sa-search-clear"
                onClick={() => setSearchTerm('')}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="sa-toolbar-right">
            <div className="sa-status-summary">
              <span className="sa-status-dot" />
              <span>{colleges.length} Active Servers</span>
            </div>

            <div className="sa-view-switch" role="group" aria-label="View mode">
              <button
                type="button"
                className={`sa-view-btn ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setViewMode('grid')}
                aria-label="Card view"
                title="Card view"
              >
                <LayoutGrid size={15} />
              </button>
              <button
                type="button"
                className={`sa-view-btn ${viewMode === 'table' ? 'active' : ''}`}
                onClick={() => setViewMode('table')}
                aria-label="Table view"
                title="Table view"
              >
                <List size={15} />
              </button>
            </div>
          </div>
        </div>

        {filteredColleges.length === 0 ? (
          <div className="sa-empty-card">
            <Building2 size={28} />
            <h3>{colleges.length === 0 ? 'No institutions onboarded yet' : 'No matching colleges'}</h3>
            <p>
              {colleges.length === 0
                ? 'Click "Provision College" above to onboard your first partner institution.'
                : 'Adjust your search query or provision a new institution.'}
            </p>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="sa-colleges-grid">
            {filteredColleges.map((college) => {
              const endpoint = getEndpointUrl(college);
              const copyKey = `url-${college.code}`;
              const isCopied = copiedKey === copyKey;
              return (
                <article key={college.id || college.code} className="sa-college-card">
                  <div>
                    <div className="sa-card-top">
                      <span className="sa-code-badge">{college.code}</span>
                      <div className="sa-card-top-right">
                        <span className="sa-active-tag">
                          <span className="sa-status-dot" />
                          Active
                        </span>
                        <button
                          type="button"
                          className="sa-card-delete-btn"
                          onClick={() => handleDeleteCollege(college)}
                          title={`Remove ${college.code}`}
                          aria-label={`Remove ${college.code}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <h3 className="sa-college-name">{college.name}</h3>
                    <p className="sa-college-city">
                      <MapPin size={13} />
                      <span>{college.city || '—'}</span>
                    </p>

                    <div className="sa-stats-strip">
                      <div className="sa-stat-cell">
                        <span className="sa-stat-lbl">Students</span>
                        <span className="sa-stat-val">
                          {Number(college.studentsCount || 0).toLocaleString()}
                        </span>
                      </div>
                      <div className="sa-stat-cell">
                        <span className="sa-stat-lbl">Faculty</span>
                        <span className="sa-stat-val">
                          {Number(college.teachersCount || 0).toLocaleString()}
                        </span>
                      </div>
                      <div className="sa-stat-cell">
                        <span className="sa-stat-lbl">Plan</span>
                        <span className="sa-stat-val sa-plan-text">
                          {college.plan || 'Enterprise'}
                        </span>
                      </div>
                    </div>

                    <div className="sa-endpoint-row">
                      <code className="sa-endpoint-url" title={endpoint}>
                        {endpoint}
                      </code>
                      <button
                        type="button"
                        className="sa-copy-btn"
                        onClick={() => handleCopy(endpoint, copyKey)}
                        aria-label={`Copy ${college.code} endpoint URL`}
                        title="Copy endpoint URL"
                      >
                        {isCopied ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                    </div>
                  </div>

                  <div className="sa-card-actions">
                    <button
                      type="button"
                      className="sa-btn-outline"
                      onClick={() => setHealthModalCollege(college)}
                    >
                      <Activity size={14} />
                      <span>Health</span>
                    </button>
                    <button
                      type="button"
                      className="sa-btn-tint"
                      onClick={() => {
                        setShowPassInModal(false);
                        setCredModalCollege(college);
                      }}
                    >
                      <KeyRound size={14} />
                      <span>Credentials</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="sa-table-card">
            <div className="sa-table-scroll">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>College</th>
                    <th>Code</th>
                    <th>Location</th>
                    <th className="num">Students</th>
                    <th className="num">Faculty</th>
                    <th>Plan</th>
                    <th>Status</th>
                    <th className="actions-col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredColleges.map((college) => (
                    <tr key={college.id || college.code}>
                      <td>
                        <div className="sa-td-name">{college.name}</div>
                        <div className="sa-td-url">{getEndpointUrl(college)}</div>
                      </td>
                      <td>
                        <span className="sa-code-badge">{college.code}</span>
                      </td>
                      <td className="sa-td-muted">{college.city || '—'}</td>
                      <td className="num sa-td-num">
                        {Number(college.studentsCount || 0).toLocaleString()}
                      </td>
                      <td className="num sa-td-num">
                        {Number(college.teachersCount || 0).toLocaleString()}
                      </td>
                      <td>
                        <span className="sa-plan-pill">{college.plan || 'Enterprise'}</span>
                      </td>
                      <td>
                        <span className="sa-active-tag">
                          <span className="sa-status-dot" />
                          Active
                        </span>
                      </td>
                      <td className="actions-col">
                        <div className="sa-table-actions">
                          <button
                            type="button"
                            className="sa-icon-action"
                            onClick={() => setHealthModalCollege(college)}
                            title="Server Health"
                            aria-label="Server Health"
                          >
                            <Activity size={14} />
                          </button>
                          <button
                            type="button"
                            className="sa-icon-action"
                            onClick={() => {
                              setShowPassInModal(false);
                              setCredModalCollege(college);
                            }}
                            title="Credentials"
                            aria-label="Credentials"
                          >
                            <KeyRound size={14} />
                          </button>
                          <button
                            type="button"
                            className="sa-icon-action danger"
                            onClick={() => handleDeleteCollege(college)}
                            title={`Remove ${college.code}`}
                            aria-label={`Remove ${college.code}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Provision College Modal */}
        {showAddModal && (
          <div className="sa-modal-overlay" onClick={() => setShowAddModal(false)}>
            <div className="sa-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
              <div className="sa-modal-header">
                <div className="sa-modal-title-wrap">
                  <span className="sa-modal-icon">
                    <Building2 size={18} />
                  </span>
                  <div>
                    <h2>Provision New College</h2>
                    <p>Configure cloud tenant node and default admin access.</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="sa-modal-close"
                  onClick={() => setShowAddModal(false)}
                  aria-label="Close modal"
                >
                  <X size={18} />
                </button>
              </div>

              {formError && (
                <div className="sa-form-error">
                  <AlertCircle size={15} />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleAddSubmit} className="sa-form">
                <div className="sa-field">
                  <label>College Full Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. Vasavi College of Engineering"
                    value={newCollege.name}
                    onChange={(e) => setNewCollege({ ...newCollege, name: e.target.value })}
                    required
                  />
                </div>

                <div className="sa-field-row">
                  <div className="sa-field">
                    <label>College Code *</label>
                    <input
                      type="text"
                      placeholder="e.g. VCE"
                      value={newCollege.code}
                      onChange={(e) =>
                        setNewCollege({ ...newCollege, code: e.target.value.toUpperCase() })
                      }
                      required
                    />
                  </div>
                  <div className="sa-field">
                    <label>City / Campus *</label>
                    <input
                      type="text"
                      placeholder="e.g. Hyderabad"
                      value={newCollege.city}
                      onChange={(e) => setNewCollege({ ...newCollege, city: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="sa-field-row">
                  <div className="sa-field">
                    <label>Admin User ID *</label>
                    <input
                      type="text"
                      placeholder="e.g. VCE-ADMIN"
                      value={newCollege.adminId}
                      onChange={(e) => setNewCollege({ ...newCollege, adminId: e.target.value })}
                      required
                    />
                  </div>
                  <div className="sa-field">
                    <label>Admin Password *</label>
                    <input
                      type="text"
                      placeholder="e.g. admin123"
                      value={newCollege.adminPassword}
                      onChange={(e) =>
                        setNewCollege({ ...newCollege, adminPassword: e.target.value })
                      }
                      required
                    />
                  </div>
                </div>

                <div className="sa-field-row">
                  <div className="sa-field">
                    <label>Estimated Students</label>
                    <input
                      type="number"
                      placeholder="2000"
                      value={newCollege.studentsCount}
                      onChange={(e) =>
                        setNewCollege({ ...newCollege, studentsCount: e.target.value })
                      }
                    />
                  </div>
                  <div className="sa-field">
                    <label>Estimated Faculty</label>
                    <input
                      type="number"
                      placeholder="100"
                      value={newCollege.teachersCount}
                      onChange={(e) =>
                        setNewCollege({ ...newCollege, teachersCount: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="sa-modal-footer">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setShowAddModal(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary" disabled={submitting}>
                    {submitting ? 'Provisioning...' : 'Provision Server'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Server Health Modal */}
        {healthModalCollege && (
          <div className="sa-modal-overlay" onClick={() => setHealthModalCollege(null)}>
            <div className="sa-modal sa-modal-sm" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
              <div className="sa-modal-header">
                <div className="sa-modal-title-wrap">
                  <span className="sa-modal-icon sa-icon-green">
                    <Server size={18} />
                  </span>
                  <div>
                    <h2>{healthModalCollege.code} Diagnostics</h2>
                    <p>{healthModalCollege.name}</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="sa-modal-close"
                  onClick={() => setHealthModalCollege(null)}
                  aria-label="Close modal"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="sa-kv-list">
                <div className="sa-kv-row">
                  <span>Server Status</span>
                  <span className="sa-active-tag">
                    <span className="sa-status-dot" />
                    {healthModalCollege.status || 'Active'}
                  </span>
                </div>
                <div className="sa-kv-row">
                  <span>Institution Code</span>
                  <strong>{healthModalCollege.code}</strong>
                </div>
                <div className="sa-kv-row">
                  <span>Location</span>
                  <strong>{healthModalCollege.city || '—'}</strong>
                </div>
                <div className="sa-kv-row">
                  <span>Configured Capacity</span>
                  <strong>
                    {(Number(healthModalCollege.studentsCount) || 0).toLocaleString()} students •{' '}
                    {(Number(healthModalCollege.teachersCount) || 0).toLocaleString()} faculty
                  </strong>
                </div>
                <div className="sa-kv-row">
                  <span>Endpoint</span>
                  <code className="sa-kv-code">{getEndpointUrl(healthModalCollege)}</code>
                </div>
              </div>

              <div className="sa-modal-footer">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setHealthModalCollege(null)}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Credentials Modal */}
        {credModalCollege && (
          <div className="sa-modal-overlay" onClick={() => setCredModalCollege(null)}>
            <div className="sa-modal sa-modal-sm" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
              <div className="sa-modal-header">
                <div className="sa-modal-title-wrap">
                  <span className="sa-modal-icon sa-icon-blue">
                    <KeyRound size={18} />
                  </span>
                  <div>
                    <h2>{credModalCollege.code} Credentials</h2>
                    <p>College Administrator login access</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="sa-modal-close"
                  onClick={() => setCredModalCollege(null)}
                  aria-label="Close modal"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="sa-kv-list">
                <div className="sa-kv-row">
                  <span>College Code</span>
                  <div className="sa-copy-field">
                    <strong>{credModalCollege.code}</strong>
                    <button
                      type="button"
                      className="sa-copy-btn"
                      onClick={() => handleCopy(credModalCollege.code, 'cred-code')}
                    >
                      {copiedKey === 'cred-code' ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>
                </div>

                <div className="sa-kv-row">
                  <span>Admin ID</span>
                  <div className="sa-copy-field">
                    <code>{getAdminId(credModalCollege)}</code>
                    <button
                      type="button"
                      className="sa-copy-btn"
                      onClick={() => handleCopy(getAdminId(credModalCollege), 'cred-id')}
                    >
                      {copiedKey === 'cred-id' ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>
                </div>

                <div className="sa-kv-row">
                  <span>Admin Password</span>
                  <div className="sa-copy-field">
                    <code>
                      {showPassInModal
                        ? credModalCollege.adminPassword || 'Configured at setup'
                        : '••••••••'}
                    </code>
                    <button
                      type="button"
                      className="sa-copy-btn"
                      onClick={() => setShowPassInModal((v) => !v)}
                      aria-label={showPassInModal ? 'Hide password' : 'Show password'}
                    >
                      {showPassInModal ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                    {credModalCollege.adminPassword && (
                      <button
                        type="button"
                        className="sa-copy-btn"
                        onClick={() => handleCopy(credModalCollege.adminPassword, 'cred-pass')}
                      >
                        {copiedKey === 'cred-pass' ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="sa-modal-footer">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setCredModalCollege(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
        {/* App APK Settings Modal */}
        {showApkModal && (
          <div className="sa-modal-overlay" onClick={() => !savingApk && setShowApkModal(false)}>
            <div className="sa-modal sa-modal-sm" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
              <div className="sa-modal-header">
                <div className="sa-modal-title-wrap">
                  <span className="sa-modal-icon sa-icon-blue">
                    <Smartphone size={18} />
                  </span>
                  <div>
                    <h2>Android APK Distribution</h2>
                    <p>Configure download link shown on Knapsack Web</p>
                  </div>
                </div>
                <button type="button" className="sa-modal-close" onClick={() => setShowApkModal(false)}>
                  <X size={17} />
                </button>
              </div>
              <form onSubmit={handleSaveApkConfig} className="sa-form">
                <div className="sa-field">
                  <label>Direct APK URL (EAS Preview / Drive / Hosted APK)</label>
                  <input
                    type="url"
                    placeholder="https://expo.dev/artifacts/eas/...apk"
                    value={apkForm.apkUrl}
                    onChange={(e) => setApkForm((p) => ({ ...p, apkUrl: e.target.value }))}
                  />
                </div>
                <div className="sa-field">
                  <label>App Version</label>
                  <input
                    type="text"
                    placeholder="1.0.2"
                    value={apkForm.version}
                    onChange={(e) => setApkForm((p) => ({ ...p, version: e.target.value }))}
                  />
                </div>
                <div className="sa-field">
                  <label>Release Notes</label>
                  <input
                    type="text"
                    placeholder="What is included in this build..."
                    value={apkForm.notes}
                    onChange={(e) => setApkForm((p) => ({ ...p, notes: e.target.value }))}
                  />
                </div>
                <div className="sa-modal-footer">
                  <button type="button" className="btn-secondary" onClick={() => setShowApkModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary" disabled={savingApk}>
                    {savingApk ? 'Saving...' : 'Save APK Link'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SuperAdminDashboard;
