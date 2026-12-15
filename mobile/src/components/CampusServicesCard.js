import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

const SERVICE_ITEMS = [
  { id: 'attendance', label: 'Attendance', icon: 'checkmark-circle', tone: 'present' },
  { id: 'timetable', label: 'Timetable', icon: 'calendar', tone: 'purple' },
  { id: 'mid_marks', label: 'Mid Marks', icon: 'bar-chart', tone: 'warning' },
  { id: 'results', label: 'Results', icon: 'trophy', tone: 'purple' },
  { id: 'assignment', label: 'Assignment', icon: 'document-text', tone: 'absent' },
  { id: 'payments', label: 'Payments', icon: 'card', tone: 'present' },
  { id: 'outings', label: 'Outings', icon: 'walk', tone: 'cyan' },
  { id: 'circulars', label: 'Circulars', icon: 'megaphone', tone: 'blue' },
  { id: 'internships', label: 'Internships', icon: 'briefcase', tone: 'cyan' },
  { id: 'jobs', label: 'Jobs', icon: 'ribbon', tone: 'blue' },
  { id: 'ai_awareness', label: 'AI Awareness', icon: 'sparkles', tone: 'purple' },
  { id: 'admissions', label: 'Admissions', icon: 'school', tone: 'present' },
  { id: 'feedback', label: 'Feedback', icon: 'star', tone: 'warning' },
  { id: 'profile', label: 'Profile', icon: 'person', tone: 'blue' },
];

const INITIAL_OUTINGS = [
  { id: 'out-1', reason: 'Home Visit (Weekend)', date: '2026-12-13', slot: '09:00 AM - 06:00 PM', status: 'Approved' },
  { id: 'out-2', reason: 'Bank & Documentation', date: '2026-11-28', slot: '02:00 PM - 05:00 PM', status: 'Completed' },
];

const INTERNSHIP_LIST = [
  { id: 'int-1', role: 'Frontend Developer Intern', org: 'TechNova Labs', meta: 'Remote • 6 Months • Stipend' },
  { id: 'int-2', role: 'Data Analytics Trainee', org: 'InsightGrid', meta: 'Hybrid • 3 Months • Certificate' },
  { id: 'int-3', role: 'Cloud Support Intern', org: 'SkyScale Systems', meta: 'On-site • 4 Months • Stipend' },
];

const JOB_LIST = [
  { id: 'job-1', role: 'Software Engineer Trainee', org: 'Vertex Systems', meta: 'CTC 5.5 LPA • 75%+ Attendance' },
  { id: 'job-2', role: 'Associate QA Analyst', org: 'PulseWorks', meta: 'CTC 4.2 LPA • No Active Backlogs' },
];

const SEMESTER_RESULTS = [
  { sem: 'Semester 4', sgpa: '8.74', credits: '22', status: 'Pass' },
  { sem: 'Semester 3', sgpa: '8.52', credits: '21', status: 'Pass' },
  { sem: 'Semester 2', sgpa: '8.40', credits: '20', status: 'Pass' },
  { sem: 'Semester 1', sgpa: '8.28', credits: '20', status: 'Pass' },
];

const AI_TOPICS = [
  { title: 'Prompt Engineering Basics', sub: 'Practical workflows for coding & study notes', tag: 'Workshop' },
  { title: 'AI Ethics & Academic Integrity', sub: 'Responsible usage guidelines for projects', tag: 'Seminar' },
  { title: 'ML & Edge Compute Lab', sub: 'Introductory hands-on session • CSE Block', tag: 'Hands-on' },
];

