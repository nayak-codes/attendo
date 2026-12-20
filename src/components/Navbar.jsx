import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Server,
  Building2,
  LayoutDashboard,
  ClipboardCheck,
  Users,
  Sun,
  Moon,
  LogOut,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import './Navbar.css';

const ROLE_META = {
  superadmin: { label: 'Super Admin', workspace: 'Platform Infrastructure', home: '/superadmin', Icon: Server },
  admin: { label: 'College Head', workspace: 'Principal Console', home: '/admin', Icon: Building2 },
  coordinator: { label: 'Dept. HOD', workspace: 'HOD Department Console', home: '/coordinator', Icon: Users },
  teacher: { label: 'Faculty', workspace: 'Faculty Workspace', home: '/teacher', Icon: LayoutDashboard },
  student: { label: 'Student', workspace: 'Student Portal', home: '/student', Icon: LayoutDashboard },
};

const Navbar = () => {
  const { user, logout, theme, toggleTheme } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  if (
    !user ||
    location.pathname === '/knapsack' ||
    location.pathname === '/apk' ||
    location.pathname === '/download' ||
    location.pathname === '/about'
  ) {
    return null;
  }

  const roleMeta = ROLE_META[user.role] || { label: 'Portal', workspace: 'Portal', home: '/', Icon: LayoutDashboard };
  const WorkspaceIcon = roleMeta.Icon;

  const handleLogout = () => {
    const wasSuperAdmin = user?.role === 'superadmin';
    logout();
    navigate(wasSuperAdmin ? '/superadmin' : '/');
  };

  const handleHome = () => {
    navigate(roleMeta.home);
  };

  return (
    <header className="navbar">
      <div className="navbar-container">
        <div className="navbar-left">
          <button type="button" className="navbar-brand" onClick={handleHome}>
            <img src="/app-logo.png" alt="Knapsack" className="brand-logo-img" />
            <span className="brand-name">
              Knap<span className="brand-accent">sack</span>
            </span>
          </button>

          <span className="nav-crumb-sep" aria-hidden="true">/</span>

          {user.selectedCollegeCode && user.role !== 'superadmin' && (
            <>
              <span className="brand-tenant-pill">{user.selectedCollegeCode}</span>
              <span className="nav-crumb-sep" aria-hidden="true">/</span>
            </>
          )}

          <span className="nav-workspace-crumb">
            <WorkspaceIcon size={14} />
            <span>{roleMeta.workspace}</span>
          </span>
        </div>

        {user.role === 'teacher' && (
          <nav className="navbar-center" aria-label="Primary">
            <button
              type="button"
              className={`nav-link ${location.pathname === '/teacher' ? 'active' : ''}`}
              onClick={() => navigate('/teacher')}
            >
              <LayoutDashboard size={14} />
              <span>Dashboard</span>
            </button>
            <button
              type="button"
              className={`nav-link ${location.pathname.includes('attendance') ? 'active' : ''}`}
              onClick={() => navigate('/attendance')}
            >
              <ClipboardCheck size={14} />
              <span>Mark Attendance</span>
            </button>
          </nav>
        )}

        <div className="navbar-right">
          <button
            type="button"
            className="nav-knapsack-btn"
            onClick={() => navigate('/knapsack')}
            title="Knapsack Web & Android APK"
          >
            <Smartphone size={14} />
            <span>Knapsack Web</span>
          </button>

          <button
            type="button"
            className="nav-icon-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <div className="user-chip">
            <div className="user-avatar-sm">
              {String(user.name || 'U').charAt(0).toUpperCase()}
            </div>
            <div className="user-info">
              <span className="user-name-sm">{String(user.name || 'User').split(' ')[0]}</span>
              <span className="user-role-sm">{roleMeta.label}</span>
            </div>
          </div>

          <button
            type="button"
            className="logout-btn"
            onClick={handleLogout}
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
