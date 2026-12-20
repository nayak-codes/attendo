import React, { useState, useMemo } from 'react';
import { View, Text, TouchableOpacity, TextInput, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { campusStyles as cs, formatShortDate } from './campusStyles';

function computeWeightedInternal(m1, m2, maxMid = 30) {
  const vals = [m1, m2].filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number);
  if (vals.length === 0) return null;
  if (vals.length === 1) return Math.round(vals[0]);
  const hi = Math.max(vals[0], vals[1]);
  const lo = Math.min(vals[0], vals[1]);
  const score = Math.round(hi * 0.8 + lo * 0.2);
  return Math.min(maxMid, Math.max(0, score));
}

function computeSimpleAverage(m1, m2) {
  const has1 = m1 !== null && m1 !== undefined && Number.isFinite(Number(m1));
  const has2 = m2 !== null && m2 !== undefined && Number.isFinite(Number(m2));
  if (has1 && has2) return (Number(m1) + Number(m2)) / 2;
  if (has1) return Number(m1);
  if (has2) return Number(m2);
  return null;
}

const normStr = (v) => String(v || '').toLowerCase().replace(/\s+/g, '').trim();

const YEAR_FILTER_OPTIONS = ['All Years', '1st Year', '2nd Year', '3rd Year', '4th Year'];

