import React, { useState } from 'react';
import { Shield, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import './LoginPage.css';

const SuperAdminLogin = () => {
  const { login } = useAuth();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const result = await login('SUPERADMIN', password, 'superadmin');
    if (!result.success) {
      setError(result.error || 'Super Admin login failed');
    }
    setLoading(false);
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
          <p className="login-subtitle">Platform Infrastructure &amp; Tenant Console</p>
        </div>

        <div className="login-card glass-card">
          <div className="sa-badge-header">
            <Shield size={13} />
            <span>Platform Owner Access</span>
          </div>

          <h2 className="card-heading">Super Admin Console</h2>
          <p className="card-desc">
            Manage provisioned institutions and college administrator credentials.
          </p>

          <form onSubmit={handleSubmit} className="login-form">
            <div className="form-group">
              <label className="form-label" htmlFor="sa-admin-id">
                Master Admin ID
              </label>
              <input
                id="sa-admin-id"
                type="text"
                className="input-field readonly-id-input"
                value="SUPERADMIN"
                readOnly
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="sa-password-input">
                Password
              </label>
              <div className="password-wrapper">
                <input
                  id="sa-password-input"
                  type={showPassword ? 'text' : 'password'}
                  className="input-field password-input"
                  placeholder="Enter Super Admin password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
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
              id="superadmin-login-btn"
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
                'Sign In to Super Admin'
              )}
            </button>
          </form>
        </div>

        <p className="login-footer">
          Knapsack Platform Console • Restricted Infrastructure Portal
        </p>
      </div>
    </div>
  );
};

export default SuperAdminLogin;
