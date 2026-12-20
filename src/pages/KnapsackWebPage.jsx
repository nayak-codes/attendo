import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Smartphone,
  Building2,
  Users,
  GraduationCap,
  CheckCircle2,
  CalendarDays,
  BarChart3,
  Trophy,
  FileText,
  CreditCard,
  Footprints,
  Megaphone,
  Briefcase,
  ShieldCheck,
  Star,
  Sun,
  Moon,
  ExternalLink,
  Copy,
  Check,
  Lock,
  Clock,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, doc, onSnapshot } from '../firebase';
import './KnapsackWebPage.css';

const DEFAULT_APK_URL =
  'https://github.com/nayak-codes/attendo/releases/download/v1/knapsack-erp.apk';
const GITHUB_RELEASE_PAGE =
  'https://github.com/nayak-codes/attendo/releases/tag/v1';

const ROLE_WORKSPACES = [
  {
    id: 'principal',
    label: 'Principal Console',
    Icon: Building2,
    tag: 'College Head',
    headline: 'Branch-wide attendance & audit control at a glance.',
    bullets: [
      'Department-wise daily attendance across all branches',
      'Override locked sessions after 6:30 PM cutoff',
      'Appoint HODs & configure campus bell timings',
      'Publish circulars, results, fee dues & placements',
    ],
    preview: {
      title: 'Principal Attendance Overview',
      badge: 'Dept Wise',
      rows: [
        { label: 'CSE Department', meta: '3 Sections • First-Class Rollup', value: '86%', pct: 86, tone: 'green' },
        { label: 'ECE Department', meta: '2 Sections • First-Class Rollup', value: '79%', pct: 79, tone: 'green' },
        { label: 'EEE Department', meta: '2 Sections • First-Class Rollup', value: '68%', pct: 68, tone: 'amber' },
      ],
      footerTag: 'Admin Audit Override Active • Export CSV Ready',
    },
  },
  {
    id: 'hod',
    label: 'Department HOD',
    Icon: Users,
    tag: 'Branch Head',
    headline: 'Run sections, weekly timetables & CSV rosters effortlessly.',
    bullets: [
      'Section-wise daily attendance from first class of the day',
      'Conflict-free weekly Timetable Builder per section',
      'Bulk onboard students via CSV or Excel import',
      'Broadcast circulars & review placement applicants',
    ],
    preview: {
      title: 'CSE Department • Section Attendance',
      badge: 'Today',
      rows: [
        { label: 'Section CSE-A (3rd Year)', meta: '18 Present • 3 Absent', value: '86%', pct: 86, tone: 'green' },
        { label: 'Section CSE-B (3rd Year)', meta: '15 Present • 5 Absent', value: '75%', pct: 75, tone: 'green' },
        { label: 'Section CSE-A (2nd Year)', meta: '21 Present • 1 Absent', value: '95%', pct: 95, tone: 'green' },
      ],
      footerTag: 'CSV / Excel Bulk Import • Timetable Synced',
    },
  },
  {
    id: 'faculty',
    label: 'Faculty Portal',
    Icon: GraduationCap,
    tag: 'Web & Mobile',
    headline: '20-second slot roll call with integrated mid marks & tasks.',
    bullets: [
      'Tap to mark absentees with 3-day student streak dots',
      'Period-timed window locking cleanly at 6:30 PM',
      'Enter Mid 1 & Mid 2 scores by Year & Semester',
      'Post assignments, notice images & approve gate passes',
    ],
    preview: {
      title: 'Operating Systems • Roll Call & Streaks',
      badge: 'Edit Open • 6:30 PM Lock',
      roster: [
        { roll: '23KE1A0501', name: 'Aarav Sharma', streak: ['P', 'P', 'P'], status: 'Present' },
        { roll: '23KE1A0502', name: 'Diya Krishnan', streak: ['P', 'X', 'P'], status: 'Present' },
        { roll: '23KE1A0503', name: 'Rohan Verma', streak: ['X', 'X', 'P'], status: 'Absent' },
      ],
      footerTag: 'Mid Marks (/30) • Assignments • Gate Passes',
    },
  },
  {
    id: 'student',
    label: 'Student App',
    Icon: Smartphone,
    tag: 'Android APK',
    headline: 'Clear attendance math, marks & campus services on mobile.',
    bullets: [
      'Live attendance %, margin & classes needed for 75%',
      'Year & Semester Mid Marks (Mid 1, Mid 2, Average)',
      'Image circulars, KNP fee receipts & OUT-* gate passes',
      'Multi-profile sibling switcher for parents',
    ],
    preview: {
      title: 'Student Home • Live Status',
      badge: '78% Eligible',
      tiles: [
        { name: 'Attendance', sub: '78% • +2 margin', tone: 'green' },
        { name: 'Mid Marks', sub: 'Mid 1 & 2 • 23/30', tone: 'amber' },
        { name: 'Circulars', sub: 'Zoomable notices', tone: 'blue' },
        { name: 'Payments', sub: 'KNP receipts ready', tone: 'purple' },
      ],
      footerTag: 'Results CGPA • Internships • Gate Passes',
    },
  },
];

