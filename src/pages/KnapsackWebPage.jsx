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
  Sparkles,
  ShieldCheck,
  Star,
  Sun,
  Moon,
  ExternalLink,
  Copy,
  Check,
  Lock,
  Layers,
  Bell,
  FileSpreadsheet,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, doc, onSnapshot } from '../firebase';
import './KnapsackWebPage.css';

const DEFAULT_APK_URL =
  'https://github.com/nayak-codes/attendo/releases/download/v1/knapsack-erp.apk';
const GITHUB_RELEASE_PAGE =
  'https://github.com/nayak-codes/attendo/releases/tag/v1';

const PILLARS = [
  {
    Icon: Lock,
    tone: 'blue',
    title: '6:30 PM Audit Lock & Admin Control',
    body: 'Faculty roll call opens only at the scheduled period start time and locks automatically at 6:30 PM the same day. Only the College Head can edit locked sessions, with automatic "Edited by Admin" audit tagging.',
  },
  {
    Icon: Layers,
    tone: 'purple',
    title: 'Three-Tier Attendance Rollup',
    body: 'Faculty track subject periods, Dept. HODs review section-wise daily attendance based on each section’s first class of the day, and Principals monitor clean department-wise reports without period inflation.',
  },
  {
    Icon: FileSpreadsheet,
    tone: 'green',
    title: 'CSV / Excel Onboarding & Reporting',
    body: 'HODs and Principals can onboard full student batches via CSV or Excel spreadsheets, build conflict-free weekly timetables, and export clean department or section attendance reports in one click.',
  },
  {
    Icon: Bell,
    tone: 'amber',
    title: 'Actionable Alerts & 75% Target Guard',
    body: 'Students receive absent alerts, assignment reminders, fee due notices, gate-pass updates, and automatic math showing how many consecutive classes are needed to reach or stay above the 75% exam requirement.',
  },
];

