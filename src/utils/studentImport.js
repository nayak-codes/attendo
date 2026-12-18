import {
  normalizeSectionName,
  normalizeYearStr,
  sectionNameMatches,
  yearMatches,
} from './sectionAllocations.js';

export const STANDARD_YEAR_OPTIONS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];
export const STANDARD_DEPT_OPTIONS = ['CSE', 'CSD', 'CSM', 'ECE', 'EEE', 'MECH', 'CIVIL', 'IT'];

const DEPT_ALIASES = {
  CSE: 'CSE',
  COMPUTERSCIENCE: 'CSE',
  COMPUTERSCIENCEANDENGINEERING: 'CSE',
  CS: 'CSE',
  CSD: 'CSD',
  DATASCIENCE: 'CSD',
  CSM: 'CSM',
  AIML: 'CSM',
  AI: 'CSM',
  ARTIFICIALINTELLIGENCE: 'CSM',
  ECE: 'ECE',
  ELECTRONICSANDCOMMUNICATION: 'ECE',
  EEE: 'EEE',
  ELECTRICALANDELECTRONICS: 'EEE',
  MECH: 'MECH',
  MECHANICAL: 'MECH',
  ME: 'MECH',
  CIVIL: 'CIVIL',
  CE: 'CIVIL',
  IT: 'IT',
  INFORMATIONTECHNOLOGY: 'IT',
};

const COLUMN_SYNONYMS = {
  rollNo: [
    'rollno',
    'rollnumber',
    'roll',
    'htno',
    'hallticket',
    'hallticketno',
    'hallticketnumber',
    'regno',
    'registrationno',
    'registrationnumber',
    'regnumber',
    'collegeid',
    'studentid',
    'pin',
    'pinno',
    'usn',
    'id',
  ],
  name: [
    'name',
    'studentname',
    'fullname',
    'studentfullname',
    'candidatename',
    'student',
  ],
  department: ['department', 'dept', 'branch', 'course', 'stream', 'program'],
  section: ['section', 'sec', 'sectionname', 'class', 'batch', 'div', 'division'],
  year: ['year', 'academicyear', 'studyyear', 'yearofstudy', 'yr', 'curr_year'],
  password: ['password', 'pass', 'pwd', 'loginpassword', 'initialpassword'],
};

