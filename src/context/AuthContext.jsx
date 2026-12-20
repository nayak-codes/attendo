import React, { createContext, useContext, useState, useEffect } from 'react';
import { db, collection, doc, query, where, getDocs, addDoc, deleteDoc, onSnapshot, writeBatch } from '../firebase';

const TENANT_COLLECTIONS = [
  'users',
  'students',
  'sections',
  'timetables',
  'collegeConfig',
  'sessions',
  'attendance',
  'attendanceSessions',
  'notifications',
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

const normalizeCollegeRecord = (raw) => {
  const code = (raw.code || '').trim().toUpperCase();
  return {
    ...raw,
    code,
    name: (raw.name || '').trim(),
    city: (raw.city || '').trim(),
  };
};

const matchesUserInCollege = (data, upperId, targetCollege) => {
  const cId = (data.collegeId || '').toUpperCase().trim();
  const rNo = (data.rollNo || '').toUpperCase().trim();
  const docCol = (data.collegeCode || data.selectedCollegeCode || '').toUpperCase().trim();
  return Boolean(targetCollege) && docCol === targetCollege && (cId === upperId || rNo === upperId);
};

const DEFAULT_AUTH_CONTEXT = {
  user: null,
  login: async () => ({ success: false, error: 'Authentication service not ready.' }),
  logout: () => {},
  colleges: [],
  addCollege: async () => ({ success: false, error: 'Authentication service not ready.' }),
  deleteCollege: async () => ({ success: false, error: 'Authentication service not ready.' }),
  authLoading: false,
  authError: '',
  theme: 'light',
  toggleTheme: () => {},
};

const AuthContext = import.meta.hot?.data?.AuthContext || createContext(DEFAULT_AUTH_CONTEXT);
if (import.meta.hot) {
  import.meta.hot.data.AuthContext = AuthContext;
}
export const useAuth = () => useContext(AuthContext) || DEFAULT_AUTH_CONTEXT;

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [colleges, setColleges] = useState([]);
  const [collegesLoaded, setCollegesLoaded] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('smart_attendance_theme') || 'light';
    } catch (e) {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    try {
      localStorage.setItem('smart_attendance_theme', nextTheme);
    } catch (e) {}
    document.documentElement.setAttribute('data-theme', nextTheme);
  };

  // Real-time listener for Colleges list
  useEffect(() => {
    // Restore saved session on mount
    try {
      const savedUser = localStorage.getItem('smart_attendance_user');
      if (savedUser) {
        const parsed = JSON.parse(savedUser);
        if (parsed && typeof parsed === 'object' && parsed.role) {
          setUser(parsed);
        } else {
          localStorage.removeItem('smart_attendance_user');
        }
      }
    } catch (e) {
      console.warn('Failed to restore user session:', e);
      try { localStorage.removeItem('smart_attendance_user'); } catch (_) {}
    }

    try {
      const unsub = onSnapshot(collection(db, 'colleges'), (snapshot) => {
        const fetchedColleges = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        const map = new Map();
        fetchedColleges.forEach(fc => {
          const normalized = normalizeCollegeRecord(fc);
          if (normalized.code) map.set(normalized.code, normalized);
        });
        setColleges(Array.from(map.values()));
        setCollegesLoaded(true);
      }, (err) => {
        console.warn('Firestore colleges subscription error:', err.message);
      });
      return () => unsub();
    } catch (e) {
      console.warn('Colleges snapshot error:', e);
    }
  }, []);

  // Auto-clear stale cached college sessions if their college no longer exists
  useEffect(() => {
    if (!collegesLoaded || !user || user.role === 'superadmin') return;
    const userCol = (user.selectedCollegeCode || user.collegeCode || '').trim().toUpperCase();
    const exists = Boolean(userCol) && colleges.some((c) => (c.code || '').trim().toUpperCase() === userCol);
    if (!exists) {
      setUser(null);
      try { localStorage.removeItem('smart_attendance_user'); } catch (e) {}
    }
  }, [collegesLoaded, colleges, user]);

  const addCollege = async (collegeData) => {
    const { adminId, adminPassword, ...colInfo } = collegeData;
    const cleanCode = (colInfo.code || '').trim().toUpperCase();
    const cleanName = (colInfo.name || '').trim();
    const cleanCity = (colInfo.city || '').trim();
    const finalAdminId = (adminId || `${cleanCode}-ADMIN`).trim();
    const finalAdminPass = (adminPassword || '').trim();
    const normalizedColInfo = {
      ...colInfo,
      code: cleanCode,
      name: cleanName,
      city: cleanCity,
      serverUrl: `${cleanCode.toLowerCase()}.smartattendance.edu`,
    };

    try {
      // 1. Save college to /colleges
      const docRef = await addDoc(collection(db, 'colleges'), {
        ...normalizedColInfo,
        adminId: finalAdminId,
        adminPassword: finalAdminPass,
        status: 'Active',
        createdAt: new Date().toISOString()
      });

      // 2. Register College Admin user in /users
      await addDoc(collection(db, 'users'), {
        collegeId: finalAdminId,
        password: finalAdminPass,
        name: `${cleanName} Admin`,
        role: 'admin',
        collegeCode: cleanCode,
        createdAt: new Date().toISOString()
      });

      const newCol = { id: docRef.id, ...normalizedColInfo, adminId: finalAdminId, adminPassword: finalAdminPass, status: 'Active' };
      setColleges(prev => {
        const map = new Map();
        [...prev, newCol].forEach(c => {
          const codeKey = (c.code || '').trim().toUpperCase();
          if (codeKey) map.set(codeKey, { ...c, code: codeKey });
        });
        return Array.from(map.values());
      });
      return { success: true, id: docRef.id };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const deleteCollege = async (collegeId, collegeCode) => {
    try {
      const targetCode = (collegeCode || '').trim().toUpperCase();
      if (collegeId && !String(collegeId).startsWith('col_')) {
        await deleteDoc(doc(db, 'colleges', collegeId));
      }
      if (targetCode) {
        // Delete matching /colleges docs (including whitespace/case variants) and tenant records
        const colSnap = await getDocs(collection(db, 'colleges'));
        const colRefs = colSnap.docs
          .filter((d) => (d.data().code || '').trim().toUpperCase() === targetCode)
          .map((d) => d.ref);
        for (let i = 0; i < colRefs.length; i += 400) {
          const batch = writeBatch(db);
          colRefs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
          await batch.commit();
        }
        for (const colName of TENANT_COLLECTIONS) {
          const snap = await getDocs(query(collection(db, colName), where('collegeCode', '==', targetCode)));
          for (let i = 0; i < snap.docs.length; i += 400) {
            const batch = writeBatch(db);
            snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
            await batch.commit();
          }
        }
      }
      setColleges((prev) =>
        prev.filter((c) => {
          const sameId = collegeId && c.id === collegeId;
          const sameCode = targetCode && (c.code || '').trim().toUpperCase() === targetCode;
          return !sameId && !sameCode;
        })
      );
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const login = async (collegeId, password, role, selectedCollegeCode) => {
    setAuthLoading(true);
    setAuthError('');

    // Handle Super Admin
    if (role === 'superadmin' || collegeId.toUpperCase() === 'SUPERADMIN') {
      if (password === 'superadmin123') {
        const superUser = {
          id: 'SUPERADMIN',
          uid: 'SUPERADMIN',
          name: 'Platform Super Admin',
          role: 'superadmin',
        };
        setUser(superUser);
        try { localStorage.setItem('smart_attendance_user', JSON.stringify(superUser)); } catch (e) {}
        setAuthLoading(false);
        return { success: true, user: superUser };
      } else {
        setAuthLoading(false);
        return { success: false, error: 'Invalid Super Admin Password' };
      }
    }

    const cleanId = (collegeId || '').trim();
    const cleanPass = (password || '').trim();
    const upperId = cleanId.toUpperCase();
    const targetCollege = (selectedCollegeCode || '').toUpperCase().trim();

    try {
      const q = query(
        collection(db, 'users'),
        where('role', '==', role)
      );
      const snapshot = await getDocs(q);

      if (!snapshot.empty) {
        const matchedDoc = snapshot.docs.find((d) => matchesUserInCollege(d.data(), upperId, targetCollege));

        if (matchedDoc) {
          const userData = matchedDoc.data();
          const uid = matchedDoc.id;

          if (userData.password !== cleanPass) {
            setAuthLoading(false);
            return { success: false, error: 'Wrong password' };
          }

          const userObj = {
            ...userData,
            uid,
            id: uid,
            role,
            selectedCollegeCode: targetCollege || userData.collegeCode || ''
          };
          setUser(userObj);
          try { localStorage.setItem('smart_attendance_user', JSON.stringify(userObj)); } catch (e) {}
          setAuthLoading(false);
          return { success: true, user: userObj };
        }
      }

      // Check across roles if role differs on stored doc
      const qAll = query(collection(db, 'users'));
      const allSnapshot = await getDocs(qAll);
      const matchedDocAnyRole = allSnapshot.docs.find((d) => matchesUserInCollege(d.data(), upperId, targetCollege));

      if (matchedDocAnyRole) {
        const userData = matchedDocAnyRole.data();
        const uid = matchedDocAnyRole.id;
        const actualRole = userData.role || role;

        if (actualRole !== role) {
          setAuthLoading(false);
          if (actualRole === 'student') {
            return { success: false, error: 'Student accounts sign in via the Knapsack Mobile App.' };
          }
          return { success: false, error: 'Account exists under a different role.' };
        }

        if (userData.password !== cleanPass) {
          setAuthLoading(false);
          return { success: false, error: 'Wrong password' };
        }

        const userObj = {
          ...userData,
          uid,
          id: uid,
          role: actualRole,
          selectedCollegeCode: targetCollege || userData.collegeCode || ''
        };
        setUser(userObj);
        try { localStorage.setItem('smart_attendance_user', JSON.stringify(userObj)); } catch (e) {}
        setAuthLoading(false);
        return { success: true, user: userObj };
      }

      setAuthLoading(false);
      return { success: false, error: 'Account not found. Contact your College Head or HOD.' };
    } catch (err) {
      setAuthLoading(false);
      return { success: false, error: 'Unable to verify credentials: ' + err.message };
    }
  };

  const logout = () => {
    setUser(null);
    setAuthError('');
    try { localStorage.removeItem('smart_attendance_user'); } catch (e) {}
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, colleges, addCollege, deleteCollege, authLoading, authError, theme, toggleTheme }}>
      {children}
    </AuthContext.Provider>
  );
};

