import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Shield,
  GraduationCap,
  Users,
  BookOpen,
  Eye,
  EyeOff,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import './LoginPage.css';

const LoginPage = () => {
  const { colleges, login } = useAuth();
  const [loginMode, setLoginMode] = useState('college'); // 'college' | 'superadmin'
  const [selectedCollegeCode, setSelectedCollegeCode] = useState('');
  const [role, setRole] = useState('student'); // 'teacher' | 'student' | 'coordinator' | 'admin'
  const [collegeId, setCollegeId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (colleges.length === 0) {
      if (selectedCollegeCode) setSelectedCollegeCode('');
      return;
    }
    if (!colleges.some((c) => c.code === selectedCollegeCode)) {
      setSelectedCollegeCode(colleges[0].code);
    }
  }, [colleges, selectedCollegeCode]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    if (loginMode === 'superadmin') {
      const result = await login('SUPERADMIN', password, 'superadmin');
      if (result.success) {
        navigate('/superadmin');
      } else {
        setError(result.error || 'Super Admin login failed');
      }
      setLoading(false);
      return;
    }

    if (!selectedCollegeCode) {
      setError('No institution selected.');
      setLoading(false);
      return;
    }

    if (!collegeId) {
      setError('Please enter your User or College ID.');
      setLoading(false);
      return;
    }

    const result = await login(collegeId, password, role, selectedCollegeCode);
    if (result.success) {
      if (role === 'teacher') navigate('/teacher');
      else if (role === 'student') navigate('/student');
      else if (role === 'admin') navigate('/admin');
      else if (role === 'coordinator') navigate('/coordinator');
    } else {
      setError(result.error || 'Login failed. Please check your credentials.');
    }
    setLoading(false);
  };

  const selectedColObj = colleges.find((c) => c.code === selectedCollegeCode) || colleges[0];

  const roleLabels = {
    teacher: 'Faculty',
    student: 'Student',
    coordinator: 'Dept. HOD',
    admin: 'College Head',
  };

  return (
    <div className="login-page">
      <div className="bg-mesh" />

      <div className="login-wrapper">
        <div className="login-brand">
          <img src="/app-logo.png" alt="Knapsack" className="login-brand-img" />
          <h1 className="login-title">
            Knap<span>sack</span>
          </h1>
          <p className="login-subtitle">Campus Attendance &amp; Academic Cloud</p>
        </div>

        <div className="login-card glass-card">
          <div className="mode-tabs" role="tablist">
            <button
              type="button"
              className={`mode-tab ${loginMode === 'college' ? 'mode-active' : ''}`}
              onClick={() => {
                setLoginMode('college');
                setError('');
              }}
            >
              <Building2 size={14} />
              <span>College Portal</span>
            </button>
            <button
              type="button"
              className={`mode-tab ${loginMode === 'superadmin' ? 'mode-active' : ''}`}
              onClick={() => {
                setLoginMode('superadmin');
                setError('');
              }}
            >
              <Shield size={14} />
              <span>Super Admin</span>
            </button>
          </div>

          <h2 className="card-heading">
            {loginMode === 'superadmin' ? 'Super Admin Console' : 'Sign in to your account'}
          </h2>
          <p className="card-desc">
            {loginMode === 'superadmin'
              ? 'Manage provisioned institutions and platform administrators.'
              : 'Select your campus node and role to continue.'}
          </p>

          <form onSubmit={handleLogin} className="login-form">
            {loginMode === 'college' ? (
              <>
                <div className="form-group">
                  <label className="form-label" htmlFor="college-select">
                    Institution
                  </label>
                  <select
                    id="college-select"
                    className="input-field college-select"
                    value={selectedCollegeCode}
                    onChange={(e) => setSelectedCollegeCode(e.target.value)}
                  >
                    {colleges.length === 0 ? (
                      <option value="">No colleges provisioned yet — use Super Admin</option>
                    ) : (
                      colleges.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} — {c.name} ({c.city})
                        </option>
                      ))
                    )}
                  </select>
                  {selectedColObj && (
                    <div className="college-info-chip">
                      <span className="node-status-dot" />
                      <span>
                        <strong>{selectedColObj.code}</strong> Cloud Node • {selectedColObj.city}
                      </span>
                    </div>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">Role</label>
                  <div className="role-selector role-selector-4">
                    <button
                      type="button"
                      className={`role-btn ${role === 'student' ? 'role-active' : ''}`}
                      onClick={() => {
                        setRole('student');
                        setError('');
                      }}
                      id="role-student"
                    >
                      <GraduationCap size={15} />
                      <span>Student</span>
                    </button>
                    <button
                      type="button"
                      className={`role-btn ${role === 'teacher' ? 'role-active' : ''}`}
                      onClick={() => {
                        setRole('teacher');
                        setError('');
                      }}
                      id="role-teacher"
                    >
                      <BookOpen size={15} />
                      <span>Faculty</span>
                    </button>
                    <button
                      type="button"
                      className={`role-btn ${role === 'coordinator' ? 'role-active' : ''}`}
                      onClick={() => {
                        setRole('coordinator');
                        setError('');
                      }}
                      id="role-coordinator"
                    >
                      <Users size={15} />
                      <span>Dept. HOD</span>
                    </button>
                    <button
                      type="button"
                      className={`role-btn ${role === 'admin' ? 'role-active' : ''}`}
                      onClick={() => {
                        setRole('admin');
                        setError('');
                      }}
                      id="role-admin"
                    >
                      <Building2 size={15} />
                      <span>College Head</span>
                    </button>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="college-id-input">
                    {role === 'teacher'
                      ? 'Faculty ID'
                      : role === 'coordinator'
                      ? 'HOD ID'
                      : role === 'admin'
                      ? 'Admin User ID'
                      : 'Roll Number / College ID'}
                  </label>
                  <input
                    id="college-id-input"
                    type="text"
                    className="input-field"
                    placeholder={
                      role === 'teacher'
                        ? `e.g. ${selectedCollegeCode || 'COL'}-T-001`
                        : role === 'coordinator'
                        ? `e.g. ${selectedCollegeCode || 'COL'}-HOD`
                        : role === 'admin'
                        ? `e.g. ${selectedCollegeCode || 'COL'}-ADMIN`
                        : `e.g. ${selectedCollegeCode || 'COL'}2101`
                    }
                    value={collegeId}
                    onChange={(e) => setCollegeId(e.target.value)}
                    required
                  />
                </div>
              </>
            ) : (
              <div className="form-group">
                <label className="form-label">Master Admin ID</label>
                <input
                  type="text"
                  className="input-field readonly-id-input"
                  value="SUPERADMIN"
                  readOnly
                />
              </div>
            )}

            <div className="form-group">
              <label className="form-label" htmlFor="password-input">
                Password
              </label>
              <div className="password-wrapper">
                <input
                  id="password-input"
                  type={showPassword ? 'text' : 'password'}
                  className="input-field password-input"
                  placeholder="Enter password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="show-pass-btn"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="error-msg" role="alert">
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            <button
              id="login-submit-btn"
              type="submit"
              className="btn-primary login-btn"
              disabled={loading}
            >
              {loading ? (
                <span className="loading-dots">
                  <span />
                  <span />
                  <span />
                </span>
              ) : loginMode === 'superadmin' ? (
                'Sign In to Super Admin'
              ) : (
                `Sign In as ${roleLabels[role]}${selectedCollegeCode ? ` (${selectedCollegeCode})` : ''}`
              )}
            </button>
          </form>
        </div>

        <p className="login-footer">
          Knapsack Institutional Cloud • Multi-College Attendance Platform
        </p>
      </div>
    </div>
  );
};

export default LoginPage;