const SERVICE_TILES = [
  { name: 'Smart Roll Call', sub: 'Slot-timed & 6:30 PM lock', Icon: CheckCircle2, tone: 'green' },
  { name: 'Weekly Timetable', sub: 'Today-first schedule sync', Icon: CalendarDays, tone: 'purple' },
  { name: 'Mid Marks', sub: 'Year/Sem • M1, M2 & Avg', Icon: BarChart3, tone: 'amber' },
  { name: 'Results & CGPA', sub: 'Grades + What-If simulator', Icon: Trophy, tone: 'purple' },
  { name: 'Assignments', sub: 'Link submit & score review', Icon: FileText, tone: 'red' },
  { name: 'Fee Payments', sub: 'Online dues & KNP receipts', Icon: CreditCard, tone: 'green' },
  { name: 'Gate Outings', sub: 'QR OUT-* pass approvals', Icon: Footprints, tone: 'cyan' },
  { name: 'Image Circulars', sub: 'Upload notice scans directly', Icon: Megaphone, tone: 'blue' },
  { name: 'Internships', sub: 'Auto eligibility matching', Icon: Briefcase, tone: 'blue' },
  { name: 'Placement Drives', sub: 'Package filters & rosters', Icon: ShieldCheck, tone: 'purple' },
  { name: 'AI Awareness', sub: 'Workshops & 1-tap RSVP', Icon: Sparkles, tone: 'purple' },
  { name: 'Campus Feedback', sub: 'Ratings & anonymous mode', Icon: Star, tone: 'amber' },
];

