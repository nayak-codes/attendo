import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { MidMarksPanel, ResultsPanel, AdmissionsPanel } from './campus/AcademicsPanels';
import { AssignmentPanel, CircularsPanel, AiAwarenessPanel } from './campus/CourseworkPanels';
import { PaymentsPanel, OutingsPanel, FeedbackPanel } from './campus/OperationsPanels';
import { CareerOpportunitiesPanel } from './campus/CareerPanels';

const SERVICE_DEFS = [
  { id: 'attendance', title: 'Attendance', icon: 'checkmark-circle', tint: 'present', tab: 'analysis' },
  { id: 'timetable', title: 'Timetable', icon: 'calendar', tint: 'purple', tab: 'timetable' },
  { id: 'midMarks', title: 'Mid Marks', icon: 'bar-chart', tint: 'warning' },
  { id: 'results', title: 'Results', icon: 'trophy', tint: 'purple' },
  { id: 'assignment', title: 'Assignment', icon: 'document-text', tint: 'absent' },
  { id: 'payments', title: 'Payments', icon: 'card', tint: 'present' },
  { id: 'outings', title: 'Outings', icon: 'walk', tint: 'cyan' },
  { id: 'circulars', title: 'Circulars', icon: 'megaphone', tint: 'blue' },
  { id: 'internships', title: 'Internships', icon: 'briefcase', tint: 'blue' },
  { id: 'jobs', title: 'Jobs', icon: 'ribbon', tint: 'purple' },
  { id: 'aiAwareness', title: 'AI Awareness', icon: 'sparkles', tint: 'purple' },
  { id: 'admissions', title: 'Admissions', icon: 'school', tint: 'present' },
  { id: 'feedback', title: 'Feedback', icon: 'star', tint: 'warning' },
  { id: 'profile', title: 'Profile', icon: 'person', tint: 'blue', tab: 'profile' },
];

function resolveTint(tint, colors) {
  switch (tint) {
    case 'present':
      return { color: colors.present, bg: colors.presentBg };
    case 'absent':
      return { color: colors.absent, bg: colors.absentBg };
    case 'warning':
      return { color: colors.warning, bg: colors.warningBg };
    case 'purple':
      return { color: colors.accentPurple, bg: colors.accentPurpleBg };
    case 'cyan':
      return {
        color: colors.accentCyan,
        bg: colors.isDark ? 'rgba(14, 165, 233, 0.16)' : '#E0F2FE',
      };
    case 'blue':
    default:
      return { color: colors.accentBlue, bg: colors.accentBlueGlow };
  }
}

function computeResultCgpa(resultDoc) {
  const sems = Array.isArray(resultDoc?.semesters) ? resultDoc.semesters : [];
  const totalCredits = sems.reduce((s, r) => s + (Number(r.credits) || 0), 0);
  const weighted = sems.reduce((s, r) => s + (Number(r.sgpa) || 0) * (Number(r.credits) || 0), 0);
  if (totalCredits > 0) return weighted / totalCredits;
  return Number(resultDoc?.cgpa) || 0;
}

