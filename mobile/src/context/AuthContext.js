import React, { createContext, useContext, useState, useEffect } from 'react';
import { db, collection, doc, addDoc, deleteDoc, getDocs, query, where, onSnapshot, writeBatch } from '../firebase/firebaseConfig';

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
import { loginUser } from '../firebase/authService';
import { getUserSession, saveUserSession, clearUserSession } from '../utils/storage';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [colleges, setColleges] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Restore saved session on launch asynchronously via AsyncStorage
    const restoreUserSession = async () => {
      try {
        const saved = await getUserSession();
        if (saved) {
          setUser(saved);
        }
      } catch (e) {
        console.warn('Failed to restore mobile session:', e);
      }
    };
    restoreUserSession();

    try {
      const unsub = onSnapshot(collection(db, 'colleges'), (snapshot) => {
        const fetched = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        const map = new Map();
        fetched.forEach(f => {
          const normalized = normalizeCollegeRecord(f);
          if (normalized.code) map.set(normalized.code, normalized);
        });
        setColleges(Array.from(map.values()));
      }, err => {
        console.warn('Colleges snapshot error in mobile:', err.message);
      });
      return () => unsub();
    } catch (e) {
      console.warn('Mobile colleges sub error:', e);
    }
  }, []);

  useEffect(() => {
    if (!user?.uid || user.role === 'superadmin') return undefined;
    const userDocRef = doc(db, 'users', user.uid);
    const unsub = onSnapshot(
      userDocRef,
      (snap) => {
        if (!snap.exists()) return;
        const freshData = snap.data();
        setUser((prev) => {
          if (!prev || prev.uid !== snap.id) return prev;
          const merged = {
            ...prev,
            ...freshData,
            uid: snap.id,
            id: snap.id,
            role: freshData.role || prev.role,
            selectedCollegeCode: prev.selectedCollegeCode || freshData.collegeCode || '',
          };
          saveUserSession(merged).catch(() => {});
          return merged;
        });
      },
      (err) => {
        console.warn('Live user profile sync error:', err.message);
      }
    );
    return () => unsub();
  }, [user?.uid, user?.role]);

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
      const docRef = await addDoc(collection(db, 'colleges'), {
        ...normalizedColInfo,
        adminId: finalAdminId,
        adminPassword: finalAdminPass,
        status: 'Active',
        createdAt: new Date().toISOString()
      });

      // Also register College Admin in /users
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
    } catch (e) {
      return { success: false, error: e.message };
    }
  };

  const deleteCollege = async (collegeId, collegeCode) => {
    try {
      const targetCode = (collegeCode || '').trim().toUpperCase();
      if (collegeId && !String(collegeId).startsWith('col_')) {
        await deleteDoc(doc(db, 'colleges', collegeId));
      }
      if (targetCode) {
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
    setLoading(true);

    // Super Admin login check
    if (role === 'superadmin' || collegeId.toUpperCase() === 'SUPERADMIN') {
      if (password === 'superadmin123') {
        const superUser = {
          uid: 'SUPERADMIN',
          collegeId: 'SUPERADMIN',
          name: 'Platform Super Admin (Owner)',
          role: 'superadmin',
        };
        setUser(superUser);
        await saveUserSession(superUser);
        setLoading(false);
        return { success: true, user: superUser };
      } else {
        setLoading(false);
        return { success: false, error: 'Wrong Super Admin Password' };
      }
    }

    try {
      const result = await loginUser(collegeId, password, role, selectedCollegeCode);
      if (result.success) {
        const u = {
          ...result.user,
          role,
          selectedCollegeCode: selectedCollegeCode || result.user.collegeCode || ''
        };
        setUser(u);
        await saveUserSession(u);
        return { success: true, user: u };
      }
      return { success: false, error: result.error };
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setUser(null);
    await clearUserSession();
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, colleges, addCollege, deleteCollege, loading }}>
      {children}
    </AuthContext.Provider>
  );
};
