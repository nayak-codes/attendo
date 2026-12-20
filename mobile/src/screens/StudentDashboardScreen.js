import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Modal,
  Alert,
  TextInput,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import HeaderBar from '../components/HeaderBar';
import CalendarView from '../components/CalendarView';
import BottomNavBar from '../components/BottomNavBar';
import AttendanceSheetTable from '../components/AttendanceSheetTable';
import BrandWatermark from '../components/BrandWatermark';
import CampusServicesCard from '../components/CampusServicesCard';
import { formatShortDate } from '../components/campus/campusStyles';
import {
  subscribeStudentMidMarks,
  subscribeStudentResults,
  subscribeAssignments,
  subscribeAssignmentSubmissions,
  subscribeCollegeFees,
  subscribeOutings,
  subscribeCirculars,
  subscribeOpportunities,
  subscribeOpportunityApplications,
  subscribeAiEvents,
  subscribeAiRegistrations,
  subscribeFeedback,
  submitStudentAssignment,
  payStudentFee,
  requestOutingPass,
  submitCampusFeedback,
  applyForOpportunity,
  toggleAiRegistration,
  pushCampusNotification,
} from '../firebase/campusService';
import { useAuth } from '../context/AuthContext';
import { useAttendance } from '../context/AttendanceContext';
import { useTheme } from '../context/ThemeContext';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EMPTY_TIMETABLE = DAY_NAMES.map((day) => ({ day, classes: [] }));
const EMPTY_LIST = [];

