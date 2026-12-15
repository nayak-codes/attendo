/**
 * Year-aware and section-aware allocation helpers.
 * Supports teachers teaching different subjects across different years/semesters,
 * and prevents unassigned sections/years from falsely inheriting other years' staff or students.
 */

export function normalizeYearStr(year) {
  return String(year || '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .trim();
}

export function normalizeSectionName(value) {
  return String(value || '')
    .toUpperCase()
    .trim()
    .replace(/^SECTION\s+/i, '');
}

export function sectionNameMatches(rawValue, section) {
  if (!rawValue || !section) return false;
  const val = normalizeSectionName(rawValue);
  const disp = normalizeSectionName(section.displayName);
  const letter = normalizeSectionName(section.sectionLetter);
  const dept = String(section.department || '').toUpperCase().trim();
  const deptLetter = dept && letter ? `${dept}-${letter}` : '';

  if (val === disp || val === deptLetter) return true;
  if (letter && val === letter) return true;
  return false;
}

export function yearMatches(rawYear, targetYear) {
  const target = normalizeYearStr(targetYear);
  if (!target) return true;
  const raw = normalizeYearStr(rawYear);
  if (!raw) return false;
  return raw === target;
}

export function studentMatchesSection(student, section) {
  if (!student || !section) return false;
  if (!sectionNameMatches(student.section, section)) return false;

  // If student specifies bare letter (e.g. 'A') without dept prefix, enforce department when available
  const rawSec = normalizeSectionName(student.section);
  const disp = normalizeSectionName(section.displayName);
  if (rawSec !== disp && section.department && student.department) {
    if (
      String(student.department).toUpperCase().trim() !==
      String(section.department).toUpperCase().trim()
    ) {
      return false;
    }
  }

  // Strictly match academic year whenever section specifies a year
  if (section.year) {
    if (!student.year) return false;
    if (!yearMatches(student.year, section.year)) return false;
  }
  return true;
}

export function attendanceMatchesSection(record, section) {
  if (!record || !section) return false;
  if (!sectionNameMatches(record.section, section)) return false;
  if (section.year && record.year && !yearMatches(record.year, section.year)) {
    return false;
  }
  return true;
}

export function getSubjectsFromTimetableForTeacher(teacher, timetable) {
  if (!teacher || !timetable) return [];
  const tIds = new Set(
    [teacher.id, teacher.uid, teacher.collegeId].filter(Boolean).map((v) => String(v).trim())
  );
  const tName = (teacher.name || '').toLowerCase().trim();
  const subjects = new Set();

  Object.values(timetable).forEach((entry) => {
    if (Array.isArray(entry)) {
      entry.forEach((cell) => {
        if (!cell) return;
        const matchId = cell.teacherId && tIds.has(String(cell.teacherId).trim());
        const matchName = cell.teacherName && tName && cell.teacherName.toLowerCase().trim() === tName;
        if ((matchId || matchName) && cell.subject) {
          subjects.add(cell.subject);
        }
      });
    } else if (entry && typeof entry === 'object') {
      const matchId = entry.teacherId && tIds.has(String(entry.teacherId).trim());
      const matchName = entry.teacherName && tName && entry.teacherName.toLowerCase().trim() === tName;
      if ((matchId || matchName) && entry.subject) {
        subjects.add(entry.subject);
      }
    }
  });

  return Array.from(subjects);
}

/**
 * Determine whether `teacher` is assigned to a specific `section` (+ academic year)
 * and return the subjects they teach specifically in THIS section/year.
 */
export function getTeacherSectionAllocation(teacher, section, timetable = null) {
  if (!teacher || !section) return { assigned: false, subjects: [], source: null };

  const ttSubjects = getSubjectsFromTimetableForTeacher(teacher, timetable);

  if (Array.isArray(teacher.sectionAllocations)) {
    const matchedAllocs = teacher.sectionAllocations.filter((alloc) => {
      if (!alloc) return false;
      if (alloc.sectionId && section.id && alloc.sectionId === section.id) return true;
      if (!sectionNameMatches(alloc.section || alloc.sectionLetter, section)) return false;
      if (section.year && alloc.year) {
        return yearMatches(alloc.year, section.year);
      }
      return !section.year;
    });

    if (matchedAllocs.length > 0 || ttSubjects.length > 0) {
      const subjSet = new Set(ttSubjects);
      matchedAllocs.forEach((a) => {
        (a.subjects || []).forEach((s) => s && subjSet.add(s));
      });
      return {
        assigned: true,
        subjects: Array.from(subjSet),
        source: matchedAllocs.length > 0 ? 'allocation' : 'timetable',
      };
    }

    return { assigned: false, subjects: [], source: null };
  }

  // Legacy teacher docs (no structured sectionAllocations yet):
  // 1. Timetable match for this exact section+year is always authoritative.
  if (ttSubjects.length > 0) {
    return {
      assigned: true,
      subjects: ttSubjects,
      source: 'timetable',
    };
  }

  // 2. Explicit sectionId match on assignedSectionIds
  if (Array.isArray(teacher.assignedSectionIds) && section.id) {
    if (teacher.assignedSectionIds.includes(section.id)) {
      const fallbackSubjs = teacher.assignedSubjects?.length
        ? teacher.assignedSubjects
        : teacher.subject
        ? [teacher.subject]
        : [];
      return { assigned: true, subjects: fallbackSubjs, source: 'legacy_id' };
    }
    return { assigned: false, subjects: [], source: null };
  }

  // 3. Explicit section+year tag (e.g. "CSE-A (3rd Year)") or teacher with explicit matching year
  const secs = Array.isArray(teacher.assignedSections) ? teacher.assignedSections : [];
  if (secs.length === 0) {
    // Unassigned teachers must NEVER auto-inherit sections just by department
    return { assigned: false, subjects: [], source: null };
  }

  const explicitYearLabel = `${section.displayName} (${section.year})`.toUpperCase();
  const hasExplicitYearTag = secs.some(
    (s) => String(s || '').toUpperCase().trim() === explicitYearLabel
  );
  const hasMatchingTeacherYear =
    teacher.year && section.year && yearMatches(teacher.year, section.year) &&
    secs.some((s) => sectionNameMatches(s, section));

  if (hasExplicitYearTag || hasMatchingTeacherYear) {
    const fallbackSubjs = teacher.assignedSubjects?.length
      ? teacher.assignedSubjects
      : teacher.subject
      ? [teacher.subject]
      : [];
    return { assigned: true, subjects: fallbackSubjs, source: 'legacy_year' };
  }

  // Un-yeared bare labels (e.g. ['A'] or ['CSE-A']) do not auto-assign across specific years
  return { assigned: false, subjects: [], source: null };
}

/**
 * Summarize structured sectionAllocations into Firestore fields while keeping legacy fields synced.
 */
export function buildTeacherAllocationPayload(sectionAllocations = [], defaultSubjects = []) {
  const cleaned = (sectionAllocations || [])
    .filter((a) => a && (a.sectionId || a.section))
    .map((a) => ({
      sectionId: a.sectionId || '',
      section: a.section || '',
      year: a.year || '',
      department: a.department || '',
      subjects: Array.from(new Set((a.subjects || []).map((s) => String(s).trim()).filter(Boolean))),
    }));

  const assignedSectionIds = Array.from(new Set(cleaned.map((a) => a.sectionId).filter(Boolean)));
  const assignedSections = Array.from(new Set(cleaned.map((a) => a.section).filter(Boolean)));

  const subjSet = new Set();
  cleaned.forEach((a) => a.subjects.forEach((s) => subjSet.add(s)));
  if (subjSet.size === 0 && defaultSubjects.length > 0) {
    defaultSubjects.forEach((s) => s && subjSet.add(String(s).trim()));
  }
  const assignedSubjects = Array.from(subjSet);

  return {
    sectionAllocations: cleaned,
    assignedSectionIds,
    assignedSections,
    assignedSubjects,
    subject: assignedSubjects[0] || 'Operating Systems',
  };
}