const normalizeHeaderKey = (h) =>
  String(h || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

export function detectStudentColumns(headers = []) {
  const mapping = {
    rollNo: '',
    name: '',
    department: '',
    section: '',
    year: '',
    password: '',
  };

  const normalizedHeaders = headers.map((h) => ({
    original: String(h || '').trim(),
    norm: normalizeHeaderKey(h),
  }));

  for (const [field, aliases] of Object.entries(COLUMN_SYNONYMS)) {
    // 1. Exact synonym match first
    let found = normalizedHeaders.find(
      (h) => h.norm && aliases.includes(h.norm) && !Object.values(mapping).includes(h.original)
    );
    // 2. Partial contains match (excluding ambiguous short 'id')
    if (!found) {
      found = normalizedHeaders.find(
        (h) =>
          h.norm &&
          !Object.values(mapping).includes(h.original) &&
          aliases.some((alias) => alias.length >= 3 && h.norm.includes(alias))
      );
    }
    if (found) mapping[field] = found.original;
  }

  return mapping;
}

export function normalizeDepartmentValue(rawDept, fallbackDept = '') {
  const clean = String(rawDept || '').trim();
  if (!clean) return String(fallbackDept || 'CSE').toUpperCase().trim();
  const compact = clean.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (DEPT_ALIASES[compact]) return DEPT_ALIASES[compact];
  return clean.toUpperCase();
}

export function normalizeYearValue(rawYear, fallbackYear = '1st Year') {
  const clean = String(rawYear || '').trim();
  if (!clean) return fallbackYear;

  const lower = clean.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (['1', '1st', '1styear', 'i', 'iyear', 'first', 'firstyear', 'yr1', 'y1'].includes(lower)) {
    return '1st Year';
  }
  if (['2', '2nd', '2ndyear', 'ii', 'iiyear', 'second', 'secondyear', 'yr2', 'y2'].includes(lower)) {
    return '2nd Year';
  }
  if (['3', '3rd', '3rdyear', 'iii', 'iiiyear', 'third', 'thirdyear', 'yr3', 'y3'].includes(lower)) {
    return '3rd Year';
  }
  if (['4', '4th', '4thyear', 'iv', 'ivyear', 'fourth', 'fourthyear', 'final', 'finalyear', 'yr4', 'y4'].includes(lower)) {
    return '4th Year';
  }

  // Fallback check if string starts with 1/2/3/4
  const digitMatch = clean.match(/\b([1-4])(?:st|nd|rd|th)?\b/i);
  if (digitMatch) {
    const idx = Number(digitMatch[1]) - 1;
    return STANDARD_YEAR_OPTIONS[idx] || fallbackYear;
  }

  const normalizedExisting = STANDARD_YEAR_OPTIONS.find(
    (y) => normalizeYearStr(y) === normalizeYearStr(clean)
  );
  return normalizedExisting || fallbackYear;
}

export function parseSectionAndDeptHint(rawSection, rawDept, fallbackSection = 'A', fallbackDept = 'CSE') {
  const deptFromCol = rawDept ? normalizeDepartmentValue(rawDept, '') : '';
  const secStr = String(rawSection || '').trim().replace(/^SECTION[\s:-]*/i, '');

  if (!secStr) {
    const targetDept = deptFromCol || normalizeDepartmentValue(fallbackDept, 'CSE');
    const secClean = normalizeSectionName(fallbackSection || 'A');
    const letter = secClean.includes('-') ? secClean.split('-').pop().trim() : secClean;
    return {
      department: targetDept,
      sectionLetter: letter || 'A',
      hasExplicitDept: Boolean(deptFromCol),
    };
  }

  const normalizedSec = normalizeSectionName(secStr).replace(/\s+/g, '-');
  const dashMatch = normalizedSec.match(/^([A-Z0-9]+)-([A-Z0-9]+)$/);
  if (dashMatch && !['SEC', 'SECTION', 'CLASS', 'BATCH', 'DIV'].includes(dashMatch[1])) {
    const inferredDept = normalizeDepartmentValue(dashMatch[1], '');
    const letter = dashMatch[2];
    return {
      department: deptFromCol || inferredDept || normalizeDepartmentValue(fallbackDept, 'CSE'),
      sectionLetter: letter || 'A',
      hasExplicitDept: Boolean(deptFromCol || inferredDept),
    };
  }

  const finalLetter = dashMatch ? dashMatch[2] : normalizedSec;
  return {
    department: deptFromCol || normalizeDepartmentValue(fallbackDept, 'CSE'),
    sectionLetter: finalLetter || 'A',
    hasExplicitDept: Boolean(deptFromCol),
  };
}

export function resolveStudentAssignment({
  rawSection,
  rawYear,
  rawDept,
  sections = [],
  collegeCode = '',
  lockedDepartment = '',
  deptPolicy = 'skip_other_dept', // 'skip_other_dept' | 'assign_to_dept'
  defaultDepartment = 'CSE',
  defaultSection = 'A',
  defaultYear = '1st Year',
}) {
  const locked = lockedDepartment ? normalizeDepartmentValue(lockedDepartment, '') : '';
  const parsed = parseSectionAndDeptHint(
    rawSection,
    rawDept,
    defaultSection,
    locked || defaultDepartment
  );

  const otherDeptConflict =
    Boolean(locked) && parsed.hasExplicitDept && parsed.department !== locked;

  const finalDept =
    locked && (deptPolicy === 'assign_to_dept' || !parsed.hasExplicitDept)
      ? locked
      : parsed.department;

  const finalYear = normalizeYearValue(rawYear, defaultYear);
  const letter = parsed.sectionLetter || 'A';

  // Try matching an existing section record cleanly
  const matchedSection = sections.find((sec) => {
    const secDept = String(sec.department || '').toUpperCase().trim();
    if (finalDept && secDept && secDept !== finalDept) return false;
    if (sec.year && !yearMatches(finalYear, sec.year)) return false;
    return sectionNameMatches(`${finalDept}-${letter}`, sec) || sectionNameMatches(letter, sec);
  });

  const displayName = matchedSection?.displayName || `${finalDept}-${letter}`;
  const resolvedLetter = matchedSection?.sectionLetter || letter;
  const resolvedYear = matchedSection?.year || finalYear;
  const yearSlug = resolvedYear.replace(/\s/g, '');
  const cleanCollege = String(collegeCode || '').trim().toUpperCase();

  return {
    department: finalDept,
    section: displayName,
    sectionLetter: resolvedLetter,
    year: resolvedYear,
    sectionId: matchedSection?.id || `${cleanCollege}_${finalDept}_${yearSlug}_${resolvedLetter}`,
    sectionExists: Boolean(matchedSection),
    otherDeptConflict,
    sourceDepartment: parsed.department,
  };
}

export function buildBulkImportPlan({
  rows = [],
  columnMap = {},
  sections = [],
  existingStudents = [],
  collegeCode = '',
  lockedDepartment = '',
  deptPolicy = 'skip_other_dept',
  defaultDepartment = 'CSE',
  defaultSection = 'A',
  defaultYear = '1st Year',
  passwordMode = 'default', // 'default' | 'rollNo'
  defaultPassword = 'student123',
  duplicateMode = 'skip', // 'skip' | 'update'
}) {
  const existingByRoll = new Map();
  existingStudents.forEach((st) => {
    const roll = String(st.rollNo || st.collegeId || '').trim().toUpperCase();
    if (roll) existingByRoll.set(roll, st);
  });

  const seenInFile = new Set();

  return rows.map((rawRow, idx) => {
    const rowNum = idx + 2; // 1-indexed + header row
    const rollNo = String(columnMap.rollNo ? rawRow[columnMap.rollNo] ?? '' : '').trim();
    const name = String(columnMap.name ? rawRow[columnMap.name] ?? '' : '').trim();
    const rawDept = columnMap.department ? rawRow[columnMap.department] : '';
    const rawSection = columnMap.section ? rawRow[columnMap.section] : '';
    const rawYear = columnMap.year ? rawRow[columnMap.year] : '';
    const rawPassword = columnMap.password ? String(rawRow[columnMap.password] ?? '').trim() : '';

    const assignment = resolveStudentAssignment({
      rawSection,
      rawYear,
      rawDept,
      sections,
      collegeCode,
      lockedDepartment,
      deptPolicy,
      defaultDepartment,
      defaultSection,
      defaultYear,
    });

    const password =
      rawPassword || (passwordMode === 'rollNo' && rollNo ? rollNo : defaultPassword.trim() || 'student123');

    const upperRoll = rollNo.toUpperCase();
    let status = 'ready';
    let statusReason = 'Ready to enroll';
    let existingRecord = null;

    if (!rollNo || !name) {
      status = 'invalid';
      statusReason = !rollNo && !name ? 'Missing Roll No & Name' : !rollNo ? 'Missing Roll No' : 'Missing Name';
    } else if (seenInFile.has(upperRoll)) {
      status = 'duplicate_file';
      statusReason = 'Duplicate Roll No in file';
    } else if (assignment.otherDeptConflict && deptPolicy === 'skip_other_dept') {
      status = 'other_dept';
      statusReason = `Belongs to ${assignment.sourceDepartment} dept`;
    } else if (existingByRoll.has(upperRoll)) {
      existingRecord = existingByRoll.get(upperRoll);
      if (duplicateMode === 'update') {
        status = 'update';
        statusReason = 'Will update existing assignment';
      } else {
        status = 'skip_existing';
        statusReason = 'Already enrolled';
      }
    }

    if (upperRoll) seenInFile.add(upperRoll);

    return {
      rowNum,
      rollNo,
      name,
      password,
      department: assignment.department,
      section: assignment.section,
      sectionLetter: assignment.sectionLetter,
      year: assignment.year,
      sectionId: assignment.sectionId,
      sectionExists: assignment.sectionExists,
      existingId: existingRecord?.id || null,
      status,
      statusReason,
    };
  });
}

export async function parseSpreadsheetBuffer(arrayBuffer, targetSheetName = '') {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const sheetNames = workbook.SheetNames || [];
  if (sheetNames.length === 0) {
    throw new Error('The uploaded file does not contain any worksheets.');
  }

  const activeSheet =
    targetSheetName && sheetNames.includes(targetSheetName) ? targetSheetName : sheetNames[0];
  const sheet = workbook.Sheets[activeSheet];
  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  // Find the first non-empty row as header
  const headerRowIdx = matrix.findIndex(
    (row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== '')
  );

  if (headerRowIdx === -1) {
    return { sheetNames, activeSheet, headers: [], rows: [] };
  }

  const rawHeaders = matrix[headerRowIdx];
  const headers = [];
  const headerIndices = [];
  rawHeaders.forEach((cell, idx) => {
    const label = String(cell ?? '').trim() || `Column ${idx + 1}`;
    if (String(cell ?? '').trim() !== '') {
      // Deduplicate identical header names cleanly
      let unique = label;
      let suffix = 2;
      while (headers.includes(unique)) {
        unique = `${label} (${suffix++})`;
      }
      headers.push(unique);
      headerIndices.push(idx);
    }
  });

  const rows = [];
  for (let i = headerRowIdx + 1; i < matrix.length; i++) {
    const rowArr = matrix[i];
    if (!Array.isArray(rowArr)) continue;
    const obj = {};
    let hasValue = false;
    headers.forEach((h, hIdx) => {
      const val = rowArr[headerIndices[hIdx]];
      const strVal = val === null || val === undefined ? '' : String(val).trim();
      if (strVal !== '') hasValue = true;
      obj[h] = strVal;
    });
    if (hasValue) rows.push(obj);
  }

  return { sheetNames, activeSheet, headers, rows };
}

export async function downloadStudentTemplateXlsx({
  department = 'CSE',
  sectionLetter = 'A',
  year = '2nd Year',
} = {}) {
  const XLSX = await import('xlsx');
  const sampleRows = [
    {
      'Roll Number': '24J41A0501',
      Name: 'Ananya Sharma',
      Department: department,
      Section: `${department}-${sectionLetter}`,
      Year: year,
      Password: 'student123',
    },
    {
      'Roll Number': '24J41A0502',
      Name: 'Rohan Reddy',
      Department: department,
      Section: 'B',
      Year: year,
      Password: '',
    },
  ];
  const worksheet = XLSX.utils.json_to_sheet(sampleRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Students');
  XLSX.writeFile(workbook, `Knapsack_${department}_Students_Template.xlsx`);
}

export function downloadStudentTemplateCsv({
  department = 'CSE',
  sectionLetter = 'A',
  year = '2nd Year',
} = {}) {
  const csvLines = [
    'Roll Number,Name,Department,Section,Year,Password',
    `24J41A0501,Ananya Sharma,${department},${department}-${sectionLetter},${year},student123`,
    `24J41A0502,Rohan Reddy,${department},B,${year},`,
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Knapsack_${department}_Students_Template.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