export default function StudentDashboardScreen({ onNavigate }) {
  const insets = useSafeAreaInsets();
  const { user, logout, colleges } = useAuth();
  const { colors, themeMode, toggleTheme } = useTheme();
  const {
    notifications,
    attendanceRecords,
    timetables,
    collegeConfig,
    getStudentAttendance,
    getStudentCalendar,
    markNotificationRead,
    loading,
  } = useAttendance();

  const [activeBottomTab, setActiveBottomTab] = useState('home');
  const [mountMs] = useState(() => Date.now());
  const [calYear, setCalYear] = useState(new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(new Date().getMonth());
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [showMonthlyModal, setShowMonthlyModal] = useState(false);

  const [leaveRequests, setLeaveRequests] = useState([]);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveDate, setLeaveDate] = useState(new Date().toISOString().split('T')[0]);
  const [externalServiceId, setExternalServiceId] = useState(null);

  const [midMarks, setMidMarks] = useState([]);
  const [resultDoc, setResultDoc] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [fees, setFees] = useState([]);
  const [outings, setOutings] = useState([]);
  const [circulars, setCirculars] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [applications, setApplications] = useState([]);
  const [aiEvents, setAiEvents] = useState([]);
  const [aiRegistrations, setAiRegistrations] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);

  const SELF_PROFILE = {
    id: 'self',
    name: user?.name || 'Student',
    rollNo: user?.rollNo || user?.collegeId || '',
    dept: user?.department || 'CSE',
    year: user?.year || '3rd Year',
    section: user?.section || 'A',
  };
  const [linkedProfiles, setLinkedProfiles] = useState([SELF_PROFILE]);
  const [activeProfileId, setActiveProfileId] = useState('self');

  const handleAddProfile = (profile) => setLinkedProfiles((prev) => [...prev, profile]);
  const handleRemoveProfile = (profileId) => {
    setLinkedProfiles((prev) => prev.filter((p) => p.id !== profileId));
    if (activeProfileId === profileId) setActiveProfileId('self');
  };
  const handleSwitchProfile = (profileId) => setActiveProfileId(profileId);

  const viewingProfile = linkedProfiles.find((p) => p.id === activeProfileId);
  const rollNo =
    activeProfileId === 'self'
      ? user?.rollNo || user?.collegeId || ''
      : viewingProfile?.rollNo || '';

  const subjectData = getStudentAttendance(rollNo);
  const calendarData = getStudentCalendar(rollNo);
  const unreadNotifs = notifications.filter((n) => !n.read);

  const subjects = Object.entries(subjectData);
  const totalClasses = subjects.reduce((a, [, v]) => a + v.total, 0);
  const totalAttended = subjects.reduce((a, [, v]) => a + v.attended, 0);
  const overallPct = totalClasses > 0 ? Math.round((totalAttended / totalClasses) * 100) : 0;

  const statusColor =
    totalClasses === 0
      ? colors.textMuted
      : overallPct >= 75
      ? colors.present
      : overallPct >= 65
      ? colors.warning
      : colors.absent;

  const shiftMonthYear = (year, month, delta) => {
    let newMonth = month + delta;
    let newYear = year;
    if (newMonth > 11) {
      newMonth = 0;
      newYear++;
    } else if (newMonth < 0) {
      newMonth = 11;
      newYear--;
    }
    return { year: newYear, month: newMonth };
  };

  const handleMonthChange = (delta) => {
    const next = shiftMonthYear(calYear, calMonth, delta);
    setCalMonth(next.month);
    setCalYear(next.year);
  };

  const studentSection = user?.section || 'A';

  const liveStudentSchedule = useMemo(() => {
    if (!timetables || timetables.length === 0) return EMPTY_TIMETABLE;
    const secDoc =
      timetables.find((tt) => {
        if (!tt.section) return false;
        const sec = tt.section.toLowerCase().trim();
        const target = studentSection.toLowerCase().trim();
        return sec === target || sec.includes(target) || target.includes(sec);
      }) ||
      null;

    if (!secDoc || !secDoc.schedule) return EMPTY_TIMETABLE;

    const cfg = collegeConfig || {
      startTime: '09:00',
      periodsPerDay: 7,
      periodDuration: 50,
      hasLunchBreak: true,
      lunchAfterPeriod: 4,
      lunchDuration: 45,
    };
    const timelineMap = {};
    let current = cfg.startTime || '09:00';

    const addMins = (t, mins) => {
      if (!t) return '';
      const [h, m] = t.split(':').map(Number);
      const total = h * 60 + m + mins;
      const newH = Math.floor(total / 60) % 24;
      const newM = total % 60;
      return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
    };

    for (let i = 1; i <= (cfg.periodsPerDay || 7); i++) {
      const end = addMins(current, cfg.periodDuration || 50);
      timelineMap[i] = `${current} - ${end}`;
      current = end;
      if (cfg.hasLunchBreak && i === cfg.lunchAfterPeriod) {
        current = addMins(current, cfg.lunchDuration || 45);
      }
    }

    let hasCustom = false;
    const res = DAY_NAMES.map((dayName) => {
      const dayCells = secDoc.schedule[dayName] || [];
      const classes = dayCells.map((cell) => {
        hasCustom = true;
        return {
          time: timelineMap[cell.period] || `Period ${cell.period}`,
          subject: cell.subject,
          room: `LH ${100 + (cell.period || 1)}`,
          teacher: cell.teacherName || 'Faculty',
        };
      });
      return { day: dayName, classes };
    });

    return hasCustom ? res : EMPTY_TIMETABLE;
  }, [timetables, collegeConfig, studentSection]);

  const [currentTime, setCurrentTime] = useState(new Date());
  const todayDayName = DAY_NAMES[currentTime.getDay()];
  const [selectedDay, setSelectedDay] = useState(
    () => DAY_NAMES[new Date().getDay()]
  );
  const [ttViewMode, setTtViewMode] = useState('day');
  const [ttWeekOffset, setTtWeekOffset] = useState(0); // 0 = This Week, -1 = Last Week

  const handleSelectBottomTab = (tab) => {
    if (tab === 'timetable' && activeBottomTab !== 'timetable') {
      setSelectedDay(todayDayName);
      setTtWeekOffset(0);
    }
    setActiveBottomTab(tab);
  };

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const formatLocalYMD = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const getSundayOfWeek = (refDate, offset = 0) => {
    const d = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
    d.setDate(d.getDate() - d.getDay() + offset * 7);
    return d;
  };

  const weekStart = getSundayOfWeek(currentTime, ttWeekOffset);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);

  const weekRangeLabel = `${weekStart.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  })} – ${weekEnd.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  })}`;

  const getDateInfoForDay = (dayName, offset = ttWeekOffset) => {
    const sun = getSundayOfWeek(currentTime, offset);
    const idx = Math.max(0, DAY_NAMES.indexOf(dayName));
    const d = new Date(sun);
    d.setDate(sun.getDate() + idx);
    return {
      dateObj: d,
      dateNum: d.getDate(),
      dateStr: formatLocalYMD(d),
    };
  };

  const todayStr = formatLocalYMD(currentTime);

  const parseTimeTokenMins = (t) => {
    if (!t) return null;
    const isPM = /pm/i.test(t);
    const isAM = /am/i.test(t);
    const stripped = t.replace(/am|pm/gi, '').trim();
    const match = stripped.match(/(\d{1,2}):(\d{2})/);
    if (!match) return null;
    let h = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    if (isPM && h !== 12) h += 12;
    if (isAM && h === 12) h = 0;
    if (!isPM && !isAM && h >= 1 && h <= 6) h += 12;
    return h * 60 + m;
  };

  const parseClassTime = (timeStr) => {
    if (!timeStr) return null;
    const clean = timeStr.replace(/\s+/g, ' ').trim();
    const parts = clean.split(/\s*-\s*/);
    if (parts.length < 2) return null;
    const startMins = parseTimeTokenMins(parts[0]);
    const endMins = parseTimeTokenMins(parts[1]);
    if (startMins === null || endMins === null) return null;
    return { startMins, endMins };
  };

  const getSessionStartMins = (sessionStr) => {
    if (!sessionStr) return null;
    const paren = sessionStr.match(/\(([^)]+)\)/);
    const target = paren ? paren[1] : sessionStr.split(/\s*-\s*/)[0];
    return parseTimeTokenMins(target);
  };

  const getNowMins = (t) => t.getHours() * 60 + t.getMinutes();

  const isCurrentClassForDate = (cls, targetDateStr) => {
    if (!targetDateStr || targetDateStr !== todayStr) return false;
    const range = parseClassTime(cls.time);
    if (!range) return false;
    const now = getNowMins(currentTime);
    return now >= range.startMins && now < range.endMins;
  };

  const isCurrentClassForDay = (cls, day) => {
    const info = getDateInfoForDay(day, ttWeekOffset);
    return isCurrentClassForDate(cls, info.dateStr);
  };

  const stripSubjectSuffix = (s) =>
    (s || '').replace(/\s+(practical\s+lab|project\s+lab|lab|mentorship)$/i, '').trim();

  const getClassAttendanceStatus = (cls, dayName, explicitDateStr) => {
    if (!cls || !cls.subject) return null;
    const targetDateStr = explicitDateStr || getDateInfoForDay(dayName, ttWeekOffset).dateStr;
    const range = parseClassTime(cls.time);
    const isCurrent = isCurrentClassForDate(cls, targetDateStr);
    const isPastDate = targetDateStr < todayStr;
    const isPastToday =
      targetDateStr === todayStr && range && getNowMins(currentTime) >= range.endMins;
    const isPast = isPastDate || isPastToday;

    const normSubj = (cls.subject || '').toLowerCase().trim();
    const baseSubj = stripSubjectSuffix(normSubj);

    const dayMatches = (attendanceRecords || []).filter((r) => {
      if (r.date !== targetDateStr) return false;
      const rSubj = (r.subject || '').toLowerCase().trim();
      const rBase = stripSubjectSuffix(rSubj);
      return (
        rSubj === normSubj ||
        rSubj.includes(normSubj) ||
        normSubj.includes(rSubj) ||
        (baseSubj && rBase === baseSubj)
      );
    });

    let rec = dayMatches[0] || null;
    if (dayMatches.length > 1 && range) {
      let bestDiff = Infinity;
      dayMatches.forEach((candidate) => {
        const sMins = getSessionStartMins(candidate.session);
        if (sMins !== null) {
          const diff = Math.abs(sMins - range.startMins);
          if (diff < bestDiff) {
            bestDiff = diff;
            rec = candidate;
          }
        }
      });
    }

    if (rec?.status === 'present') {
      return { type: 'present', label: 'Present', color: colors.present, bg: colors.presentBg };
    }
    if (rec?.status === 'absent') {
      return { type: 'absent', label: 'Absent', color: colors.absent, bg: colors.absentBg };
    }
    if (isCurrent) {
      return { type: 'live', label: 'Live', color: colors.accentBlue, bg: colors.accentBlueGlow };
    }
    if (isPast) {
      return { type: 'pending', label: 'Pending', color: colors.warning, bg: colors.warningBg };
    }
    return null;
  };

  const activeScheduleList =
    timetables && timetables.length > 0 ? liveStudentSchedule : EMPTY_TIMETABLE;
  const visibleScheduleDays = activeScheduleList;
  const currentSchedule =
    activeScheduleList.find((t) => t.day === selectedDay)?.classes || [];
  const todaySchedule =
    activeScheduleList.find((t) => t.day === todayDayName)?.classes || [];

  const selectedDateRecords = (attendanceRecords || []).filter(
    (rec) => rec.date === selectedDate
  );

  const monthRecords = (attendanceRecords || []).filter((rec) => {
    if (!rec.date) return false;
    const parts = rec.date.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      return y === calYear && m === calMonth;
    }
    return false;
  });

  const monthTotal = monthRecords.length;
  const monthPresent = monthRecords.filter((r) => r.status === 'present').length;
  const monthAbsent = monthRecords.filter((r) => r.status === 'absent').length;
  const monthPct = monthTotal > 0 ? Math.round((monthPresent / monthTotal) * 100) : 0;
  const monthAbsentClasses = monthRecords.filter((r) => r.status === 'absent');

  const formatShortDMY = (ymd) => {
    if (!ymd || typeof ymd !== 'string') return '';
    const [y, m, d] = ymd.split('-');
    if (!y || !m || !d) return ymd;
    return `${d}/${m}/${y.slice(-2)}`;
  };

  const formatRangeLabel = (start, end) => {
    if (!start && !end) return 'Select dates';
    if (start && (!end || start === end)) return formatShortDMY(start);
    const s = !end || start <= end ? start : end;
    const e = !end || start <= end ? end : start;
    return `${formatShortDMY(s)} to ${formatShortDMY(e)}`;
  };

  const [studentAnalysisFilter, setStudentAnalysisFilter] = useState('overall');
  const [customStartDate, setCustomStartDate] = useState(() => {
    const now = new Date();
    return formatLocalYMD(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [customEndDate, setCustomEndDate] = useState(() => formatLocalYMD(new Date()));
  const [draftStartDate, setDraftStartDate] = useState(null);
  const [draftEndDate, setDraftEndDate] = useState(null);
  const [activeRangeField, setActiveRangeField] = useState('start');
  const [showCustomDateModal, setShowCustomDateModal] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => new Date().getFullYear());
  const [pickerMonth, setPickerMonth] = useState(() => new Date().getMonth());

  const handlePickerMonthChange = (delta) => {
    const next = shiftMonthYear(pickerYear, pickerMonth, delta);
    setPickerMonth(next.month);
    setPickerYear(next.year);
  };

  const syncPickerToDate = (ymd) => {
    const parts = (ymd || '').split('-').map(Number);
    if (parts.length === 3 && !isNaN(parts[0]) && parts[1] >= 1 && parts[1] <= 12) {
      setPickerYear(parts[0]);
      setPickerMonth(parts[1] - 1);
    } else {
      const now = new Date();
      setPickerYear(now.getFullYear());
      setPickerMonth(now.getMonth());
    }
  };

  const openCustomDateModal = () => {
    setDraftStartDate(customStartDate);
    setDraftEndDate(customEndDate);
    setActiveRangeField('start');
    syncPickerToDate(customStartDate || customEndDate);
    setShowCustomDateModal(true);
  };

  const handleRangeDatePress = (dateStr) => {
    if (activeRangeField === 'start') {
      setDraftStartDate(dateStr);
      setDraftEndDate(null);
      setActiveRangeField('end');
      return;
    }
    if (!draftStartDate) {
      setDraftStartDate(dateStr);
      setDraftEndDate(null);
      setActiveRangeField('end');
      return;
    }
    if (dateStr < draftStartDate) {
      setDraftEndDate(draftStartDate);
      setDraftStartDate(dateStr);
    } else {
      setDraftEndDate(dateStr);
    }
    setActiveRangeField('start');
  };

  const applyCustomDateRange = () => {
    if (!draftStartDate) return;
    const endCandidate = draftEndDate || draftStartDate;
    const start = draftStartDate <= endCandidate ? draftStartDate : endCandidate;
    const end = draftStartDate <= endCandidate ? endCandidate : draftStartDate;
    setCustomStartDate(start);
    setCustomEndDate(end);
    setStudentAnalysisFilter('custom');
    setShowCustomDateModal(false);
  };

  const filteredAnalysisRecords = useMemo(() => {
    if (!attendanceRecords || attendanceRecords.length === 0) return [];
    const now = new Date();
    const todayYmd = formatLocalYMD(now);
    const yest = new Date(now);
    yest.setDate(yest.getDate() - 1);
    const yesterdayYmd = formatLocalYMD(yest);
    const rangeStart = customStartDate <= customEndDate ? customStartDate : customEndDate;
    const rangeEnd = customStartDate <= customEndDate ? customEndDate : customStartDate;

    return attendanceRecords.filter((rec) => {
      if (!rec.date) return false;
      if (studentAnalysisFilter === 'today') return rec.date === todayYmd;
      if (studentAnalysisFilter === 'yesterday') return rec.date === yesterdayYmd;
      if (studentAnalysisFilter === 'custom') {
        return rec.date >= rangeStart && rec.date <= rangeEnd;
      }
      return true;
    });
  }, [attendanceRecords, studentAnalysisFilter, customStartDate, customEndDate]);

  const activeTableData = useMemo(() => {
    const map = {};
    filteredAnalysisRecords.forEach((rec) => {
      const s = rec.subject || 'Subject';
      if (!map[s]) map[s] = { held: 0, attended: 0 };
      map[s].held += 1;
      if (rec.status === 'present') map[s].attended += 1;
    });

    if (Object.keys(map).length === 0 && studentAnalysisFilter === 'overall') {
      Object.keys(subjectData).forEach((s) => {
        map[s] = { held: 0, attended: 0 };
      });
    }

    return Object.entries(map).map(([subj, d], idx) => {
      const words = subj.split(/\s+/).filter(Boolean);
      const code =
        words.length === 1
          ? words[0].slice(0, 5).toUpperCase()
          : words.map((w) => w[0]).join('').toUpperCase();
      const pctVal = d.held > 0 ? (d.attended / d.held) * 100 : 0;
      const subjBunkMargin = Math.max(0, Math.floor((d.attended - 0.75 * d.held) / 0.75));
      const subjClassesNeeded = Math.max(0, Math.ceil((0.75 * d.held - d.attended) / 0.25));

      return {
        slNo: idx + 1,
        code,
        subject: subj,
        held: d.held,
        attended: d.attended,
        pct: pctVal.toFixed(2) + '%',
        subjBunkMargin,
        subjClassesNeeded,
      };
    });
  }, [filteredAnalysisRecords, subjectData, studentAnalysisFilter]);

  const overallSemesterStats = useMemo(() => {
    const allRecords = attendanceRecords || [];
    const totalHeld = allRecords.length;
    const totalAtt = allRecords.filter((r) => r.status === 'present').length;
    const totalMissed = Math.max(0, totalHeld - totalAtt);
    const pct = totalHeld > 0 ? (totalAtt / totalHeld) * 100 : 0;
    const pctFormatted = pct.toFixed(1);
    const safeBunkMargin = Math.max(0, Math.floor((totalAtt - 0.75 * totalHeld) / 0.75));
    const classesNeededTo75 = Math.max(0, Math.ceil((0.75 * totalHeld - totalAtt) / 0.25));

    return {
      totalHeld,
      totalAttended: totalAtt,
      totalMissed,
      pct,
      pctFormatted,
      safeBunkMargin,
      classesNeededTo75,
    };
  }, [attendanceRecords]);

  const totalAnalysisClasses = activeTableData.reduce((a, s) => a + s.held, 0);
  const totalAnalysisAttended = activeTableData.reduce((a, s) => a + s.attended, 0);
  const overallAnalysisPct =
    totalAnalysisClasses > 0 ? (totalAnalysisAttended / totalAnalysisClasses) * 100 : 0;
  const overallAnalysisPctFormatted = overallAnalysisPct.toFixed(1);

  const calTableData =
    selectedDateRecords.length > 0
      ? Object.entries(
          selectedDateRecords.reduce((acc, rec) => {
            const s = rec.subject || 'Subject';
            if (!acc[s]) acc[s] = { total: 0, attended: 0 };
            acc[s].total += 1;
            if (rec.status === 'present') acc[s].attended += 1;
            return acc;
          }, {})
        ).map(([subj, d], idx) => {
          const code = subj
            .split(' ')
            .map((w) => w[0])
            .join('')
            .toUpperCase();
          return {
            slNo: idx + 1,
            code: code.length > 5 ? code.slice(0, 5) : code,
            subject: subj,
            held: d.total,
            attended: d.attended,
            pct: d.total > 0 ? ((d.attended / d.total) * 100).toFixed(1) + '%' : '0.0%',
          };
        })
      : [];

  const calTotalHeld = calTableData.reduce((a, s) => a + s.held, 0);
  const calTotalAttended = calTableData.reduce((a, s) => a + s.attended, 0);
  const calTotalPct = calTotalHeld > 0 ? (calTotalAttended / calTotalHeld) * 100 : 0;
  const calTotalPctFormatted = calTotalPct.toFixed(1);

  const leaveCounts = {
    pending: leaveRequests.filter((l) => l.status === 'Pending').length,
    approved: leaveRequests.filter((l) => l.status === 'Approved').length,
  };

  const handleSubmitLeave = () => {
    if (!leaveReason.trim()) {
      Alert.alert('Missing Reason', 'Enter a reason for your leave.');
      return;
    }
    setLeaveRequests((prev) => [
      {
        date: leaveDate.trim() || new Date().toISOString().split('T')[0],
        reason: leaveReason.trim(),
        status: 'Pending',
      },
      ...prev,
    ]);
    setLeaveReason('');
    setShowLeaveModal(false);
  };

  const handleCallFaculty = (phone, name) => {
    const cleanPhone = phone.replace(/\s+/g, '');
    Linking.openURL(`tel:${cleanPhone}`).catch(() => {
      Alert.alert(name, phone);
    });
  };

  const studentCollegeCode = String(user?.selectedCollegeCode || user?.collegeCode || '').toUpperCase().trim();
  const activeStudentIdentity = useMemo(
    () => ({
      id: activeProfileId === 'self' ? user?.uid || rollNo : viewingProfile?.id || rollNo,
      rollNo,
      collegeId: rollNo,
      name: viewingProfile?.name || user?.name || 'Student',
      department: viewingProfile?.dept || user?.department || 'CSE',
      year: viewingProfile?.year || user?.year || '3rd Year',
      section: viewingProfile?.section || user?.section || 'A',
      admissionType: user?.admissionType || 'Regular • Verified',
      createdAt: user?.createdAt || '',
      college: studentCollegeCode,
    }),
    [activeProfileId, user, rollNo, viewingProfile, studentCollegeCode]
  );

  const collegeRecord = useMemo(
    () =>
      (colleges || []).find(
        (c) => String(c.code || '').toUpperCase().trim() === studentCollegeCode
      ) || null,
    [colleges, studentCollegeCode]
  );

  useEffect(() => {
    if (!studentCollegeCode || !rollNo) {
      return undefined;
    }

    const unsubs = [
      subscribeStudentMidMarks(studentCollegeCode, activeStudentIdentity, setMidMarks),
      subscribeStudentResults(studentCollegeCode, activeStudentIdentity, (list) =>
        setResultDoc(list[0] || null)
      ),
      subscribeAssignments(studentCollegeCode, activeStudentIdentity, setAssignments),
      subscribeAssignmentSubmissions(studentCollegeCode, activeStudentIdentity, setSubmissions),
      subscribeCollegeFees(studentCollegeCode, activeStudentIdentity, setFees),
      subscribeOutings(studentCollegeCode, activeStudentIdentity, setOutings),
      subscribeCirculars(studentCollegeCode, setCirculars),
      subscribeOpportunities(studentCollegeCode, setOpportunities),
      subscribeOpportunityApplications(studentCollegeCode, activeStudentIdentity, setApplications),
      subscribeAiEvents(studentCollegeCode, setAiEvents),
      subscribeAiRegistrations(studentCollegeCode, activeStudentIdentity, setAiRegistrations),
      subscribeFeedback(studentCollegeCode, activeStudentIdentity, setFeedbacks),
    ];

    return () => {
      unsubs.forEach((u) => {
        if (typeof u === 'function') u();
      });
    };
  }, [studentCollegeCode, rollNo, activeStudentIdentity]);

  const hasCampusScope = Boolean(studentCollegeCode && rollNo);
  const liveMidMarks = hasCampusScope ? midMarks : EMPTY_LIST;
  const liveResultDoc = hasCampusScope ? resultDoc : null;
  const liveAssignments = hasCampusScope ? assignments : EMPTY_LIST;
  const liveSubmissions = hasCampusScope ? submissions : EMPTY_LIST;
  const liveFees = hasCampusScope ? fees : EMPTY_LIST;
  const liveOutings = hasCampusScope ? outings : EMPTY_LIST;
  const liveCirculars = hasCampusScope ? circulars : EMPTY_LIST;
  const liveOpportunities = hasCampusScope ? opportunities : EMPTY_LIST;
  const liveApplications = hasCampusScope ? applications : EMPTY_LIST;
  const liveAiEvents = hasCampusScope ? aiEvents : EMPTY_LIST;
  const liveAiRegistrations = hasCampusScope ? aiRegistrations : EMPTY_LIST;
  const liveFeedbacks = hasCampusScope ? feedbacks : EMPTY_LIST;

  const handleClearExternalService = useCallback(() => {
    setExternalServiceId(null);
  }, []);

  const handleSubmitAssignment = useCallback(
    async ({ assignmentId, note, link }) => {
      await submitStudentAssignment({
        collegeCode: studentCollegeCode,
        assignmentId,
        student: activeStudentIdentity,
        note,
        link,
      });
    },
    [studentCollegeCode, activeStudentIdentity]
  );

  const handlePayFee = useCallback(
    async (fee, paymentMethod) =>
      payStudentFee({
        fee,
        student: activeStudentIdentity,
        paymentMethod,
      }),
    [activeStudentIdentity]
  );

  const handleRequestOuting = useCallback(
    async ({ reason, date, slot }) => {
      await requestOutingPass({
        collegeCode: studentCollegeCode,
        student: activeStudentIdentity,
        reason,
        date,
        slot,
      });
    },
    [studentCollegeCode, activeStudentIdentity]
  );

  const handleSubmitFeedback = useCallback(
    async ({ category, subject, rating, comment, anonymous }) => {
      await submitCampusFeedback({
        collegeCode: studentCollegeCode,
        student: activeStudentIdentity,
        category,
        subject,
        rating,
        comment,
        anonymous,
      });
    },
    [studentCollegeCode, activeStudentIdentity]
  );

  const handleApplyOpportunity = useCallback(
    async (opportunity, note) => {
      const sems = Array.isArray(resultDoc?.semesters) ? resultDoc.semesters : [];
      const cr = sems.reduce((s, r) => s + (Number(r.credits) || 0), 0);
      const wt = sems.reduce((s, r) => s + (Number(r.sgpa) || 0) * (Number(r.credits) || 0), 0);
      const cgpaStr = cr > 0 ? (wt / cr).toFixed(2) : resultDoc?.cgpa || '—';
      await applyForOpportunity({
        collegeCode: studentCollegeCode,
        opportunity,
        student: activeStudentIdentity,
        note,
        attendancePct: overallPct,
        cgpa: cgpaStr,
      });
    },
    [studentCollegeCode, activeStudentIdentity, overallPct, resultDoc]
  );

  const handleToggleAiRsvp = useCallback(
    async (event, currentlyRegistered) => {
      await toggleAiRegistration({
        collegeCode: studentCollegeCode,
        event,
        student: activeStudentIdentity,
        currentlyRegistered,
      });
    },
    [studentCollegeCode, activeStudentIdentity]
  );

  const handleRequestProfileCorrection = useCallback(
    async (message) => {
      await pushCampusNotification({
        collegeCode: studentCollegeCode,
        recipientRole: 'admin',
        rollNo,
        studentId: activeStudentIdentity.id,
        title: `Profile Correction • ${rollNo}`,
        message: `${activeStudentIdentity.name} (${rollNo}): ${message}`,
        type: 'info',
        section: activeStudentIdentity.section,
      });
    },
    [studentCollegeCode, rollNo, activeStudentIdentity]
  );

  const notices = useMemo(
    () =>
      (liveCirculars || []).slice(0, 4).map((c) => {
        const cat = c.category || 'Academic';
        const color =
          cat === 'Urgent' || cat === 'Exam'
            ? colors.absent
            : cat === 'Event'
            ? colors.accentPurple
            : colors.accentBlue;
        return {
          id: c.id,
          tag: cat,
          title: c.title,
          time: formatShortDate(c.createdAtMs || c.date) || 'Latest',
          color,
        };
      }),
    [liveCirculars, colors.absent, colors.accentPurple, colors.accentBlue]
  );

  const getLeaveBadgeStyle = (status) => {
    if (status === 'Approved') return { color: colors.present, bg: colors.presentBg };
    if (status === 'Pending') return { color: colors.warning, bg: colors.warningBg };
    return { color: colors.absent, bg: colors.absentBg };
  };

  const activeNowClass = todaySchedule.find((cls) => isCurrentClassForDay(cls, todayDayName));
  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const activeSubjectsList = subjects.filter(([, v]) => v.total > 0);

  const studentLiveNotifications = (() => {
    const items = [];
    const todayDateStr = new Date().toISOString().split('T')[0];

    if (activeNowClass) {
      items.push({
        id: `local:student_live_${todayDateStr}_${activeNowClass.subject}_${activeNowClass.time}`,
        type: 'live',
        title: 'Live Class In Progress',
        context: `${activeNowClass.subject} • ${activeNowClass.time}`,
        message: `Currently scheduled in ${activeNowClass.room}.`,
        date: todayDateStr,
        createdAtMs: mountMs,
        actionLabel: 'Open Timetable',
        onPress: () => setActiveBottomTab('timetable'),
      });
    }

    subjects.forEach(([subj, stats]) => {
      if (!stats || stats.total <= 0) return;
      const pct = Math.round((stats.attended / stats.total) * 100);
      if (pct < 75) {
        const needed = Math.max(1, Math.ceil((0.75 * stats.total - stats.attended) / 0.25));
        items.push({
          id: `local:student_low_${todayDateStr}_${subj}_${stats.attended}_${stats.total}`,
          type: 'low_attendance_alert',
          title: `Low Attendance (${pct}%)`,
          context: `${subj} • ${stats.attended}/${stats.total} classes`,
          message: `Attend next ${needed} class${needed === 1 ? '' : 'es'} in a row to reach 75%.`,
          date: todayDateStr,
          actionLabel: 'Open Analytics',
          onPress: () => setActiveBottomTab('analysis'),
        });
      }
    });

    if (totalClasses > 0 && overallPct >= 75) {
      items.push({
        id: `local:student_safe_${todayDateStr}_${overallPct}`,
        type: 'safe',
        title: 'Exam Eligible',
        context: `Overall Attendance • ${overallPct}%`,
        message:
          overallSemesterStats.safeBunkMargin > 0
            ? `Safe margin of ${overallSemesterStats.safeBunkMargin} class${overallSemesterStats.safeBunkMargin === 1 ? '' : 'es'} above 75%.`
            : 'Right on 75% target — attend the next class to build a buffer.',
        date: todayDateStr,
        actionLabel: 'View Breakdown',
        onPress: () => setActiveBottomTab('analysis'),
      });
    }

    const submittedAssignIds = new Set((liveSubmissions || []).map((s) => s.assignmentId).filter(Boolean));
    const pendingAssigns = (liveAssignments || []).filter((a) => !submittedAssignIds.has(a.id));
    if (pendingAssigns.length > 0) {
      items.push({
        id: `local:student_assign_${pendingAssigns.length}_${pendingAssigns[0].id}`,
        type: 'info',
        title: `${pendingAssigns.length} Pending Assignment${pendingAssigns.length === 1 ? '' : 's'}`,
        context: `${pendingAssigns[0].subject} • ${pendingAssigns[0].title}`,
        message: 'Tap to submit your work before the deadline.',
        date: todayDateStr,
        createdAtMs: pendingAssigns[0].createdAtMs || mountMs,
        actionLabel: 'Open Assignments',
        onPress: () => setExternalServiceId('assignment'),
      });
    }

    const dueFeesList = (liveFees || []).filter((f) => f.status !== 'Paid');
    if (dueFeesList.length > 0) {
      items.push({
        id: `local:student_fee_${dueFeesList.length}_${dueFeesList[0].id}`,
        type: 'low_attendance_alert',
        title: `${dueFeesList.length} Fee Payment Due`,
        context: `${dueFeesList[0].title} • ₹${Number(dueFeesList[0].amount || 0).toLocaleString('en-IN')}`,
        message: 'Open Payments to pay online and download your receipt.',
        date: todayDateStr,
        createdAtMs: dueFeesList[0].createdAtMs || mountMs,
        actionLabel: 'Open Payments',
        onPress: () => setExternalServiceId('payments'),
      });
    }

    if ((liveCirculars || []).length > 0) {
      const latestCirc = liveCirculars[0];
      items.push({
        id: `local:student_circular_${latestCirc.id}`,
        type: latestCirc.category === 'Urgent' || latestCirc.category === 'Exam' ? 'absent_alert' : 'info',
        title: `Circular • ${latestCirc.category || 'Academic'}`,
        context: latestCirc.title,
        message: latestCirc.body || 'Tap to view the full college circular.',
        date: todayDateStr,
        createdAtMs: latestCirc.createdAtMs || mountMs,
        actionLabel: 'Read Circular',
        onPress: () => setExternalServiceId('circulars'),
      });
    }

    return items;
  })();

  return (
    <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
      <HeaderBar
        subtitle={activeProfileId !== 'self' ? `Viewing ${viewingProfile?.name}` : 'Student'}
        onLogout={() => {
          logout();
          onNavigate('Login');
        }}
        linkedProfiles={linkedProfiles}
        activeProfileId={activeProfileId}
        onSwitchProfile={handleSwitchProfile}
        onAddProfile={handleAddProfile}
        onRemoveProfile={handleRemoveProfile}
        extraNotifications={studentLiveNotifications}
        onNotificationPress={() => setActiveBottomTab('analysis')}
      />

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { backgroundColor: colors.bgPrimary }]}
        showsVerticalScrollIndicator={false}
      >
        {/* ══════ TAB 1: HOME ══════ */}
        {activeBottomTab === 'home' && (
          <View style={styles.sectionStack}>
            {/* Clean Attendance Hero Card */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
            >
              {loading ? (
                <View style={styles.loadingWrap}>
                  <ActivityIndicator color={colors.accentBlue} />
                </View>
              ) : totalClasses === 0 ? (
                <View style={styles.noDataWrap}>
                  <Text style={[styles.noDataTitle, { color: colors.textSecondary }]}>
                    No attendance records yet
                  </Text>
                </View>
              ) : (
                <View style={styles.heroProgressWrap}>
                  <View style={styles.heroPctRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                      <Text style={[styles.heroPctBig, { color: colors.textPrimary }]}>
                        {overallPct}%
                      </Text>
                      <Text style={[styles.heroPctLabel, { color: colors.textMuted }]}>
                        Attendance
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.miniPill,
                        {
                          backgroundColor:
                            overallPct >= 75
                              ? colors.presentBg
                              : overallPct >= 65
                              ? colors.warningBg
                              : colors.absentBg,
                        },
                      ]}
                    >
                      <Text style={[styles.miniPillText, { color: statusColor }]}>
                        {overallPct >= 75 ? 'Eligible' : 'Below 75%'}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.progressTrack, { backgroundColor: colors.bgGlass }]}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.min(100, Math.max(0, overallPct))}%`,
                          backgroundColor: statusColor,
                        },
                      ]}
                    />
                    <View style={[styles.targetMarker, { backgroundColor: colors.textMuted }]} />
                  </View>

                  <View style={styles.heroFootRow}>
                    <Text style={[styles.heroFootCounts, { color: colors.textSecondary }]}>
                      <Text style={{ fontWeight: '700', color: colors.textPrimary }}>
                        {totalAttended}
                      </Text>{' '}
                      attended •{' '}
                      <Text style={{ fontWeight: '700', color: colors.absent }}>
                        {totalClasses - totalAttended}
                      </Text>{' '}
                      missed
                    </Text>
                    <Text style={[styles.heroFootHint, { color: statusColor }]}>
                      {overallPct >= 75
                        ? overallSemesterStats.safeBunkMargin > 0
                          ? `${overallSemesterStats.safeBunkMargin} margin`
                          : 'On 75% target'
                        : `Need ${overallSemesterStats.classesNeededTo75}`}
                    </Text>
                  </View>
                </View>
              )}
            </View>

            {/* Unread Alert Banner */}
            {unreadNotifs.slice(0, 1).map((notif) => (
              <TouchableOpacity
                key={notif.id}
                style={[
                  styles.alertStrip,
                  { backgroundColor: colors.absentBg, borderColor: colors.absentBorder },
                ]}
                onPress={() => markNotificationRead(notif.id)}
                activeOpacity={0.8}
              >
                <Ionicons name="notifications-outline" size={16} color={colors.absent} />
                <Text style={[styles.alertStripText, { color: colors.absent }]} numberOfLines={2}>
                  {notif.message}
                </Text>
                <Ionicons name="close" size={15} color={colors.absent} />
              </TouchableOpacity>
            ))}

            {/* Campus Services Quick Grid */}
            <CampusServicesCard
              subjects={subjects.map(([name]) => name)}
              overallPct={overallPct}
              totalClasses={totalClasses}
              todayClassCount={todaySchedule.length}
              userProfile={activeStudentIdentity}
              collegeRecord={collegeRecord}
              campusData={{
                midMarks: liveMidMarks,
                resultDoc: liveResultDoc,
                assignments: liveAssignments,
                submissions: liveSubmissions,
                fees: liveFees,
                outings: liveOutings,
                circulars: liveCirculars,
                opportunities: liveOpportunities,
                applications: liveApplications,
                aiEvents: liveAiEvents,
                aiRegistrations: liveAiRegistrations,
                feedbacks: liveFeedbacks,
              }}
              onOpenTab={handleSelectBottomTab}
              onSubmitAssignment={handleSubmitAssignment}
              onPayFee={handlePayFee}
              onRequestOuting={handleRequestOuting}
              onSubmitFeedback={handleSubmitFeedback}
              onApplyOpportunity={handleApplyOpportunity}
              onToggleAiRsvp={handleToggleAiRsvp}
              onRequestProfileCorrection={handleRequestProfileCorrection}
              externalServiceId={externalServiceId}
              onExternalServiceHandled={handleClearExternalService}
            />

            {/* Today's Classes */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
            >
              <View style={styles.cardTitleRow}>
                <View>
                  <Text style={[styles.cardHeading, { color: colors.textPrimary }]}>
                    Today's Classes
                  </Text>
                  <Text style={[styles.smallSub, { color: colors.textMuted }]}>
                    {todayLabel}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => handleSelectBottomTab('timetable')}>
                  <Text style={[styles.linkAction, { color: colors.accentBlue }]}>See all</Text>
                </TouchableOpacity>
              </View>

              {todaySchedule.length === 0 ? (
                <Text style={[styles.mutedEmpty, { color: colors.textMuted }]}>
                  No classes scheduled today.
                </Text>
              ) : (
                todaySchedule.slice(0, 4).map((cls, idx) => {
                  const status = getClassAttendanceStatus(cls, todayDayName, todayStr);
                  const showBadge =
                    status && (status.type === 'present' || status.type === 'absent' || status.type === 'live');
                  const dotColor =
                    status?.type === 'present'
                      ? colors.present
                      : status?.type === 'absent'
                      ? colors.absent
                      : status?.type === 'live'
                      ? colors.accentBlue
                      : status?.type === 'pending'
                      ? colors.warning
                      : colors.borderStrong;

                  return (
                    <TouchableOpacity
                      key={idx}
                      onPress={() => handleSelectBottomTab('timetable')}
                      activeOpacity={0.7}
                      style={[
                        styles.compactClassRow,
                        idx < Math.min(todaySchedule.length, 4) - 1 && {
                          borderBottomWidth: 1,
                          borderBottomColor: colors.borderSubtle,
                        },
                      ]}
                    >
                      <Text style={[styles.compactTime, { color: colors.textMuted }]}>
                        {cls.time.split(' - ')[0]}
                      </Text>
                      <View style={[styles.classDot, { backgroundColor: dotColor }]} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.compactSubj, { color: colors.textPrimary }]} numberOfLines={1}>
                          {cls.subject}
                        </Text>
                        <Text style={[styles.compactRoom, { color: colors.textMuted }]} numberOfLines={1}>
                          {cls.teacher} • {cls.room}
                        </Text>
                      </View>
                      {showBadge ? (
                        <View style={[styles.miniPill, { backgroundColor: status.bg }]}>
                          <Text style={[styles.miniPillText, { color: status.color }]}>
                            {status.label}
                          </Text>
                        </View>
                      ) : (
                        <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
                      )}
                    </TouchableOpacity>
                  );
                })
              )}
            </View>

            {/* Subject Attendance Overview */}
            {activeSubjectsList.length > 0 && (
              <View
                style={[
                  styles.card,
                  { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
                ]}
              >
                <View style={styles.cardTitleRow}>
                  <Text style={[styles.cardHeading, { color: colors.textPrimary }]}>Subjects</Text>
                  <TouchableOpacity onPress={() => setActiveBottomTab('analysis')}>
                    <Text style={[styles.linkAction, { color: colors.accentBlue }]}>Details</Text>
                  </TouchableOpacity>
                </View>

                {activeSubjectsList.slice(0, 4).map(([subjName, stats], idx) => {
                  const subjPct = stats.total > 0 ? Math.round((stats.attended / stats.total) * 100) : 0;
                  const subjColor =
                    subjPct >= 75 ? colors.present : subjPct >= 65 ? colors.warning : colors.absent;
                  return (
                    <View
                      key={subjName}
                      style={[
                        styles.subjHomeRow,
                        idx < Math.min(activeSubjectsList.length, 4) - 1 && {
                          borderBottomWidth: 1,
                          borderBottomColor: colors.borderSubtle,
                        },
                      ]}
                    >
                      <View style={{ flex: 1, marginRight: 12 }}>
                        <View style={styles.subjHomeTop}>
                          <Text
                            style={[styles.subjHomeName, { color: colors.textPrimary }]}
                            numberOfLines={1}
                          >
                            {subjName}
                          </Text>
                          <Text style={[styles.subjHomePct, { color: subjColor }]}>
                            {subjPct}%
                          </Text>
                        </View>
                        <View style={[styles.miniTrack, { backgroundColor: colors.bgGlass }]}>
                          <View
                            style={[
                              styles.miniTrackFill,
                              {
                                width: `${Math.min(100, Math.max(0, subjPct))}%`,
                                backgroundColor: subjColor,
                              },
                            ]}
                          />
                        </View>
                      </View>
                      <Text style={[styles.subjHomeRatio, { color: colors.textMuted }]}>
                        {stats.attended}/{stats.total}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}

            {/* Campus Notices */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
            >
              <View style={styles.cardTitleRow}>
                <Text style={[styles.cardHeading, { color: colors.textPrimary }]}>
                  Notices
                </Text>
                <TouchableOpacity onPress={() => setExternalServiceId('circulars')}>
                  <Text style={[styles.linkAction, { color: colors.accentBlue }]}>View all</Text>
                </TouchableOpacity>
              </View>
              {notices.length === 0 ? (
                <Text style={[styles.mutedEmpty, { color: colors.textMuted }]}>
                  No official circulars published yet.
                </Text>
              ) : (
                notices.map((notice, idx) => (
                  <TouchableOpacity
                    key={notice.id || idx}
                    activeOpacity={0.75}
                    onPress={() => setExternalServiceId('circulars')}
                    style={[
                      styles.noticeItem,
                      idx < notices.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: colors.borderSubtle,
                      },
                    ]}
                  >
                    <View style={[styles.noticeDot, { backgroundColor: notice.color }]} />
                    <Text style={[styles.noticeTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                      {notice.title}
                    </Text>
                    <Text style={[styles.noticeTime, { color: colors.textMuted }]}>{notice.time}</Text>
                  </TouchableOpacity>
                ))
              )}
            </View>

            {/* Leave Requests */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
            >
              <View style={styles.cardTitleRow}>
                <View>
                  <Text style={[styles.cardHeading, { color: colors.textPrimary }]}>
                    Leave Requests
                  </Text>
                  <Text style={[styles.smallSub, { color: colors.textMuted }]}>
                    {leaveCounts.pending} pending • {leaveCounts.approved} approved
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.smallPrimaryBtn, { backgroundColor: colors.accentBlue }]}
                  onPress={() => setShowLeaveModal(true)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.smallPrimaryBtnText}>Apply</Text>
                </TouchableOpacity>
              </View>

              {leaveRequests.slice(0, 2).map((req, i) => {
                const badge = getLeaveBadgeStyle(req.status);
                return (
                  <View
                    key={`${req.date}-${i}`}
                    style={[
                      styles.leaveRow,
                      i === 0 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.leaveReasonText, { color: colors.textPrimary }]}>
                        {req.reason}
                      </Text>
                      <Text style={[styles.leaveDateText, { color: colors.textMuted }]}>
                        {req.date}
                      </Text>
                    </View>
                    <View style={[styles.miniPill, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.miniPillText, { color: badge.color }]}>{req.status}</Text>
                    </View>
                  </View>
                );
              })}
            </View>

            {/* Faculty Contacts */}
            <View
              style={[
                styles.card,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
            >
              <Text style={[styles.cardHeading, { color: colors.textPrimary, marginBottom: 8 }]}>
                Faculty Contacts
              </Text>
              {[
                { role: 'Mentor', name: 'Prof. Anitha Rao', phone: '+91 98765 43210' },
                { role: 'HOD • CSE', name: 'Dr. Ramesh Kumar', phone: '+91 91234 56789' },
              ].map((contact, i) => (
                <View
                  key={i}
                  style={[
                    styles.contactRow,
                    i === 0 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.contactName, { color: colors.textPrimary }]}>
                      {contact.name}
                    </Text>
                    <Text style={[styles.contactRole, { color: colors.textMuted }]}>
                      {contact.role}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.callBtn, { backgroundColor: colors.accentBlueGlow }]}
                    onPress={() => handleCallFaculty(contact.phone, contact.name)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="call-outline" size={14} color={colors.accentBlue} />
                    <Text style={[styles.callBtnText, { color: colors.accentBlue }]}>Call</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>

            <BrandWatermark />
          </View>
        )}

        {/* ══════ TAB 2: ANALYTICS ══════ */}
        {activeBottomTab === 'analysis' && (() => {
          const semPct = overallSemesterStats.pct;
          const semHasData = overallSemesterStats.totalHeld > 0;
          const semSafe = semPct >= 75;
          const semWarn = !semSafe && semPct >= 65;
          const semAccent = !semHasData
            ? colors.textMuted
            : semSafe
            ? colors.present
            : semWarn
            ? colors.warning
            : colors.absent;
          const semBg = !semHasData
            ? colors.bgGlass
            : semSafe
            ? colors.presentBg
            : semWarn
            ? colors.warningBg
            : colors.absentBg;
          const semBorder = !semHasData
            ? colors.borderSubtle
            : semSafe
            ? colors.presentBorder
            : semWarn
            ? colors.warningBorder
            : colors.absentBorder;

          const marginToneBg = !semSafe
            ? colors.absentBg
            : overallSemesterStats.safeBunkMargin > 0
            ? colors.presentBg
            : colors.warningBg;
          const marginToneBorder = !semSafe
            ? colors.absentBorder
            : overallSemesterStats.safeBunkMargin > 0
            ? colors.presentBorder
            : colors.warningBorder;
          const marginToneColor = !semSafe
            ? colors.absent
            : overallSemesterStats.safeBunkMargin > 0
            ? colors.present
            : colors.warning;

          return (
            <View style={styles.sectionStack}>
              <View
                style={[
                  styles.card,
                  styles.analyticsHeroCard,
                  { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
                ]}
              >
                <View style={styles.analyticsTopRow}>
                  <View>
                    <Text style={[styles.analyticsEyebrow, { color: colors.textMuted }]}>
                      OVERALL ATTENDANCE
                    </Text>
                    <View style={styles.analyticsPctLine}>
                      <Text style={[styles.analyticsBigPct, { color: colors.textPrimary }]}>
                        {overallSemesterStats.pctFormatted}%
                      </Text>
                      {semHasData && (
                        <Text style={[styles.analyticsRatioSub, { color: colors.textMuted }]}>
                          {overallSemesterStats.totalAttended}/{overallSemesterStats.totalHeld} classes
                        </Text>
                      )}
                    </View>
                  </View>

                  <View
                    style={[
                      styles.analyticsStatusBadge,
                      { backgroundColor: semBg, borderColor: semBorder },
                    ]}
                  >
                    <View style={[styles.statusBadgeDot, { backgroundColor: semAccent }]} />
                    <Text style={[styles.analyticsStatusText, { color: semAccent }]}>
                      {!semHasData
                        ? 'No Classes'
                        : semSafe
                        ? 'Exam Eligible'
                        : 'Below 75%'}
                    </Text>
                  </View>
                </View>

                <View style={styles.analyticsProgressBlock}>
                  <View style={[styles.progressTrack, { backgroundColor: colors.bgGlass }]}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.min(100, Math.max(0, semPct))}%`,
                          backgroundColor: semAccent,
                        },
                      ]}
                    />
                    <View style={[styles.targetMarker, { backgroundColor: colors.textPrimary }]} />
                  </View>
                  <View style={styles.analyticsProgressCaption}>
                    <Text style={[styles.analyticsCaptionText, { color: colors.textMuted }]}>
                      Semester progress
                    </Text>
                    <Text style={[styles.analyticsCaptionTarget, { color: colors.textSecondary }]}>
                      75% minimum required
                    </Text>
                  </View>
                </View>

                <View style={styles.analyticsStatGrid}>
                  <View
                    style={[
                      styles.analyticsStatTile,
                      { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle },
                    ]}
                  >
                    <Text style={[styles.statColNum, { color: colors.textPrimary }]}>
                      {overallSemesterStats.totalHeld}
                    </Text>
                    <Text style={[styles.statColLbl, { color: colors.textMuted }]}>Held</Text>
                  </View>

                  <View
                    style={[
                      styles.analyticsStatTile,
                      { backgroundColor: colors.presentBg, borderColor: colors.presentBorder },
                    ]}
                  >
                    <Text style={[styles.statColNum, { color: colors.present }]}>
                      {overallSemesterStats.totalAttended}
                    </Text>
                    <Text style={[styles.statColLbl, { color: colors.presentText || colors.present }]}>
                      Attended
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.analyticsStatTile,
                      { backgroundColor: colors.absentBg, borderColor: colors.absentBorder },
                    ]}
                  >
                    <Text style={[styles.statColNum, { color: colors.absent }]}>
                      {overallSemesterStats.totalMissed}
                    </Text>
                    <Text style={[styles.statColLbl, { color: colors.absentText || colors.absent }]}>
                      Missed
                    </Text>
                  </View>
                </View>

                {semHasData && (
                  <View
                    style={[
                      styles.marginBanner,
                      { backgroundColor: marginToneBg, borderColor: marginToneBorder },
                    ]}
                  >
                    <Ionicons
                      name={
                        !semSafe
                          ? 'alert-circle-outline'
                          : overallSemesterStats.safeBunkMargin > 0
                          ? 'shield-checkmark-outline'
                          : 'information-circle-outline'
                      }
                      size={16}
                      color={marginToneColor}
                    />
                    <Text style={[styles.marginBannerText, { color: colors.textPrimary }]}>
                      {!semSafe
                        ? `Attend next ${overallSemesterStats.classesNeededTo75} class${
                            overallSemesterStats.classesNeededTo75 === 1 ? '' : 'es'
                          } to reach 75%.`
                        : overallSemesterStats.safeBunkMargin > 0
                        ? `Safe margin: ${overallSemesterStats.safeBunkMargin} class${
                            overallSemesterStats.safeBunkMargin === 1 ? '' : 'es'
                          } above 75%.`
                        : 'On the 75% target — attend the next class to build a buffer.'}
                    </Text>
                  </View>
                )}
              </View>

              <View style={[styles.segmentBar, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
                {[
                  { id: 'overall', label: 'Overall' },
                  { id: 'today', label: 'Today' },
                  { id: 'yesterday', label: 'Yesterday' },
                  { id: 'custom', label: 'Custom', icon: 'calendar-outline' },
                ].map((f) => {
                  const isActive = studentAnalysisFilter === f.id;
                  return (
                    <TouchableOpacity
                      key={f.id}
                      activeOpacity={0.75}
                      style={[
                        styles.segmentItem,
                        isActive && [styles.segmentItemActive, { backgroundColor: colors.accentBlue }],
                      ]}
                      onPress={() => {
                        setStudentAnalysisFilter(f.id);
                        if (f.id === 'custom') openCustomDateModal();
                      }}
                    >
                      <View style={styles.segmentInner}>
                        {f.icon ? (
                          <Ionicons
                            name={f.icon}
                            size={12}
                            color={isActive ? '#FFFFFF' : colors.textSecondary}
                          />
                        ) : null}
                        <Text
                          numberOfLines={1}
                          style={{
                            fontSize: 12,
                            fontWeight: isActive ? '700' : '600',
                            color: isActive ? '#FFFFFF' : colors.textSecondary,
                          }}
                        >
                          {f.label}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <AttendanceSheetTable
                title="Subject Breakdown"
                subtitle={
                  studentAnalysisFilter === 'today'
                    ? 'Today'
                    : studentAnalysisFilter === 'yesterday'
                    ? 'Yesterday'
                    : studentAnalysisFilter === 'custom'
                    ? formatRangeLabel(customStartDate, customEndDate)
                    : 'Overall'
                }
                onSubtitlePress={
                  studentAnalysisFilter === 'custom' ? openCustomDateModal : undefined
                }
                rows={activeTableData}
                totalHeld={totalAnalysisClasses}
                totalAttended={totalAnalysisAttended}
                overallPct={overallAnalysisPct}
                overallPctFormatted={overallAnalysisPctFormatted}
                showBunkHint={true}
                emptyTitle="No classes recorded"
                emptySubtitle={
                  studentAnalysisFilter === 'today'
                    ? 'No classes marked today.'
                    : studentAnalysisFilter === 'yesterday'
                    ? 'No classes marked yesterday.'
                    : studentAnalysisFilter === 'custom'
                    ? `No classes recorded for ${formatRangeLabel(customStartDate, customEndDate)}.`
                    : 'No attendance records found.'
                }
                emptyActionLabel={
                  studentAnalysisFilter !== 'overall' ? 'Show Overall' : undefined
                }
                onEmptyAction={
                  studentAnalysisFilter !== 'overall'
                    ? () => setStudentAnalysisFilter('overall')
                    : undefined
                }
              />
            </View>
          );
        })()}

        {/* ══════ TAB 3: CALENDAR ══════ */}
        {activeBottomTab === 'calendar' && (
          <View style={styles.sectionStack}>
            <CalendarView
              calendarData={calendarData}
              year={calYear}
              month={calMonth}
              onMonthChange={handleMonthChange}
              selectedDate={selectedDate}
              onSelectDate={(dateStr) => setSelectedDate(dateStr)}
            />

            <TouchableOpacity
              style={[
                styles.monthlyAnalysisBtn,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
              onPress={() => setShowMonthlyModal(true)}
              activeOpacity={0.8}
            >
              <Text style={[styles.monthlyAnalysisBtnTxt, { color: colors.accentBlue }]}>
                View {MONTH_NAMES[calMonth]} Summary
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.accentBlue} />
            </TouchableOpacity>

            <AttendanceSheetTable
              title="Daily Classes"
              subtitle={
                selectedDate === new Date().toISOString().split('T')[0] ? 'Today' : selectedDate
              }
              rows={calTableData}
              totalHeld={calTotalHeld}
              totalAttended={calTotalAttended}
              overallPct={calTotalPct}
              overallPctFormatted={calTotalPctFormatted}
              emptyTitle="No classes on this day"
              emptySubtitle={`Nothing recorded for ${selectedDate}.`}
            />
          </View>
        )}

        {/* ══════ TAB 4: TIMETABLE ══════ */}
        {activeBottomTab === 'timetable' && (
          <View style={styles.sectionStack}>
            {/* Clean Compact Header + Toggle */}
            <View style={styles.ttTopBar}>
              <View>
                <Text style={[styles.ttMainTitle, { color: colors.textPrimary }]}>Timetable</Text>
                <Text style={[styles.smallSub, { color: colors.textMuted }]}>
                  {user?.department || 'CSE'} • Section {user?.section || 'A'}
                </Text>
              </View>

              <View style={[styles.ttModeSwitch, { backgroundColor: colors.bgGlass }]}>
                <TouchableOpacity
                  onPress={() => setTtViewMode('day')}
                  style={[styles.ttModeBtn, ttViewMode === 'day' && { backgroundColor: colors.bgCard }]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: ttViewMode === 'day' ? colors.textPrimary : colors.textMuted,
                    }}
                  >
                    Day
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setTtViewMode('week')}
                  style={[styles.ttModeBtn, ttViewMode === 'week' && { backgroundColor: colors.bgCard }]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: ttViewMode === 'week' ? colors.textPrimary : colors.textMuted,
                    }}
                  >
                    Week
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Week Switcher (This Week / Last Week) */}
            <View
              style={[
                styles.weekNavRow,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
            >
              <TouchableOpacity
                onPress={() => setTtWeekOffset((w) => w - 1)}
                style={[styles.weekNavArrow, { backgroundColor: colors.bgGlass }]}
                activeOpacity={0.75}
                accessibilityLabel="Previous week"
              >
                <Ionicons name="chevron-back" size={16} color={colors.textPrimary} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setTtWeekOffset(0);
                  setSelectedDay(todayDayName);
                }}
                style={styles.weekNavCenter}
                activeOpacity={0.75}
              >
                <Text style={[styles.weekNavTitle, { color: colors.textPrimary }]}>
                  {weekRangeLabel}
                </Text>
                <Text
                  style={[
                    styles.weekNavSub,
                    { color: ttWeekOffset === 0 ? colors.accentBlue : colors.textMuted },
                  ]}
                >
                  {ttWeekOffset === 0
                    ? 'This Week'
                    : ttWeekOffset === -1
                    ? 'Last Week • Tap for current'
                    : `${Math.abs(ttWeekOffset)} weeks ago • Tap for current`}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setTtWeekOffset((w) => Math.min(0, w + 1))}
                disabled={ttWeekOffset >= 0}
                style={[
                  styles.weekNavArrow,
                  { backgroundColor: colors.bgGlass },
                  ttWeekOffset >= 0 && { opacity: 0.35 },
                ]}
                activeOpacity={0.75}
                accessibilityLabel="Next week"
              >
                <Ionicons name="chevron-forward" size={16} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            {/* Compact Live Banner only when class is active */}
            {ttWeekOffset === 0 && activeNowClass && (
              <View
                style={[
                  styles.liveNowRow,
                  { backgroundColor: colors.accentBlueGlow, borderColor: colors.accentBlueBorder },
                ]}
              >
                <View style={[styles.livePulseDot, { backgroundColor: colors.accentBlue }]} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.textPrimary }}>
                    {activeNowClass.subject}
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                    Live now • {activeNowClass.room} ({activeNowClass.time})
                  </Text>
                </View>
              </View>
            )}

            {ttViewMode === 'day' && (
              <View style={{ gap: 10 }}>
                {/* Full-width Day Selector (No horizontal cutoff) */}
                <View style={styles.dayGridRow}>
                  {visibleScheduleDays.map((t) => {
                    const dayInfo = getDateInfoForDay(t.day, ttWeekOffset);
                    const isToday = dayInfo.dateStr === todayStr;
                    const isSelected = selectedDay === t.day;
                    return (
                      <TouchableOpacity
                        key={t.day}
                        onPress={() => setSelectedDay(t.day)}
                        style={[
                          styles.dayFlexPill,
                          {
                            backgroundColor: isSelected ? colors.accentBlue : colors.bgCard,
                            borderColor: isSelected
                              ? colors.accentBlue
                              : isToday
                              ? colors.accentBlueBorder
                              : colors.borderSubtle,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: '700',
                            color: isSelected
                              ? '#FFFFFF'
                              : isToday
                              ? colors.accentBlue
                              : colors.textSecondary,
                          }}
                          numberOfLines={1}
                        >
                          {t.day.slice(0, 3)}
                        </Text>
                        <Text
                          style={{
                            fontSize: 10,
                            fontWeight: '600',
                            marginTop: 2,
                            color: isSelected
                              ? '#E0E7FF'
                              : isToday
                              ? colors.accentBlue
                              : colors.textMuted,
                          }}
                        >
                          {dayInfo.dateNum}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {currentSchedule.length === 0 ? (
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle, alignItems: 'center', paddingVertical: 28 },
                    ]}
                  >
                    <Ionicons
                      name={selectedDay === 'Sunday' ? 'sunny-outline' : 'calendar-outline'}
                      size={26}
                      color={colors.textMuted}
                      style={{ marginBottom: 8 }}
                    />
                    <Text style={{ fontSize: 14, fontWeight: '700', color: colors.textPrimary }}>
                      No classes {selectedDay === 'Sunday' ? 'on Sunday' : `on ${selectedDay}`}
                    </Text>
                    <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 4 }}>
                      {selectedDay === 'Sunday'
                        ? 'Weekend holiday • No scheduled lectures.'
                        : 'No scheduled lectures for this day.'}
                    </Text>
                  </View>
                ) : (
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle, padding: 0, overflow: 'hidden' },
                    ]}
                  >
                    {currentSchedule.map((cls, index) => {
                      const selectedDateInfo = getDateInfoForDay(selectedDay, ttWeekOffset);
                      const isCurrent = isCurrentClassForDate(cls, selectedDateInfo.dateStr);
                      const status = getClassAttendanceStatus(
                        cls,
                        selectedDay,
                        selectedDateInfo.dateStr
                      );

                      return (
                        <View
                          key={index}
                          style={[
                            styles.cleanPeriodRow,
                            index < currentSchedule.length - 1 && {
                              borderBottomWidth: 1,
                              borderBottomColor: colors.borderSubtle,
                            },
                            isCurrent && { backgroundColor: colors.accentBlueGlow },
                          ]}
                        >
                          <View style={styles.periodTimeCol}>
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: '700',
                                color: isCurrent ? colors.accentBlue : colors.textPrimary,
                              }}
                            >
                              {cls.time.split(' - ')[0]}
                            </Text>
                            <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 1 }}>
                              {cls.time.split(' - ')[1] || ''}
                            </Text>
                          </View>

                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.textPrimary }}>
                              {cls.subject}
                            </Text>
                            <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
                              {cls.teacher} • {cls.room}
                            </Text>
                          </View>

                          {status ? (
                            <View style={[styles.miniPill, { backgroundColor: status.bg }]}>
                              <Text style={[styles.miniPillText, { color: status.color }]}>
                                {status.label}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            )}

            {ttViewMode === 'week' && (
              <View
                style={[
                  styles.card,
                  { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle, gap: 10 },
                ]}
              >
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View>
                    <View style={styles.weekHeadRow}>
                      <View style={{ width: 76 }} />
                      {visibleScheduleDays.map((item) => {
                        const dayInfo = getDateInfoForDay(item.day, ttWeekOffset);
                        const isToday = dayInfo.dateStr === todayStr;
                        return (
                          <View
                            key={item.day}
                            style={[
                              styles.weekDayCell,
                              { backgroundColor: isToday ? colors.accentBlue : colors.bgGlass },
                            ]}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '700', color: isToday ? '#FFF' : colors.textPrimary }}>
                              {item.day.slice(0, 3)} {dayInfo.dateNum}
                            </Text>
                          </View>
                        );
                      })}
                    </View>

                    {Array.from({
                      length: Math.max(...visibleScheduleDays.map((s) => s.classes.length), 4),
                    }).map((_, periodIdx) => {
                      const sample = visibleScheduleDays.find((d) => d.classes[periodIdx])?.classes[periodIdx];
                      const timeStart = sample ? sample.time.split(' - ')[0] : `P${periodIdx + 1}`;

                      return (
                        <View key={periodIdx} style={{ flexDirection: 'row', marginBottom: 6 }}>
                          <View style={[styles.weekTimeCell, { backgroundColor: colors.bgGlass }]}>
                            <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textSecondary }}>
                              {timeStart}
                            </Text>
                          </View>
                          {visibleScheduleDays.map((item) => {
                            const cls = item.classes[periodIdx];
                            const dayInfo = getDateInfoForDay(item.day, ttWeekOffset);
                            const isCurrent = cls ? isCurrentClassForDate(cls, dayInfo.dateStr) : false;
                            const status = cls
                              ? getClassAttendanceStatus(cls, item.day, dayInfo.dateStr)
                              : null;
                            return (
                              <View
                                key={item.day}
                                style={[
                                  styles.weekSlotCell,
                                  {
                                    backgroundColor: isCurrent ? colors.accentBlueGlow : colors.bgPrimary,
                                    borderColor: isCurrent ? colors.accentBlue : colors.borderSubtle,
                                  },
                                ]}
                              >
                                {cls ? (
                                  <>
                                    <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textPrimary }} numberOfLines={2}>
                                      {cls.subject}
                                    </Text>
                                    <View style={styles.weekSlotBottomRow}>
                                      <Text style={{ fontSize: 10, color: colors.textMuted, flex: 1 }} numberOfLines={1}>
                                        {cls.room}
                                      </Text>
                                      {status && (
                                        <View style={[styles.weekStatusTag, { backgroundColor: status.bg }]}>
                                          <Text style={{ fontSize: 9, fontWeight: '700', color: status.color }}>
                                            {status.label}
                                          </Text>
                                        </View>
                                      )}
                                    </View>
                                  </>
                                ) : (
                                  <Text style={{ fontSize: 10, color: colors.textMuted }}>—</Text>
                                )}
                              </View>
                            );
                          })}
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
            )}
          </View>
        )}

        {/* ══════ TAB 5: PROFILE ══════ */}
        {activeBottomTab === 'profile' && (
          <View style={styles.sectionStack}>
            <View
              style={[
                styles.profileCard,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
            >
              <View style={[styles.bigAvatar, { backgroundColor: colors.accentBlue }]}>
                <Text style={styles.bigAvatarText}>{user?.name?.charAt(0) || 'S'}</Text>
              </View>
              <Text style={[styles.bigName, { color: colors.textPrimary }]}>
                {user?.name || 'Student'}
              </Text>
              <Text style={[styles.bigRoll, { color: colors.textMuted }]}>
                {rollNo || '—'} • {user?.selectedCollegeCode || user?.collegeCode || 'Campus'}
              </Text>
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
            >
              {[
                { label: 'Department', value: user?.department || 'CSE' },
                { label: 'Year', value: user?.year || '3rd Year' },
                { label: 'Section', value: `Section ${user?.section || 'A'}` },
                {
                  label: 'Email',
                  value: `${(rollNo || 'student').toLowerCase()}@${(user?.selectedCollegeCode || user?.collegeCode || 'campus').toLowerCase()}.edu.in`,
                },
                { label: 'Phone', value: user?.phone || user?.parentPhone || 'Not provided' },
              ].map((item, idx, arr) => (
                <View
                  key={item.label}
                  style={[
                    styles.infoRow,
                    {
                      borderBottomColor: colors.borderSubtle,
                      borderBottomWidth: idx < arr.length - 1 ? 1 : 0,
                    },
                  ]}
                >
                  <Text style={[styles.infoLbl, { color: colors.textMuted }]}>{item.label}</Text>
                  <Text style={[styles.infoVal, { color: colors.textPrimary }]}>{item.value}</Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              style={[
                styles.card,
                styles.settingRow,
                { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
              ]}
              onPress={toggleTheme}
              activeOpacity={0.75}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Ionicons
                  name={themeMode === 'dark' ? 'sunny-outline' : 'moon-outline'}
                  size={18}
                  color={colors.accentBlue}
                />
                <Text style={{ fontSize: 14, fontWeight: '600', color: colors.textPrimary }}>
                  {themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.logoutFullBtn,
                { backgroundColor: colors.absentBg, borderColor: colors.absentBorder },
              ]}
              onPress={() => {
                Alert.alert('Sign Out', 'Sign out of Knapsack?', [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Sign Out',
                    style: 'destructive',
                    onPress: () => {
                      logout();
                      onNavigate('Login');
                    },
                  },
                ]);
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.logoutFullText, { color: colors.absent }]}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      <BottomNavBar
        activeTab={activeBottomTab}
        onSelectTab={handleSelectBottomTab}
        role="student"
      />

      {/* MONTHLY ANALYSIS MODAL */}
      <Modal
        visible={showMonthlyModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowMonthlyModal(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBackdrop }]}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.bgPrimary,
                borderColor: colors.borderSubtle,
                paddingBottom: Math.max(insets.bottom + 12, 20),
              },
            ]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.borderSubtle }]}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                {MONTH_NAMES[calMonth]} {calYear}
              </Text>
              <TouchableOpacity
                style={[styles.modalCloseBtn, { backgroundColor: colors.bgGlass }]}
                onPress={() => setShowMonthlyModal(false)}
              >
                <Ionicons name="close" size={18} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingVertical: 14 }}>
              <View
                style={[
                  styles.modalStatGrid,
                  { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
                ]}
              >
                <View style={styles.modalStatItem}>
                  <Text style={[styles.modalStatNum, { color: colors.textPrimary }]}>{monthTotal}</Text>
                  <Text style={[styles.modalStatLbl, { color: colors.textMuted }]}>Total</Text>
                </View>
                <View style={styles.modalStatItem}>
                  <Text style={[styles.modalStatNum, { color: colors.present }]}>{monthPresent}</Text>
                  <Text style={[styles.modalStatLbl, { color: colors.textMuted }]}>Present</Text>
                </View>
                <View style={styles.modalStatItem}>
                  <Text style={[styles.modalStatNum, { color: colors.absent }]}>{monthAbsent}</Text>
                  <Text style={[styles.modalStatLbl, { color: colors.textMuted }]}>Absent</Text>
                </View>
                <View style={styles.modalStatItem}>
                  <Text
                    style={[
                      styles.modalStatNum,
                      { color: monthPct >= 75 ? colors.present : colors.absent },
                    ]}
                  >
                    {monthPct}%
                  </Text>
                  <Text style={[styles.modalStatLbl, { color: colors.textMuted }]}>Rate</Text>
                </View>
              </View>

              <AttendanceSheetTable
                title="Subjects"
                rows={activeTableData}
                totalHeld={totalAnalysisClasses}
                totalAttended={totalAnalysisAttended}
                overallPct={overallAnalysisPct}
                overallPctFormatted={overallAnalysisPctFormatted}
              />

              {monthAbsentClasses.length > 0 && (
                <View
                  style={[
                    styles.card,
                    { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
                  ]}
                >
                  <Text style={{ fontSize: 14, fontWeight: '700', color: colors.absent, marginBottom: 8 }}>
                    Missed Classes
                  </Text>
                  {monthAbsentClasses.map((abRec) => (
                    <View
                      key={abRec.id}
                      style={[styles.modalAbsentRow, { borderBottomColor: colors.borderSubtle }]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textPrimary, flex: 1 }}>
                        {abRec.subject}
                      </Text>
                      <Text style={{ fontSize: 12, color: colors.textMuted }}>{abRec.date}</Text>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* CUSTOM DATE MODAL */}
      <Modal
        visible={showCustomDateModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowCustomDateModal(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBackdrop }]}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.bgPrimary,
                borderColor: colors.borderSubtle,
                maxHeight: '92%',
                paddingBottom: Math.max(insets.bottom + 12, 16),
              },
            ]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.borderSubtle }]}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                Select Date Range
              </Text>
              <TouchableOpacity
                onPress={() => setShowCustomDateModal(false)}
                style={[styles.modalCloseBtn, { backgroundColor: colors.bgGlass }]}
              >
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={{ paddingTop: 12, paddingBottom: 8, gap: 10 }}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.rangeRow}>
                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={() => {
                    setActiveRangeField('start');
                    if (draftStartDate) syncPickerToDate(draftStartDate);
                  }}
                  style={[
                    styles.rangeBox,
                    {
                      backgroundColor:
                        activeRangeField === 'start' ? colors.accentBlueGlow : colors.bgCard,
                      borderColor:
                        activeRangeField === 'start' ? colors.accentBlue : colors.borderSubtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.rangeLbl,
                      {
                        color:
                          activeRangeField === 'start' ? colors.accentBlue : colors.textMuted,
                      },
                    ]}
                  >
                    From
                  </Text>
                  <Text
                    style={[
                      styles.rangeVal,
                      { color: draftStartDate ? colors.textPrimary : colors.textMuted },
                    ]}
                  >
                    {draftStartDate ? formatShortDMY(draftStartDate) : 'Select date'}
                  </Text>
                </TouchableOpacity>

                <View style={styles.rangeArrowWrap}>
                  <Ionicons name="arrow-forward" size={16} color={colors.textMuted} />
                </View>

                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={() => {
                    setActiveRangeField('end');
                    if (draftEndDate) syncPickerToDate(draftEndDate);
                    else if (draftStartDate) syncPickerToDate(draftStartDate);
                  }}
                  style={[
                    styles.rangeBox,
                    {
                      backgroundColor:
                        activeRangeField === 'end' ? colors.accentBlueGlow : colors.bgCard,
                      borderColor:
                        activeRangeField === 'end' ? colors.accentBlue : colors.borderSubtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.rangeLbl,
                      {
                        color:
                          activeRangeField === 'end' ? colors.accentBlue : colors.textMuted,
                      },
                    ]}
                  >
                    To
                  </Text>
                  <Text
                    style={[
                      styles.rangeVal,
                      { color: draftEndDate ? colors.textPrimary : colors.textMuted },
                    ]}
                  >
                    {draftEndDate ? formatShortDMY(draftEndDate) : 'Select end'}
                  </Text>
                </TouchableOpacity>
              </View>

              <CalendarView
                calendarData={calendarData}
                year={pickerYear}
                month={pickerMonth}
                onMonthChange={handlePickerMonthChange}
                rangeStart={draftStartDate}
                rangeEnd={draftEndDate}
                onSelectDate={handleRangeDatePress}
                compact={true}
              />
            </ScrollView>

            <TouchableOpacity
              activeOpacity={0.8}
              disabled={!draftStartDate}
              onPress={applyCustomDateRange}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: draftStartDate ? colors.accentBlue : colors.borderStrong,
                  marginTop: 6,
                },
              ]}
            >
              <Text style={styles.primaryBtnText}>Apply</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* APPLY LEAVE MODAL */}
      <Modal
        visible={showLeaveModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowLeaveModal(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBackdrop }]}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.bgPrimary,
                borderColor: colors.borderSubtle,
                paddingBottom: Math.max(insets.bottom + 14, 22),
              },
            ]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.borderSubtle }]}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Apply Leave</Text>
              <TouchableOpacity
                onPress={() => setShowLeaveModal(false)}
                style={[styles.modalCloseBtn, { backgroundColor: colors.bgGlass }]}
              >
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={{ paddingVertical: 14, gap: 12 }}>
              <View>
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Date</Text>
                <TextInput
                  value={leaveDate}
                  onChangeText={setLeaveDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.modalTextInput,
                    { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle, color: colors.textPrimary },
                  ]}
                />
              </View>

              <View>
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Reason</Text>
                <TextInput
                  value={leaveReason}
                  onChangeText={setLeaveReason}
                  placeholder="Reason for leave"
                  placeholderTextColor={colors.textMuted}
                  multiline
                  numberOfLines={3}
                  style={[
                    styles.modalTextInput,
                    {
                      backgroundColor: colors.bgCard,
                      borderColor: colors.borderSubtle,
                      color: colors.textPrimary,
                      minHeight: 80,
                      textAlignVertical: 'top',
                    },
                  ]}
                />
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: colors.accentBlue }]}
                onPress={handleSubmitLeave}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>Submit</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 24 },
  sectionStack: { gap: 12 },

  card: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
  },
  loadingWrap: { alignItems: 'center', paddingVertical: 18 },
  noDataWrap: { paddingVertical: 14, alignItems: 'center' },
  noDataTitle: { fontSize: 13, fontWeight: '600' },

  heroProgressWrap: {
    gap: 10,
  },
  heroPctRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroPctBig: { fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  heroPctLabel: { fontSize: 13, fontWeight: '500' },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  progressFill: { height: '100%', borderRadius: 4 },
  targetMarker: {
    position: 'absolute',
    left: '75%',
    top: 0,
    bottom: 0,
    width: 2,
    opacity: 0.45,
  },
  heroFootRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroFootCounts: { fontSize: 12 },
  heroFootHint: { fontSize: 12, fontWeight: '700' },
  statTripleRow: { flexDirection: 'row', alignItems: 'center' },
  statCol: { flex: 1, alignItems: 'center' },
  statColNum: { fontSize: 16, fontWeight: '800' },
  statColLbl: { fontSize: 11, marginTop: 1 },
  vDivider: { width: 1, height: 22 },

  alertStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  alertStripText: { flex: 1, fontSize: 12, fontWeight: '600' },

  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  cardHeading: { fontSize: 15, fontWeight: '700' },
  smallSub: { fontSize: 12, marginTop: 1 },
  linkAction: { fontSize: 13, fontWeight: '600' },
  mutedEmpty: { fontSize: 13, paddingVertical: 8 },

  compactClassRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  compactTime: { width: 42, fontSize: 12, fontWeight: '600' },
  classDot: { width: 6, height: 6, borderRadius: 3 },
  compactSubj: { fontSize: 14, fontWeight: '600' },
  compactRoom: { fontSize: 11, marginTop: 1 },
  miniPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7 },
  miniPillText: { fontSize: 11, fontWeight: '700' },
  miniMutedStatus: { fontSize: 11, fontWeight: '600' },

  subjHomeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  subjHomeTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 5,
    gap: 8,
  },
  subjHomeName: { fontSize: 13, fontWeight: '600', flex: 1 },
  subjHomePct: { fontSize: 12, fontWeight: '700' },
  miniTrack: { height: 5, borderRadius: 3, overflow: 'hidden' },
  miniTrackFill: { height: '100%', borderRadius: 3 },
  subjHomeRatio: { fontSize: 12, fontWeight: '600', width: 38, textAlign: 'right' },

  noticeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  noticeDot: { width: 7, height: 7, borderRadius: 3.5 },
  noticeTitle: { flex: 1, fontSize: 13, fontWeight: '600' },
  noticeTime: { fontSize: 11 },

  smallPrimaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 9,
  },
  smallPrimaryBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  leaveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
  },
  leaveReasonText: { fontSize: 13, fontWeight: '600' },
  leaveDateText: { fontSize: 11, marginTop: 1 },

  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  contactName: { fontSize: 14, fontWeight: '600' },
  contactRole: { fontSize: 11, marginTop: 1 },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  callBtnText: { fontSize: 12, fontWeight: '700' },

  analyticsHeroCard: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  analyticsTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  analyticsEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  analyticsPctLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  analyticsBigPct: { fontSize: 32, fontWeight: '800', letterSpacing: -0.7 },
  analyticsRatioSub: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  analyticsStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  analyticsStatusText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  analyticsProgressBlock: {
    marginTop: 14,
  },
  analyticsProgressCaption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  analyticsCaptionText: {
    fontSize: 11,
    fontWeight: '500',
  },
  analyticsCaptionTarget: {
    fontSize: 11,
    fontWeight: '700',
  },
  analyticsStatGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  analyticsStatTile: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  marginBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 12,
  },
  marginBannerText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
    lineHeight: 17,
  },

  segmentBar: {
    flexDirection: 'row',
    borderRadius: 13,
    padding: 4,
    borderWidth: 1,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 9,
  },
  segmentItemActive: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 2,
  },
  segmentInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  monthlyAnalysisBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  monthlyAnalysisBtnTxt: { fontSize: 14, fontWeight: '700' },

  ttTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  ttMainTitle: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  ttModeSwitch: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 3,
  },
  ttModeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  weekNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  weekNavArrow: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekNavCenter: { flex: 1, alignItems: 'center' },
  weekNavTitle: { fontSize: 13, fontWeight: '700' },
  weekNavSub: { fontSize: 11, fontWeight: '600', marginTop: 1 },
  liveNowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  livePulseDot: { width: 9, height: 9, borderRadius: 4.5 },

  dayGridRow: {
    flexDirection: 'row',
    gap: 5,
  },
  dayFlexPill: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 2,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cleanPeriodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 12,
  },
  periodTimeCol: { width: 56 },

  weekHeadRow: { flexDirection: 'row', marginBottom: 6, gap: 4 },
  weekDayCell: {
    width: 120,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
  },
  weekTimeCell: {
    width: 72,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  weekSlotCell: {
    width: 120,
    minHeight: 74,
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    marginRight: 4,
    justifyContent: 'space-between',
  },
  weekSlotBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    marginTop: 4,
  },
  weekStatusTag: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
  },

  profileCard: {
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
  },
  bigAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  bigAvatarText: { fontSize: 26, fontWeight: '800', color: '#FFF' },
  bigName: { fontSize: 19, fontWeight: '800' },
  bigRoll: { fontSize: 13, marginTop: 2 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 11 },
  infoLbl: { fontSize: 13 },
  infoVal: { fontSize: 13, fontWeight: '600' },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logoutFullBtn: {
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  logoutFullText: { fontSize: 14, fontWeight: '700' },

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
  modalStatGrid: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
  },
  modalStatItem: { flex: 1, alignItems: 'center' },
  modalStatNum: { fontSize: 18, fontWeight: '800' },
  modalStatLbl: { fontSize: 11, marginTop: 2 },
  modalAbsentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  inputLabel: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  modalTextInput: {
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rangeBox: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  rangeLbl: {
    fontSize: 11,
    fontWeight: '700',
  },
  rangeVal: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  rangeArrowWrap: {
    paddingHorizontal: 2,
  },
  primaryBtn: {
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
});
