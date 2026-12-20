import React from 'react';
import { Check, X } from 'lucide-react';
import { getInitials, getAvatarColor } from '../mockData';
import './StudentCard.css';

const formatYearLabel = (yr) => {
  const clean = String(yr || '').trim();
  if (!clean) return '';
  return /year/i.test(clean) ? clean : `Year ${clean}`;
};

const StudentCard = ({
  student,
  status,
  onToggle,
  recentHistory = [],
  compact = false,
}) => {
  const isPresent = status === 'present';
  const [c1, c2] = getAvatarColor(student.id || student.rollNo);
  const initials = getInitials(student.name);
  const yearLabel = formatYearLabel(student.year);
  const metaText = [student.department, yearLabel].filter(Boolean).join(' • ');

  return (
    <button
      type="button"
      className={`student-card ${isPresent ? 'present' : 'absent'} ${compact ? 'is-compact' : ''}`}
      onClick={() => onToggle(student.id)}
      aria-pressed={!isPresent}
    >
      <div className="sc-head">
        <span className="card-id">{student.rollNo || student.collegeId}</span>
        <span className={`status-badge ${isPresent ? 'badge-present' : 'badge-absent'}`}>
          {isPresent ? <Check size={12} strokeWidth={2.6} /> : <X size={12} strokeWidth={2.6} />}
          <span>{isPresent ? 'Present' : 'Absent'}</span>
        </span>
      </div>

      <div className="sc-identity">
        <div
          className={`sc-avatar ${isPresent ? '' : 'is-absent'}`}
          style={{
            background: isPresent
              ? `linear-gradient(135deg, ${c1}, ${c2})`
              : 'linear-gradient(135deg, #b91c1c, #dc2626)',
          }}
        >
          {student.photo ? (
            <img src={student.photo} alt={student.name} className="avatar-photo" />
          ) : (
            <span className="avatar-initials">{initials}</span>
          )}
        </div>

        <div className="sc-name-col">
          <div className="card-name" title={student.name}>
            {student.name}
          </div>
          {metaText ? <div className="card-dept">{metaText}</div> : null}
        </div>
      </div>

      {recentHistory.length > 0 && (
        <div
          className="sc-history-row"
          title="Recent class attendance (Green check = Present, X = Absent)"
        >
          <span className="sc-history-lbl">Recent</span>
          <div className="card-recent-row">
            {recentHistory.map((h) => (
              <div key={h.date} className="card-recent-col">
                <span className="card-recent-day">{h.dayLabel}</span>
                <span className={`card-recent-circle circle-${h.status}`}>
                  {h.status === 'present' ? (
                    <Check size={10} strokeWidth={3} />
                  ) : h.status === 'absent' ? (
                    'X'
                  ) : h.status === 'partial' ? (
                    '~'
                  ) : (
                    '–'
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </button>
  );
};

export default StudentCard;