export default function CampusServicesCard({
  subjects = [],
  overallPct = 0,
  totalClasses = 0,
  userProfile = {},
  collegeRecord = null,
  campusData = {},
  onOpenTab,
  onSubmitAssignment,
  onPayFee,
  onRequestOuting,
  onSubmitFeedback,
  onApplyOpportunity,
  onToggleAiRsvp,
  onRequestProfileCorrection,
  externalServiceId = null,
  onExternalServiceHandled,
}) {
  const { colors } = useTheme();
  const [internalModalId, setInternalModalId] = useState(null);
  const activeModalId = externalServiceId || internalModalId;

  const closeModal = () => {
    setInternalModalId(null);
    onExternalServiceHandled?.();
  };

  const {
    midMarks = [],
    resultDoc = null,
    assignments = [],
    submissions = [],
    fees = [],
    outings = [],
    circulars = [],
    opportunities = [],
    applications = [],
    aiEvents = [],
    aiRegistrations = [],
    feedbacks = [],
  } = campusData || {};

  const cgpaValue = useMemo(() => computeResultCgpa(resultDoc), [resultDoc]);

  const cardMeta = useMemo(() => {
    const submittedIds = new Set((submissions || []).map((s) => s.assignmentId).filter(Boolean));
    const pendingAssigns = (assignments || []).filter((a) => !submittedIds.has(a.id)).length;
    const dueFees = (fees || []).filter((f) => f.status !== 'Paid').length;
    const approvedOutings = (outings || []).filter((o) => o.status === 'Approved').length;
    const pendingOutings = (outings || []).filter((o) => o.status === 'Pending').length;
    const internshipsCount = (opportunities || []).filter((o) => (o.type || 'internship') === 'internship').length;
    const jobsCount = (opportunities || []).filter((o) => o.type === 'job').length;
    const midPublished = (midMarks || []).filter((m) => m.mid1 !== null || m.mid2 !== null).length;

    const sectionDisplay = String(userProfile?.section || 'A').toUpperCase().startsWith('SEC')
      ? userProfile.section
      : `Sec ${userProfile?.department || 'CSE'}-${userProfile?.section || 'A'}`;

    return {
      attendance: {
        sub: totalClasses === 0
          ? 'No sessions yet'
          : `${overallPct}% • ${overallPct >= 75 ? 'Eligible' : 'Low'}`,
        dot: totalClasses === 0 ? null : overallPct >= 75 ? colors.present : colors.absent,
        textColor: totalClasses === 0 ? colors.textMuted : overallPct >= 75 ? colors.present : colors.absent,
      },
      timetable: {
        sub: 'View timetable',
        textColor: colors.textMuted,
      },
      midMarks: {
        sub: midPublished > 0
          ? `${midPublished} ${midPublished === 1 ? 'subject' : 'subjects'}`
          : 'Mid 1 & 2',
        textColor: colors.textMuted,
      },
      results: {
        sub: cgpaValue > 0 ? `${cgpaValue.toFixed(2)} CGPA` : 'CGPA Planner',
        textColor: cgpaValue > 0 ? colors.present : colors.textMuted,
      },
      assignment: {
        sub: pendingAssigns > 0
          ? `${pendingAssigns} pending`
          : assignments.length > 0
          ? 'All submitted'
          : 'No tasks',
        dot: pendingAssigns > 0 ? colors.warning : assignments.length > 0 ? colors.present : null,
        textColor: pendingAssigns > 0 ? colors.warning : colors.textMuted,
      },
      payments: {
        sub: dueFees > 0
          ? `${dueFees} due`
          : fees.length > 0
          ? 'All cleared'
          : 'No dues',
        dot: dueFees > 0 ? colors.absent : fees.length > 0 ? colors.present : null,
        textColor: dueFees > 0 ? colors.absent : colors.textMuted,
      },
      outings: {
        sub: approvedOutings > 0
          ? `${approvedOutings} approved`
          : pendingOutings > 0
          ? `${pendingOutings} pending`
          : 'Gate passes',
        dot: approvedOutings > 0 ? colors.present : pendingOutings > 0 ? colors.warning : null,
        textColor: colors.textMuted,
      },
      circulars: {
        sub: circulars.length > 0
          ? `${circulars.length} ${circulars.length === 1 ? 'update' : 'updates'}`
          : 'No notices',
        dot: circulars.length > 0 ? colors.accentBlue : null,
        textColor: circulars.length > 0 ? colors.accentBlue : colors.textMuted,
      },
      internships: {
        sub: internshipsCount > 0 ? `${internshipsCount} open` : 'View drives',
        textColor: colors.textMuted,
      },
      jobs: {
        sub: jobsCount > 0 ? `${jobsCount} ${jobsCount === 1 ? 'drive' : 'drives'}` : 'Placements',
        textColor: colors.textMuted,
      },
      aiAwareness: {
        sub: aiEvents.length > 0
          ? `${aiEvents.length} ${aiEvents.length === 1 ? 'session' : 'sessions'}`
          : 'AI Guides',
        textColor: colors.textMuted,
      },
      admissions: {
        sub: 'Verified',
        textColor: colors.present,
      },
      feedback: {
        sub: feedbacks.length > 0 ? `${feedbacks.length} submitted` : 'Rate & review',
        textColor: colors.textMuted,
      },
      profile: {
        sub: `${userProfile?.department || 'CSE'} • ${sectionDisplay}`,
        textColor: colors.textMuted,
      },
    };
  }, [
    submissions,
    assignments,
    fees,
    outings,
    opportunities,
    midMarks,
    userProfile,
    totalClasses,
    overallPct,
    cgpaValue,
    circulars.length,
    aiEvents.length,
    feedbacks.length,
    colors,
  ]);

  const activeDef = SERVICE_DEFS.find((d) => d.id === activeModalId) || null;
  const activeTone = activeDef ? resolveTint(activeDef.tint, colors) : null;

  const handleTilePress = (item) => {
    if (item.tab) {
      onOpenTab?.(item.tab);
      return;
    }
    onExternalServiceHandled?.();
    setInternalModalId(item.id);
  };

  const renderModalBody = () => {
    switch (activeModalId) {
      case 'midMarks':
        return (
          <MidMarksPanel
            midMarks={midMarks}
            subjects={subjects}
            userProfile={userProfile}
            colors={colors}
          />
        );
      case 'results':
        return <ResultsPanel resultDoc={resultDoc} colors={colors} />;
      case 'assignment':
        return (
          <AssignmentPanel
            assignments={assignments}
            submissions={submissions}
            onSubmitAssignment={onSubmitAssignment}
            colors={colors}
          />
        );
      case 'payments':
        return (
          <PaymentsPanel
            fees={fees}
            studentName={userProfile?.name}
            rollNo={userProfile?.rollNo}
            onPayFee={onPayFee}
            colors={colors}
          />
        );
      case 'outings':
        return (
          <OutingsPanel
            outings={outings}
            onRequestOuting={onRequestOuting}
            colors={colors}
          />
        );
      case 'circulars':
        return <CircularsPanel circulars={circulars} colors={colors} />;
      case 'internships':
        return (
          <CareerOpportunitiesPanel
            mode="internship"
            opportunities={opportunities}
            applications={applications}
            overallPct={overallPct}
            cgpa={cgpaValue}
            onApply={onApplyOpportunity}
            colors={colors}
          />
        );
      case 'jobs':
        return (
          <CareerOpportunitiesPanel
            mode="job"
            opportunities={opportunities}
            applications={applications}
            overallPct={overallPct}
            cgpa={cgpaValue}
            onApply={onApplyOpportunity}
            colors={colors}
          />
        );
      case 'aiAwareness':
        return (
          <AiAwarenessPanel
            events={aiEvents}
            registrations={aiRegistrations}
            onToggleRsvp={onToggleAiRsvp}
            colors={colors}
          />
        );
      case 'admissions':
        return (
          <AdmissionsPanel
            userProfile={userProfile}
            collegeRecord={collegeRecord}
            onRequestCorrection={onRequestProfileCorrection}
            colors={colors}
          />
        );
      case 'feedback':
        return (
          <FeedbackPanel
            feedbacks={feedbacks}
            subjects={subjects}
            onSubmitFeedback={onSubmitFeedback}
            colors={colors}
          />
        );
      default:
        return null;
    }
  };

  return (
    <View style={styles.sectionWrap}>
      <Text style={[styles.sectionHeading, { color: colors.textPrimary }]}>Campus Services</Text>
      <View style={styles.grid}>
        {SERVICE_DEFS.map((item) => {
          const tone = resolveTint(item.tint, colors);
          const meta = cardMeta[item.id] || { sub: '', textColor: colors.textMuted };
          return (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.82}
              onPress={() => handleTilePress(item)}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: colors.bgCard,
                  borderColor: colors.borderSubtle,
                },
              ]}
            >
              <View style={[styles.iconBadge, { backgroundColor: tone.bg }]}>
                <Ionicons name={item.icon} size={17} color={tone.color} />
              </View>
              <View style={styles.textCol}>
                <Text style={[styles.tileTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                  {item.title}
                </Text>
                <View style={styles.subRow}>
                  {meta.dot ? (
                    <View style={[styles.dot, { backgroundColor: meta.dot }]} />
                  ) : null}
                  <Text
                    style={[styles.tileSub, { color: meta.textColor || colors.textMuted }]}
                    numberOfLines={1}
                  >
                    {meta.sub}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      <Modal
        visible={Boolean(activeDef)}
        transparent
        animationType="slide"
        onRequestClose={closeModal}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.modalOverlay, { backgroundColor: colors.overlayBackdrop }]}
        >
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.bgPrimary,
                borderColor: colors.borderSubtle,
              },
            ]}
          >
            {activeDef && activeTone && (
              <View style={[styles.modalHeader, { borderBottomColor: colors.borderSubtle }]}>
                <View style={styles.modalTitleWrap}>
                  <View style={[styles.modalIconBox, { backgroundColor: activeTone.bg }]}>
                    <Ionicons name={activeDef.icon} size={20} color={activeTone.color} />
                  </View>
                  <View>
                    <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                      {activeDef.title}
                    </Text>
                    <Text style={[styles.modalSub, { color: colors.textMuted }]}>
                      {cardMeta[activeDef.id]?.sub || 'Live Campus Service'}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={closeModal}
                  style={[styles.closeBtn, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}
                >
                  <Ionicons name="close" size={18} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>
            )}

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.modalBody}
            >
              {renderModalBody()}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionWrap: {
    marginBottom: 18,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
    marginBottom: 10,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  actionBtn: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
  tileTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  tileSub: {
    fontSize: 11.5,
    fontWeight: '500',
    flexShrink: 1,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalCard: {
    maxHeight: '88%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modalIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  modalSub: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    padding: 16,
    paddingBottom: 32,
  },
});