const ROLE_TABS = [
  {
    id: 'principal',
    label: 'College Head / Principal',
    Icon: Building2,
    surface: 'Web Console & Mobile App',
    summary:
      'Complete institutional command center across every branch (CSE, ECE, EEE, and more) with audit authority and campus-wide communication.',
    capabilities: [
      {
        title: 'Department-Wise Attendance View',
        detail:
          'Monitor daily and period-filtered (Today, Yesterday, This Week, Last Week, This Month, Last Month, Custom Date) attendance grouped cleanly by department from each section’s first class.',
      },
      {
        title: 'Locked Session Audit Override',
        detail:
          'Drill down into any department or period to edit attendance records after the 6:30 PM faculty lock window closes, plus CSV report exports.',
      },
      {
        title: 'HOD Governance & Bell Config',
        detail:
          'Appoint Department HODs, review faculty credentials and section assignments, and manage campus-wide bell schedules and period durations.',
      },
      {
        title: 'Official Circulars, Results, Fees & Drives',
        detail:
          'Upload scanned circular images, issue college or student fee invoices, publish semester SGPA/CGPA results, and post campus placement drives.',
      },
    ],
  },
  {
    id: 'hod',
    label: 'Department HOD',
    Icon: Users,
    surface: 'HOD Web Console',
    summary:
      'Dedicated branch workspace built to run sections, timetables, faculty allocation, bulk student onboarding, and daily first-hour section tracking.',
    capabilities: [
      {
        title: 'Section-Wise Daily Attendance',
        detail:
          'Clean section attendance cards computed from each section’s first class of the day — filterable by section and date presets without subject or slot clutter.',
      },
      {
        title: 'Weekly Timetable Builder',
        detail:
          'Assign subjects and faculty across Monday–Saturday periods for every section, automatically feeding live teacher and student daily schedules.',
      },
      {
        title: 'Bulk CSV / Excel Student Import',
        detail:
          'Register entire student rosters by uploading CSV or Excel sheets, alongside individual editing, section filtering, and roll-number search.',
      },
      {
        title: 'Department Circulars & Drives',
        detail:
          'Broadcast notice images directly to students and manage department internship or placement drives with live applicant lists.',
      },
    ],
  },
  {
    id: 'faculty',
    label: 'Faculty',
    Icon: GraduationCap,
    surface: 'Web Portal & Mobile App',
    summary:
      'Designed to take roll call in under 20 seconds while keeping mid marks, assignments, circulars, and student outing approvals organized in one place.',
    capabilities: [
      {
        title: 'Slot-Timed Roll Call & 3-Day Streak',
        detail:
          'Students default to Present; tap to mark Absent with each student’s last 3 active class days status visible right on the card or compact list.',
      },
      {
        title: 'Class Analytics & Absentee Follow-Up',
        detail:
          'Filter Today Absent, Low (< 75%), or Safe (>= 75%) students per allocated section and send instant attendance reminders.',
      },
      {
        title: 'Mid 1 & Mid 2 Entry by Year & Semester',
        detail:
          'Batch-enter Mid 1 and Mid 2 scores (/30) per allocated section cleanly separated by Academic Year and Semester (Sem 1 / Sem 2).',
      },
      {
        title: 'Assignments, Outings & Circulars',
        detail:
          'Publish section tasks with notifications, review student links and grade submissions, upload circular images, and approve or reject outing gate passes.',
      },
    ],
  },
  {
    id: 'student',
    label: 'Student & Parent',
    Icon: Smartphone,
    surface: 'Knapsack Android App',
    summary:
      'Fast, light-first mobile companion giving students and parents transparent attendance math, academic records, and 12 live campus services.',
    capabilities: [
      {
        title: 'Real-Time Attendance & Recovery Math',
        detail:
          'View overall and subject-wise attendance with Overall, Today, Yesterday, and Custom Date Range filters, calendar dot heatmap, and classes needed for 75%.',
      },
      {
        title: 'Mid 1, Mid 2 & Average Breakdown',
        detail:
          'Filter marks by Year and Semester dropdowns and switch between Mid 1, Mid 2, and combined Average views with 80/20 internal calculation.',
      },
      {
        title: 'Image Circulars, Fees & Gate Passes',
        detail:
          'Zoom into uploaded official notice images, clear due fees with KNP receipts, and submit outing pass requests tracking Approved OUT-* codes.',
      },
      {
        title: 'Multi-Profile Switching & Placements',
        detail:
          'Parents can switch between multiple linked students, run What-If CGPA scenarios, apply to eligible internships/jobs, and RSVP to AI workshops.',
      },
    ],
  },
];

