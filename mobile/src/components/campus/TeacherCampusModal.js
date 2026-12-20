import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  Modal,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { campusStyles as cs, formatShortDate } from './campusStyles';
import {
  subscribeSubjectMidMarks,
  saveMidMarksBatch,
  subscribeAssignments,
  createAssignment,
  subscribeAssignmentSubmissions,
  reviewAssignmentSubmission,
  subscribeCirculars,
  publishCircular,
  deleteCampusDoc,
  subscribeOutings,
  reviewOutingPass,
  pushCampusNotification,
} from '../../firebase/campusService';

const TOOLS = [
  { id: 'midMarks', label: 'Mid Marks', icon: 'bar-chart-outline' },
  { id: 'assignments', label: 'Assignments', icon: 'document-text-outline' },
  { id: 'circulars', label: 'Circulars', icon: 'megaphone-outline' },
  { id: 'outings', label: 'Outings', icon: 'walk-outline' },
];

export default function TeacherCampusModal({
  visible,
  initialTool = 'midMarks',
  onClose,
  collegeCode,
  teacher,
  allocatedClasses = [],
  sectionStudentsCache = {},
  onToast,
}) {
  const { colors } = useTheme();
  const [selectedTool, setSelectedTool] = useState(null);
  const [selectedClassKey, setSelectedClassKey] = useState('');
  const activeTool = selectedTool || initialTool || 'midMarks';

  const [rawMidMarksRows, setRawMidMarksRows] = useState([]);
  const [midEdits, setMidEdits] = useState({});
  const [midSemester, setMidSemester] = useState('Sem 1');
  const [savingMids, setSavingMids] = useState(false);

  const [assignments, setAssignments] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [assignTitle, setAssignTitle] = useState('');
  const [assignDesc, setAssignDesc] = useState('');
  const [assignDue, setAssignDue] = useState('');
  const [postingAssign, setPostingAssign] = useState(false);
  const [scoreMap, setScoreMap] = useState({});

  const [circulars, setCirculars] = useState([]);
  const [circCat, setCircCat] = useState('Academic');
  const [circTitle, setCircTitle] = useState('');
  const [circBody, setCircBody] = useState('');
  const [postingCirc, setPostingCirc] = useState(false);

  const [outings, setOutings] = useState([]);
  const [reviewingOutingId, setReviewingOutingId] = useState(null);

  const handleClose = () => {
    setSelectedTool(null);
    onClose?.();
  };

  const activeClass = useMemo(() => {
    if (allocatedClasses.length === 0) return null;
    return allocatedClasses.find((c) => c.key === selectedClassKey) || allocatedClasses[0];
  }, [allocatedClasses, selectedClassKey]);

  const classStudents = useMemo(() => {
    if (!activeClass) return [];
    const raw = sectionStudentsCache[activeClass.section] || [];
    const targetYr = String(activeClass.year || '').toLowerCase().replace(/\s+/g, '');
    return raw.filter((s) => {
      if (!targetYr || !s.year) return true;
      return String(s.year).toLowerCase().replace(/\s+/g, '') === targetYr;
    });
  }, [activeClass, sectionStudentsCache]);

  // Subscribe to college-level Circulars & Outings whenever modal opens
  useEffect(() => {
    if (!visible || !collegeCode) return undefined;
    const u1 = subscribeCirculars(collegeCode, setCirculars);
    const u2 = subscribeOutings(collegeCode, null, setOutings);
    const u3 = subscribeAssignments(collegeCode, null, setAssignments);
    const u4 = subscribeAssignmentSubmissions(collegeCode, null, setSubmissions);
    return () => {
      u1?.();
      u2?.();
      u3?.();
      u4?.();
    };
  }, [visible, collegeCode]);

  // Subscribe to Mid Marks for the currently selected class & semester
  useEffect(() => {
    if (!visible || !collegeCode || !activeClass) {
      return undefined;
    }
    return subscribeSubjectMidMarks(
      collegeCode,
      activeClass.subject,
      activeClass.section,
      setRawMidMarksRows,
      midSemester,
      activeClass.year
    );
  }, [visible, collegeCode, activeClass, midSemester]);

  const midByRoll = useMemo(() => {
    const rows = !visible || !collegeCode || !activeClass ? [] : rawMidMarksRows;
    const map = {};
    rows.forEach((m) => {
      const r = String(m.rollNo || m.studentId || '').toUpperCase().trim();
      if (r) map[r] = m;
    });
    return map;
  }, [visible, collegeCode, activeClass, rawMidMarksRows]);

  const classAssignments = useMemo(() => {
    if (!activeClass) return assignments;
    return assignments.filter(
      (a) => String(a.subject || '').toLowerCase().trim() === activeClass.subject.toLowerCase().trim()
    );
  }, [assignments, activeClass]);

  const pendingOutingsCount = outings.filter((o) => o.status === 'Pending').length;

  const updateMidInput = (roll, field, val) => {
    const clean = val.replace(/[^0-9.]/g, '');
    setMidEdits((prev) => ({
      ...prev,
      [roll]: { ...(prev[roll] || {}), [field]: clean },
    }));
  };

  const handleSaveMids = async () => {
    if (!collegeCode || !activeClass || classStudents.length === 0) return;
    setSavingMids(true);
    try {
      const entries = classStudents.map((st) => {
        const roll = String(st.rollNo || st.collegeId || st.id).toUpperCase().trim();
        const existing = midByRoll[roll] || {};
        const edited = midEdits[roll] || {};
        const mid1 = edited.mid1 !== undefined ? edited.mid1 : existing.mid1 ?? '';
        const mid2 = edited.mid2 !== undefined ? edited.mid2 : existing.mid2 ?? '';
        return {
          rollNo: roll,
          studentId: st.id || roll,
          studentName: st.name || 'Student',
          mid1,
          mid2,
        };
      });

      await saveMidMarksBatch({
        collegeCode,
        subject: activeClass.subject,
        section: activeClass.section,
        year: activeClass.year,
        semester: midSemester,
        teacherId: teacher?.collegeId || teacher?.uid || '',
        teacherName: teacher?.name || 'Faculty',
        entries,
      });

      onToast?.(`Mid marks saved for ${activeClass.subject} (${activeClass.year} • ${midSemester})`);
      setMidEdits({});
    } finally {
      setSavingMids(false);
    }
  };

  const handlePostAssignment = async () => {
    if (!collegeCode || !activeClass || !assignTitle.trim()) return;
    setPostingAssign(true);
    try {
      await createAssignment({
        collegeCode,
        department: activeClass.department || teacher?.department || 'CSE',
        year: activeClass.year,
        section: activeClass.section,
        subject: activeClass.subject,
        title: assignTitle,
        description: assignDesc,
        dueDate: assignDue.trim() || 'This Friday',
        teacherId: teacher?.collegeId || teacher?.uid || '',
        teacherName: teacher?.name || 'Faculty',
      });
      await pushCampusNotification({
        collegeCode,
        recipientRole: 'student',
        title: `New Assignment • ${activeClass.subject}`,
        message: `${assignTitle.trim()} (Sec ${activeClass.section}) • Due: ${assignDue.trim() || 'Upcoming'}`,
        type: 'info',
        subject: activeClass.subject,
        section: activeClass.section,
      });
      setAssignTitle('');
      setAssignDesc('');
      setAssignDue('');
      onToast?.(`Assignment posted to Sec ${activeClass.section}`);
    } finally {
      setPostingAssign(false);
    }
  };

  const handlePublishCircular = async () => {
    if (!collegeCode || !circTitle.trim()) return;
    setPostingCirc(true);
    try {
      await publishCircular({
        collegeCode,
        title: circTitle,
        body: circBody,
        category: circCat,
        postedBy: teacher?.name || 'Faculty',
        postedByRole: 'teacher',
      });
      setCircTitle('');
      setCircBody('');
      onToast?.('Circular published live to students');
    } finally {
      setPostingCirc(false);
    }
  };

  const handleOutingDecision = async (outing, status) => {
    setReviewingOutingId(outing.id);
    try {
      await reviewOutingPass({
        outing,
        status,
        reviewerName: teacher?.name || 'Faculty',
      });
      onToast?.(`Outing ${status.toLowerCase()} for ${outing.studentName}`);
    } finally {
      setReviewingOutingId(null);
    }
  };

  const renderClassPicker = () => {
    if (allocatedClasses.length === 0) {
      return (
        <View style={[cs.emptyBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Ionicons name="calendar-outline" size={26} color={colors.textMuted} />
          <Text style={[cs.emptyTitle, { color: colors.textPrimary }]}>No Classes Scheduled</Text>
          <Text style={[cs.emptySub, { color: colors.textMuted }]}>
            Ask your College Admin/HOD to assign sections in Timetable Builder first.
          </Text>
        </View>
      );
    }
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {allocatedClasses.map((cls) => {
          const active = activeClass?.key === cls.key;
          return (
            <TouchableOpacity
              key={cls.key}
              onPress={() => {
                setSelectedClassKey(cls.key);
                setMidEdits({});
              }}
              style={[
                cs.choiceChip,
                {
                  backgroundColor: active ? colors.accentBlue : colors.bgCard,
                  borderColor: active ? colors.accentBlue : colors.borderSubtle,
                },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFF' : colors.textSecondary }}>
                Sec {cls.section} • {cls.subject}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.overlay, { backgroundColor: colors.overlayBackdrop }]}
      >
        <View style={[styles.sheet, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle }]}>
          <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
            <View>
              <Text style={[styles.title, { color: colors.textPrimary }]}>Faculty Campus Tools</Text>
              <Text style={[styles.sub, { color: colors.textMuted }]}>
                Publish marks, assignments, circulars & approve outings
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleClose}
              style={[styles.closeBtn, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}
            >
              <Ionicons name="close" size={18} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <View style={{ paddingHorizontal: 14, paddingTop: 10 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {TOOLS.map((t) => {
                const active = activeTool === t.id;
                const badge = t.id === 'outings' && pendingOutingsCount > 0 ? pendingOutingsCount : 0;
                return (
                  <TouchableOpacity
                    key={t.id}
                    onPress={() => setSelectedTool(t.id)}
                    style={[
                      styles.toolTab,
                      {
                        backgroundColor: active ? colors.accentBlue : colors.bgCard,
                        borderColor: active ? colors.accentBlue : colors.borderSubtle,
                      },
                    ]}
                  >
                    <Ionicons name={t.icon} size={15} color={active ? '#FFF' : colors.textSecondary} />
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: active ? '#FFF' : colors.textSecondary }}>
                      {t.label}
                    </Text>
                    {badge > 0 ? (
                      <View style={[styles.badge, { backgroundColor: colors.warning }]}>
                        <Text style={styles.badgeText}>{badge}</Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.body}
          >
            {activeTool === 'midMarks' && (
              <View style={cs.stack}>
                {renderClassPicker()}
                {activeClass && (
                  <>
                    <View style={[cs.chipRow, { alignItems: 'center', justifyContent: 'space-between' }]}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textSecondary }}>
                        {activeClass.year || '3rd Year'} • Semester:
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {['Sem 1', 'Sem 2'].map((sem) => {
                          const active = midSemester === sem;
                          return (
                            <TouchableOpacity
                              key={sem}
                              onPress={() => {
                                setMidSemester(sem);
                                setMidEdits({});
                              }}
                              style={[
                                cs.choiceChip,
                                {
                                  backgroundColor: active ? colors.accentBlue : colors.bgCard,
                                  borderColor: active ? colors.accentBlue : colors.borderSubtle,
                                },
                              ]}
                            >
                              <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFF' : colors.textSecondary }}>
                                {sem}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                    <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
                      <View style={[cs.row, { paddingTop: 0, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }]}>
                        <Text style={[cs.colHeader, { color: colors.textMuted, flex: 1 }]}>STUDENT</Text>
                        <Text style={[cs.colHeader, { color: colors.textMuted, width: 60, textAlign: 'center' }]}>MID 1</Text>
                        <Text style={[cs.colHeader, { color: colors.textMuted, width: 60, textAlign: 'center' }]}>MID 2</Text>
                      </View>
                      {classStudents.length === 0 ? (
                        <Text style={[cs.emptySub, { color: colors.textMuted, paddingVertical: 18 }]}>
                          No students found in Sec {activeClass.section}.
                        </Text>
                      ) : (
                        classStudents.map((st, idx) => {
                          const roll = String(st.rollNo || st.collegeId || st.id).toUpperCase().trim();
                          const existing = midByRoll[roll] || {};
                          const edited = midEdits[roll] || {};
                          const v1 = edited.mid1 !== undefined ? edited.mid1 : existing.mid1 != null ? String(existing.mid1) : '';
                          const v2 = edited.mid2 !== undefined ? edited.mid2 : existing.mid2 != null ? String(existing.mid2) : '';
                          return (
                            <View
                              key={roll}
                              style={[
                                cs.row,
                                { gap: 8 },
                                idx < classStudents.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                              ]}
                            >
                              <View style={{ flex: 1 }}>
                                <Text style={[cs.rowTitle, { color: colors.textPrimary }]} numberOfLines={1}>{st.name}</Text>
                                <Text style={[cs.rowSub, { color: colors.textMuted }]}>{roll}</Text>
                              </View>
                              <TextInput
                                style={[styles.scoreInput, { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                                keyboardType="numeric"
                                placeholder="—"
                                placeholderTextColor={colors.textMuted}
                                maxLength={4}
                                value={v1}
                                onChangeText={(val) => updateMidInput(roll, 'mid1', val)}
                              />
                              <TextInput
                                style={[styles.scoreInput, { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                                keyboardType="numeric"
                                placeholder="—"
                                placeholderTextColor={colors.textMuted}
                                maxLength={4}
                                value={v2}
                                onChangeText={(val) => updateMidInput(roll, 'mid2', val)}
                              />
                            </View>
                          );
                        })
                      )}
                    </View>
                    {classStudents.length > 0 && (
                      <TouchableOpacity
                        onPress={handleSaveMids}
                        disabled={savingMids}
                        style={[cs.primaryBtn, { backgroundColor: colors.accentBlue }]}
                      >
                        {savingMids ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={cs.primaryBtnText}>Save Mid Marks (/30)</Text>}
                      </TouchableOpacity>
                    )}
                  </>
                )}
              </View>
            )}

            {activeTool === 'assignments' && (
              <View style={cs.stack}>
                {renderClassPicker()}
                {activeClass && (
                  <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
                    <Text style={[cs.subHeading, { color: colors.textPrimary }]}>
                      Post Assignment • Sec {activeClass.section} ({activeClass.subject})
                    </Text>
                    <TextInput
                      style={[cs.input, { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                      placeholder="Assignment title (e.g. Lab Record 3: Deadlocks)"
                      placeholderTextColor={colors.textMuted}
                      value={assignTitle}
                      onChangeText={setAssignTitle}
                    />
                    <TextInput
                      style={[cs.input, { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                      placeholder="Due date (e.g. Friday, 5 PM)"
                      placeholderTextColor={colors.textMuted}
                      value={assignDue}
                      onChangeText={setAssignDue}
                    />
                    <TextInput
                      style={[cs.textArea, { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                      placeholder="Instructions (optional)..."
                      placeholderTextColor={colors.textMuted}
                      multiline
                      value={assignDesc}
                      onChangeText={setAssignDesc}
                    />
                    <TouchableOpacity
                      onPress={handlePostAssignment}
                      disabled={postingAssign || !assignTitle.trim()}
                      style={[
                        cs.primaryBtn,
                        { backgroundColor: assignTitle.trim() ? colors.accentBlue : colors.textMuted },
                      ]}
                    >
                      {postingAssign ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={cs.primaryBtnText}>Publish Assignment</Text>}
                    </TouchableOpacity>
                  </View>
                )}

                {classAssignments.map((a) => {
                  const aSubs = submissions.filter((s) => s.assignmentId === a.id);
                  return (
                    <View key={a.id} style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <View style={{ flex: 1 }}>
                          <Text style={[cs.rowTitle, { color: colors.textPrimary }]}>{a.title}</Text>
                          <Text style={[cs.rowSub, { color: colors.textMuted }]}>
                            Due: {a.dueDate || 'Upcoming'} • {aSubs.length} submission{aSubs.length === 1 ? '' : 's'}
                          </Text>
                        </View>
                        <TouchableOpacity onPress={() => deleteCampusDoc('campus_assignments', a.id)}>
                          <Ionicons name="trash-outline" size={16} color={colors.absent} />
                        </TouchableOpacity>
                      </View>
                      {aSubs.map((s) => (
                        <View key={s.id} style={{ borderTopWidth: 1, borderTopColor: colors.borderSubtle, paddingTop: 8, gap: 6 }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.textPrimary }}>
                              {s.studentName} ({s.rollNo})
                            </Text>
                            <View style={[cs.statusPill, { backgroundColor: s.status === 'Reviewed' ? colors.presentBg : colors.warningBg }]}>
                              <Text style={[cs.statusText, { color: s.status === 'Reviewed' ? colors.present : colors.warning }]}>
                                {s.status}{s.score ? ` (${s.score})` : ''}
                              </Text>
                            </View>
                          </View>
                          {s.note ? <Text style={[cs.rowSub, { color: colors.textSecondary }]}>{s.note}</Text> : null}
                          {s.link ? <Text style={{ fontSize: 11.5, color: colors.accentBlue }}>{s.link}</Text> : null}
                          {s.status !== 'Reviewed' && (
                            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                              <TextInput
                                style={[styles.scoreInput, { flex: 1, backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                                placeholder="Marks e.g. 10/10"
                                placeholderTextColor={colors.textMuted}
                                value={scoreMap[s.id] || ''}
                                onChangeText={(v) => setScoreMap((prev) => ({ ...prev, [s.id]: v }))}
                              />
                              <TouchableOpacity
                                onPress={() => reviewAssignmentSubmission(s.id, 'Reviewed', scoreMap[s.id] || '')}
                                style={[cs.actionChip, { backgroundColor: colors.present }]}
                              >
                                <Text style={[cs.actionChipText, { color: '#FFF' }]}>Mark Reviewed</Text>
                              </TouchableOpacity>
                            </View>
                          )}
                        </View>
                      ))}
                    </View>
                  );
                })}
              </View>
            )}

            {activeTool === 'circulars' && (
              <View style={cs.stack}>
                <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
                  <Text style={[cs.subHeading, { color: colors.textPrimary }]}>Publish Notice / Circular</Text>
                  <View style={cs.chipRow}>
                    {['Academic', 'Exam', 'Urgent', 'Event'].map((c) => {
                      const active = circCat === c;
                      return (
                        <TouchableOpacity
                          key={c}
                          onPress={() => setCircCat(c)}
                          style={[
                            cs.choiceChip,
                            {
                              backgroundColor: active ? colors.accentBlue : colors.bgGlass,
                              borderColor: active ? colors.accentBlue : colors.borderSubtle,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#FFF' : colors.textSecondary }}>
                            {c}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  <TextInput
                    style={[cs.input, { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                    placeholder="Circular headline"
                    placeholderTextColor={colors.textMuted}
                    value={circTitle}
                    onChangeText={setCircTitle}
                  />
                  <TextInput
                    style={[cs.textArea, { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                    placeholder="Circular details for students..."
                    placeholderTextColor={colors.textMuted}
                    multiline
                    value={circBody}
                    onChangeText={setCircBody}
                  />
                  <TouchableOpacity
                    onPress={handlePublishCircular}
                    disabled={postingCirc || !circTitle.trim()}
                    style={[cs.primaryBtn, { backgroundColor: circTitle.trim() ? colors.accentBlue : colors.textMuted }]}
                  >
                    {postingCirc ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={cs.primaryBtnText}>Publish Circular</Text>}
                  </TouchableOpacity>
                </View>

                {circulars.map((c) => (
                  <View key={c.id} style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: colors.accentBlue }}>
                        {c.category} • {formatShortDate(c.createdAtMs)}
                      </Text>
                      <TouchableOpacity onPress={() => deleteCampusDoc('campus_circulars', c.id)}>
                        <Ionicons name="trash-outline" size={16} color={colors.absent} />
                      </TouchableOpacity>
                    </View>
                    <Text style={[cs.rowTitle, { color: colors.textPrimary }]}>{c.title}</Text>
                    {c.imageUrl ? (
                      <Image
                        source={{ uri: c.imageUrl }}
                        style={{ width: '100%', height: 150, borderRadius: 10, backgroundColor: colors.bgPrimary }}
                        resizeMode="cover"
                      />
                    ) : null}
                    {c.body ? <Text style={[cs.rowSub, { color: colors.textSecondary }]}>{c.body}</Text> : null}
                  </View>
                ))}
              </View>
            )}

            {activeTool === 'outings' && (
              <View style={cs.stack}>
                {outings.length === 0 ? (
                  <View style={[cs.emptyBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
                    <Ionicons name="walk-outline" size={26} color={colors.textMuted} />
                    <Text style={[cs.emptyTitle, { color: colors.textPrimary }]}>No Outing Requests</Text>
                    <Text style={[cs.emptySub, { color: colors.textMuted }]}>
                      Gate pass requests submitted by students appear here for 1-tap approval.
                    </Text>
                  </View>
                ) : (
                  outings.map((o) => {
                    const isPending = o.status === 'Pending';
                    const busy = reviewingOutingId === o.id;
                    return (
                      <View key={o.id} style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                          <View style={{ flex: 1 }}>
                            <Text style={[cs.rowTitle, { color: colors.textPrimary }]}>
                              {o.studentName} ({o.rollNo})
                            </Text>
                            <Text style={[cs.rowSub, { color: colors.textSecondary }]}>{o.reason}</Text>
                            <Text style={[cs.rowSub, { color: colors.textMuted }]}>
                              {o.date} • {o.slot} • {o.passCode}
                            </Text>
                          </View>
                          <View
                            style={[
                              cs.statusPill,
                              {
                                backgroundColor:
                                  o.status === 'Approved'
                                    ? colors.presentBg
                                    : o.status === 'Rejected'
                                    ? colors.absentBg
                                    : colors.warningBg,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                cs.statusText,
                                {
                                  color:
                                    o.status === 'Approved'
                                      ? colors.present
                                      : o.status === 'Rejected'
                                      ? colors.absent
                                      : colors.warning,
                                },
                              ]}
                            >
                              {o.status}
                            </Text>
                          </View>
                        </View>
                        {isPending && (
                          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                            <TouchableOpacity
                              onPress={() => handleOutingDecision(o, 'Rejected')}
                              disabled={busy}
                              style={[cs.actionChip, { backgroundColor: colors.absentBg, flex: 1 }]}
                            >
                              <Text style={[cs.actionChipText, { color: colors.absent }]}>Reject</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => handleOutingDecision(o, 'Approved')}
                              disabled={busy}
                              style={[cs.actionChip, { backgroundColor: colors.present, flex: 2 }]}
                            >
                              {busy ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={[cs.actionChipText, { color: '#FFF' }]}>Approve Pass</Text>}
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    );
                  })
                )}
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '90%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: { fontSize: 16, fontWeight: '800' },
  sub: { fontSize: 11.5, marginTop: 2 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  badge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 999,
  },
  badgeText: { color: '#FFF', fontSize: 10, fontWeight: '800' },
  body: { padding: 14, paddingBottom: 34 },
  scoreInput: {
    width: 60,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 6,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
  },
});
