import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { getInitials, getAvatarColor } from '../mockData';
import './StudentCard.css';

const StudentCard = ({ student, status, onToggle, index }) => {
  const isPresent = status === 'present';
  const [c1, c2] = getAvatarColor(student.id);
  const initials = getInitials(student.name);

  return (
    <motion.div
      className={`student-card ${isPresent ? 'present' : 'absent'}`}
      onClick={() => onToggle(student.id)}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: Math.min(index * 0.02, 0.25) }}
      whileTap={{ scale: 0.98 }}
      layout
    >
      <div className={`card-status-bar ${isPresent ? 'bar-present' : 'bar-absent'}`} />

      <div className="card-top-row">
        <span className="card-id">{student.rollNo}</span>
        <div className={`status-badge ${isPresent ? 'badge-present' : 'badge-absent'}`}>
          {isPresent ? <Check size={12} /> : <X size={12} />}
          <span>{isPresent ? 'P' : 'A'}</span>
        </div>
      </div>

      <div className="card-avatar-wrapper">
        <AnimatePresence mode="wait">
          <motion.div
            key={status}
            className={`card-avatar ${isPresent ? 'avatar-present' : 'avatar-absent'}`}
            style={{
              background: isPresent
                ? `linear-gradient(135deg, ${c1}, ${c2})`
                : 'linear-gradient(135deg, #991b1b, #b91c1c)',
            }}
            initial={{ opacity: 0.6 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0.6 }}
            transition={{ duration: 0.15 }}
          >
            {student.photo ? (
              <img src={student.photo} alt={student.name} className="avatar-photo" />
            ) : (
              <span className="avatar-initials">{initials}</span>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="card-info">
        <h3 className="card-name">{student.name}</h3>
        <p className="card-dept">
          {student.department} • Year {student.year}
        </p>
      </div>

      <p className="card-tap-hint">
        {isPresent ? 'Click to mark absent' : 'Click to mark present'}
      </p>
    </motion.div>
  );
};

export default StudentCard;