const CAMPUS_MODULES = [
  {
    name: 'Attendance & Analytics',
    studentView: 'Live %, calendar heatmap & 75% safe/needed calculator',
    staffView: 'Slot-timed Web & Mobile roll call, 3-day dots & 6:30 PM lock',
    Icon: CheckCircle2,
    tone: 'green',
  },
  {
    name: 'Smart Timetable',
    studentView: 'Today-first schedule with Sunday/holiday state & live indicators',
    staffView: 'HOD/Admin weekly Timetable Builder synced to teacher allocations',
    Icon: CalendarDays,
    tone: 'purple',
  },
  {
    name: 'Mid Marks',
    studentView: 'Year & Semester dropdowns with Mid 1, Mid 2 & Average tabs',
    staffView: 'Batch /30 entry per Year & Semester on Web & Mobile Faculty portals',
    Icon: BarChart3,
    tone: 'amber',
  },
  {
    name: 'Results & CGPA Planner',
    studentView: 'Verified semester SGPA/backlogs plus interactive What-If CGPA tool',
    staffView: 'Admin semester result publishing with automatic CGPA calculation',
    Icon: Trophy,
    tone: 'purple',
  },
  {
    name: 'Assignments',
    studentView: 'All / Pending / Submitted filters with link & note submission',
    staffView: 'Post section assignments, inspect links, score & mark Reviewed',
    Icon: FileText,
    tone: 'red',
  },
  {
    name: 'Fee Payments',
    studentView: 'Pending dues, payment method confirmation & KNP receipt download',
    staffView: 'Create college-wide or student-specific fee invoices & track paid status',
    Icon: CreditCard,
    tone: 'green',
  },
  {
    name: 'Gate Outings',
    studentView: 'Submit pass reason/time slot & show Approved OUT-* gate code',
    staffView: 'Approve or reject requests with instant notification to student',
    Icon: Footprints,
    tone: 'cyan',
  },
  {
    name: 'Image Circulars',
    studentView: 'Category filters (Exam, Urgent, Academic, Event) & zoomable notice image',
    staffView: 'Upload notice photos/scans directly from Web without retyping text',
    Icon: Megaphone,
    tone: 'blue',
  },
  {
    name: 'Internships',
    studentView: 'Automatic attendance % & CGPA eligibility check + 1-tap apply',
    staffView: 'Publish internship drives & view live eligible applicant roster',
    Icon: Briefcase,
    tone: 'blue',
  },
  {
    name: 'Placement Jobs',
    studentView: 'Track full-time campus placement drives, criteria & application status',
    staffView: 'Post package/cutoff criteria from Principal, HOD, or Faculty consoles',
    Icon: ShieldCheck,
    tone: 'purple',
  },
  {
    name: 'AI Awareness',
    studentView: '1-tap workshop seat RSVP + expandable prompting & academic guides',
    staffView: 'Schedule campus seminars/bootcamps & track live student RSVPs',
    Icon: Sparkles,
    tone: 'purple',
  },
  {
    name: 'Admissions & Profile',
    studentView: 'Verified institution enrollment card + 1-tap Admin update request',
    staffView: 'Institution-scoped student records, branch/year updates & parent switching',
    Icon: UserCheck,
    tone: 'green',
  },
  {
    name: 'Campus Feedback',
    studentView: 'Category/subject star ratings & optional anonymous submission log',
    staffView: 'Live average rating summary & student comments dashboard',
    Icon: Star,
    tone: 'amber',
  },
  {
    name: 'Multi-Profile Switching',
    studentView: 'Link multiple student roll numbers cleanly inside one parent/student app',
    staffView: 'Instant profile switch without signing out or losing notifications',
    Icon: Users,
    tone: 'cyan',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Provision & Onboard',
    desc: 'College Head provisions the campus node and appoints branch HODs. HODs create year sections, import student CSV/Excel sheets, and configure weekly timetables.',
  },
  {
    step: '02',
    title: 'Real-Time Class Roll Call',
    desc: 'When a scheduled period starts, Faculty mark attendance on Web or Mobile with 3-day student streak dots visible. Same-day edits stay open until 6:30 PM.',
  },
  {
    step: '03',
    title: 'HOD & Principal Visibility',
    desc: 'HODs immediately view first-class section attendance per day, while the Principal monitors department-wide attendance and retains audit override access after lock.',
  },
  {
    step: '04',
    title: 'Continuous Campus Sync',
    desc: 'Mid marks, uploaded circular images, assignments, fee receipts, outing gate passes, and placement drives sync live to students and parents in the Android app.',
  },
];

const INSTALL_STEPS = [
  'Download knapsack-erp.apk (71.6 MB) on your Android device.',
  'Open the downloaded file and allow browser install permission if prompted.',
  'Select your college node and sign in as Student, Faculty, HOD, or Admin.',
];

