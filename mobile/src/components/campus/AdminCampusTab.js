import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { campusStyles as cs, formatShortDate } from './campusStyles';
import {
  subscribeCirculars,
  publishCircular,
  subscribeOutings,
  reviewOutingPass,
  subscribeCollegeFees,
  createCollegeFee,
  saveStudentResultRecord,
  subscribeOpportunities,
  publishOpportunity,
  subscribeOpportunityApplications,
  subscribeAiEvents,
  createAiEvent,
  subscribeAiRegistrations,
  subscribeFeedback,
  deleteCampusDoc,
} from '../../firebase/campusService';

const SUB_TABS = [
  { id: 'circulars', label: 'Circulars', icon: 'megaphone-outline' },
  { id: 'outings', label: 'Outings', icon: 'walk-outline' },
  { id: 'payments', label: 'Payments', icon: 'card-outline' },
  { id: 'results', label: 'Results', icon: 'trophy-outline' },
  { id: 'careers', label: 'Careers', icon: 'briefcase-outline' },
  { id: 'aiEvents', label: 'AI Events', icon: 'sparkles-outline' },
  { id: 'feedback', label: 'Feedback', icon: 'star-outline' },
];

export default function AdminCampusTab({
  collegeCode,
  adminName = 'College Admin',
  students = [],
  onToast,
}) {
  const { colors } = useTheme();
  const [subTab, setSubTab] = useState('circulars');
  const [busy, setBusy] = useState(false);

  const [circulars, setCirculars] = useState([]);
  const [outings, setOutings] = useState([]);
  const [fees, setFees] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [applications, setApplications] = useState([]);
  const [aiEvents, setAiEvents] = useState([]);
  const [aiRegistrations, setAiRegistrations] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);

  // Circular form
  const [circCat, setCircCat] = useState('Academic');
  const [circTitle, setCircTitle] = useState('');
  const [circBody, setCircBody] = useState('');

  // Fee form
  const [feeTitle, setFeeTitle] = useState('');
  const [feeAmount, setFeeAmount] = useState('');
  const [feeDue, setFeeDue] = useState('');
  const [feeTargetRoll, setFeeTargetRoll] = useState('');

  // Result form
  const [resSearch, setResSearch] = useState('');
  const [resStudent, setResStudent] = useState(null);
  const [resSem, setResSem] = useState('Sem 5');
  const [resSgpa, setResSgpa] = useState('');
  const [resCredits, setResCredits] = useState('21');
  const [resBacklogs, setResBacklogs] = useState('0');

  // Opportunity form
  const [oppType, setOppType] = useState('internship');
  const [oppOrg, setOppOrg] = useState('');
  const [oppRole, setOppRole] = useState('');
  const [oppMeta, setOppMeta] = useState('');
  const [oppMinAtt, setOppMinAtt] = useState('75');
  const [oppMinCgpa, setOppMinCgpa] = useState('0');

  // AI Event form
  const [aiTitle, setAiTitle] = useState('');
  const [aiSub, setAiSub] = useState('');
  const [aiTag, setAiTag] = useState('Workshop');
  const [aiDate, setAiDate] = useState('');
  const [aiVenue, setAiVenue] = useState('');

  useEffect(() => {
    if (!collegeCode) return undefined;
    const unsubs = [
      subscribeCirculars(collegeCode, setCirculars),
      subscribeOutings(collegeCode, null, setOutings),
      subscribeCollegeFees(collegeCode, null, setFees),
      subscribeOpportunities(collegeCode, setOpportunities),
      subscribeOpportunityApplications(collegeCode, null, setApplications),
      subscribeAiEvents(collegeCode, setAiEvents),
      subscribeAiRegistrations(collegeCode, null, setAiRegistrations),
      subscribeFeedback(collegeCode, null, setFeedbacks),
    ];
    return () => {
      unsubs.forEach((u) => {
        if (typeof u === 'function') u();
      });
    };
  }, [collegeCode]);

  const matchingStudents = useMemo(() => {
    const q = resSearch.trim().toLowerCase();
    if (!q) return students.slice(0, 6);
    return students
      .filter(
        (s) =>
          (s.name || '').toLowerCase().includes(q) ||
          (s.rollNo || s.collegeId || '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [students, resSearch]);

  const pendingOutings = outings.filter((o) => o.status === 'Pending').length;
  const avgFeedback = useMemo(() => {
    if (feedbacks.length === 0) return '—';
    const avg = feedbacks.reduce((s, f) => s + (Number(f.rating) || 0), 0) / feedbacks.length;
    return `${avg.toFixed(1)} ★`;
  }, [feedbacks]);

  const handlePublishCircular = async () => {
    if (!circTitle.trim()) return;
    setBusy(true);
    try {
      await publishCircular({
        collegeCode,
        title: circTitle,
        body: circBody,
        category: circCat,
        postedBy: adminName,
        postedByRole: 'admin',
      });
      setCircTitle('');
      setCircBody('');
      onToast?.('Circular published live');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateFee = async () => {
    if (!feeTitle.trim() || !feeAmount.trim()) return;
    setBusy(true);
    try {
      await createCollegeFee({
        collegeCode,
        rollNo: feeTargetRoll.trim(),
        title: feeTitle,
        amount: parseFloat(feeAmount) || 0,
        dueDate: feeDue.trim() || 'End of Month',
        createdBy: adminName,
      });
      setFeeTitle('');
      setFeeAmount('');
      setFeeDue('');
      setFeeTargetRoll('');
      onToast?.('Fee invoice published');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishResult = async () => {
    if (!resStudent || !resSgpa.trim()) return;
    setBusy(true);
    try {
      await saveStudentResultRecord({
        collegeCode,
        student: resStudent,
        sem: resSem,
        sgpa: parseFloat(resSgpa) || 0,
        credits: parseFloat(resCredits) || 20,
        backlogs: parseInt(resBacklogs, 10) || 0,
        publishedBy: adminName,
      });
      setResSgpa('');
      onToast?.(`Published ${resSem} result for ${resStudent.name}`);
    } finally {
      setBusy(false);
    }
  };

  const handlePublishOpportunity = async () => {
    if (!oppOrg.trim() || !oppRole.trim()) return;
    setBusy(true);
    try {
      await publishOpportunity({
        collegeCode,
        type: oppType,
        org: oppOrg,
        role: oppRole,
        meta: oppMeta,
        minAttendance: parseFloat(oppMinAtt) || 0,
        minCgpa: parseFloat(oppMinCgpa) || 0,
        postedBy: adminName,
      });
      setOppOrg('');
      setOppRole('');
      setOppMeta('');
      onToast?.(`${oppType === 'internship' ? 'Internship' : 'Job Drive'} published`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAiEvent = async () => {
    if (!aiTitle.trim()) return;
    setBusy(true);
    try {
      await createAiEvent({
        collegeCode,
        title: aiTitle,
        sub: aiSub,
        tag: aiTag,
        date: aiDate,
        venue: aiVenue,
        postedBy: adminName,
      });
      setAiTitle('');
      setAiSub('');
      setAiDate('');
      setAiVenue('');
      onToast?.('AI Workshop published');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={cs.stack}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 2 }}>
        {SUB_TABS.map((t) => {
          const active = subTab === t.id;
          const badge = t.id === 'outings' && pendingOutings > 0 ? pendingOutings : 0;
          return (
            <TouchableOpacity
              key={t.id}
              onPress={() => setSubTab(t.id)}
              style={[
                cs.choiceChip,
                {
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  backgroundColor: active ? colors.accentBlue : colors.bgCard,
                  borderColor: active ? colors.accentBlue : colors.borderSubtle,
                },
              ]}
            >
              <Ionicons name={t.icon} size={14} color={active ? '#FFF' : colors.textSecondary} />
              <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFF' : colors.textSecondary }}>
                {t.label}{badge > 0 ? ` (${badge})` : ''}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {subTab === 'circulars' && (
        <View style={cs.stack}>
          <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
            <Text style={[cs.subHeading, { color: colors.textPrimary }]}>Publish College Circular</Text>
            <View style={cs.chipRow}>
              {['Academic', 'Exam', 'Urgent', 'Event'].map((c) => (
                <TouchableOpacity
                  key={c}
                  onPress={() => setCircCat(c)}
                  style={[
                    cs.choiceChip,
                    {
                      backgroundColor: circCat === c ? colors.accentBlue : colors.bgGlass,
                      borderColor: circCat === c ? colors.accentBlue : colors.borderSubtle,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: circCat === c ? '#FFF' : colors.textSecondary }}>
                    {c}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={[cs.input, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
              placeholder="Circular headline"
              placeholderTextColor={colors.textMuted}
              value={circTitle}
              onChangeText={setCircTitle}
            />
            <TextInput
              style={[cs.textArea, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
              placeholder="Notice body..."
              placeholderTextColor={colors.textMuted}
              multiline
              value={circBody}
              onChangeText={setCircBody}
            />
            <TouchableOpacity
              onPress={handlePublishCircular}
              disabled={busy || !circTitle.trim()}
              style={[cs.primaryBtn, { backgroundColor: circTitle.trim() ? colors.accentBlue : colors.textMuted }]}
            >
              {busy ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={cs.primaryBtnText}>Publish Circular</Text>}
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

      {subTab === 'outings' && (
        <View style={cs.stack}>
          {outings.length === 0 ? (
            <Text style={[cs.emptySub, { color: colors.textMuted, paddingVertical: 20 }]}>
              No student outing requests yet.
            </Text>
          ) : (
            outings.map((o) => (
              <View key={o.id} style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[cs.rowTitle, { color: colors.textPrimary }]}>{o.studentName} ({o.rollNo})</Text>
                    <Text style={[cs.rowSub, { color: colors.textSecondary }]}>{o.reason}</Text>
                    <Text style={[cs.rowSub, { color: colors.textMuted }]}>{o.date} • {o.slot} • {o.passCode}</Text>
                  </View>
                  <View
                    style={[
                      cs.statusPill,
                      {
                        backgroundColor:
                          o.status === 'Approved' ? colors.presentBg : o.status === 'Rejected' ? colors.absentBg : colors.warningBg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        cs.statusText,
                        { color: o.status === 'Approved' ? colors.present : o.status === 'Rejected' ? colors.absent : colors.warning },
                      ]}
                    >
                      {o.status}
                    </Text>
                  </View>
                </View>
                {o.status === 'Pending' && (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      onPress={() => reviewOutingPass({ outing: o, status: 'Rejected', reviewerName: adminName })}
                      style={[cs.actionChip, { backgroundColor: colors.absentBg, flex: 1 }]}
                    >
                      <Text style={[cs.actionChipText, { color: colors.absent }]}>Reject</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => reviewOutingPass({ outing: o, status: 'Approved', reviewerName: adminName })}
                      style={[cs.actionChip, { backgroundColor: colors.present, flex: 2 }]}
                    >
                      <Text style={[cs.actionChipText, { color: '#FFF' }]}>Approve Gate Pass</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))
          )}
        </View>
      )}

      {subTab === 'payments' && (
        <View style={cs.stack}>
          <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
            <Text style={[cs.subHeading, { color: colors.textPrimary }]}>Create Fee Invoice</Text>
            <TextInput
              style={[cs.input, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
              placeholder="Fee Title (e.g. Semester Exam Fee)"
              placeholderTextColor={colors.textMuted}
              value={feeTitle}
              onChangeText={setFeeTitle}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[cs.input, { flex: 1, backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder="Amount ₹"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                value={feeAmount}
                onChangeText={setFeeAmount}
              />
              <TextInput
                style={[cs.input, { flex: 1, backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder="Due (e.g. 25 Sep)"
                placeholderTextColor={colors.textMuted}
                value={feeDue}
                onChangeText={setFeeDue}
              />
            </View>
            <TextInput
              style={[cs.input, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
              placeholder="Roll No (leave blank for ALL students)"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="characters"
              value={feeTargetRoll}
              onChangeText={setFeeTargetRoll}
            />
            <TouchableOpacity
              onPress={handleCreateFee}
              disabled={busy || !feeTitle.trim() || !feeAmount.trim()}
              style={[cs.primaryBtn, { backgroundColor: feeTitle.trim() && feeAmount.trim() ? colors.accentBlue : colors.textMuted }]}
            >
              {busy ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={cs.primaryBtnText}>Publish Fee Invoice</Text>}
            </TouchableOpacity>
          </View>

          {fees.map((f) => (
            <View key={f.id} style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Text style={[cs.rowTitle, { color: colors.textPrimary }]}>{f.title}</Text>
                  <Text style={[cs.rowSub, { color: colors.textMuted }]}>
                    ₹{Number(f.amount || 0).toLocaleString('en-IN')} • {f.rollNo || 'All Students'} • {f.status}
                    {f.receiptId ? ` • ${f.receiptId}` : ''}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => deleteCampusDoc('campus_fees', f.id)}>
                  <Ionicons name="trash-outline" size={16} color={colors.absent} />
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {subTab === 'results' && (
        <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Text style={[cs.subHeading, { color: colors.textPrimary }]}>Publish Semester Result</Text>
          <TextInput
            style={[cs.input, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
            placeholder="Search student name or roll no..."
            placeholderTextColor={colors.textMuted}
            value={resSearch}
            onChangeText={setResSearch}
          />
          <View style={cs.chipRow}>
            {matchingStudents.map((st) => {
              const selected = resStudent?.id === st.id;
              return (
                <TouchableOpacity
                  key={st.id}
                  onPress={() => setResStudent(st)}
                  style={[
                    cs.choiceChip,
                    {
                      backgroundColor: selected ? colors.accentBlue : colors.bgGlass,
                      borderColor: selected ? colors.accentBlue : colors.borderSubtle,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11.5, fontWeight: '600', color: selected ? '#FFF' : colors.textSecondary }}>
                    {st.rollNo || st.collegeId} • {st.name.split(' ')[0]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              style={[cs.input, { flex: 1, backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
              placeholder="Sem 5"
              placeholderTextColor={colors.textMuted}
              value={resSem}
              onChangeText={setResSem}
            />
            <TextInput
              style={[cs.input, { flex: 1, backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
              placeholder="SGPA e.g. 8.7"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              value={resSgpa}
              onChangeText={setResSgpa}
            />
            <TextInput
              style={[cs.input, { flex: 1, backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
              placeholder="Credits"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              value={resCredits}
              onChangeText={setResCredits}
            />
            <TextInput
              style={[cs.input, { flex: 1, backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
              placeholder="Backlogs"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              value={resBacklogs}
              onChangeText={setResBacklogs}
            />
          </View>
          <TouchableOpacity
            onPress={handlePublishResult}
            disabled={busy || !resStudent || !resSgpa.trim()}
            style={[cs.primaryBtn, { backgroundColor: resStudent && resSgpa.trim() ? colors.accentBlue : colors.textMuted }]}
          >
            {busy ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={cs.primaryBtnText}>Publish Result & Compute CGPA</Text>}
          </TouchableOpacity>
        </View>
      )}

      {subTab === 'careers' && (
        <View style={cs.stack}>
          <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
            <Text style={[cs.subHeading, { color: colors.textPrimary }]}>Post Internship / Job Drive</Text>
            <View style={cs.chipRow}>
              {[
                { id: 'internship', label: 'Internship' },
                { id: 'job', label: 'Placement Job' },
              ].map((o) => (
                <TouchableOpacity
                  key={o.id}
                  onPress={() => setOppType(o.id)}
                  style={[
                    cs.choiceChip,
                    {
                      backgroundColor: oppType === o.id ? colors.accentBlue : colors.bgGlass,
                      borderColor: oppType === o.id ? colors.accentBlue : colors.borderSubtle,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: oppType === o.id ? '#FFF' : colors.textSecondary }}>
                    {o.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={[cs.input, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
              placeholder="Company / Organization"
              placeholderTextColor={colors.textMuted}
              value={oppOrg}
              onChangeText={setOppOrg}
            />
            <TextInput
              style={[cs.input, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
              placeholder="Role (e.g. Software Intern)"
              placeholderTextColor={colors.textMuted}
              value={oppRole}
              onChangeText={setOppRole}
            />
            <TextInput
              style={[cs.input, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
              placeholder="Package / Stipend & Location"
              placeholderTextColor={colors.textMuted}
              value={oppMeta}
              onChangeText={setOppMeta}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[cs.input, { flex: 1, backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder="Min Att %"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                value={oppMinAtt}
                onChangeText={setOppMinAtt}
              />
              <TextInput
                style={[cs.input, { flex: 1, backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder="Min CGPA"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                value={oppMinCgpa}
                onChangeText={setOppMinCgpa}
              />
            </View>
            <TouchableOpacity
              onPress={handlePublishOpportunity}
              disabled={busy || !oppOrg.trim() || !oppRole.trim()}
              style={[cs.primaryBtn, { backgroundColor: oppOrg.trim() && oppRole.trim() ? colors.accentBlue : colors.textMuted }]}
            >
              {busy ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={cs.primaryBtnText}>Publish Opportunity</Text>}
            </TouchableOpacity>
          </View>

          {opportunities.map((o) => {
            const count = applications.filter((a) => a.opportunityId === o.id).length;
            return (
              <View key={o.id} style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[cs.rowTitle, { color: colors.textPrimary }]}>{o.role} • {o.org}</Text>
                    <Text style={[cs.rowSub, { color: colors.textMuted }]}>
                      {o.type === 'job' ? 'Placement' : 'Internship'} • {count} applicant{count === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => deleteCampusDoc('campus_opportunities', o.id)}>
                    <Ionicons name="trash-outline" size={16} color={colors.absent} />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {subTab === 'aiEvents' && (
        <View style={cs.stack}>
          <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
            <Text style={[cs.subHeading, { color: colors.textPrimary }]}>Schedule AI Workshop</Text>
            <View style={cs.chipRow}>
              {['Workshop', 'Seminar', 'Bootcamp'].map((t) => (
                <TouchableOpacity
                  key={t}
                  onPress={() => setAiTag(t)}
                  style={[
                    cs.choiceChip,
                    {
                      backgroundColor: aiTag === t ? colors.accentPurple : colors.bgGlass,
                      borderColor: aiTag === t ? colors.accentPurple : colors.borderSubtle,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: aiTag === t ? '#FFF' : colors.textSecondary }}>
                    {t}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={[cs.input, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
              placeholder="Session Title"
              placeholderTextColor={colors.textMuted}
              value={aiTitle}
              onChangeText={setAiTitle}
            />
            <TextInput
              style={[cs.input, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
              placeholder="Topic summary"
              placeholderTextColor={colors.textMuted}
              value={aiSub}
              onChangeText={setAiSub}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[cs.input, { flex: 1, backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder="Date & Time"
                placeholderTextColor={colors.textMuted}
                value={aiDate}
                onChangeText={setAiDate}
              />
              <TextInput
                style={[cs.input, { flex: 1, backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder="Auditorium / Lab"
                placeholderTextColor={colors.textMuted}
                value={aiVenue}
                onChangeText={setAiVenue}
              />
            </View>
            <TouchableOpacity
              onPress={handleCreateAiEvent}
              disabled={busy || !aiTitle.trim()}
              style={[cs.primaryBtn, { backgroundColor: aiTitle.trim() ? colors.accentPurple : colors.textMuted }]}
            >
              {busy ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={cs.primaryBtnText}>Publish AI Session</Text>}
            </TouchableOpacity>
          </View>

          {aiEvents.map((ev) => {
            const count = aiRegistrations.filter((r) => r.eventId === ev.id).length;
            return (
              <View key={ev.id} style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[cs.rowTitle, { color: colors.textPrimary }]}>{ev.title}</Text>
                    <Text style={[cs.rowSub, { color: colors.textMuted }]}>
                      {ev.tag} • {count} RSVP{count === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => deleteCampusDoc('campus_ai_events', ev.id)}>
                    <Ionicons name="trash-outline" size={16} color={colors.absent} />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {subTab === 'feedback' && (
        <View style={cs.stack}>
          <View style={[cs.summaryBanner, { backgroundColor: colors.warningBg, borderColor: colors.warningBorder }]}>
            <View>
              <Text style={[cs.sectionMeta, { color: colors.warning }]}>Student Ratings</Text>
              <Text style={{ fontSize: 20, fontWeight: '800', color: colors.textPrimary }}>{avgFeedback}</Text>
            </View>
            <Text style={{ fontSize: 12, fontWeight: '700', color: colors.warning }}>
              {feedbacks.length} review{feedbacks.length === 1 ? '' : 's'}
            </Text>
          </View>

          {feedbacks.length === 0 ? (
            <Text style={[cs.emptySub, { color: colors.textMuted, paddingVertical: 18 }]}>
              No student feedback submitted yet.
            </Text>
          ) : (
            feedbacks.map((f) => (
              <View key={f.id} style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[cs.rowTitle, { color: colors.textPrimary }]}>
                    {f.category}{f.subject ? ` • ${f.subject}` : ''}
                  </Text>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: colors.warning }}>
                    {f.rating}/5 ★
                  </Text>
                </View>
                {f.comment ? <Text style={[cs.rowSub, { color: colors.textSecondary }]}>{f.comment}</Text> : null}
                <Text style={{ fontSize: 11, color: colors.textMuted }}>
                  {f.studentName} • {formatShortDate(f.createdAtMs)}
                </Text>
              </View>
            ))
          )}
        </View>
      )}
    </View>
  );
}
