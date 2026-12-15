import React, { createContext, useContext, useState, useEffect } from 'react';
import { db, collection, doc, query, where, getDocs, addDoc, deleteDoc, onSnapshot } from '../firebase';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [colleges, setColleges] = useState([]);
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
        setUser(JSON.parse(savedUser));
      }
    } catch (e) {
      console.warn('Failed to restore user session:', e);
    }

    try {
      const unsub = onSnapshot(collection(db, 'colleges'), (snapshot) => {
        const fetchedColleges = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        const map = new Map();
        fetchedColleges.forEach(fc => {
          if (fc.code) map.set(fc.code.toUpperCase(), fc);
        });
        setColleges(Array.from(map.values()));
      }, (err) => {
        console.warn('Firestore colleges subscription error:', err.message);
      });
      return () => unsub();
    } catch (e) {
      console.warn('Colleges snapshot error:', e);
    }
  }, []);

  const addCollege = async (collegeData) => {
    const { adminId, adminPassword, ...colInfo } = collegeData;
    const finalAdminId = adminId || `${colInfo.code}-ADMIN`;
    const finalAdminPass = adminPassword || '';

    try {
      // 1. Save college to /colleges
      const docRef = await addDoc(collection(db, 'colleges'), {
        ...colInfo,
        adminId: finalAdminId,
        adminPassword: finalAdminPass,
        status: 'Active',
        createdAt: new Date().toISOString()
      });

      // 2. Register College Admin user in /users
      await addDoc(collection(db, 'users'), {
        collegeId: finalAdminId,
        password: finalAdminPass,
        name: `${colInfo.name} Admin`,
        role: 'admin',
        collegeCode: colInfo.code,
        createdAt: new Date().toISOString()
      });

      const newCol = { id: docRef.id, ...colInfo, adminId: finalAdminId, adminPassword: finalAdminPass, status: 'Active' };
      setColleges(prev => {
        const map = new Map();
        [...prev, newCol].forEach(c => {
          if (c.code) map.set(c.code.toUpperCase(), c);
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
      if (collegeId && !String(collegeId).startsWith('col_')) {
        await deleteDoc(doc(db, 'colleges', collegeId));
      }
      // Also delete any duplicate /colleges docs matching this code cleanly
      if (collegeCode) {
        const snap = await getDocs(
          query(collection(db, 'colleges'), where('code', '==', collegeCode.toUpperCase()))
        );
        await Promise.all(snap.docs.map((d) => deleteDoc(doc(db, 'colleges', d.id))));
      }
      setColleges((prev) =>
        prev.filter((c) => {
          const sameId = collegeId && c.id === collegeId;
          const sameCode =
            collegeCode && (c.code || '').toUpperCase() === collegeCode.toUpperCase();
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
        const matchedDoc = snapshot.docs.find(d => {
          const data = d.data();
          const cId = (data.collegeId || '').toUpperCase().trim();
          const rNo = (data.rollNo || '').toUpperCase().trim();
          const docCol = (data.collegeCode || '').toUpperCase().trim();
          const colOk = !targetCollege || !docCol || docCol === targetCollege;
          return colOk && (cId === upperId || rNo === upperId);
        });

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
      const matchedDocAnyRole = allSnapshot.docs.find(d => {
        const data = d.data();
        const cId = (data.collegeId || '').toUpperCase().trim();
        const rNo = (data.rollNo || '').toUpperCase().trim();
        const docCol = (data.collegeCode || '').toUpperCase().trim();
        const colOk = !targetCollege || !docCol || docCol === targetCollege;
        return colOk && (cId === upperId || rNo === upperId);
      });

      if (matchedDocAnyRole) {
        const userData = matchedDocAnyRole.data();
        const uid = matchedDocAnyRole.id;
        const actualRole = userData.role || role;

        if (actualRole !== role) {
          setAuthLoading(false);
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

