// Shared academic configuration defaults (zero demo users/colleges in production)

export const MOCK_STUDENTS = [];
export const MOCK_COLLEGES = [];
export const MOCK_USERS = {
  superadmins: [],
  admins: [],
  teachers: [],
  students: [],
};

export const MOCK_SUBJECTS = [
  'Data Structures',
  'DBMS',
  'Operating Systems',
  'Computer Networks',
  'Software Engineering',
];

export const MOCK_SESSIONS = [
  'Session 1 (9:00 AM)',
  'Session 2 (10:00 AM)',
  'Session 3 (11:00 AM)',
  'Session 4 (12:00 PM)',
  'Session 5 (2:00 PM)',
  'Session 6 (3:00 PM)',
];

export const MOCK_SECTIONS = ['A', 'B', 'C', 'D'];
export const MOCK_YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];
export const MOCK_ATTENDANCE_HISTORY = {};

export const getInitials = (name) => {
  if (!name) return 'U';
  return name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);
};

export const getAvatarColor = (id) => {
  const colors = [
    ['#4f8ef7', '#8b5cf6'],
    ['#06b6d4', '#4f8ef7'],
    ['#10b981', '#06b6d4'],
    ['#f59e0b', '#ef4444'],
    ['#8b5cf6', '#ec4899'],
    ['#ec4899', '#f59e0b'],
  ];
  const index = Math.abs(parseInt(String(id || '0').replace(/\D/g, ''), 10) || 0) % colors.length;
  return colors[index];
};
