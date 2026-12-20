import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Users,
  GraduationCap,
  Eye,
  EyeOff,
  AlertCircle,
  Smartphone,
  ArrowRight,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import './LoginPage.css';

const ROLE_LABELS = {
  admin: 'College Head',
  coordinator: 'Dept. HOD',
  teacher: 'Faculty',
};

const ROLE_ID_META = {
  admin: { label: 'Admin User ID', suffix: 'ADMIN' },
  coordinator: { label: 'HOD ID', suffix: 'HOD' },
  teacher: { label: 'Faculty ID', suffix: 'T-001' },
};

const LoginPage = () => {
  const { colleges, login, theme, toggleTheme } = useAuth();
  const [selectedCollegeCode, setSelectedCollegeCode] = useState('');
  const [role, setRole] = useState('admin'); // 'admin' | 'coordinator'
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

    if (!selectedCollegeCode) {
      setError('No institution selected.');
      setLoading(false);
      return;
    }

    if (!collegeId.trim()) {
      setError('Please enter your User or College ID.');
      setLoading(false);
      return;
    }

    const result = await login(collegeId, password, role, selectedCollegeCode);
    if (result.success) {
      if (role === 'coordinator') navigate('/coordinator');
      else if (role === 'teacher') navigate('/teacher');
      else navigate('/admin');
    } else {
      setError(result.error || 'Login failed. Please check your credentials.');
    }
    setLoading(false);
  };

  const selectedColObj = colleges.find((c) => c.code === selectedCollegeCode) || colleges[0];

  return (
    <div className="login-page">
      <div className="bg-mesh" />

      <div className="login-topbar">
        <button
          type="button"
          className="knapsack-web-top-btn"
          onClick={() => navigate('/knapsack')}
        >
          <Smartphone size={15} />
          <span>Knapsack Web &amp; APK</span>
          <ArrowRight size={13} />
        </button>
        <button
          type="button"
          className="login-theme-btn"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>

      <div className="login-wrapper">
        <div className="login-brand">
          <img src="/app-logo.png" alt="Knapsack" className="login-brand-img" />
          <h1 className="login-title">
            Knap<span>sack</span>
          </h1>
          <p className="login-subtitle">Campus Administration &amp; Academic Cloud</p>
        </div>

        <div className="login-card glass-card">
          <h2 className="card-heading">Sign in to College Portal</h2>
          <p className="card-desc">
            Select your institution and sign in as College Head, Dept. HOD, or Faculty.
          </p>

          <form onSubmit={handleLogin} className="login-form">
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
                  <option value="">No colleges provisioned yet</option>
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
              <div className="role-selector">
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
                  className={`role-btn ${role === 'teacher' ? 'role-active' : ''}`}
                  onClick={() => {
                    setRole('teacher');
                    setError('');
                  }}
                  id="role-teacher"
                >
                  <GraduationCap size={15} />
                  <span>Faculty</span>
                </button>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="college-id-input">
                {(ROLE_ID_META[role] || ROLE_ID_META.admin).label}
              </label>
              <input
                id="college-id-input"
                type="text"
                className="input-field"
                placeholder={`e.g. ${selectedCollegeCode || 'COL'}-${(ROLE_ID_META[role] || ROLE_ID_META.admin).suffix}`}
                value={collegeId}
                onChange={(e) => setCollegeId(e.target.value)}
                required
              />
            </div>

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
              ) : (
                `Sign In as ${ROLE_LABELS[role]}${selectedCollegeCode ? ` (${selectedCollegeCode})` : ''}`
              )}
            </button>
          </form>
        </div>

        <button
          type="button"
          className="knapsack-web-card glass-card"
          onClick={() => navigate('/knapsack')}
        >
          <span className="kwc-badge">
            <Smartphone size={16} />
          </span>
          <span className="kwc-text">
            <strong>Knapsack Web &amp; Android APK</strong>
            <span>Explore campus ERP features &amp; download the Android app</span>
          </span>
          <ArrowRight size={16} className="kwc-arrow" />
        </button>

        <p className="login-footer">
          Knapsack Institutional Cloud • College Head, Dept. HOD &amp; Faculty Web Portal
        </p>
      </div>
    </div>
  );
};

export default LoginPage;
