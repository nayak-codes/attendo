import React, { useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, ActivityIndicator, Switch } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { campusStyles as cs, formatShortDate } from './campusStyles';

export function PaymentsPanel({ fees = [], studentName = '', rollNo = '', onPayFee, colors }) {
  const [payingFee, setPayingFee] = useState(null);
  const [payMethod, setPayMethod] = useState('UPI');
  const [processing, setProcessing] = useState(false);
  const [receiptFee, setReceiptFee] = useState(null);

  const dueFees = fees.filter((f) => f.status !== 'Paid');
  const totalDue = dueFees.reduce((sum, f) => sum + (Number(f.amount) || 0), 0);

  const confirmPay = async () => {
    if (!payingFee || !onPayFee) return;
    setProcessing(true);
    try {
      const receiptId = await onPayFee(payingFee, payMethod);
      setReceiptFee({ ...payingFee, status: 'Paid', receiptId, paymentMethod: payMethod, paidAtMs: Date.now() });
      setPayingFee(null);
    } finally {
      setProcessing(false);
    }
  };

  if (receiptFee) {
    return (
      <View style={cs.stack}>
        <View style={[cs.card, { backgroundColor: colors.presentBg, borderColor: colors.presentBorder, alignItems: 'center', paddingVertical: 20 }]}>
          <Ionicons name="checkmark-circle" size={40} color={colors.present} />
          <Text style={{ fontSize: 17, fontWeight: '800', color: colors.textPrimary, marginTop: 6 }}>
            Payment Receipt
          </Text>
          <Text style={{ fontSize: 22, fontWeight: '800', color: colors.present, marginTop: 4 }}>
            ₹{Number(receiptFee.amount || 0).toLocaleString('en-IN')}
          </Text>
        </View>
        <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          {[
            { label: 'Receipt ID', value: receiptFee.receiptId || 'KNP-PAID' },
            { label: 'Student', value: `${studentName} (${rollNo})` },
            { label: 'Fee Item', value: receiptFee.title },
            { label: 'Method', value: receiptFee.paymentMethod || 'UPI' },
            { label: 'Paid Date', value: receiptFee.paidAtMs ? formatShortDate(receiptFee.paidAtMs) : 'Just now' },
          ].map((row, idx, arr) => (
            <View
              key={row.label}
              style={[
                cs.row,
                idx < arr.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
              ]}
            >
              <Text style={[cs.rowSub, { color: colors.textMuted }]}>{row.label}</Text>
              <Text style={[cs.rowTitle, { color: colors.textPrimary }]}>{row.value}</Text>
            </View>
          ))}
        </View>
        <TouchableOpacity
          onPress={() => setReceiptFee(null)}
          style={[cs.primaryBtn, { backgroundColor: colors.accentBlue }]}
        >
          <Text style={cs.primaryBtnText}>Back to Payments</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={cs.stack}>
      <View
        style={[
          cs.summaryBanner,
          {
            backgroundColor: totalDue > 0 ? colors.absentBg : colors.presentBg,
            borderColor: totalDue > 0 ? colors.absentBorder : colors.presentBorder,
          },
        ]}
      >
        <View>
          <Text style={[cs.sectionMeta, { color: totalDue > 0 ? colors.absent : colors.present }]}>
            {totalDue > 0 ? `${dueFees.length} Pending Due${dueFees.length === 1 ? '' : 's'}` : 'All Fees Cleared'}
          </Text>
          <Text style={{ fontSize: 22, fontWeight: '800', color: colors.textPrimary, marginTop: 2 }}>
            ₹{totalDue.toLocaleString('en-IN')}
          </Text>
        </View>
        <Ionicons
          name={totalDue > 0 ? 'card-outline' : 'checkmark-done-circle'}
          size={28}
          color={totalDue > 0 ? colors.absent : colors.present}
        />
      </View>

      {payingFee ? (
        <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.accentBlueBorder }]}>
          <Text style={[cs.subHeading, { color: colors.textPrimary }]}>
            Confirm Payment • ₹{Number(payingFee.amount || 0).toLocaleString('en-IN')}
          </Text>
          <Text style={[cs.rowSub, { color: colors.textSecondary }]}>{payingFee.title}</Text>
          <View style={cs.chipRow}>
            {['UPI', 'Debit Card', 'NetBanking'].map((m) => {
              const active = payMethod === m;
              return (
                <TouchableOpacity
                  key={m}
                  onPress={() => setPayMethod(m)}
                  style={[
                    cs.choiceChip,
                    {
                      backgroundColor: active ? colors.accentBlue : colors.bgGlass,
                      borderColor: active ? colors.accentBlue : colors.borderSubtle,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#FFF' : colors.textSecondary }}>
                    {m}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            <TouchableOpacity
              onPress={() => setPayingFee(null)}
              style={[cs.actionChip, { backgroundColor: colors.bgGlass, flex: 1 }]}
            >
              <Text style={[cs.actionChipText, { color: colors.textSecondary }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={confirmPay}
              disabled={processing}
              style={[cs.primaryBtn, { backgroundColor: colors.present, flex: 2 }]}
            >
              {processing ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <Text style={cs.primaryBtnText}>Pay ₹{Number(payingFee.amount || 0).toLocaleString('en-IN')}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {fees.length === 0 ? (
        <View style={[cs.emptyBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Ionicons name="card-outline" size={28} color={colors.textMuted} />
          <Text style={[cs.emptyTitle, { color: colors.textPrimary }]}>No Fee Invoices Issued</Text>
          <Text style={[cs.emptySub, { color: colors.textMuted }]}>
            Tuition, exam, and campus fee dues published by Admin appear here.
          </Text>
        </View>
      ) : (
        <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          {fees.map((f, idx) => {
            const paid = f.status === 'Paid';
            return (
              <View
                key={f.id}
                style={[
                  cs.row,
                  idx < fees.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[cs.rowTitle, { color: colors.textPrimary }]}>{f.title}</Text>
                  <Text style={[cs.rowSub, { color: colors.textMuted }]}>
                    ₹{Number(f.amount || 0).toLocaleString('en-IN')}
                    {f.dueDate ? ` • Due ${f.dueDate}` : ''}
                  </Text>
                </View>
                {paid ? (
                  <TouchableOpacity
                    onPress={() => setReceiptFee(f)}
                    style={[cs.statusPill, { backgroundColor: colors.presentBg }]}
                  >
                    <Ionicons name="receipt-outline" size={12} color={colors.present} />
                    <Text style={[cs.statusText, { color: colors.present }]}>Receipt</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    onPress={() => setPayingFee(f)}
                    style={[cs.actionChip, { backgroundColor: colors.accentBlue }]}
                  >
                    <Text style={[cs.actionChipText, { color: '#FFFFFF' }]}>Pay Now</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

export function OutingsPanel({ outings = [], onRequestOuting, colors }) {
  const [reason, setReason] = useState('');
  const [date, setDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [slot, setSlot] = useState('09:00 AM - 06:00 PM');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!reason.trim() || !onRequestOuting) return;
    setSubmitting(true);
    try {
      await onRequestOuting({ reason: reason.trim(), date: date.trim(), slot });
      setReason('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={cs.stack}>
      <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
        <Text style={[cs.subHeading, { color: colors.textPrimary }]}>Request Gate Pass</Text>
        <TextInput
          style={[cs.input, { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
          placeholder="Reason (e.g. Weekend Home Visit, Medical)"
          placeholderTextColor={colors.textMuted}
          value={reason}
          onChangeText={setReason}
        />
        <TextInput
          style={[cs.input, { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={colors.textMuted}
          value={date}
          onChangeText={setDate}
        />
        <View style={cs.chipRow}>
          {['09:00 AM - 06:00 PM', '02:00 PM - 06:00 PM', 'Weekend Leave'].map((s) => {
            const active = slot === s;
            return (
              <TouchableOpacity
                key={s}
                onPress={() => setSlot(s)}
                style={[
                  cs.choiceChip,
                  {
                    backgroundColor: active ? colors.accentBlue : colors.bgGlass,
                    borderColor: active ? colors.accentBlue : colors.borderSubtle,
                  },
                ]}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '600', color: active ? '#FFF' : colors.textSecondary }}>
                  {s}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <TouchableOpacity
          onPress={handleSubmit}
          disabled={submitting || !reason.trim()}
          style={[
            cs.primaryBtn,
            { backgroundColor: reason.trim() ? colors.accentBlue : colors.textMuted },
          ]}
        >
          {submitting ? (
            <ActivityIndicator size="small" color="#FFF" />
          ) : (
            <Text style={cs.primaryBtnText}>Submit Pass Request</Text>
          )}
        </TouchableOpacity>
      </View>

      {outings.length === 0 ? (
        <View style={[cs.emptyBox, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Ionicons name="walk-outline" size={28} color={colors.textMuted} />
          <Text style={[cs.emptyTitle, { color: colors.textPrimary }]}>No Outing Requests Yet</Text>
          <Text style={[cs.emptySub, { color: colors.textMuted }]}>
            Submit a pass above — Faculty or Admin approvals appear here with your Gate Pass code.
          </Text>
        </View>
      ) : (
        outings.map((o) => {
          const isApproved = o.status === 'Approved' || o.status === 'Completed';
          const isRejected = o.status === 'Rejected';
          const tone = isApproved
            ? { color: colors.present, bg: colors.presentBg, border: colors.presentBorder }
            : isRejected
            ? { color: colors.absent, bg: colors.absentBg, border: colors.absentBorder }
            : { color: colors.warning, bg: colors.warningBg, border: colors.warningBorder };

          return (
            <View
              key={o.id}
              style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[cs.rowTitle, { color: colors.textPrimary }]}>{o.reason}</Text>
                  <Text style={[cs.rowSub, { color: colors.textMuted }]}>
                    {o.date} • {o.slot}
                  </Text>
                </View>
                <View style={[cs.statusPill, { backgroundColor: tone.bg }]}>
                  <Text style={[cs.statusText, { color: tone.color }]}>{o.status}</Text>
                </View>
              </View>
              {isApproved && o.passCode ? (
                <View style={[cs.summaryBanner, { backgroundColor: colors.presentBg, borderColor: colors.presentBorder, paddingVertical: 8 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="qr-code-outline" size={16} color={colors.present} />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.presentText }}>
                      Gate Pass Code
                    </Text>
                  </View>
                  <Text style={{ fontSize: 13.5, fontWeight: '800', color: colors.present }}>
                    {o.passCode}
                  </Text>
                </View>
              ) : null}
            </View>
          );
        })
      )}
    </View>
  );
}

export function FeedbackPanel({ feedbacks = [], subjects = [], onSubmitFeedback, colors }) {
  const [category, setCategory] = useState('Faculty');
  const [subject, setSubject] = useState(subjects[0] || '');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sentNotice, setSentNotice] = useState(false);

  const handleSend = async () => {
    if (!onSubmitFeedback) return;
    setSubmitting(true);
    try {
      await onSubmitFeedback({
        category,
        subject: category === 'Faculty' ? subject : '',
        rating,
        comment: comment.trim(),
        anonymous,
      });
      setComment('');
      setSentNotice(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={cs.stack}>
      <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
        <Text style={[cs.subHeading, { color: colors.textPrimary }]}>Share Feedback</Text>
        <View style={cs.chipRow}>
          {['Faculty', 'Labs', 'Campus', 'App'].map((cat) => {
            const active = category === cat;
            return (
              <TouchableOpacity
                key={cat}
                onPress={() => {
                  setCategory(cat);
                  setSentNotice(false);
                }}
                style={[
                  cs.choiceChip,
                  {
                    backgroundColor: active ? colors.accentBlue : colors.bgGlass,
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

        {category === 'Faculty' && subjects.length > 0 ? (
          <View style={cs.chipRow}>
            {subjects.slice(0, 6).map((sub) => {
              const active = subject === sub;
              return (
                <TouchableOpacity
                  key={sub}
                  onPress={() => setSubject(sub)}
                  style={[
                    cs.choiceChip,
                    {
                      backgroundColor: active ? colors.accentBlueGlow : colors.bgGlass,
                      borderColor: active ? colors.accentBlue : colors.borderSubtle,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 11.5, fontWeight: '600', color: active ? colors.accentBlue : colors.textSecondary }}>
                    {sub}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 2 }}>
          {[1, 2, 3, 4, 5].map((star) => (
            <TouchableOpacity key={star} onPress={() => setRating(star)} activeOpacity={0.7}>
              <Ionicons
                name={star <= rating ? 'star' : 'star-outline'}
                size={26}
                color={star <= rating ? colors.warning : colors.borderStrong}
              />
            </TouchableOpacity>
          ))}
        </View>

        <TextInput
          style={[
            cs.input,
            {
              backgroundColor: colors.bgGlass,
              borderColor: colors.borderSubtle,
              color: colors.textPrimary,
              minHeight: 72,
              textAlignVertical: 'top',
            },
          ]}
          multiline
          placeholder="Write comments or suggestions..."
          placeholderTextColor={colors.textMuted}
          value={comment}
          onChangeText={setComment}
        />

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.textSecondary }}>
            Submit anonymously
          </Text>
          <Switch value={anonymous} onValueChange={setAnonymous} />
        </View>

        {sentNotice ? (
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.present }}>
            Saved to college feedback log!
          </Text>
        ) : null}

        <TouchableOpacity
          onPress={handleSend}
          disabled={submitting}
          style={[cs.primaryBtn, { backgroundColor: colors.accentBlue }]}
        >
          {submitting ? (
            <ActivityIndicator size="small" color="#FFF" />
          ) : (
            <Text style={cs.primaryBtnText}>Submit Feedback</Text>
          )}
        </TouchableOpacity>
      </View>

      {feedbacks.length > 0 ? (
        <View style={[cs.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Text style={[cs.subHeading, { color: colors.textPrimary }]}>Your Recent Feedback</Text>
          {feedbacks.slice(0, 5).map((fb, idx, arr) => (
            <View
              key={fb.id}
              style={[
                cs.row,
                idx < arr.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[cs.rowTitle, { color: colors.textPrimary }]}>
                  {fb.category} {fb.subject ? `• ${fb.subject}` : ''} ({fb.rating}★)
                </Text>
                {fb.comment ? <Text style={[cs.rowSub, { color: colors.textSecondary }]}>{fb.comment}</Text> : null}
              </View>
              <Text style={{ fontSize: 11, color: colors.textMuted }}>
                {formatShortDate(fb.createdAtMs)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
