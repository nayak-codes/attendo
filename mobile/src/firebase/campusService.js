/**
 * campusService.js
 * Shared Firestore persistence and real-time subscriptions for all Campus Services:
 * Mid Marks, Results, Assignments, Payments, Outings, Circulars,
 * Internships, Jobs, AI Awareness, Admissions, and Feedback.
 */
import {
  db,
  collection,
  doc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  writeBatch,
  serverTimestamp,
} from './firebaseConfig';

export const CAMPUS_COLLECTIONS = [
  'campus_mid_marks',
  'campus_results',
  'campus_assignments',
  'campus_assignment_submissions',
  'campus_fees',
  'campus_outings',
  'campus_circulars',
  'campus_opportunities',
  'campus_opportunity_applications',
  'campus_ai_events',
  'campus_ai_registrations',
  'campus_feedback',
];

const normUpper = (v) => String(v || '').toUpperCase().trim();

const normSecLetter = (v) =>
  normUpper(v)
    .replace(/^SECTION[\s:-]*/i, '')
    .split('-')
    .pop()
    .trim();

const normYear = (v) =>
  String(v || '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .trim();

export function matchesCollegeSectionYear(rec, profile) {
  if (!rec) return false;
  const rSec = normUpper(rec.section);
  const pSec = normUpper(profile?.section);
  if (rSec && rSec !== 'ALL' && pSec) {
    if (rSec !== pSec && normSecLetter(rSec) !== normSecLetter(pSec)) {
      return false;
    }
  }
  const rDept = normUpper(rec.department);
  const pDept = normUpper(profile?.department);
  if (rDept && rDept !== 'ALL' && pDept && rDept !== pDept) {
    return false;
  }
  const rYear = normYear(rec.year);
  const pYear = normYear(profile?.year);
  if (rYear && rYear !== 'all' && pYear && rYear !== pYear) {
    return false;
  }
  return true;
}

export function matchesStudentIdentity(rec, student) {
  if (!rec || !student) return false;
  const rRoll = normUpper(rec.rollNo || rec.collegeId);
  const sRoll = normUpper(student.rollNo || student.collegeId);
  const rId = String(rec.studentId || '').trim();
  const sId = String(student.id || student.uid || '').trim();
  return Boolean((rRoll && sRoll && rRoll === sRoll) || (rId && sId && rId === sId));
}

const getSortMs = (d) =>
  Number(d?.updatedAtMs || d?.createdAtMs || d?.submittedAtMs || d?.paidAtMs || 0) ||
  (typeof d?.createdAt?.toMillis === 'function' ? d.createdAt.toMillis() : 0);

function subscribeCollegeCollection(collectionName, collegeCode, filterFn, callback) {
  const target = normUpper(collegeCode);
  if (!target) {
    callback([]);
    return () => {};
  }
  const q = query(collection(db, collectionName), where('collegeCode', '==', target));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((item) => (filterFn ? filterFn(item) : true))
        .sort((a, b) => getSortMs(b) - getSortMs(a));
      callback(list);
    },
    (err) => {
      console.warn(`${collectionName} subscription warning:`, err.message);
      callback([]);
    }
  );
}

async function createCollegeDoc(collectionName, data) {
  const nowMs = Date.now();
  const payload = {
    ...data,
    collegeCode: normUpper(data.collegeCode),
    createdAtMs: data.createdAtMs || nowMs,
    updatedAtMs: nowMs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, collectionName), payload);
  return { id: ref.id, ...payload };
}

async function upsertCollegeDoc(collectionName, docId, data) {
  const nowMs = Date.now();
  const payload = {
    ...data,
    collegeCode: normUpper(data.collegeCode),
    updatedAtMs: nowMs,
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, collectionName, docId), payload, { merge: true });
  return { id: docId, ...payload };
}

export async function pushCampusNotification({
  collegeCode,
  recipientRole = 'student',
  rollNo = '',
  studentId = '',
  teacherId = '',
  title,
  message,
  type = 'info',
  subject = '',
  section = '',
}) {
  if (!collegeCode || !message) return null;
  const nowMs = Date.now();
  const todayStr = new Date(nowMs).toISOString().split('T')[0];
  return addDoc(collection(db, 'notifications'), {
    collegeCode: normUpper(collegeCode),
    recipientRole,
    rollNo: normUpper(rollNo),
    studentId: studentId || rollNo || '',
    teacherId: teacherId || '',
    recipientId: recipientRole === 'teacher' ? teacherId : studentId || rollNo || '',
    title: title || 'Campus Update',
    message,
    type,
    subject,
    section,
    date: todayStr,
    read: false,
    createdAtMs: nowMs,
    createdAt: serverTimestamp(),
  });
}

