/**
 * campusService.js (Web Portal)
 * Shared Firestore queries, subscriptions, and writes for all Campus Services
 * across Web Portal and Mobile App.
 */
import {
  db,
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  writeBatch,
  serverTimestamp,
} from '../firebase';

const normUpper = (v) => String(v || '').toUpperCase().trim();

const normSecLetter = (v) =>
  normUpper(v)
    .replace(/^SECTION[\s:-]*/i, '')
    .split('-')
    .pop()
    .trim();

const getSortMs = (d) =>
  Number(d?.updatedAtMs || d?.createdAtMs || d?.submittedAtMs || d?.paidAtMs || 0) ||
  (typeof d?.createdAt?.toMillis === 'function' ? d.createdAt.toMillis() : 0);

export function formatShortDate(input) {
  if (!input) return '';
  if (typeof input === 'number') {
    const d = new Date(input);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }
  const str = String(input);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const d = new Date(str);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    }
  }
  return str;
}

export function computeWeightedInternal(m1, m2, maxMid = 30) {
  const vals = [m1, m2]
    .filter((v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)))
    .map(Number);
  if (vals.length === 0) return null;
  if (vals.length === 1) return Math.round(vals[0]);
  const hi = Math.max(vals[0], vals[1]);
  const lo = Math.min(vals[0], vals[1]);
  return Math.min(maxMid, Math.max(0, Math.round(hi * 0.8 + lo * 0.2)));
}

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

export async function deleteCampusDoc(collectionName, docId) {
  if (!collectionName || !docId) return;
  await deleteDoc(doc(db, collectionName, docId));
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

// ─── Mid Marks ─────────────────────────────────────────────────
const normYearCompact = (v) => String(v || '').toLowerCase().replace(/\s+/g, '').trim();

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
  const targetYr = normYearCompact(year);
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
      if (targetYr && item.year && normYearCompact(item.year) !== targetYr) {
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

// ─── Assignments & Submissions ─────────────────────────────────
export function subscribeAssignments(collegeCode, callback) {
  return subscribeCollegeCollection('campus_assignments', collegeCode, null, callback);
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

export function subscribeAssignmentSubmissions(collegeCode, callback) {
  return subscribeCollegeCollection('campus_assignment_submissions', collegeCode, null, callback);
}

export async function reviewAssignmentSubmission(submissionId, status = 'Reviewed', score = '') {
  return updateDoc(doc(db, 'campus_assignment_submissions', submissionId), {
    status,
    score: String(score || '').trim(),
    updatedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  });
}

// ─── Circulars ─────────────────────────────────────────────────
export function compressCircularImage(file) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || '').startsWith('image/')) {
      reject(new Error('Please select a valid image file (JPG, PNG, WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode selected image.'));
      img.onload = () => {
        const MAX_DIM = 1280;
        let { width, height } = img;
        if (width > MAX_DIM || height > MAX_DIM) {
          const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 550000 && quality > 0.4) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function subscribeCirculars(collegeCode, callback) {
  return subscribeCollegeCollection('campus_circulars', collegeCode, null, callback);
}

export async function publishCircular({
  collegeCode,
  title = '',
  body = '',
  imageUrl = '',
  category = 'Academic',
  postedBy = 'Faculty',
  postedByRole = 'teacher',
}) {
  const cleanTitle = String(title || '').trim() || (imageUrl ? `${category} Circular` : 'Campus Notice');
  return createCollegeDoc('campus_circulars', {
    collegeCode,
    title: cleanTitle,
    body: String(body || '').trim(),
    imageUrl: String(imageUrl || '').trim(),
    category,
    audience: 'All',
    postedBy,
    postedByRole,
  });
}

// ─── Outings & Gate Passes ─────────────────────────────────────
export function subscribeOutings(collegeCode, callback) {
  return subscribeCollegeCollection('campus_outings', collegeCode, null, callback);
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

// ─── Internships & Jobs ────────────────────────────────────────
export function subscribeOpportunities(collegeCode, callback) {
  return subscribeCollegeCollection('campus_opportunities', collegeCode, null, callback);
}

export function subscribeOpportunityApplications(collegeCode, callback) {
  return subscribeCollegeCollection('campus_opportunity_applications', collegeCode, null, callback);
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
  postedBy = 'Faculty',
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
    deadline: '',
    postedBy,
  });
}

// ─── AI Awareness Events ───────────────────────────────────────
export function subscribeAiEvents(collegeCode, callback) {
  return subscribeCollegeCollection('campus_ai_events', collegeCode, null, callback);
}

export function subscribeAiRegistrations(collegeCode, callback) {
  return subscribeCollegeCollection('campus_ai_registrations', collegeCode, null, callback);
}

export async function createAiEvent({
  collegeCode,
  title,
  sub,
  tag = 'Workshop',
  date = '',
  venue = '',
  postedBy = 'Faculty',
}) {
  return createCollegeDoc('campus_ai_events', {
    collegeCode,
    title: title.trim(),
    sub: (sub || '').trim(),
    tag,
    date: date.trim(),
    venue: venue.trim(),
    speaker: postedBy,
    postedBy,
  });
}

// ─── Feedback ──────────────────────────────────────────────────
export function subscribeFeedback(collegeCode, callback) {
  return subscribeCollegeCollection('campus_feedback', collegeCode, null, callback);
}
