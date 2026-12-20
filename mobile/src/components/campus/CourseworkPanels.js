import React, { useState, useMemo } from 'react';
import { View, Text, TouchableOpacity, TextInput, ActivityIndicator, Image, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { campusStyles as cs, formatShortDate } from './campusStyles';

const AI_PRACTICE_GUIDES = [
  {
    id: 'guide-prompt',
    title: 'Structured Prompting Framework',
    tag: 'Study Tip',
    detail: 'Use Role + Context + Task + Constraints when asking AI to debug code or explain syllabus concepts.',
  },
  {
    id: 'guide-ethics',
    title: 'Academic Integrity & Citations',
    tag: 'Policy',
    detail: 'Always verify AI-generated answers against textbook definitions and cite external references in lab records.',
  },
];

export function AssignmentPanel({
  assignments = [],
  submissions = [],
  onSubmitAssignment,
  colors,
}) {
  const [filter, setFilter] = useState('all');
  const [activeId, setActiveId] = useState(null);
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const subByAssignId = useMemo(() => {
    const map = {};
    (submissions || []).forEach((s) => {
      if (s?.assignmentId) map[s.assignmentId] = s;
    });
    return map;
  }, [submissions]);

  const enriched = useMemo(
    () =>
      (assignments || []).map((a) => ({
        ...a,
        submission: subByAssignId[a.id] || null,
      })),
    [assignments, subByAssignId]
  );

  const pendingCount = enriched.filter((a) => !a.submission).length;
  const submittedCount = enriched.filter((a) => Boolean(a.submission)).length;

  const visible =
    filter === 'pending'
      ? enriched.filter((a) => !a.submission)
      : filter === 'submitted'
      ? enriched.filter((a) => Boolean(a.submission))
      : enriched;

  const handleSaveSubmission = async (item) => {
    if (!onSubmitAssignment) return;
    setSubmitting(true);
    try {
      await onSubmitAssignment({
        assignmentId: item.id,
        note: note.trim() || 'Completed & submitted',
        link: link.trim(),
      });
      setActiveId(null);
      setNote('');
      setLink('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={cs.stack}>
      <View style={[cs.filterBar, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
        {[
          { id: 'all', label: `All (${enriched.length})` },
          { id: 'pending', label: `Pending (${pendingCount})` },
          { id: 'submitted', label: `Submitted (${submittedCount})` },
        ].map((t) => {
          const active = filter === t.id;
          return (
            <TouchableOpacity
              key={t.id}
              onPress={() => setFilter(t.id)}
              style={[cs.filterItem, active && { backgroundColor: colors.accentBlue }]}
            >
              <Text style={{ fontSize: 12, fontWeight: active ? '700' : '600', color: active ? '#FFF' : colors.textSecondary }}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {visible.length === 0 ? (
        <View style={[cs.emptyBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Ionicons name="document-text-outline" size={28} color={colors.textMuted} />
          <Text style={[cs.emptyTitle, { color: colors.textPrimary }]}>
            {enriched.length === 0 ? 'No Assignments Posted Yet' : 'Nothing in this filter'}
          </Text>
          <Text style={[cs.emptySub, { color: colors.textMuted }]}>
            {enriched.length === 0
              ? 'Assignments posted by your subject faculty will appear here.'
              : 'Switch tabs to view your other assignments.'}
          </Text>
        </View>
      ) : (
        visible.map((item) => {
          const sub = item.submission;
          const isEditing = activeId === item.id;
          return (
            <View
              key={item.id}
              style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[cs.sectionMeta, { color: colors.accentBlue }]}>
                    {item.subject} {item.teacherName ? `• ${item.teacherName}` : ''}
                  </Text>
                  <Text style={[cs.rowTitle, { color: colors.textPrimary, fontSize: 14.5, marginTop: 2 }]}>
                    {item.title}
                  </Text>
                  {item.description ? (
                    <Text style={[cs.rowSub, { color: colors.textSecondary }]}>{item.description}</Text>
                  ) : null}
                  {item.dueDate ? (
                    <Text style={[cs.rowSub, { color: colors.textMuted }]}>Due: {item.dueDate}</Text>
                  ) : null}
                </View>

                <View
                  style={[
                    cs.statusPill,
                    { backgroundColor: sub ? colors.presentBg : colors.warningBg },
                  ]}
                >
                  <Text style={[cs.statusText, { color: sub ? colors.present : colors.warning }]}>
                    {sub ? (sub.score ? `${sub.status} (${sub.score})` : sub.status) : 'Pending'}
                  </Text>
                </View>
              </View>

              {sub && !isEditing ? (
                <View style={{ backgroundColor: colors.bgGlass, padding: 10, borderRadius: 10 }}>
                  <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                    Note: {sub.note || 'Submitted'}
                    {sub.link ? `\nLink: ${sub.link}` : ''}
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 4 }}>
                    Submitted {formatShortDate(sub.submittedAtMs)}
                  </Text>
                </View>
              ) : null}

              {isEditing ? (
                <View style={{ gap: 8 }}>
                  <TextInput
                    style={[cs.input, { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                    placeholder="Submission summary / notes..."
                    placeholderTextColor={colors.textMuted}
                    value={note}
                    onChangeText={setNote}
                  />
                  <TextInput
                    style={[cs.input, { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                    placeholder="Drive / GitHub link (optional)"
                    placeholderTextColor={colors.textMuted}
                    value={link}
                    onChangeText={setLink}
                    autoCapitalize="none"
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      onPress={() => setActiveId(null)}
                      style={[cs.actionChip, { backgroundColor: colors.bgGlass, flex: 1 }]}
                    >
                      <Text style={[cs.actionChipText, { color: colors.textSecondary }]}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleSaveSubmission(item)}
                      disabled={submitting}
                      style={[cs.primaryBtn, { backgroundColor: colors.accentBlue, flex: 2 }]}
                    >
                      {submitting ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <Text style={cs.primaryBtnText}>Confirm Submit</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={() => {
                    setActiveId(item.id);
                    setNote(sub?.note || '');
                    setLink(sub?.link || '');
                  }}
                  style={[
                    cs.actionChip,
                    { backgroundColor: sub ? colors.bgGlass : colors.accentBlue },
                  ]}
                >
                  <Text style={[cs.actionChipText, { color: sub ? colors.textPrimary : '#FFFFFF' }]}>
                    {sub ? 'Update Submission' : 'Submit Assignment'}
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

export function CircularsPanel({ circulars = [], colors }) {
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [expandedId, setExpandedId] = useState(null);
  const [previewCircular, setPreviewCircular] = useState(null);

  const categories = ['All', 'Exam', 'Urgent', 'Academic', 'Event'];
  const visible =
    categoryFilter === 'All'
      ? circulars
      : circulars.filter((c) => (c.category || 'Academic') === categoryFilter);

  const getTone = (cat) => {
    if (cat === 'Urgent' || cat === 'Exam') return { color: colors.absent, bg: colors.absentBg };
    if (cat === 'Event') return { color: colors.accentPurple, bg: colors.accentPurpleBg };
    return { color: colors.accentBlue, bg: colors.accentBlueGlow };
  };

  return (
    <View style={cs.stack}>
      <View style={cs.chipRow}>
        {categories.map((cat) => {
          const active = categoryFilter === cat;
          return (
            <TouchableOpacity
              key={cat}
              onPress={() => setCategoryFilter(cat)}
              style={[
                cs.choiceChip,
                {
                  backgroundColor: active ? colors.accentBlue : colors.bgCard,
                  borderColor: active ? colors.accentBlue : colors.borderSubtle,
                },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#FFF' : colors.textSecondary }}>
                {cat}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {visible.length === 0 ? (
        <View style={[cs.emptyBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Ionicons name="megaphone-outline" size={28} color={colors.textMuted} />
          <Text style={[cs.emptyTitle, { color: colors.textPrimary }]}>No Circulars Posted</Text>
          <Text style={[cs.emptySub, { color: colors.textMuted }]}>
            Official college notices and circular images will appear here in real time.
          </Text>
        </View>
      ) : (
        visible.map((c) => {
          const tone = getTone(c.category);
          const open = expandedId === c.id;
          return (
            <TouchableOpacity
              key={c.id}
              onPress={() => {
                if (c.imageUrl) {
                  setPreviewCircular(c);
                } else {
                  setExpandedId(open ? null : c.id);
                }
              }}
              style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}
              activeOpacity={0.85}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <View style={[cs.statusPill, { backgroundColor: tone.bg }]}>
                  <Text style={[cs.statusText, { color: tone.color }]}>{c.category || 'Academic'}</Text>
                </View>
                <Text style={{ fontSize: 11, fontWeight: '600', color: colors.textMuted }}>
                  {formatShortDate(c.createdAtMs || c.date)}
                </Text>
              </View>
              <Text style={[cs.rowTitle, { color: colors.textPrimary, fontSize: 14 }]}>{c.title}</Text>
              {c.imageUrl ? (
                <View style={{ borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.bgPrimary }}>
                  <Image
                    source={{ uri: c.imageUrl }}
                    style={{ width: '100%', height: 180 }}
                    resizeMode="cover"
                  />
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6, backgroundColor: colors.bgGlass }}>
                    <Ionicons name="expand-outline" size={13} color={colors.accentBlue} />
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.accentBlue }}>
                      Tap to View Circular Image
                    </Text>
                  </View>
                </View>
              ) : null}
              {c.body ? (
                <Text
                  style={[cs.rowSub, { color: colors.textSecondary }]}
                  numberOfLines={open ? undefined : 2}
                >
                  {c.body}
                </Text>
              ) : null}
              <Text style={{ fontSize: 11, fontWeight: '600', color: colors.textMuted }}>
                Posted by {c.postedBy || 'College Admin'}
              </Text>
            </TouchableOpacity>
          );
        })
      )}

      <Modal
        visible={Boolean(previewCircular)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewCircular(null)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.92)', padding: 16, justifyContent: 'center' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ flex: 1, color: '#FFFFFF', fontSize: 15, fontWeight: '700', paddingRight: 10 }} numberOfLines={2}>
              {previewCircular?.title || 'Circular'}
            </Text>
            <TouchableOpacity
              onPress={() => setPreviewCircular(null)}
              style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          {previewCircular?.imageUrl ? (
            <Image
              source={{ uri: previewCircular.imageUrl }}
              style={{ width: '100%', height: '75%', borderRadius: 10 }}
              resizeMode="contain"
            />
          ) : null}
          {previewCircular?.body ? (
            <Text style={{ color: '#CBD5E1', fontSize: 13, marginTop: 12, textAlign: 'center' }}>
              {previewCircular.body}
            </Text>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

export function AiAwarenessPanel({ events = [], registrations = [], onToggleRsvp, colors }) {
  const [busyId, setBusyId] = useState(null);
  const [openGuideId, setOpenGuideId] = useState(AI_PRACTICE_GUIDES[0].id);

  const regIds = useMemo(
    () => new Set((registrations || []).map((r) => r.eventId).filter(Boolean)),
    [registrations]
  );

  const handleRsvp = async (ev, isReg) => {
    if (!onToggleRsvp) return;
    setBusyId(ev.id);
    try {
      await onToggleRsvp(ev, isReg);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={cs.stack}>
      <Text style={[cs.subHeading, { color: colors.textPrimary }]}>Upcoming Campus AI Sessions</Text>
      {events.length === 0 ? (
        <View style={[cs.emptyBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Ionicons name="sparkles-outline" size={28} color={colors.accentPurple} />
          <Text style={[cs.emptyTitle, { color: colors.textPrimary }]}>No Live Workshops Scheduled</Text>
          <Text style={[cs.emptySub, { color: colors.textMuted }]}>
            Upcoming AI workshops and seminars posted by your college will allow 1-tap RSVP here.
          </Text>
        </View>
      ) : (
        events.map((ev) => {
          const registered = regIds.has(ev.id);
          const isBusy = busyId === ev.id;
          return (
            <View
              key={ev.id}
              style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <View style={[cs.statusPill, { backgroundColor: colors.accentPurpleBg }]}>
                  <Text style={[cs.statusText, { color: colors.accentPurple }]}>{ev.tag || 'Workshop'}</Text>
                </View>
                {ev.date ? (
                  <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.textMuted }}>
                    {ev.date}
                  </Text>
                ) : null}
              </View>
              <Text style={[cs.rowTitle, { color: colors.textPrimary, fontSize: 14.5 }]}>{ev.title}</Text>
              {ev.sub ? <Text style={[cs.rowSub, { color: colors.textSecondary }]}>{ev.sub}</Text> : null}
              {(ev.speaker || ev.venue) ? (
                <Text style={{ fontSize: 11.5, color: colors.textMuted, fontWeight: '600' }}>
                  {[ev.speaker, ev.venue].filter(Boolean).join(' • ')}
                </Text>
              ) : null}
              <TouchableOpacity
                onPress={() => handleRsvp(ev, registered)}
                disabled={isBusy}
                style={[
                  cs.primaryBtn,
                  { backgroundColor: registered ? colors.presentBg : colors.accentPurple },
                ]}
              >
                {isBusy ? (
                  <ActivityIndicator size="small" color={registered ? colors.present : '#FFF'} />
                ) : (
                  <>
                    <Ionicons
                      name={registered ? 'checkmark-circle' : 'ticket-outline'}
                      size={15}
                      color={registered ? colors.present : '#FFFFFF'}
                    />
                    <Text style={[cs.primaryBtnText, registered && { color: colors.present }]}>
                      {registered ? 'Seat Reserved' : 'Reserve Seat'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          );
        })
      )}

      <Text style={[cs.subHeading, { color: colors.textPrimary, marginTop: 4 }]}>AI Learning Essentials</Text>
      {AI_PRACTICE_GUIDES.map((g) => {
        const isOpen = openGuideId === g.id;
        return (
          <TouchableOpacity
            key={g.id}
            onPress={() => setOpenGuideId(isOpen ? null : g.id)}
            style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}
            activeOpacity={0.8}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[cs.rowTitle, { color: colors.textPrimary, flex: 1 }]}>{g.title}</Text>
              <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
            </View>
            {isOpen && <Text style={[cs.rowSub, { color: colors.textSecondary }]}>{g.detail}</Text>}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