const KnapsackWebPage = () => {
  const { user, theme, toggleTheme } = useAuth();
  const navigate = useNavigate();

  const [appConfig, setAppConfig] = useState(null);
  const [hasLocalApk, setHasLocalApk] = useState(false);
  const [copiedApk, setCopiedApk] = useState(false);
  const [activeRoleTab, setActiveRoleTab] = useState('principal');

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
        const contentType = String(res.headers.get('content-type') || '').toLowerCase();
        const isBinary = res.ok && !contentType.includes('text/html');
        if (active && isBinary) setHasLocalApk(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const configuredApkUrl = String(appConfig?.apkUrl || '').trim();
  const directApkUrl = configuredApkUrl || (hasLocalApk ? '/knapsack.apk' : DEFAULT_APK_URL);
  const appVersion = String(appConfig?.version || '1.0.2').trim();
  const releaseNotes = String(
    appConfig?.notes ||
      'Latest Android build (knapsack-erp.apk • 71.6 MB) featuring 14 live campus modules, Mid 1/2/Average breakdown, zoomable image circulars, and real-time attendance.'
  ).trim();

  const currentRole = ROLE_TABS.find((r) => r.id === activeRoleTab) || ROLE_TABS[0];
  const CurrentRoleIcon = currentRole.Icon;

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
      <header className="kw-topbar">
        <div className="kw-container kw-topbar-inner">
          <div className="kw-brand-group">
            <img src="/app-logo.png" alt="Knapsack" className="kw-brand-logo" />
            <div>
              <span className="kw-brand-name">
                Knap<span>sack</span>
              </span>
              <span className="kw-brand-tag">Institutional Campus Platform</span>
            </div>
          </div>

          <nav className="kw-nav-anchors" aria-label="Page sections">
            <a href="#pillars">Architecture</a>
            <a href="#roles">Workspaces</a>
            <a href="#modules">Campus Modules</a>
            <a href="#workflow">Workflow</a>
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
              <ArrowLeft size={15} />
              <span>{user ? 'Back to Workspace' : 'Portal Sign In'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="kw-container kw-main">
        {/* Editorial Split Hero */}
        <section className="kw-hero">
          <div className="kw-hero-left">
            <div className="kw-release-pill">
              <span className="kw-live-dot" />
              <span>Release v{appVersion}</span>
              <span className="kw-pill-sep">•</span>
              <span>Multi-Tenant Campus ERP &amp; Android App</span>
            </div>

            <h1 className="kw-hero-title">
              The unified attendance and campus operations system for colleges.
            </h1>

            <p className="kw-hero-desc">
              Knapsack replaces disconnected registers, Excel sheets, and WhatsApp notices with
              one synchronized Web and Android platform connecting Principals, Department HODs,
              Faculty, Students, and Parents in real time.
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
                <span>Download Android APK (71.6 MB)</span>
              </a>

              <button
                type="button"
                className="btn-secondary kw-copy-btn"
                onClick={handleCopyApkLink}
              >
                {copiedApk ? <Check size={15} /> : <Copy size={15} />}
                <span>{copiedApk ? 'Download Link Copied' : 'Copy APK Link'}</span>
              </button>
            </div>

            <div className="kw-meta-line">
              <span>Package: com.knapsack.io</span>
              <span>•</span>
              <span>Asset: knapsack-erp.apk</span>
              <span>•</span>
              <span>Android 8.0+</span>
            </div>
          </div>

          <aside className="kw-release-card glass-card" aria-label="Android APK release details">
            <div className="kw-rc-header">
              <img src="/app-logo.png" alt="Knapsack Android" className="kw-rc-logo" />
              <div className="kw-rc-head-text">
                <div className="kw-rc-title">Knapsack Mobile App</div>
                <div className="kw-rc-sub">v{appVersion} • Universal Android APK</div>
              </div>
              <span className="kw-rc-badge">Verified Build</span>
            </div>

            <div className="kw-rc-notes">
              <div className="kw-rc-label">Release Overview</div>
              <p>{releaseNotes}</p>
            </div>

            <div className="kw-rc-steps">
              <div className="kw-rc-label">3-Step Android Installation</div>
              <ol>
                {INSTALL_STEPS.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>

            <a
              href={GITHUB_RELEASE_PAGE}
              target="_blank"
              rel="noreferrer"
              className="kw-playstore-link"
            >
              <span>View Official Release Notes (GitHub v1.0.0)</span>
              <ExternalLink size={13} />
            </a>
          </aside>
        </section>

        {/* Platform Pillars */}
        <section id="pillars" className="kw-section">
          <div className="kw-section-head">
            <span className="kw-kicker">Architecture &amp; Governance</span>
            <h2>Built Around Real College Operations</h2>
            <p>
              Every policy — from class-time attendance locking to first-class daily HOD reporting —
              mirrors how engineering colleges actually operate on the ground.
            </p>
          </div>

          <div className="kw-pillars-grid">
            {PILLARS.map(({ Icon, tone, title, body }) => (
              <div key={title} className="kw-pillar-card glass-card">
                <span className={`kw-icon-box tone-${tone}`}>
                  <Icon size={18} />
                </span>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Interactive Role Deep-Dive */}
        <section id="roles" className="kw-section">
          <div className="kw-section-head">
            <span className="kw-kicker">Role-Based Workspaces</span>
            <h2>Tailored Controls for Every Tier on Campus</h2>
            <p>
              Select a workspace below to inspect the exact tools available across Web Portal and Mobile App.
            </p>
          </div>

          <div className="kw-role-explorer glass-card">
            <div className="kw-re-tabs" role="tablist" aria-label="Campus roles">
              {ROLE_TABS.map(({ id, label, Icon }) => {
                const active = activeRoleTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`kw-re-tab ${active ? 'active' : ''}`}
                    onClick={() => setActiveRoleTab(id)}
                  >
                    <Icon size={15} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="kw-re-body" role="tabpanel">
              <div className="kw-re-summary">
                <div className="kw-re-head">
                  <div className="kw-re-title-wrap">
                    <span className="kw-icon-box tone-blue">
                      <CurrentRoleIcon size={19} />
                    </span>
                    <div>
                      <h3>{currentRole.label}</h3>
                      <span className="kw-re-surface">{currentRole.surface}</span>
                    </div>
                  </div>
                </div>
                <p className="kw-re-desc">{currentRole.summary}</p>
              </div>

              <div className="kw-re-grid">
                {currentRole.capabilities.map((cap) => (
                  <div key={cap.title} className="kw-re-item">
                    <div className="kw-re-item-head">
                      <CheckCircle2 size={15} />
                      <strong>{cap.title}</strong>
                    </div>
                    <p>{cap.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Detailed Campus Modules Matrix */}
        <section id="modules" className="kw-section">
          <div className="kw-section-head">
            <span className="kw-kicker">Complete Module Catalog</span>
            <h2>14 Live Campus Modules — Web &amp; Mobile Synchronized</h2>
            <p>
              Every service updates instantly in Firestore across student screens and staff administration consoles.
            </p>
          </div>

          <div className="kw-catalog-grid">
            {CAMPUS_MODULES.map(({ name, studentView, staffView, Icon, tone }) => (
              <div key={name} className="kw-catalog-card glass-card">
                <div className="kw-cat-head">
                  <span className={`kw-icon-box tone-${tone}`}>
                    <Icon size={17} />
                  </span>
                  <h3>{name}</h3>
                </div>
                <div className="kw-cat-rows">
                  <div className="kw-cat-row">
                    <span className="kw-cat-lbl">Student Experience</span>
                    <span className="kw-cat-val">{studentView}</span>
                  </div>
                  <div className="kw-cat-row">
                    <span className="kw-cat-lbl">Staff / Admin Control</span>
                    <span className="kw-cat-val">{staffView}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Daily Institutional Lifecycle */}
        <section id="workflow" className="kw-section">
          <div className="kw-section-head">
            <span className="kw-kicker">Daily Campus Workflow</span>
            <h2>How Knapsack Runs Every Academic Day</h2>
            <p>
              From initial semester setup to evening audit locks, every action stays accountable.
            </p>
          </div>

          <div className="kw-workflow-grid">
            {WORKFLOW_STEPS.map((item) => (
              <div key={item.step} className="kw-workflow-card glass-card">
                <span className="kw-wf-num">{item.step}</span>
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Footer CTA */}
        <footer className="kw-footer glass-card">
          <div>
            <strong>Ready to Launch Knapsack at Your Institution?</strong>
            <p>
              Share the direct Android APK link with students and faculty, or sign in to the Web Portal to configure your college server.
            </p>
          </div>
          <div className="kw-footer-actions">
            <a
              href={directApkUrl}
              download="knapsack-erp.apk"
              target={directApkUrl.startsWith('http') ? '_blank' : undefined}
              rel={directApkUrl.startsWith('http') ? 'noreferrer' : undefined}
              className="btn-secondary"
            >
              <Download size={15} />
              <span>Download APK</span>
            </a>
            <button type="button" className="btn-primary" onClick={handleBackToPortal}>
              <span>{user ? 'Go to Workspace' : 'Open College Portal'}</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </footer>
      </main>
    </div>
  );
};

export default KnapsackWebPage;