// ─── 1. Mid Marks ─────────────────────────────────────────────
export function subscribeStudentMidMarks(collegeCode, student, callback) {
  return subscribeCollegeCollection(
    'campus_mid_marks',
    collegeCode,
    (item) => matchesStudentIdentity(item, student),
    callback
  );
}

export function subscribeSubjectMidMarks(
  collegeCode,
  subject,
  section,
  callback,
  semester = '',
  year = ''
) {
  const targetSub = String(subject || '').toLowerCase().trim();
  const targetSem = String(semester || '').toLowerCase().trim();
  const targetYr = normYear(year);
  return subscribeCollegeCollection(
    'campus_mid_marks',
    collegeCode,
    (item) => {
      if (targetSub && String(item.subject || '').toLowerCase().trim() !== targetSub) return false;
      if (section && item.section && normSecLetter(item.section) !== normSecLetter(section)) {
        return false;
      }
      if (targetSem && String(item.semester || 'Sem 1').toLowerCase().trim() !== targetSem) {
        return false;
      }
      if (targetYr && item.year && normYear(item.year) !== targetYr) {
        return false;
      }
      return true;
    },
    callback
  );
}

export async function saveMidMarksBatch({
  collegeCode,
  subject,
  section,
  year,
  semester = 'Sem 1',
  teacherId,
  teacherName,
  entries = [],
}) {
  const cleanCode = normUpper(collegeCode);
  const nowMs = Date.now();
  const cleanYear = String(year || '3rd Year').trim();
  const cleanSem = String(semester || 'Sem 1').trim();
  const safeSubKey = String(subject || 'SUB').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const safeYrKey = cleanYear.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const safeSemKey = cleanSem.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const batch = writeBatch(db);

  entries.forEach((entry) => {
    const roll = normUpper(entry.rollNo || entry.studentId);
    if (!roll) return;
    const docId = `${cleanCode}_${roll}_${safeSubKey}_${safeYrKey}_${safeSemKey}`;
    batch.set(
      doc(db, 'campus_mid_marks', docId),
      {
        collegeCode: cleanCode,
        rollNo: roll,
        studentId: entry.studentId || roll,
        studentName: entry.studentName || 'Student',
        subject,
        section: section || '',
        year: cleanYear,
        semester: cleanSem,
        mid1: entry.mid1 !== '' && entry.mid1 !== null ? Number(entry.mid1) : null,
        mid2: entry.mid2 !== '' && entry.mid2 !== null ? Number(entry.mid2) : null,
        assignmentMark:
          entry.assignmentMark !== '' && entry.assignmentMark !== null
            ? Number(entry.assignmentMark)
            : null,
        maxMid: 30,
        teacherId: teacherId || '',
        teacherName: teacherName || 'Faculty',
        updatedAtMs: nowMs,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  });

  await batch.commit();
}

// ─── 2. Semester Results ──────────────────────────────────────
export function subscribeStudentResults(collegeCode, student, callback) {
  return subscribeCollegeCollection(
    'campus_results',
    collegeCode,
    (item) => matchesStudentIdentity(item, student),
    callback
  );
}

export async function saveStudentResultRecord({
  collegeCode,
  student,
  sem,
  sgpa,
  credits,
  backlogs = 0,
  status = 'Pass',
  publishedBy = 'Admin',
  existingDoc = null,
}) {
  const cleanCode = normUpper(collegeCode);
  const roll = normUpper(student.rollNo || student.collegeId || student.id);
  const docId = existingDoc?.id || `${cleanCode}_${roll}_RESULTS`;
  const prevSemesters = Array.isArray(existingDoc?.semesters) ? [...existingDoc.semesters] : [];
  const filtered = prevSemesters.filter(
    (s) => String(s.sem || '').toLowerCase().trim() !== String(sem || '').toLowerCase().trim()
  );
  const updatedSemesters = [
    {
      sem: String(sem || 'Semester 1').trim(),
      sgpa: Number(sgpa).toFixed(2),
      credits: String(credits || '20'),
      backlogs: Number(backlogs) || 0,
      status: Number(backlogs) > 0 ? `${backlogs} Backlog` : status || 'Pass',
    },
    ...filtered,
  ];
  const totalCredits = updatedSemesters.reduce((acc, s) => acc + (Number(s.credits) || 0), 0);
  const weightedSum = updatedSemesters.reduce(
    (acc, s) => acc + (Number(s.sgpa) || 0) * (Number(s.credits) || 0),
    0
  );
  const cgpa = totalCredits > 0 ? (weightedSum / totalCredits).toFixed(2) : Number(sgpa).toFixed(2);

  await upsertCollegeDoc('campus_results', docId, {
    collegeCode: cleanCode,
    rollNo: roll,
    studentId: student.id || roll,
    studentName: student.name || 'Student',
    cgpa,
    semesters: updatedSemesters,
    publishedBy,
  });

  await pushCampusNotification({
    collegeCode: cleanCode,
    recipientRole: 'student',
    rollNo: roll,
    studentId: student.id || roll,
    title: `Results Published • ${sem}`,
    message: `Your ${sem} SGPA (${Number(sgpa).toFixed(2)}) has been published. Cumulative CGPA: ${cgpa}.`,
    type: 'info',
  });
}

// ─── 3. Assignments & Submissions ─────────────────────────────
export function subscribeAssignments(collegeCode, profile, callback) {
  return subscribeCollegeCollection(
    'campus_assignments',
    collegeCode,
    (item) => (profile ? matchesCollegeSectionYear(item, profile) : true),
    callback
  );
}

export async function createAssignment({
  collegeCode,
  department,
  year,
  section,
  subject,
  title,
  description,
  dueDate,
  teacherId,
  teacherName,
}) {
  return createCollegeDoc('campus_assignments', {
    collegeCode,
    department: normUpper(department),
    year: year || '3rd Year',
    section: section || 'A',
    subject,
    title: title.trim(),
    description: (description || '').trim(),
    dueDate: dueDate || '',
    teacherId: teacherId || '',
    teacherName: teacherName || 'Faculty',
  });
}

export function subscribeAssignmentSubmissions(collegeCode, studentOrNull, callback) {
  return subscribeCollegeCollection(
    'campus_assignment_submissions',
    collegeCode,
    (item) => (studentOrNull ? matchesStudentIdentity(item, studentOrNull) : true),
    callback
  );
}

export async function submitStudentAssignment({
  collegeCode,
  assignmentId,
  student,
  note,
  link,
}) {
  const cleanCode = normUpper(collegeCode);
  const roll = normUpper(student.rollNo || student.collegeId || student.id);
  const docId = `${assignmentId}_${roll}`;
  return upsertCollegeDoc('campus_assignment_submissions', docId, {
    collegeCode: cleanCode,
    assignmentId,
    rollNo: roll,
    studentId: student.id || student.uid || roll,
    studentName: student.name || 'Student',
    section: student.section || '',
    note: (note || '').trim(),
    link: (link || '').trim(),
    status: 'Submitted',
    submittedAtMs: Date.now(),
  });
}

export async function reviewAssignmentSubmission(submissionId, status = 'Reviewed', score = '') {
  return updateDoc(doc(db, 'campus_assignment_submissions', submissionId), {
    status,
    score: String(score || '').trim(),
    updatedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  });
}

// ─── 4. Payments & Fees ───────────────────────────────────────
export function subscribeCollegeFees(collegeCode, studentOrNull, callback) {
  return subscribeCollegeCollection(
    'campus_fees',
    collegeCode,
    null,
    (allDocs) => {
      if (!studentOrNull) {
        callback(allDocs);
        return;
      }
      const studentDocs = allDocs.filter((item) => {
        if (item.rollNo) return matchesStudentIdentity(item, studentOrNull);
        return matchesCollegeSectionYear(item, studentOrNull);
      });
      const supersededIds = new Set(
        studentDocs.map((d) => d.parentFeeId).filter(Boolean)
      );
      callback(studentDocs.filter((d) => !supersededIds.has(d.id)));
    }
  );
}

export async function createCollegeFee({
  collegeCode,
  rollNo = '',
  studentId = '',
  studentName = '',
  department = 'ALL',
  year = 'ALL',
  section = 'ALL',
  title,
  category = 'Academic',
  amount,
  dueDate = '',
  createdBy = 'Admin',
}) {
  return createCollegeDoc('campus_fees', {
    collegeCode,
    rollNo: normUpper(rollNo),
    studentId,
    studentName,
    department: normUpper(department || 'ALL'),
    year: year || 'ALL',
    section: section || 'ALL',
    title: title.trim(),
    category,
    amount: Number(amount) || 0,
    dueDate,
    status: 'Due',
    createdBy,
  });
}

export async function payStudentFee({ fee, student, paymentMethod = 'UPI' }) {
  if (!fee || !student) return null;
  const cleanCode = normUpper(fee.collegeCode || student.selectedCollegeCode || student.collegeCode);
  const roll = normUpper(student.rollNo || student.collegeId || student.id);
  const receiptId = `KNP-${Math.floor(100000 + (Date.now() % 900000))}`;

  // If fee was broadcast to a section (no rollNo), create a student-specific paid receipt doc
  // OR if fee already belongs to this student directly, update it in place.
  if (fee.rollNo && matchesStudentIdentity(fee, student)) {
    await updateDoc(doc(db, 'campus_fees', fee.id), {
      status: 'Paid',
      receiptId,
      paymentMethod,
      paidAtMs: Date.now(),
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
    return receiptId;
  }

  const receiptDocId = `${fee.id}_${roll}`;
  await upsertCollegeDoc('campus_fees', receiptDocId, {
    collegeCode: cleanCode,
    parentFeeId: fee.id,
    rollNo: roll,
    studentId: student.id || student.uid || roll,
    studentName: student.name || 'Student',
    department: student.department || '',
    year: student.year || '',
    section: student.section || '',
    title: fee.title,
    category: fee.category || 'Academic',
    amount: Number(fee.amount) || 0,
    dueDate: fee.dueDate || '',
    status: 'Paid',
    receiptId,
    paymentMethod,
    paidAtMs: Date.now(),
    createdAtMs: fee.createdAtMs || Date.now(),
  });
  return receiptId;
}

// ─── 5. Outings & Gate Passes ─────────────────────────────────
export function subscribeOutings(collegeCode, studentOrNull, callback) {
  return subscribeCollegeCollection(
    'campus_outings',
    collegeCode,
    (item) => (studentOrNull ? matchesStudentIdentity(item, studentOrNull) : true),
    callback
  );
}

export async function requestOutingPass({
  collegeCode,
  student,
  reason,
  date,
  slot = '09:00 AM - 06:00 PM',
}) {
  const passCode = `OUT-${Math.floor(1000 + (Date.now() % 9000))}`;
  return createCollegeDoc('campus_outings', {
    collegeCode,
    rollNo: normUpper(student.rollNo || student.collegeId),
    studentId: student.id || student.uid || student.rollNo || '',
    studentName: student.name || 'Student',
    department: student.department || 'CSE',
    year: student.year || '',
    section: student.section || '',
    reason: reason.trim(),
    date: date.trim(),
    slot: slot.trim(),
    passCode,
    status: 'Pending',
  });
}

export async function reviewOutingPass({ outing, status, reviewerName }) {
  if (!outing?.id) return;
  await updateDoc(doc(db, 'campus_outings', outing.id), {
    status,
    reviewedBy: reviewerName || 'Faculty',
    reviewedAtMs: Date.now(),
    updatedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  });

  await pushCampusNotification({
    collegeCode: outing.collegeCode,
    recipientRole: 'student',
    rollNo: outing.rollNo,
    studentId: outing.studentId,
    title: `Outing Pass ${status}`,
    message:
      status === 'Approved'
        ? `Your outing pass (${outing.passCode}) for ${outing.date} was approved by ${reviewerName || 'Faculty'}.`
        : `Your outing request for ${outing.date} was marked ${status} by ${reviewerName || 'Faculty'}.`,
    type: status === 'Approved' ? 'safe' : 'absent_alert',
  });
}

// ─── 6. Circulars ─────────────────────────────────────────────
export function subscribeCirculars(collegeCode, callback) {
  return subscribeCollegeCollection('campus_circulars', collegeCode, null, callback);
}

export async function publishCircular({
  collegeCode,
  title = '',
  body = '',
  imageUrl = '',
  category = 'Academic',
  audience = 'All',
  postedBy = 'College Admin',
  postedByRole = 'admin',
}) {
  const cleanTitle = String(title || '').trim() || (imageUrl ? `${category} Circular` : 'Campus Notice');
  return createCollegeDoc('campus_circulars', {
    collegeCode,
    title: cleanTitle,
    body: String(body || '').trim(),
    imageUrl: String(imageUrl || '').trim(),
    category,
    audience,
    postedBy,
    postedByRole,
  });
}

export async function deleteCampusDoc(collectionName, docId) {
  if (!collectionName || !docId) return;
  await deleteDoc(doc(db, collectionName, docId));
}

// ─── 7 & 8. Internships & Jobs ────────────────────────────────
export function subscribeOpportunities(collegeCode, callback) {
  return subscribeCollegeCollection('campus_opportunities', collegeCode, null, callback);
}

export async function publishOpportunity({
  collegeCode,
  type = 'internship',
  role,
  org,
  meta,
  description = '',
  minAttendance = 75,
  minCgpa = 0,
  deadline = '',
  postedBy = 'Placement Cell',
}) {
  return createCollegeDoc('campus_opportunities', {
    collegeCode,
    type,
    role: role.trim(),
    org: org.trim(),
    meta: (meta || '').trim(),
    description: description.trim(),
    minAttendance: Number(minAttendance) || 0,
    minCgpa: Number(minCgpa) || 0,
    deadline: deadline.trim(),
    postedBy,
  });
}

export function subscribeOpportunityApplications(collegeCode, studentOrNull, callback) {
  return subscribeCollegeCollection(
    'campus_opportunity_applications',
    collegeCode,
    (item) => (studentOrNull ? matchesStudentIdentity(item, studentOrNull) : true),
    callback
  );
}

export async function applyForOpportunity({
  collegeCode,
  opportunity,
  student,
  note = '',
  attendancePct = 0,
  cgpa = '—',
}) {
  const cleanCode = normUpper(collegeCode);
  const roll = normUpper(student.rollNo || student.collegeId || student.id);
  const docId = `${opportunity.id}_${roll}`;
  return upsertCollegeDoc('campus_opportunity_applications', docId, {
    collegeCode: cleanCode,
    opportunityId: opportunity.id,
    opportunityType: opportunity.type,
    role: opportunity.role,
    org: opportunity.org,
    rollNo: roll,
    studentId: student.id || student.uid || roll,
    studentName: student.name || 'Student',
    department: student.department || '',
    section: student.section || '',
    attendancePct,
    cgpa,
    note: note.trim(),
    status: 'Applied',
    appliedAtMs: Date.now(),
  });
}

// ─── 9. AI Awareness ──────────────────────────────────────────
export function subscribeAiEvents(collegeCode, callback) {
  return subscribeCollegeCollection('campus_ai_events', collegeCode, null, callback);
}

export async function createAiEvent({
  collegeCode,
  title,
  sub,
  tag = 'Workshop',
  date = '',
  venue = '',
  speaker = '',
  postedBy = 'Faculty',
}) {
  return createCollegeDoc('campus_ai_events', {
    collegeCode,
    title: title.trim(),
    sub: (sub || '').trim(),
    tag,
    date: date.trim(),
    venue: venue.trim(),
    speaker: speaker.trim(),
    postedBy,
  });
}

export function subscribeAiRegistrations(collegeCode, studentOrNull, callback) {
  return subscribeCollegeCollection(
    'campus_ai_registrations',
    collegeCode,
    (item) => (studentOrNull ? matchesStudentIdentity(item, studentOrNull) : true),
    callback
  );
}

export async function toggleAiRegistration({
  collegeCode,
  event,
  student,
  currentlyRegistered,
}) {
  const cleanCode = normUpper(collegeCode);
  const roll = normUpper(student.rollNo || student.collegeId || student.id);
  const docId = `${event.id}_${roll}`;
  if (currentlyRegistered) {
    await deleteDoc(doc(db, 'campus_ai_registrations', docId));
    return false;
  }
  await upsertCollegeDoc('campus_ai_registrations', docId, {
    collegeCode: cleanCode,
    eventId: event.id,
    eventTitle: event.title,
    rollNo: roll,
    studentId: student.id || student.uid || roll,
    studentName: student.name || 'Student',
    registeredAtMs: Date.now(),
  });
  return true;
}

// ─── 11. Feedback ─────────────────────────────────────────────
export function subscribeFeedback(collegeCode, studentOrNull, callback) {
  return subscribeCollegeCollection(
    'campus_feedback',
    collegeCode,
    (item) => (studentOrNull ? matchesStudentIdentity(item, studentOrNull) : true),
    callback
  );
}

export async function submitCampusFeedback({
  collegeCode,
  student,
  category,
  subject = '',
  rating,
  comment,
  anonymous = false,
}) {
  const roll = normUpper(student.rollNo || student.collegeId || student.id);
  return createCollegeDoc('campus_feedback', {
    collegeCode,
    rollNo: roll,
    studentId: student.id || student.uid || roll,
    studentName: anonymous ? 'Anonymous Student' : student.name || 'Student',
    department: student.department || '',
    section: student.section || '',
    category: category || 'Faculty',
    subject: subject || '',
    rating: Number(rating) || 5,
    comment: (comment || '').trim(),
    anonymous: Boolean(anonymous),
    status: 'Submitted',
  });
}
