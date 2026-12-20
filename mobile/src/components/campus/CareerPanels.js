import React, { useState, useMemo } from 'react';
import { View, Text, TouchableOpacity, TextInput, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { campusStyles as cs } from './campusStyles';

export function CareerOpportunitiesPanel({
  mode = 'internship',
  opportunities = [],
  applications = [],
  overallPct = 0,
  cgpa = 0,
  onApply,
  colors,
}) {
  const [applyingId, setApplyingId] = useState(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const list = useMemo(
    () => (opportunities || []).filter((o) => (o.type || 'internship') === mode),
    [opportunities, mode]
  );

  const appByOppId = useMemo(() => {
    const map = {};
    (applications || []).forEach((a) => {
      if (a?.opportunityId) map[a.opportunityId] = a;
    });
    return map;
  }, [applications]);

  const handleApply = async (opp) => {
    if (!onApply) return;
    setSubmitting(true);
    try {
      await onApply(opp, note.trim());
      setApplyingId(null);
      setNote('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={cs.stack}>
      {list.length === 0 ? (
        <View style={[cs.emptyBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Ionicons
            name={mode === 'internship' ? 'briefcase-outline' : 'ribbon-outline'}
            size={28}
            color={colors.textMuted}
          />
          <Text style={[cs.emptyTitle, { color: colors.textPrimary }]}>
            No Active {mode === 'internship' ? 'Internships' : 'Job Drives'}
          </Text>
          <Text style={[cs.emptySub, { color: colors.textMuted }]}>
            {mode === 'internship'
              ? 'Internships posted by your college Placement Cell will appear here with 1-tap apply.'
              : 'Campus placement drives posted by your college will check your attendance & CGPA eligibility automatically.'}
          </Text>
        </View>
      ) : (
        list.map((opp) => {
          const applied = appByOppId[opp.id];
          const minAtt = Number(opp.minAttendance) || 0;
          const minCgpa = Number(opp.minCgpa) || 0;
          const attOk = minAtt === 0 || overallPct >= minAtt;
          const cgpaOk = minCgpa === 0 || Number(cgpa) >= minCgpa;
          const eligible = attOk && cgpaOk;
          const isComposing = applyingId === opp.id;

          return (
            <View
              key={opp.id}
              style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[cs.sectionMeta, { color: colors.accentBlue }]}>{opp.org}</Text>
                  <Text style={[cs.rowTitle, { color: colors.textPrimary, fontSize: 15, marginTop: 2 }]}>
                    {opp.role}
                  </Text>
                  {opp.meta ? (
                    <Text style={[cs.rowSub, { color: colors.textSecondary }]}>{opp.meta}</Text>
                  ) : null}
                  {opp.description ? (
                    <Text style={[cs.rowSub, { color: colors.textMuted }]}>{opp.description}</Text>
                  ) : null}
                </View>

                <View
                  style={[
                    cs.statusPill,
                    { backgroundColor: eligible ? colors.presentBg : colors.absentBg },
                  ]}
                >
                  <Text style={[cs.statusText, { color: eligible ? colors.present : colors.absent }]}>
                    {eligible
                      ? 'Eligible'
                      : !attOk
                      ? `Need ${minAtt}% Att`
                      : `Need ${minCgpa} CGPA`}
                  </Text>
                </View>
              </View>

              {opp.deadline ? (
                <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.textMuted }}>
                  Apply before: {opp.deadline}
                </Text>
              ) : null}

              {applied ? (
                <View style={[cs.summaryBanner, { backgroundColor: colors.presentBg, borderColor: colors.presentBorder, paddingVertical: 8 }]}>
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.present }}>
                    Application Submitted ({applied.status})
                  </Text>
                  <Ionicons name="checkmark-circle" size={16} color={colors.present} />
                </View>
              ) : isComposing ? (
                <View style={{ gap: 8 }}>
                  <TextInput
                    style={[cs.input, { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                    placeholder="Resume / GitHub link or short pitch (optional)"
                    placeholderTextColor={colors.textMuted}
                    value={note}
                    onChangeText={setNote}
                    autoCapitalize="none"
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      onPress={() => setApplyingId(null)}
                      style={[cs.actionChip, { backgroundColor: colors.bgGlass, flex: 1 }]}
                    >
                      <Text style={[cs.actionChipText, { color: colors.textSecondary }]}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleApply(opp)}
                      disabled={submitting}
                      style={[cs.primaryBtn, { backgroundColor: colors.accentBlue, flex: 2 }]}
                    >
                      {submitting ? (
                        <ActivityIndicator size="small" color="#FFF" />
                      ) : (
                        <Text style={cs.primaryBtnText}>Submit Application</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={() => {
                    if (!eligible) return;
                    setApplyingId(opp.id);
                    setNote('');
                  }}
                  disabled={!eligible}
                  style={[
                    cs.primaryBtn,
                    { backgroundColor: eligible ? colors.accentBlue : colors.bgGlass },
                  ]}
                >
                  <Text style={[cs.primaryBtnText, !eligible && { color: colors.textMuted }]}>
                    {eligible ? 'Apply Now' : 'Criteria Not Met'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })
      )}
    </View>
  );
}
