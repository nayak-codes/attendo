import React, { useState } from 'react';
import { Check, Plus, BookOpen, Calendar, AlertCircle } from 'lucide-react';
import './FacultySectionAllocator.css';

const FacultySectionAllocator = ({
  sections = [],
  allocations = [],
  onChange,
  subjectOptions = [],
  legacyAssignedSections = null,
}) => {
  const [customSubjectMap, setCustomSubjectMap] = useState({});

  const isSectionSelected = (sec) =>
    allocations.some((a) =>
      a.sectionId && sec.id
        ? a.sectionId === sec.id
        : a.section === sec.displayName && a.year === sec.year
    );

  const toggleSection = (sec) => {
    if (isSectionSelected(sec)) {
      onChange(
        allocations.filter((a) =>
          a.sectionId && sec.id
            ? a.sectionId !== sec.id
            : !(a.section === sec.displayName && a.year === sec.year)
        )
      );
    } else {
      onChange([
        ...allocations,
        {
          sectionId: sec.id || '',
          section: sec.displayName || '',
          year: sec.year || '',
          department: sec.department || '',
          subjects: [subjectOptions[0] || 'Operating Systems'],
        },
      ]);
    }
  };

  const toggleSubjectForSection = (allocIndex, subj) => {
    const next = allocations.map((item, idx) => {
      if (idx !== allocIndex) return item;
      const exists = (item.subjects || []).includes(subj);
      const nextSubjects = exists
        ? item.subjects.filter((s) => s !== subj)
        : [...(item.subjects || []), subj];
      return { ...item, subjects: nextSubjects };
    });
    onChange(next);
  };

  const addCustomSubjectForSection = (allocIndex, key) => {
    const raw = (customSubjectMap[key] || '').trim();
    if (!raw) return;
    const next = allocations.map((item, idx) => {
      if (idx !== allocIndex) return item;
      const curr = item.subjects || [];
      if (curr.includes(raw)) return item;
      return { ...item, subjects: [...curr, raw] };
    });
    onChange(next);
    setCustomSubjectMap((prev) => ({ ...prev, [key]: '' }));
  };

  return (
    <div className="fsa-wrapper">
      {Array.isArray(legacyAssignedSections) &&
        legacyAssignedSections.length > 0 &&
        allocations.length === 0 && (
          <div className="fsa-legacy-note">
            <AlertCircle size={14} />
            <span>
              Previously stored un-yeared tag ({legacyAssignedSections.join(', ')}). Select exact Section &amp; Academic Year below.
            </span>
          </div>
        )}

      <div className="fsa-block">
        <label className="fsa-label">
          Select Sections &amp; Academic Year (Leave unselected if not assigned)
        </label>

        {sections.length === 0 ? (
          <div className="fsa-empty">
            No sections created yet. Add sections first in the Sections tab, or leave empty to register unassigned.
          </div>
        ) : (
          <div className="fsa-sec-chips">
            {sections.map((sec) => {
              const selected = isSectionSelected(sec);
              return (
                <button
                  key={sec.id || `${sec.displayName}_${sec.year}`}
                  type="button"
                  className={`fsa-sec-chip ${selected ? 'selected' : ''}`}
                  onClick={() => toggleSection(sec)}
                >
                  {selected ? <Check size={13} /> : <Plus size={13} />}
                  <span className="fsa-sec-name">{sec.displayName}</span>
                  <span className="fsa-sec-year">{sec.year}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {allocations.length > 0 && (
        <div className="fsa-alloc-list">
          {allocations.map((alloc, allocIndex) => {
            const key = alloc.sectionId || `${alloc.section}_${alloc.year}_${allocIndex}`;
            const selectedSubjs = alloc.subjects || [];
            const combinedChoices = Array.from(
              new Set([...subjectOptions, ...selectedSubjs])
            );

            return (
              <div key={key} className="fsa-alloc-card">
                <div className="fsa-alloc-head">
                  <div className="fsa-alloc-title">
                    <Calendar size={13} />
                    <strong>{alloc.section}</strong>
                    <span className="fsa-alloc-yr-pill">{alloc.year || 'All'}</span>
                  </div>
                  <span className="fsa-alloc-count">
                    {selectedSubjs.length} subject{selectedSubjs.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="fsa-subj-chips">
                  {combinedChoices.map((subj) => {
                    const active = selectedSubjs.includes(subj);
                    return (
                      <button
                        key={subj}
                        type="button"
                        className={`fsa-subj-chip ${active ? 'active' : ''}`}
                        onClick={() => toggleSubjectForSection(allocIndex, subj)}
                      >
                        {active ? <Check size={11} /> : <Plus size={11} />}
                        <span>{subj}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="fsa-custom-row">
                  <input
                    type="text"
                    className="fsa-custom-input"
                    placeholder={`Add subject for ${alloc.section} (${alloc.year})...`}
                    value={customSubjectMap[key] || ''}
                    onChange={(e) =>
                      setCustomSubjectMap((prev) => ({ ...prev, [key]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomSubjectForSection(allocIndex, key);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="fsa-custom-btn"
                    onClick={() => addCustomSubjectForSection(allocIndex, key)}
                  >
                    <BookOpen size={12} />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default FacultySectionAllocator;