const KnapsackWebPage = () => {
  const { user, theme, toggleTheme } = useAuth();
  const navigate = useNavigate();

  const [appConfig, setAppConfig] = useState(null);
  const [hasLocalApk, setHasLocalApk] = useState(false);
  const [copiedApk, setCopiedApk] = useState(false);
  const [activeRole, setActiveRole] = useState('principal');

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'platformConfig', 'mobileApp'),
      (snap) => {
        setAppConfig(snap.exists() ? snap.data() : null);
      },
      () => {}
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/knapsack.apk', { method: 'HEAD' })
      .then((res) => {
        const ct = String(res.headers.get('content-type') || '').toLowerCase();
        if (active && res.ok && !ct.includes('text/html')) setHasLocalApk(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const configuredApkUrl = String(appConfig?.apkUrl || '').trim();
  const directApkUrl = configuredApkUrl || (hasLocalApk ? '/knapsack.apk' : DEFAULT_APK_URL);
  const appVersion = String(appConfig?.version || '1.0.2').trim();

  const roleData = ROLE_WORKSPACES.find((r) => r.id === activeRole) || ROLE_WORKSPACES[0];

  const handleCopyApkLink = () => {
    const shareUrl = directApkUrl.startsWith('http')
      ? directApkUrl
      : `${window.location.origin}${directApkUrl}`;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    setCopiedApk(true);
    setTimeout(() => setCopiedApk(false), 2000);
  };

  const handleBackToPortal = () => {
    if (!user) {
      navigate('/');
      return;
    }
    if (user.role === 'superadmin') navigate('/superadmin');
    else if (user.role === 'admin') navigate('/admin');
    else if (user.role === 'coordinator') navigate('/coordinator');
    else if (user.role === 'teacher') navigate('/teacher');
    else navigate('/student');
  };

  return (
    <div className="kw-page">
      {/* Top Navbar */}
      <header className="kw-topbar">
        <div className="kw-container kw-topbar-inner">
          <div className="kw-brand-group">
            <img src="/app-logo.png" alt="Knapsack" className="kw-brand-logo" />
            <span className="kw-brand-name">
              Knap<span>sack</span>
            </span>
          </div>

          <nav className="kw-nav-anchors" aria-label="Page navigation">
            <a href="#workspaces">Workspaces</a>
            <a href="#services">Modules</a>
            <a href="#download">Android App</a>
          </nav>

          <div className="kw-topbar-actions">
            <button
              type="button"
              className="kw-theme-btn"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button type="button" className="btn-primary kw-portal-btn" onClick={handleBackToPortal}>
              <ArrowLeft size={14} />
              <span>{user ? 'Workspace' : 'Portal Login'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="kw-container kw-main">
        {/* Visual Hero Showcase */}
        <section className="kw-hero">
          <div className="kw-hero-copy">
            <div className="kw-release-pill">
              <span className="kw-live-dot" />
              <span>v{appVersion} • Web ERP &amp; Android App</span>
            </div>

            <h1 className="kw-hero-title">
              One campus platform for attendance, academics &amp; student services.
            </h1>

            <p className="kw-hero-sub">
              Unify Principals, HODs, Faculty, and Students in real time — built for engineering
              colleges with strict 6:30 PM attendance locks and instant mobile sync.
            </p>

            <div className="kw-hero-actions">
              <a
                href={directApkUrl}
                download="knapsack-erp.apk"
                target={directApkUrl.startsWith('http') ? '_blank' : undefined}
                rel={directApkUrl.startsWith('http') ? 'noreferrer' : undefined}
                className="btn-primary kw-apk-btn"
              >
                <Download size={17} />
                <span>Download APK (71.6 MB)</span>
              </a>

              <button
                type="button"
                className="btn-secondary kw-copy-btn"
                onClick={handleCopyApkLink}
              >
                {copiedApk ? <Check size={15} /> : <Copy size={15} />}
                <span>{copiedApk ? 'Copied' : 'Copy Link'}</span>
              </button>
            </div>

            <div className="kw-trust-strip">
              <span><Lock size={13} /> 6:30 PM Faculty Lock</span>
              <span><FileText size={13} /> CSV / Excel Import</span>
              <span><Smartphone size={13} /> com.knapsack.io</span>
            </div>
          </div>

          {/* Layered Product UI Preview (Desktop Console + Mobile App) */}
          <div className="kw-showcase" aria-hidden="true">
            <div className="kw-browser-frame">
              <div className="kw-browser-bar">
                <div className="kw-dots">
                  <span />
                  <span />
                  <span />
                </div>
                <span className="kw-browser-url">knapsack-erp.vercel.app</span>
                <span className="kw-live-chip">Live Sync</span>
              </div>

              <div className="kw-browser-body">
                <div className="kw-mock-head">
                  <div>
                    <div className="kw-mock-title">Department Attendance Overview</div>
                    <div className="kw-mock-sub">First-class daily rollup • Today</div>
                  </div>
                  <span className="kw-mock-pct">84% Avg</span>
                </div>

                <div className="kw-mock-bars">
                  {[
                    { name: 'CSE', pct: 88, color: 'var(--present-color)' },
                    { name: 'ECE', pct: 81, color: 'var(--present-color)' },
                    { name: 'EEE', pct: 76, color: 'var(--accent-blue)' },
                  ].map((b) => (
                    <div key={b.name} className="kw-mock-bar-row">
                      <span className="kw-mb-lbl">{b.name}</span>
                      <div className="kw-mb-track">
                        <div className="kw-mb-fill" style={{ width: `${b.pct}%`, background: b.color }} />
                      </div>
                      <span className="kw-mb-val">{b.pct}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Overlapping Mobile Preview */}
            <div className="kw-phone-frame">
              <div className="kw-phone-notch" />
              <div className="kw-phone-head">
                <img src="/app-logo.png" alt="" />
                <div>
                  <strong>Knapsack</strong>
                  <span>Student App</span>
                </div>
                <span className="kw-phone-badge">78%</span>
              </div>
              <div className="kw-phone-bar">
                <div style={{ width: '78%' }} />
              </div>
              <div className="kw-phone-grid">
                <div><span>Attendance</span><strong>Eligible</strong></div>
                <div><span>Mid Marks</span><strong>23 / 30</strong></div>
                <div><span>Circulars</span><strong>Image Notice</strong></div>
                <div><span>Outings</span><strong>OUT-4821</strong></div>
              </div>
            </div>
          </div>
        </section>

        {/* Key Metrics Strip */}
        <section className="kw-metrics-strip glass-card">
          <div className="kw-m-item">
            <strong>4 Tiers</strong>
            <span>Principal, HOD, Faculty &amp; Student</span>
          </div>
          <div className="kw-m-div" />
          <div className="kw-m-item">
            <strong>14 Modules</strong>
            <span>Attendance, Marks, Fees, Passes &amp; Careers</span>
          </div>
          <div className="kw-m-div" />
          <div className="kw-m-item">
            <strong>6:30 PM</strong>
            <span>Automatic lock with Admin audit override</span>
          </div>
          <div className="kw-m-div" />
          <div className="kw-m-item">
            <strong>71.6 MB</strong>
            <span>Direct Android APK (v{appVersion})</span>
          </div>
        </section>

        {/* Interactive Role Workspaces (Visual Preview + Concise Bullets) */}
        <section id="workspaces" className="kw-section">
          <div className="kw-section-top">
            <div>
              <span className="kw-kicker">Interactive Preview</span>
              <h2>Built for Every Role on Campus</h2>
            </div>

            <div className="kw-role-pills" role="tablist" aria-label="Workspace roles">
              {ROLE_WORKSPACES.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={activeRole === id}
                  className={`kw-role-pill ${activeRole === id ? 'active' : ''}`}
                  onClick={() => setActiveRole(id)}
                >
                  <Icon size={14} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="kw-ws-panel glass-card" role="tabpanel">
            <div className="kw-ws-left">
              <span className="kw-ws-tag">{roleData.tag}</span>
              <h3>{roleData.headline}</h3>
              <ul className="kw-ws-bullets">
                {roleData.bullets.map((b) => (
                  <li key={b}>
                    <CheckCircle2 size={15} />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="kw-ws-right">
              <div className="kw-preview-window">
                <div className="kw-pw-top">
                  <strong>{roleData.preview.title}</strong>
                  <span>{roleData.preview.badge}</span>
                </div>

                {roleData.preview.rows && (
                  <div className="kw-pw-rows">
                    {roleData.preview.rows.map((r) => (
                      <div key={r.label} className="kw-pw-row">
                        <div className="kw-pw-row-top">
                          <span>{r.label}</span>
                          <strong className={`tone-${r.tone}`}>{r.value}</strong>
                        </div>
                        <div className="kw-pw-track">
                          <div
                            className={`kw-pw-fill tone-${r.tone}`}
                            style={{ width: `${r.pct}%` }}
                          />
                        </div>
                        <div className="kw-pw-meta">{r.meta}</div>
                      </div>
                    ))}
                  </div>
                )}

                {roleData.preview.roster && (
                  <div className="kw-pw-roster">
                    {roleData.preview.roster.map((st) => (
                      <div key={st.roll} className="kw-pw-stu">
                        <div>
                          <span className="kw-pw-roll">{st.roll}</span>
                          <strong>{st.name}</strong>
                        </div>
                        <div className="kw-pw-stu-right">
                          <div className="kw-pw-streaks">
                            {st.streak.map((s, idx) => (
                              <span key={idx} className={s === 'P' ? 's-p' : 's-x'}>
                                {s}
                              </span>
                            ))}
                          </div>
                          <span className={`kw-pw-pill ${st.status === 'Present' ? 'p' : 'a'}`}>
                            {st.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {roleData.preview.tiles && (
                  <div className="kw-pw-tiles">
                    {roleData.preview.tiles.map((t) => (
                      <div key={t.name} className="kw-pw-tile">
                        <strong>{t.name}</strong>
                        <span className={`tone-${t.tone}`}>{t.sub}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="kw-pw-foot">
                  <Clock size={12} />
                  <span>{roleData.preview.footerTag}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Clean 12-Tile Bento Services Grid (No walls of text!) */}
        <section id="services" className="kw-section">
          <div className="kw-section-top">
            <div>
              <span className="kw-kicker">Campus Suite</span>
              <h2>Everything Synchronized in One App</h2>
            </div>
            <span className="kw-sub-note">All features work seamlessly across Web &amp; Android</span>
          </div>

          <div className="kw-bento-grid">
            {SERVICE_TILES.map(({ name, sub, Icon, tone }) => (
              <div key={name} className="kw-bento-tile glass-card">
                <span className={`kw-icon-box tone-${tone}`}>
                  <Icon size={18} />
                </span>
                <div>
                  <div className="kw-bento-name">{name}</div>
                  <div className="kw-bento-sub">{sub}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* High-Contrast Android APK Download Banner */}
        <section id="download" className="kw-apk-banner">
          <div className="kw-banner-left">
            <div className="kw-banner-app">
              <img src="/app-logo.png" alt="Knapsack Android" />
              <div>
                <span className="kw-banner-pill">Android APK • v{appVersion}</span>
                <h2>Install Knapsack on Android</h2>
                <p>Package: com.knapsack.io • File: knapsack-erp.apk (71.6 MB)</p>
              </div>
            </div>

            <div className="kw-banner-steps">
              <span>1. Download APK</span>
              <ArrowRight size={13} />
              <span>2. Allow Browser Install</span>
              <ArrowRight size={13} />
              <span>3. Sign In with Campus ID</span>
            </div>
          </div>

          <div className="kw-banner-actions">
            <a
              href={directApkUrl}
              download="knapsack-erp.apk"
              target={directApkUrl.startsWith('http') ? '_blank' : undefined}
              rel={directApkUrl.startsWith('http') ? 'noreferrer' : undefined}
              className="kw-banner-btn-primary"
            >
              <Download size={17} />
              <span>Download APK</span>
            </a>

            <div className="kw-banner-sub-links">
              <a href={GITHUB_RELEASE_PAGE} target="_blank" rel="noreferrer">
                GitHub Release (v1.0.0) <ExternalLink size={12} />
              </a>
              <button type="button" onClick={handleBackToPortal}>
                {user ? 'Back to Workspace' : 'Open Web Portal'} <ArrowRight size={12} />
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

export default KnapsackWebPage;
