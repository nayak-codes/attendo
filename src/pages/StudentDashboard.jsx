import React, { useState } from 'react';
import {
  Bell,
  X,
  GraduationCap,
  Building2,
  MapPin,
  ClipboardList,
  CheckCircle2,
  AlertTriangle,
  BarChart3,
  CalendarDays,
  BookOpen,
  Clock,
  Coffee,
  User,
  Inbox,
  XCircle,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAttendance } from '../context/AttendanceContext';
import './StudentDashboard.css';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const addMinutes = (time, mins) => {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + mins;
  const newH = Math.floor(total / 60) % 24;
  const newM = total % 60;
  return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
};

const buildTimelineMap = (config) => {
  const cfg = config || {
    startTime: '09:00',
    periodsPerDay: 7,
    periodDuration: 50,
    hasLunchBreak: true,
    lunchAfterPeriod: 4,
    lunchDuration: 45,
  };
  const map = {};
  let current = cfg.startTime || '09:00';
  for (let i = 1; i <= (cfg.periodsPerDay || 7); i++) {
    const end = addMinutes(current, cfg.periodDuration || 50);
    map[i] = { period: i, start: current, end, label: `Period ${i}` };
    current = end;
    if (cfg.hasLunchBreak && i === cfg.lunchAfterPeriod) {
      current = addMinutes(current, cfg.lunchDuration || 45);
    }
  }
  return map;
};