export function MidMarksPanel({ midMarks = [], subjects = [], userProfile = {}, colors }) {
  const currentStudentYear = userProfile?.year || '3rd Year';
  const [selectedYear, setSelectedYear] = useState('All Years');
  const [selectedSem, setSelectedSem] = useState('All Sems');
  const [examView, setExamView] = useState('average'); // 'mid1' | 'mid2' | 'average'
  const [openDropdown, setOpenDropdown] = useState(null); // 'year' | 'sem' | null

  const yearOptions = useMemo(() => {
    const set = new Set(YEAR_FILTER_OPTIONS);
    if (currentStudentYear) set.add(currentStudentYear);
    (midMarks || []).forEach((m) => {
      if (m?.year) set.add(String(m.year).trim());
    });
    return Array.from(set);
  }, [midMarks, currentStudentYear]);

  const semOptions = useMemo(() => {
    const set = new Set(['All Sems', 'Sem 1', 'Sem 2']);
    (midMarks || []).forEach((m) => {
      if (m?.semester) set.add(String(m.semester).trim());
    });
    return Array.from(set);
  }, [midMarks]);

  const filteredMarks = useMemo(() => {
    return (midMarks || []).filter((m) => {
      const mYear = String(m?.year || currentStudentYear || '').trim();
      const mSem = String(m?.semester || 'Sem 1').trim();
      const yrOk = selectedYear === 'All Years' || normStr(mYear) === normStr(selectedYear);
      const semOk = selectedSem === 'All Sems' || normStr(mSem) === normStr(selectedSem);
      return yrOk && semOk;
    });
  }, [midMarks, selectedYear, selectedSem, currentStudentYear]);

  const displayRows = useMemo(() => {
    const rows = [...filteredMarks];
    const showPendingEnrolled =
      selectedYear === 'All Years' && selectedSem === 'All Sems';
    if (showPendingEnrolled) {
      const bySub = new Set(rows.map((r) => String(r.subject || '').toLowerCase().trim()));
      (subjects || []).forEach((subj) => {
        const key = String(subj || '').toLowerCase().trim();
        if (key && !bySub.has(key)) {
          rows.push({
            id: `pending_${key}`,
            subject: subj,
            year: currentStudentYear,
            semester: 'Sem 1',
            mid1: null,
            mid2: null,
            maxMid: 30,
            pending: true,
          });
        }
      });
    }
    return rows;
  }, [filteredMarks, subjects, selectedYear, selectedSem, currentStudentYear]);

  const summaryStats = useMemo(() => {
    const values = [];
    displayRows.forEach((r) => {
      if (examView === 'mid1') {
        if (r.mid1 !== null && r.mid1 !== undefined && Number.isFinite(Number(r.mid1))) {
          values.push(Number(r.mid1));
        }
      } else if (examView === 'mid2') {
        if (r.mid2 !== null && r.mid2 !== undefined && Number.isFinite(Number(r.mid2))) {
          values.push(Number(r.mid2));
        }
      } else {
        const avg = computeSimpleAverage(r.mid1, r.mid2);
        if (avg !== null) values.push(avg);
      }
    });
    const avgScore =
      values.length > 0
        ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1)
        : null;
    return { gradedCount: values.length, totalRows: displayRows.length, avgScore };
  }, [displayRows, examView]);

  const bannerTitle =
    examView === 'mid1'
      ? 'Mid 1 Average'
      : examView === 'mid2'
      ? 'Mid 2 Average'
      : 'Mid 1 & Mid 2 Average';

  return (
    <View style={cs.stack}>
      {/* Year & Semester Dropdown Filters */}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={[cs.sectionMeta, { color: colors.textMuted, marginBottom: 4 }]}>YEAR</Text>
          <TouchableOpacity
            onPress={() => setOpenDropdown(openDropdown === 'year' ? null : 'year')}
            style={[
              cs.card,
              {
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingVertical: 10,
                paddingHorizontal: 12,
                backgroundColor: colors.bgCard,
                borderColor: openDropdown === 'year' ? colors.accentBlue : colors.borderSubtle,
              },
            ]}
          >
            <Text style={{ fontSize: 13, fontWeight: '700', color: colors.textPrimary }} numberOfLines={1}>
              {selectedYear}
            </Text>
            <Ionicons
              name={openDropdown === 'year' ? 'chevron-up' : 'chevron-down'}
              size={15}
              color={colors.textMuted}
            />
          </TouchableOpacity>
        </View>

        <View style={{ flex: 1 }}>
          <Text style={[cs.sectionMeta, { color: colors.textMuted, marginBottom: 4 }]}>SEMESTER</Text>
          <TouchableOpacity
            onPress={() => setOpenDropdown(openDropdown === 'sem' ? null : 'sem')}
            style={[
              cs.card,
              {
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingVertical: 10,
                paddingHorizontal: 12,
                backgroundColor: colors.bgCard,
                borderColor: openDropdown === 'sem' ? colors.accentBlue : colors.borderSubtle,
              },
            ]}
          >
            <Text style={{ fontSize: 13, fontWeight: '700', color: colors.textPrimary }} numberOfLines={1}>
              {selectedSem}
            </Text>
            <Ionicons
              name={openDropdown === 'sem' ? 'chevron-up' : 'chevron-down'}
              size={15}
              color={colors.textMuted}
            />
          </TouchableOpacity>
        </View>
      </View>

      {openDropdown && (
        <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.accentBlueBorder, padding: 6, gap: 2 }]}>
          {(openDropdown === 'year' ? yearOptions : semOptions).map((opt) => {
            const active = (openDropdown === 'year' ? selectedYear : selectedSem) === opt;
            return (
              <TouchableOpacity
                key={opt}
                onPress={() => {
                  if (openDropdown === 'year') setSelectedYear(opt);
                  else setSelectedSem(opt);
                  setOpenDropdown(null);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 9,
                  paddingHorizontal: 12,
                  borderRadius: 9,
                  backgroundColor: active ? colors.accentBlueGlow : 'transparent',
                }}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: active ? '700' : '500',
                    color: active ? colors.accentBlue : colors.textPrimary,
                  }}
                >
                  {opt}
                </Text>
                {active ? <Ionicons name="checkmark" size={16} color={colors.accentBlue} /> : null}
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Mid 1 | Mid 2 | Average Mode Buttons */}
      <View style={[cs.filterBar, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
        {[
          { id: 'mid1', label: 'Mid 1' },
          { id: 'mid2', label: 'Mid 2' },
          { id: 'average', label: 'Average' },
        ].map((btn) => {
          const active = examView === btn.id;
          return (
            <TouchableOpacity
              key={btn.id}
              onPress={() => setExamView(btn.id)}
              style={[cs.filterItem, active && { backgroundColor: colors.accentBlue }]}
            >
              <Text
                style={{
                  fontSize: 12.5,
                  fontWeight: active ? '700' : '600',
                  color: active ? '#FFFFFF' : colors.textSecondary,
                }}
              >
                {btn.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Summary Banner */}
      <View
        style={[
          cs.summaryBanner,
          { backgroundColor: colors.accentBlueGlow, borderColor: colors.accentBlueBorder },
        ]}
      >
        <View>
          <Text style={[cs.sectionMeta, { color: colors.accentBlue }]}>{bannerTitle}</Text>
          <Text style={{ fontSize: 22, fontWeight: '800', color: colors.textPrimary, marginTop: 2 }}>
            {summaryStats.avgScore !== null ? `${summaryStats.avgScore} / 30` : 'Awaiting Marks'}
          </Text>
        </View>
        <View
          style={[
            cs.statusPill,
            { backgroundColor: summaryStats.gradedCount > 0 ? colors.presentBg : colors.bgCard },
          ]}
        >
          <Text
            style={[
              cs.statusText,
              { color: summaryStats.gradedCount > 0 ? colors.present : colors.textMuted },
            ]}
          >
            {summaryStats.gradedCount}/{summaryStats.totalRows || 0} entered
          </Text>
        </View>
      </View>

      {/* Marks List */}
      {displayRows.length === 0 ? (
        <View style={[cs.emptyBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Ionicons name="bar-chart-outline" size={28} color={colors.textMuted} />
          <Text style={[cs.emptyTitle, { color: colors.textPrimary }]}>No Mid Marks Found</Text>
          <Text style={[cs.emptySub, { color: colors.textMuted }]}>
            No published marks for {selectedYear} • {selectedSem} yet.
          </Text>
        </View>
      ) : (
        <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <View style={[cs.row, { paddingTop: 0, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }]}>
            <Text style={[cs.colHeader, { color: colors.textMuted, flex: 1 }]}>SUBJECT</Text>
            {examView === 'average' ? (
              <>
                <Text style={[cs.colHeader, { color: colors.textMuted, width: 42, textAlign: 'center' }]}>M1</Text>
                <Text style={[cs.colHeader, { color: colors.textMuted, width: 42, textAlign: 'center' }]}>M2</Text>
                <Text style={[cs.colHeader, { color: colors.textMuted, width: 58, textAlign: 'right' }]}>AVG</Text>
              </>
            ) : (
              <>
                <Text style={[cs.colHeader, { color: colors.textMuted, width: 56, textAlign: 'center' }]}>
                  {examView === 'mid1' ? 'MID 1' : 'MID 2'}
                </Text>
                <Text style={[cs.colHeader, { color: colors.textMuted, width: 70, textAlign: 'right' }]}>
                  STATUS
                </Text>
              </>
            )}
          </View>

          {displayRows.map((r, idx) => {
            const max = r.maxMid || 30;
            const has1 = r.mid1 !== null && r.mid1 !== undefined && Number.isFinite(Number(r.mid1));
            const has2 = r.mid2 !== null && r.mid2 !== undefined && Number.isFinite(Number(r.mid2));
            const simpleAvg = computeSimpleAverage(r.mid1, r.mid2);
            const weighted = computeWeightedInternal(r.mid1, r.mid2, max);
            const activeScore =
              examView === 'mid1' ? (has1 ? Number(r.mid1) : null) : examView === 'mid2' ? (has2 ? Number(r.mid2) : null) : simpleAvg;
            const isGood = activeScore !== null && activeScore >= Math.round(max * 0.6);

            const subTags = [
              r.year || '',
              r.semester || '',
              r.teacherName ? `By ${r.teacherName}` : 'Pending entry',
            ]
              .filter(Boolean)
              .join(' • ');

            const formatVal = (v) => (v === null ? '—' : Number.isInteger(v) ? `${v}` : v.toFixed(1));

            return (
              <View
                key={r.id || `${r.subject}_${r.year || ''}_${r.semester || ''}`}
                style={[
                  cs.row,
                  idx < displayRows.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: colors.borderSubtle,
                  },
                ]}
              >
                <View style={{ flex: 1, minWidth: 0, paddingRight: 6 }}>
                  <Text style={[cs.rowTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                    {r.subject}
                  </Text>
                  <Text style={[cs.rowSub, { color: colors.textMuted }]} numberOfLines={1}>
                    {examView === 'average' && has1 && has2 && weighted !== null
                      ? `${subTags} • 80/20: ${weighted}`
                      : subTags}
                  </Text>
                </View>

                {examView === 'average' ? (
                  <>
                    <Text style={{ width: 42, textAlign: 'center', fontSize: 13, fontWeight: '700', color: colors.textPrimary }}>
                      {has1 ? `${r.mid1}` : '—'}
                    </Text>
                    <Text style={{ width: 42, textAlign: 'center', fontSize: 13, fontWeight: '700', color: colors.accentBlue }}>
                      {has2 ? `${r.mid2}` : '—'}
                    </Text>
                    <View style={{ width: 58, alignItems: 'flex-end' }}>
                      <View
                        style={[
                          cs.statusPill,
                          {
                            backgroundColor:
                              simpleAvg === null ? colors.bgGlass : isGood ? colors.presentBg : colors.warningBg,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            cs.statusText,
                            {
                              color:
                                simpleAvg === null ? colors.textMuted : isGood ? colors.present : colors.warning,
                            },
                          ]}
                        >
                          {simpleAvg !== null ? `${formatVal(simpleAvg)}/${max}` : '—'}
                        </Text>
                      </View>
                    </View>
                  </>
                ) : (
                  <>
                    <Text
                      style={{
                        width: 56,
                        textAlign: 'center',
                        fontSize: 14,
                        fontWeight: '800',
                        color: activeScore !== null ? colors.textPrimary : colors.textMuted,
                      }}
                    >
                      {activeScore !== null ? `${activeScore}/${max}` : '—'}
                    </Text>
                    <View style={{ width: 70, alignItems: 'flex-end' }}>
                      <View
                        style={[
                          cs.statusPill,
                          {
                            backgroundColor:
                              activeScore === null ? colors.bgGlass : isGood ? colors.presentBg : colors.warningBg,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            cs.statusText,
                            {
                              color:
                                activeScore === null ? colors.textMuted : isGood ? colors.present : colors.warning,
                            },
                          ]}
                        >
                          {activeScore === null ? 'Pending' : isGood ? 'Pass' : 'Low'}
                        </Text>
                      </View>
                    </View>
                  </>
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

export function ResultsPanel({ resultDoc, colors }) {
  const semesters = useMemo(
    () => (Array.isArray(resultDoc?.semesters) ? resultDoc.semesters : []),
    [resultDoc]
  );
  const currentCredits = useMemo(
    () => semesters.reduce((acc, s) => acc + (Number(s.credits) || 0), 0),
    [semesters]
  );
  const currentWeighted = useMemo(
    () => semesters.reduce((acc, s) => acc + (Number(s.sgpa) || 0) * (Number(s.credits) || 0), 0),
    [semesters]
  );
  const cgpaNum = currentCredits > 0 ? currentWeighted / currentCredits : Number(resultDoc?.cgpa) || 0;
  const hasResults = semesters.length > 0 || Boolean(resultDoc?.cgpa);

  const [nextSgpa, setNextSgpa] = useState('8.5');
  const [nextCredits, setNextCredits] = useState('21');

  const projectedCgpa = useMemo(() => {
    const sg = Math.min(10, Math.max(0, parseFloat(nextSgpa) || 0));
    const cr = Math.max(1, parseFloat(nextCredits) || 20);
    const totalCr = currentCredits + cr;
    return ((currentWeighted + sg * cr) / totalCr).toFixed(2);
  }, [nextSgpa, nextCredits, currentCredits, currentWeighted]);

  return (
    <View style={cs.stack}>
      <View
        style={[
          cs.summaryBanner,
          { backgroundColor: colors.accentBlueGlow, borderColor: colors.accentBlueBorder },
        ]}
      >
        <View>
          <Text style={[cs.sectionMeta, { color: colors.accentBlue }]}>Cumulative GPA</Text>
          <Text style={{ fontSize: 28, fontWeight: '800', color: colors.textPrimary }}>
            {hasResults ? cgpaNum.toFixed(2) : 'Pending'}
          </Text>
          {hasResults && (
            <Text style={[cs.rowSub, { color: colors.textSecondary }]}>
              {semesters.length} semester{semesters.length === 1 ? '' : 's'} • {currentCredits} credits
            </Text>
          )}
        </View>
        <View
          style={[
            cs.statusPill,
            { backgroundColor: hasResults ? colors.presentBg : colors.bgCard },
          ]}
        >
          <Text
            style={[
              cs.statusText,
              { color: hasResults ? colors.present : colors.textMuted },
            ]}
          >
            {hasResults ? 'Published' : 'Awaiting Exam'}
          </Text>
        </View>
      </View>

      {semesters.length > 0 ? (
        <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Text style={[cs.subHeading, { color: colors.textPrimary }]}>Semester Transcript</Text>
          {semesters.map((r, idx) => {
            const isPass = !r.backlogs && String(r.status || 'Pass').toLowerCase() === 'pass';
            return (
              <View
                key={r.sem}
                style={[
                  cs.row,
                  idx < semesters.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: colors.borderSubtle,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[cs.rowTitle, { color: colors.textPrimary }]}>{r.sem}</Text>
                  <Text style={[cs.rowSub, { color: colors.textMuted }]}>{r.credits} Credits</Text>
                </View>
                <Text style={{ fontSize: 15, fontWeight: '800', color: colors.accentBlue, marginRight: 8 }}>
                  {r.sgpa}
                </Text>
                <View
                  style={[
                    cs.statusPill,
                    { backgroundColor: isPass ? colors.presentBg : colors.absentBg },
                  ]}
                >
                  <Text
                    style={[
                      cs.statusText,
                      { color: isPass ? colors.present : colors.absent },
                    ]}
                  >
                    {r.status || 'Pass'}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <View style={[cs.emptyBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Ionicons name="trophy-outline" size={28} color={colors.textMuted} />
          <Text style={[cs.emptyTitle, { color: colors.textPrimary }]}>No Semester Results Yet</Text>
          <Text style={[cs.emptySub, { color: colors.textMuted }]}>
            Official SGPA/CGPA cards appear once your college admin publishes them.
          </Text>
        </View>
      )}

      <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
        <Text style={[cs.subHeading, { color: colors.textPrimary }]}>What-If CGPA Planner</Text>
        <Text style={[cs.rowSub, { color: colors.textMuted, marginTop: -4 }]}>
          Estimate your projected CGPA for the next semester
        </Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={[cs.colHeader, { color: colors.textMuted, marginBottom: 4 }]}>Target SGPA</Text>
            <TextInput
              style={[
                cs.input,
                { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary },
              ]}
              keyboardType="decimal-pad"
              value={nextSgpa}
              onChangeText={setNextSgpa}
              placeholder="8.5"
              placeholderTextColor={colors.textMuted}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[cs.colHeader, { color: colors.textMuted, marginBottom: 4 }]}>Credits</Text>
            <TextInput
              style={[
                cs.input,
                { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary },
              ]}
              keyboardType="numeric"
              value={nextCredits}
              onChangeText={setNextCredits}
              placeholder="21"
              placeholderTextColor={colors.textMuted}
            />
          </View>
        </View>
        <View style={[cs.summaryBanner, { backgroundColor: colors.presentBg, borderColor: colors.presentBorder }]}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.presentText }}>
            Projected CGPA
          </Text>
          <Text style={{ fontSize: 20, fontWeight: '800', color: colors.present }}>{projectedCgpa}</Text>
        </View>
      </View>
    </View>
  );
}

export function AdmissionsPanel({ userProfile = {}, collegeRecord, onRequestCorrection, colors }) {
  const [requestMsg, setRequestMsg] = useState('');
  const [showRequestBox, setShowRequestBox] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentDone, setSentDone] = useState(false);

  const items = [
    {
      label: 'Institution',
      value: collegeRecord?.name
        ? `${collegeRecord.name} (${collegeRecord.code})`
        : userProfile.college || '—',
    },
    { label: 'Campus City', value: collegeRecord?.city || 'Verified Campus' },
    { label: 'Roll Number', value: userProfile.rollNo || '—' },
    { label: 'Department', value: userProfile.department || 'CSE' },
    { label: 'Year & Section', value: `${userProfile.year || '3rd Year'} • Sec ${userProfile.section || 'A'}` },
    { label: 'Admission Status', value: userProfile.admissionType || 'Regular • Verified' },
    { label: 'Portal Domain', value: collegeRecord?.serverUrl || 'knapsack.edu' },
    ...(userProfile.createdAt
      ? [{ label: 'Enrolled On', value: formatShortDate(String(userProfile.createdAt).slice(0, 10)) }]
      : []),
  ];

  const submitCorrection = async () => {
    if (!requestMsg.trim() || !onRequestCorrection) return;
    setSending(true);
    try {
      await onRequestCorrection(requestMsg.trim());
      setRequestMsg('');
      setShowRequestBox(false);
      setSentDone(true);
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={cs.stack}>
      <View
        style={[
          cs.summaryBanner,
          { backgroundColor: colors.presentBg, borderColor: colors.presentBorder },
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ionicons name="shield-checkmark" size={24} color={colors.present} />
          <View>
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.textPrimary }}>
              {userProfile.name || 'Student'}
            </Text>
            <Text style={[cs.rowSub, { color: colors.presentText }]}>
              Active Academic Enrollment
            </Text>
          </View>
        </View>
      </View>

      <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
        {items.map((item, idx) => (
          <View
            key={item.label}
            style={[
              cs.row,
              idx < items.length - 1 && {
                borderBottomWidth: 1,
                borderBottomColor: colors.borderSubtle,
              },
            ]}
          >
            <Text style={[cs.rowSub, { color: colors.textMuted }]}>{item.label}</Text>
            <Text
              style={[cs.rowTitle, { color: colors.textPrimary, maxWidth: '62%', textAlign: 'right' }]}
              numberOfLines={2}
            >
              {item.value}
            </Text>
          </View>
        ))}
      </View>

      {sentDone ? (
        <View style={[cs.summaryBanner, { backgroundColor: colors.accentBlueGlow, borderColor: colors.accentBlueBorder }]}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.accentBlue }}>
            Correction request sent to your College Admin.
          </Text>
        </View>
      ) : showRequestBox ? (
        <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Text style={[cs.subHeading, { color: colors.textPrimary }]}>Request Record Correction</Text>
          <TextInput
            style={[
              cs.input,
              {
                backgroundColor: colors.bgGlass,
                borderColor: colors.borderSubtle,
                color: colors.textPrimary,
                minHeight: 70,
                textAlignVertical: 'top',
              },
            ]}
            multiline
            placeholder="Describe what needs to be updated (e.g. phone, section, spelling)..."
            placeholderTextColor={colors.textMuted}
            value={requestMsg}
            onChangeText={setRequestMsg}
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              onPress={() => setShowRequestBox(false)}
              style={[cs.actionChip, { backgroundColor: colors.bgGlass, flex: 1 }]}
            >
              <Text style={[cs.actionChipText, { color: colors.textSecondary }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={submitCorrection}
              disabled={sending}
              style={[cs.primaryBtn, { backgroundColor: colors.accentBlue, flex: 2 }]}
            >
              {sending ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={cs.primaryBtnText}>Send Request</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <TouchableOpacity
          onPress={() => setShowRequestBox(true)}
          style={[
            cs.actionChip,
            {
              backgroundColor: colors.bgCard,
              borderWidth: 1,
              borderColor: colors.borderSubtle,
              paddingVertical: 11,
            },
          ]}
        >
          <Text style={[cs.actionChipText, { color: colors.accentBlue }]}>
            Need a profile correction? Request Admin Update
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