export default function CampusServicesCard({
  subjects = [],
  notices = [],
  overallPct = 0,
  totalClasses = 0,
  todayClassCount = 0,
  isClassLive = false,
  userProfile = {},
  onOpenTab,
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [activeService, setActiveService] = useState(null);

  const [outings, setOutings] = useState(INITIAL_OUTINGS);
  const [outingReason, setOutingReason] = useState('');
  const [outingDate, setOutingDate] = useState(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  });

  const [fbCategory, setFbCategory] = useState('Faculty');
  const [fbRating, setFbRating] = useState(5);
  const [fbNote, setFbNote] = useState('');
  const [fbSubmitted, setFbSubmitted] = useState(false);

  const [appliedMap, setAppliedMap] = useState({});
  const [paidFeesMap, setPaidFeesMap] = useState({ tuition: true, transport: true, exam: false });
  const [submittedAssignMap, setSubmittedAssignMap] = useState({ 1: true });

  const subjectNames = useMemo(() => {
    const clean = (subjects || []).filter(Boolean);
    return clean.length > 0
      ? clean
      : ['Data Structures', 'Operating Systems', 'Computer Networks', 'Software Engineering', 'DBMS'];
  }, [subjects]);

  const assignmentCount = Math.min(subjectNames.length, 4);
  const pendingAssignCount = useMemo(() => {
    let pending = 0;
    for (let i = 0; i < assignmentCount; i++) {
      if (!submittedAssignMap[i]) pending++;
    }
    return pending;
  }, [assignmentCount, submittedAssignMap]);

  const dueFeesCount = useMemo(
    () => Object.values(paidFeesMap).filter((paid) => !paid).length,
    [paidFeesMap]
  );

  const pendingOutingsCount = useMemo(
    () => outings.filter((o) => o.status === 'Pending').length,
    [outings]
  );

  const appliedIntCount = useMemo(
    () => INTERNSHIP_LIST.filter((i) => appliedMap[i.id]).length,
    [appliedMap]
  );

  const appliedJobCount = useMemo(
    () => JOB_LIST.filter((j) => appliedMap[j.id]).length,
    [appliedMap]
  );

  const toneMap = useMemo(() => {
    const cyanBg = colors.isDark ? 'rgba(14, 165, 233, 0.16)' : '#E0F2FE';
    return {
      blue: { color: colors.accentBlue, bg: colors.accentBlueGlow },
      purple: { color: colors.accentPurple, bg: colors.accentPurpleBg },
      present: { color: colors.present, bg: colors.presentBg },
      warning: { color: colors.warning, bg: colors.warningBg },
      absent: { color: colors.absent, bg: colors.absentBg },
      cyan: { color: colors.accentCyan, bg: cyanBg },
    };
  }, [colors]);

  const getServiceMeta = (id) => {
    switch (id) {
      case 'attendance': {
        if (totalClasses === 0) return { text: 'No records', color: colors.textMuted };
        const attColor =
          overallPct >= 75 ? colors.present : overallPct >= 65 ? colors.warning : colors.absent;
        return {
          text: `${overallPct}% • ${overallPct >= 75 ? 'Eligible' : 'Low'}`,
          color: attColor,
          dot: attColor,
        };
      }
      case 'timetable':
        return isClassLive
          ? { text: 'Live now', color: colors.accentBlue, dot: colors.accentBlue }
          : { text: `${todayClassCount} classes`, color: colors.textMuted };
      case 'mid_marks':
        return { text: 'Mid 1 & 2', color: colors.textMuted };
      case 'results':
        return { text: '8.49 CGPA', color: colors.present };
      case 'assignment':
        return pendingAssignCount > 0
          ? { text: `${pendingAssignCount} pending`, color: colors.warning, dot: colors.warning }
          : { text: 'All submitted', color: colors.present };
      case 'payments':
        return dueFeesCount > 0
          ? { text: `${dueFeesCount} due`, color: colors.absent, dot: colors.absent }
          : { text: 'All paid', color: colors.present };
      case 'outings':
        return pendingOutingsCount > 0
          ? { text: `${pendingOutingsCount} pending`, color: colors.warning, dot: colors.warning }
          : { text: `${outings.length} passes`, color: colors.textMuted };
      case 'circulars': {
        const count = notices?.length || 1;
        return { text: `${count} updates`, color: colors.accentBlue, dot: colors.accentBlue };
      }
      case 'internships':
        return appliedIntCount > 0
          ? { text: `${appliedIntCount} applied`, color: colors.present }
          : { text: `${INTERNSHIP_LIST.length} open`, color: colors.textMuted };
      case 'jobs':
        return appliedJobCount > 0
          ? { text: `${appliedJobCount} applied`, color: colors.present }
          : { text: `${JOB_LIST.length} drives`, color: colors.textMuted };
      case 'ai_awareness':
        return { text: `${AI_TOPICS.length} sessions`, color: colors.textMuted };
      case 'admissions':
        return { text: 'Verified', color: colors.present };
      case 'feedback':
        return fbSubmitted
          ? { text: 'Submitted', color: colors.present }
          : { text: 'Rate & review', color: colors.textMuted };
      case 'profile':
        return {
          text: `${userProfile.department || 'CSE'} • Sec ${userProfile.section || 'A'}`,
          color: colors.textMuted,
        };
      default:
        return { text: '', color: colors.textMuted };
    }
  };

  const handleTilePress = (item) => {
    if (item.id === 'profile') {
      onOpenTab && onOpenTab('profile');
      return;
    }
    if (item.id === 'timetable') {
      onOpenTab && onOpenTab('timetable');
      return;
    }
    if (item.id === 'attendance') {
      onOpenTab && onOpenTab('analysis');
      return;
    }
    setFbSubmitted(false);
    setActiveService(item);
  };

  const handleAddOuting = () => {
    if (!outingReason.trim()) return;
    setOutings((prev) => [
      {
        id: `out-${Date.now()}`,
        reason: outingReason.trim(),
        date: outingDate.trim() || '2026-12-14',
        slot: 'Requested Pass',
        status: 'Pending',
      },
      ...prev,
    ]);
    setOutingReason('');
  };

  const toggleApply = (id) => {
    setAppliedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderModalContent = () => {
    if (!activeService) return null;

    switch (activeService.id) {
      case 'outings':
        return (
          <View style={styles.modalBodyGap}>
            <View style={[styles.sectionBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
              <Text style={[styles.subHeading, { color: colors.textPrimary }]}>Request Outing Pass</Text>
              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary },
                ]}
                placeholder="Reason (e.g. Weekend visit)"
                placeholderTextColor={colors.textMuted}
                value={outingReason}
                onChangeText={setOutingReason}
              />
              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary },
                ]}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textMuted}
                value={outingDate}
                onChangeText={setOutingDate}
              />
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: colors.accentBlue }]}
                onPress={handleAddOuting}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>Submit Request</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.sectionBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
              <Text style={[styles.subHeading, { color: colors.textPrimary }]}>Recent Outings</Text>
              {outings.map((o, idx) => {
                const isOk = o.status === 'Approved' || o.status === 'Completed';
                return (
                  <View
                    key={o.id}
                    style={[
                      styles.listRow,
                      idx < outings.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>{o.reason}</Text>
                      <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                        {o.date} • {o.slot}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: isOk ? colors.presentBg : colors.warningBg },
                      ]}
                    >
                      <Text style={[styles.statusText, { color: isOk ? colors.present : colors.warning }]}>
                        {o.status}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        );

      case 'feedback':
        return (
          <View style={styles.modalBodyGap}>
            {fbSubmitted ? (
              <View style={[styles.sectionBox, { backgroundColor: colors.presentBg, borderColor: colors.presentBorder, alignItems: 'center', paddingVertical: 20 }]}>
                <Ionicons name="checkmark-circle" size={32} color={colors.present} />
                <Text style={[styles.subHeading, { color: colors.presentText, marginTop: 8 }]}>
                  Feedback Submitted
                </Text>
                <Text style={[styles.rowSub, { color: colors.presentText, marginTop: 2 }]}>
                  Thank you for sharing your response.
                </Text>
              </View>
            ) : (
              <View style={[styles.sectionBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
                <Text style={[styles.subHeading, { color: colors.textPrimary }]}>Category</Text>
                <View style={styles.chipRow}>
                  {['Faculty', 'Labs', 'Campus', 'App'].map((cat) => {
                    const active = fbCategory === cat;
                    return (
                      <TouchableOpacity
                        key={cat}
                        onPress={() => setFbCategory(cat)}
                        style={[
                          styles.choiceChip,
                          {
                            backgroundColor: active ? colors.accentBlue : colors.bgGlass,
                            borderColor: active ? colors.accentBlue : colors.borderSubtle,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '600',
                            color: active ? '#FFFFFF' : colors.textSecondary,
                          }}
                        >
                          {cat}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={[styles.subHeading, { color: colors.textPrimary, marginTop: 6 }]}>Rating</Text>
                <View style={styles.starRow}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <TouchableOpacity key={star} onPress={() => setFbRating(star)} activeOpacity={0.7}>
                      <Ionicons
                        name={star <= fbRating ? 'star' : 'star-outline'}
                        size={26}
                        color={star <= fbRating ? colors.warning : colors.borderStrong}
                      />
                    </TouchableOpacity>
                  ))}
                </View>

                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.bgGlass,
                      borderColor: colors.borderSubtle,
                      color: colors.textPrimary,
                      minHeight: 74,
                      textAlignVertical: 'top',
                    },
                  ]}
                  placeholder="Write suggestions or comments..."
                  placeholderTextColor={colors.textMuted}
                  multiline
                  value={fbNote}
                  onChangeText={setFbNote}
                />

                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: colors.accentBlue }]}
                  onPress={() => {
                    setFbSubmitted(true);
                    setFbNote('');
                  }}
                  activeOpacity={0.85}
                >
                  <Text style={styles.primaryBtnText}>Submit Feedback</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        );

      case 'admissions':
        return (
          <View style={[styles.sectionBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
            {[
              { label: 'Institution', value: userProfile.college || '—' },
              { label: 'Program', value: `B.Tech • ${userProfile.department || 'CSE'}` },
              { label: 'Academic Year', value: userProfile.year || '3rd Year' },
              { label: 'Admission Type', value: 'Regular • Verified' },
              { label: 'Admissions Desk', value: '+91 40 2345 6789' },
            ].map((item, idx, arr) => (
              <View
                key={item.label}
                style={[
                  styles.kvRow,
                  idx < arr.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                ]}
              >
                <Text style={[styles.rowSub, { color: colors.textMuted }]}>{item.label}</Text>
                <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>{item.value}</Text>
              </View>
            ))}
          </View>
        );

      case 'ai_awareness':
        return (
          <View style={[styles.sectionBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
            {AI_TOPICS.map((t, idx) => (
              <View
                key={t.title}
                style={[
                  styles.listRow,
                  idx < AI_TOPICS.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                ]}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>{t.title}</Text>
                  <Text style={[styles.rowSub, { color: colors.textMuted }]}>{t.sub}</Text>
                </View>
                <View style={[styles.statusPill, { backgroundColor: colors.accentPurpleBg }]}>
                  <Text style={[styles.statusText, { color: colors.accentPurple }]}>{t.tag}</Text>
                </View>
              </View>
            ))}
          </View>
        );

      case 'internships':
      case 'jobs': {
        const list = activeService.id === 'internships' ? INTERNSHIP_LIST : JOB_LIST;
        return (
          <View style={[styles.sectionBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
            {list.map((item, idx) => {
              const applied = Boolean(appliedMap[item.id]);
              return (
                <View
                  key={item.id}
                  style={[
                    styles.listRow,
                    idx < list.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                  ]}
                >
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>{item.role}</Text>
                    <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                      {item.org} • {item.meta}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => toggleApply(item.id)}
                    style={[
                      styles.actionChip,
                      {
                        backgroundColor: applied ? colors.presentBg : colors.accentBlue,
                      },
                    ]}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: applied ? colors.present : '#FFFFFF',
                      }}
                    >
                      {applied ? 'Applied' : 'Apply'}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        );
      }

      case 'payments': {
        const fees = [
          { key: 'tuition', title: 'Semester Tuition Fee', amount: '₹48,500' },
          { key: 'exam', title: 'Semester Exam Fee', amount: '₹1,850' },
          { key: 'transport', title: 'Campus Library & Lab', amount: '₹2,500' },
        ];
        return (
          <View style={[styles.sectionBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
            {fees.map((f, idx) => {
              const paid = Boolean(paidFeesMap[f.key]);
              return (
                <View
                  key={f.key}
                  style={[
                    styles.listRow,
                    idx < fees.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>{f.title}</Text>
                    <Text style={[styles.rowSub, { color: colors.textMuted }]}>{f.amount}</Text>
                  </View>
                  {paid ? (
                    <View style={[styles.statusPill, { backgroundColor: colors.presentBg }]}>
                      <Text style={[styles.statusText, { color: colors.present }]}>Paid</Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      onPress={() => setPaidFeesMap((prev) => ({ ...prev, [f.key]: true }))}
                      style={[styles.actionChip, { backgroundColor: colors.accentBlue }]}
                      activeOpacity={0.8}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>Pay Now</Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
          </View>
        );
      }

      case 'mid_marks':
        return (
          <View style={[styles.sectionBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
            <View style={[styles.kvRow, { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle, paddingTop: 0 }]}>
              <Text style={[styles.colHeader, { color: colors.textMuted, flex: 1 }]}>Subject</Text>
              <Text style={[styles.colHeader, { color: colors.textMuted, width: 52, textAlign: 'center' }]}>Mid 1</Text>
              <Text style={[styles.colHeader, { color: colors.textMuted, width: 52, textAlign: 'center' }]}>Mid 2</Text>
            </View>
            {subjectNames.map((subj, idx) => {
              const m1 = 24 + ((idx * 3) % 6);
              const m2 = 25 + ((idx * 2) % 5);
              return (
                <View
                  key={subj}
                  style={[
                    styles.kvRow,
                    idx < subjectNames.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                  ]}
                >
                  <Text style={[styles.rowTitle, { color: colors.textPrimary, flex: 1, paddingRight: 8 }]} numberOfLines={1}>
                    {subj}
                  </Text>
                  <Text style={[styles.markCell, { color: colors.textPrimary }]}>{m1}/30</Text>
                  <Text style={[styles.markCell, { color: colors.accentBlue }]}>{m2}/30</Text>
                </View>
              );
            })}
          </View>
        );

      case 'results':
        return (
          <View style={styles.modalBodyGap}>
            <View
              style={[
                styles.sectionBox,
                {
                  backgroundColor: colors.accentBlueGlow,
                  borderColor: colors.accentBlueBorder,
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                },
              ]}
            >
              <View>
                <Text style={[styles.rowSub, { color: colors.accentBlue, fontWeight: '700' }]}>Cumulative GPA</Text>
                <Text style={{ fontSize: 26, fontWeight: '800', color: colors.textPrimary }}>8.49</Text>
              </View>
              <View style={[styles.statusPill, { backgroundColor: colors.presentBg }]}>
                <Text style={[styles.statusText, { color: colors.present }]}>All Clear</Text>
              </View>
            </View>

            <View style={[styles.sectionBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
              {SEMESTER_RESULTS.map((r, idx) => (
                <View
                  key={r.sem}
                  style={[
                    styles.listRow,
                    idx < SEMESTER_RESULTS.length - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: colors.borderSubtle,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>{r.sem}</Text>
                    <Text style={[styles.rowSub, { color: colors.textMuted }]}>{r.credits} Credits</Text>
                  </View>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: colors.accentBlue, marginRight: 10 }}>
                    {r.sgpa}
                  </Text>
                  <View style={[styles.statusPill, { backgroundColor: colors.presentBg }]}>
                    <Text style={[styles.statusText, { color: colors.present }]}>{r.status}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        );

      case 'assignment':
        return (
          <View style={[styles.sectionBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
            {subjectNames.slice(0, 4).map((subj, idx, arr) => {
              const done = Boolean(submittedAssignMap[idx]);
              return (
                <View
                  key={subj}
                  style={[
                    styles.listRow,
                    idx < arr.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                  ]}
                >
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={[styles.rowTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                      {subj} • Unit {idx + 2}
                    </Text>
                    <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                      Due {15 + idx} Dec
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() =>
                      setSubmittedAssignMap((prev) => ({ ...prev, [idx]: !prev[idx] }))
                    }
                    style={[
                      styles.statusPill,
                      { backgroundColor: done ? colors.presentBg : colors.warningBg },
                    ]}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.statusText, { color: done ? colors.present : colors.warning }]}>
                      {done ? 'Submitted' : 'Mark Done'}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        );

      case 'circulars': {
        const list =
          notices && notices.length > 0
            ? notices
            : [{ title: 'Mid-Term Schedule Released', time: 'Today', color: colors.absent }];
        return (
          <View style={[styles.sectionBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
            {list.map((n, idx) => (
              <View
                key={`${n.title}-${idx}`}
                style={[
                  styles.listRow,
                  idx < list.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                ]}
              >
                <View style={[styles.noticeDot, { backgroundColor: n.color || colors.accentBlue }]} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>{n.title}</Text>
                  <Text style={[styles.rowSub, { color: colors.textMuted }]}>{n.time || 'Recent'}</Text>
                </View>
              </View>
            ))}
          </View>
        );
      }

      default:
        return null;
    }
  };

  return (
    <>
      <View style={styles.sectionWrap}>
        <Text style={[styles.sectionHeading, { color: colors.textPrimary }]}>
          Campus Services
        </Text>
        <View style={styles.grid}>
          {SERVICE_ITEMS.map((item) => {
            const palette = toneMap[item.tone] || toneMap.blue;
            const meta = getServiceMeta(item.id);
            return (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: colors.bgCard,
                    borderColor: colors.borderSubtle,
                    shadowOpacity: colors.isDark ? 0 : 0.04,
                    elevation: colors.isDark ? 0 : 1,
                  },
                ]}
                onPress={() => handleTilePress(item)}
                activeOpacity={0.75}
              >
                <View style={[styles.iconBadge, { backgroundColor: palette.bg }]}>
                  <Ionicons name={item.icon} size={18} color={palette.color} />
                </View>
                <View style={styles.textCol}>
                  <Text style={[styles.tileLabel, { color: colors.textPrimary }]} numberOfLines={1}>
                    {item.label}
                  </Text>
                  <View style={styles.metaRow}>
                    {meta.dot ? (
                      <View style={[styles.liveDot, { backgroundColor: meta.dot }]} />
                    ) : null}
                    <Text style={[styles.metaText, { color: meta.color }]} numberOfLines={1}>
                      {meta.text}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <Modal
        visible={Boolean(activeService)}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setActiveService(null)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBackdrop }]}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.bgPrimary,
                borderColor: colors.borderSubtle,
                paddingBottom: Math.max(insets.bottom + 14, 20),
              },
            ]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.borderSubtle }]}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                {activeService?.label || ''}
              </Text>
              <TouchableOpacity
                onPress={() => setActiveService(null)}
                style={[styles.modalCloseBtn, { backgroundColor: colors.bgGlass }]}
              >
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingTop: 14, paddingBottom: 4 }}
            >
              {renderModalContent()}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  sectionWrap: {
    marginTop: 2,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 9,
  },
  actionBtn: {
    width: '48.7%',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 4,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  textCol: {
    flex: 1,
  },
  tileLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 1,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  metaText: {
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },

  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 18,
    maxHeight: '86%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBodyGap: { gap: 12 },
  sectionBox: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    gap: 8,
  },
  subHeading: { fontSize: 14, fontWeight: '700' },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
  },
  kvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
  },
  rowTitle: { fontSize: 13, fontWeight: '600' },
  rowSub: { fontSize: 12, marginTop: 2 },
  colHeader: { fontSize: 11, fontWeight: '700' },
  markCell: { fontSize: 13, fontWeight: '700', width: 52, textAlign: 'center' },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statusText: { fontSize: 11, fontWeight: '700' },
  actionChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 9 },
  input: {
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  primaryBtn: {
    borderRadius: 11,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 2,
  },
  primaryBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  starRow: { flexDirection: 'row', gap: 10, paddingVertical: 4 },
  noticeDot: { width: 8, height: 8, borderRadius: 4, marginRight: 10 },
});