const StudentDashboard = () => {
  const { user } = useAuth();
  const {
    loading,
    attendanceRecords,
    notifications,
    timetables,
    collegeConfig,
    getStudentAttendance,
    markNotificationRead,
  } = useAttendance();

  const [activeTab, setActiveTab] = useState('overview');

  const realDayName = DAYS[new Date().getDay()];
  const [selectedTtDay, setSelectedTtDay] = useState(realDayName);

  const rollNo = user?.rollNo || user?.collegeId || '';
  const studentSection = user?.section || 'A';

  const sectionTtDoc =
    timetables.find((tt) => {
      if (!tt.section) return false;
      const sec = tt.section.toLowerCase().trim();
      const target = studentSection.toLowerCase().trim();
      return sec === target || sec.includes(target) || target.includes(sec);
    }) ||
    timetables[0] ||
    null;

  const timelineMap = buildTimelineMap(collegeConfig);

  const getDaySchedule = (dayName) => {
    if (!sectionTtDoc || !sectionTtDoc.schedule) return [];
    const dayCells = sectionTtDoc.schedule[dayName] || [];
    return dayCells
      .map((cell) => {
        const timeInfo = timelineMap[cell.period] || {
          start: '09:00',
          end: '09:50',
          label: `Period ${cell.period}`,
        };
        return {
          period: cell.period,
          periodLabel: timeInfo.label,
          start: timeInfo.start,
          end: timeInfo.end,
          subject: cell.subject,
          teacherName: cell.teacherName || '—',
        };
      })
      .sort((a, b) => a.period - b.period);
  };

  const todayScheduleSlots = getDaySchedule(realDayName);
  const selectedDayScheduleSlots = getDaySchedule(selectedTtDay);

  const subjectData = getStudentAttendance(rollNo);
  const subjects = Object.entries(subjectData);

  const totalClasses = subjects.reduce((a, [, v]) => a + v.total, 0);
  const totalAttended = subjects.reduce((a, [, v]) => a + v.attended, 0);
  const overallPct = totalClasses > 0 ? Math.round((totalAttended / totalClasses) * 100) : 0;

  const unreadNotifs = notifications.filter((n) => !n.read);

  const getStatus = (pct) => {
    if (pct >= 85) return { label: 'Excellent', color: 'var(--present-color)', bg: 'var(--present-bg)' };
    if (pct >= 75) return { label: 'Good', color: 'var(--accent-blue)', bg: 'var(--accent-blue-glow)' };
    if (pct >= 65) return { label: 'Low', color: 'var(--warning-color)', bg: 'var(--warning-bg)' };
    return { label: 'Critical', color: 'var(--absent-color)', bg: 'var(--absent-bg)' };
  };

  const overall =
    totalClasses > 0
      ? getStatus(overallPct)
      : { label: 'No Data', color: 'var(--text-muted)', bg: 'var(--bg-glass)' };

  const recentRecords = attendanceRecords.slice(0, 8);

  const EmptyState = ({ Icon, title, subtitle }) => (
    <div className="empty-state glass-card">
      <div className="empty-icon-wrap">
        <Icon size={28} />
      </div>
      <p style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{title}</p>
      <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginTop: '4px' }}>{subtitle}</p>
    </div>
  );

  const TAB_ITEMS = [
    { id: 'overview', label: 'Overview', Icon: BarChart3 },
    { id: 'timetable', label: 'Timetable', Icon: CalendarDays },
    { id: 'subjects', label: 'Subjects', Icon: BookOpen },
    {
      id: 'recent',
      label: `Recent${unreadNotifs.length > 0 ? ` (${unreadNotifs.length})` : ''}`,
      Icon: Clock,
    },
  ];

  return (
    <div className="student-dashboard page-wrapper">
      <div className="container std-container">
        {unreadNotifs.slice(0, 2).map((notif) => (
          <div
            key={notif.id}
            className="notif-banner"
            onClick={() => markNotificationRead(notif.id)}
          >
            <Bell size={16} color="var(--absent-color)" />
            <span>{notif.message}</span>
            <button type="button" className="notif-dismiss" aria-label="Dismiss">
              <X size={15} />
            </button>
          </div>
        ))}

        <div className="std-header glass-card">
          <div className="std-profile">
            <div className="std-avatar">{user?.name?.charAt(0).toUpperCase() || 'S'}</div>
            <div className="std-profile-info">
              <h1 className="std-name">{user?.name || 'Student'}</h1>
              <div className="std-tags">
                <span className="std-tag">
                  <GraduationCap size={13} /> {rollNo || '—'}
                </span>
                <span className="std-tag">
                  <Building2 size={13} /> {user?.department || 'CSE'} — {user?.year || '3rd Year'}
                </span>
                <span className="std-tag">
                  <MapPin size={13} /> Section {user?.section || 'A'}
                </span>
              </div>
            </div>
            {unreadNotifs.length > 0 && (
              <button
                type="button"
                className="notif-bell-badge"
                onClick={() => setActiveTab('recent')}
              >
                <Bell size={15} />
                <span className="bell-count">{unreadNotifs.length}</span>
              </button>
            )}
          </div>

          {loading ? (
            <div className="loading-state">
              <div className="loading-spinner" />
              <p>Loading attendance...</p>
            </div>
          ) : totalClasses === 0 ? (
            <div className="no-data-state">
              <ClipboardList size={30} color="var(--text-muted)" />
              <p className="no-data-title">No Attendance Records Yet</p>
              <p className="no-data-sub">
                Your attendance summary will appear here once sessions are recorded.
              </p>
            </div>
          ) : (
            <div className="std-overall">
              <div className="overall-circle">
                <svg viewBox="0 0 120 120" className="circle-svg">
                  <circle cx="60" cy="60" r="50" className="circle-bg" />
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    className="circle-progress"
                    style={{
                      strokeDashoffset: `${314 - (314 * overallPct) / 100}`,
                      stroke: overall.color,
                    }}
                  />
                </svg>
                <div className="circle-content">
                  <span className="circle-pct" style={{ color: overall.color }}>
                    {overallPct}%
                  </span>
                  <span className="circle-label">Overall</span>
                </div>
              </div>
              <div className="overall-meta">
                <div className="overall-stat">
                  <span className="overall-stat-val">{totalAttended}</span>
                  <span className="overall-stat-label">Classes Attended</span>
                </div>
                <div className="overall-stat">
                  <span className="overall-stat-val">{totalClasses - totalAttended}</span>
                  <span className="overall-stat-label">Classes Missed</span>
                </div>
                <div className="overall-stat">
                  <span className="overall-stat-val">{totalClasses}</span>
                  <span className="overall-stat-label">Total Classes</span>
                </div>
                <div
                  className="status-pill"
                  style={{
                    background: overall.bg,
                    color: overall.color,
                    border: `1px solid var(--border-subtle)`,
                  }}
                >
                  {overallPct >= 75 ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                  <span>{overall.label}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {!loading && totalClasses > 0 && overallPct < 75 && (
          <div className="shortage-warning glass-card">
            <AlertTriangle size={18} color="var(--absent-color)" />
            <p>
              Attendance below 75%. Attend the next{' '}
              <strong>{Math.ceil((0.75 * totalClasses - totalAttended) / 0.25)} classes</strong> to
              reach 75%.
            </p>
          </div>
        )}

        <div className="std-tabs" role="tablist">
          {TAB_ITEMS.map(({ id, label, Icon }) => (
            <button
              key={id}
              id={`tab-${id}`}
              type="button"
              className={`std-tab ${activeTab === id ? 'tab-active' : ''}`}
              onClick={() => setActiveTab(id)}
            >
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {activeTab === 'overview' && (
          <div className="overview-tab-content">
            <div className="std-today-widget glass-card" style={{ marginBottom: 20 }}>
              <div className="today-widget-header">
                <div>
                  <span className="live-badge">Today • {realDayName}</span>
                  <h3 className="widget-title">Schedule for Section {studentSection}</h3>
                </div>
                <button
                  type="button"
                  className="btn-view-full-tt"
                  onClick={() => setActiveTab('timetable')}
                >
                  <span>Full Week</span>
                  <ArrowRight size={14} />
                </button>
              </div>

              {todayScheduleSlots.length === 0 ? (
                <p className="no-today-classes">
                  {realDayName === 'Sunday'
                    ? 'No classes scheduled today (Sunday).'
                    : 'No classes configured for today in section timetable.'}
                </p>
              ) : (
                <div className="today-slots-row">
                  {todayScheduleSlots.map((slot, i) => (
                    <div key={i} className="today-slot-pill">
                      <div className="slot-period-num">P{slot.period}</div>
                      <div>
                        <div className="slot-sub-title">{slot.subject}</div>
                        <div className="slot-sub-time">
                          {slot.start}–{slot.end} • {slot.teacherName}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="subjects-grid">
              {loading ? null : subjects.length === 0 ? (
                <EmptyState
                  Icon={BarChart3}
                  title="No Subject Data"
                  subtitle="Subject-wise attendance will appear once faculty mark sessions."
                />
              ) : (
                subjects.map(([subject, data]) => {
                  const pct = data.total > 0 ? Math.round((data.attended / data.total) * 100) : 0;
                  const status = getStatus(pct);
                  const needed = pct < 75 ? Math.ceil((0.75 * data.total - data.attended) / 0.25) : 0;

                  return (
                    <div key={subject} className="subject-card glass-card">
                      <div className="subj-header">
                        <div className="subj-icon">
                          <BookOpen size={16} color="var(--accent-blue)" />
                        </div>
                        <div className="subj-badge" style={{ background: status.bg, color: status.color }}>
                          {status.label}
                        </div>
                      </div>
                      <h3 className="subj-name">{subject}</h3>
                      <div className="subj-progress">
                        <div className="subj-progress-bar">
                          <div
                            className="subj-progress-fill"
                            style={{ width: `${pct}%`, background: status.color }}
                          />
                        </div>
                        <span className="subj-pct" style={{ color: status.color }}>
                          {pct}%
                        </span>
                      </div>
                      <div className="subj-stats">
                        <span className="subj-stat">
                          {data.attended}/{data.total} classes
                        </span>
                        {needed > 0 && <span className="subj-warning">Need {needed}</span>}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {activeTab === 'timetable' && (
          <div className="std-timetable-tab">
            <div className="std-tt-card glass-card">
              <div className="std-tt-header">
                <div>
                  <div className="tt-live-badge">
                    <span className="pulse-dot-green" /> Timetable Sync
                  </div>
                  <h2>Weekly Schedule — Section {studentSection}</h2>
                  <p className="std-tt-sub">Configured by College Administration</p>
                </div>
                <div className="std-day-pills">
                  {DAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      className={`std-day-btn ${selectedTtDay === day ? 'active' : ''} ${
                        realDayName === day ? 'is-today' : ''
                      }`}
                      onClick={() => setSelectedTtDay(day)}
                    >
                      {day.slice(0, 3)}
                      {realDayName === day && <span className="today-dot" />}
                    </button>
                  ))}
                </div>
              </div>

              {selectedDayScheduleSlots.length === 0 ? (
                <EmptyState
                  Icon={Coffee}
                  title={`No Classes on ${selectedTtDay}`}
                  subtitle={
                    selectedTtDay === 'Sunday'
                      ? 'Weekend holiday — no scheduled classes.'
                      : `No timetable entries configured for Section ${studentSection} on ${selectedTtDay}.`
                  }
                />
              ) : (
                <div className="std-tt-list">
                  {selectedDayScheduleSlots.map((slot, i) => (
                    <div key={i} className="std-tt-slot-card glass-card">
                      <div className="std-tt-time-col">
                        <span className="std-p-badge">P{slot.period}</span>
                        <span className="std-slot-time">
                          {slot.start} – {slot.end}
                        </span>
                      </div>
                      <div className="std-tt-main-col">
                        <h4 className="std-slot-subject">{slot.subject}</h4>
                        <p className="std-slot-teacher">
                          <User size={12} /> <strong>{slot.teacherName}</strong>
                        </p>
                      </div>
                      <div className="std-tt-status-col">
                        <span className="std-period-label">{slot.periodLabel}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'subjects' && (
          <div className="subjects-detail">
            {subjects.length === 0 ? (
              <EmptyState
                Icon={BookOpen}
                title="No Subject Records"
                subtitle="Your subject-wise breakdown will appear after attendance is marked."
              />
            ) : (
              subjects.map(([subject, data], i) => {
                const pct = data.total > 0 ? Math.round((data.attended / data.total) * 100) : 0;
                const status = getStatus(pct);
                return (
                  <div key={subject} className="subject-row glass-card">
                    <div className="subj-row-left">
                      <div className="subj-row-icon" style={{ background: status.bg, color: status.color }}>
                        {i + 1}
                      </div>
                      <div>
                        <h3 className="subj-row-name">{subject}</h3>
                        <p className="subj-row-meta">
                          {data.attended} attended / {data.total} total
                        </p>
                      </div>
                    </div>
                    <div className="subj-row-right">
                      <div className="subj-row-bar">
                        <div
                          className="subj-row-fill"
                          style={{ width: `${pct}%`, background: status.color }}
                        />
                      </div>
                      <span className="subj-row-pct" style={{ color: status.color }}>
                        {pct}%
                      </span>
                      <span className="subj-row-label" style={{ background: status.bg, color: status.color }}>
                        {status.label}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'recent' && (
          <div className="recent-list">
            {notifications.length > 0 && (
              <div className="notifications-section">
                <h3 className="section-heading">
                  <Bell size={14} /> Notifications
                </h3>
                {notifications.map((notif) => (
                  <div
                    key={notif.id}
                    className={`notif-item glass-card ${notif.read ? 'notif-read' : 'notif-unread'}`}
                    onClick={() => !notif.read && markNotificationRead(notif.id)}
                  >
                    <Bell size={16} color="var(--absent-color)" />
                    <div className="notif-item-body">
                      <p className="notif-item-msg">{notif.message}</p>
                      <p className="notif-item-time">
                        {notif.date} {notif.session}
                      </p>
                    </div>
                    {!notif.read && <span className="unread-dot" />}
                  </div>
                ))}
              </div>
            )}

            <h3 className="section-heading">
              <ClipboardList size={14} /> Recent Sessions
            </h3>
            {recentRecords.length === 0 ? (
              <EmptyState
                Icon={Inbox}
                title="No Recent Records"
                subtitle="Records will appear here after faculty mark attendance."
              />
            ) : (
              recentRecords.map((rec) => {
                const isPresent = rec.status === 'present';
                return (
                  <div
                    key={rec.id}
                    className={`recent-item glass-card ${isPresent ? 'recent-present' : 'recent-absent'}`}
                  >
                    <div className="recent-left">
                      <span className={`recent-status-icon ${isPresent ? 'icon-present' : 'icon-absent'}`}>
                        {isPresent ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                      </span>
                      <div>
                        <p className="recent-subject">{rec.subject}</p>
                        <p className="recent-meta">
                          {rec.session} • {rec.date}
                        </p>
                      </div>
                    </div>
                    <span className={`recent-badge ${isPresent ? 'badge-present' : 'badge-absent'}`}>
                      {isPresent ? 'PRESENT' : 'ABSENT'}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default StudentDashboard;
