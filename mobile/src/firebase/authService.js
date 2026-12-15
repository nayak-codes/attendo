/**
 * authService.js
 * Authenticates users strictly against the Firestore /users collection.
 */
import { db, collection, query, where, getDocs } from './firebaseConfig';

export async function loginUser(collegeId, password, role, selectedCollegeCode = '') {
  const cleanId = (collegeId || '').trim();
  const cleanPass = (password || '').trim();
  const upperId = cleanId.toUpperCase();
  const targetCollege = (selectedCollegeCode || '').toUpperCase().trim();

  try {
    const usersRef = collection(db, 'users');

    // 1. Try querying by role first
    const qRole = query(usersRef, where('role', '==', role));
    const snapshot = await getDocs(qRole);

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
          return { success: false, error: 'Wrong password' };
        }

        return {
          success: true,
          user: { ...userData, uid, id: uid, role },
        };
      }
    }

    // 2. Query across all users in selected institution if role differs
    const qAll = query(usersRef);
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
        return { success: false, error: 'Account exists under a different role.' };
      }

      if (userData.password !== cleanPass) {
        return { success: false, error: 'Wrong password' };
      }

      return {
        success: true,
        user: { ...userData, uid, id: uid, role: actualRole },
      };
    }

    return { success: false, error: 'Invalid College ID or Role' };
  } catch (err) {
    return { success: false, error: 'Authentication service error: ' + err.message };
  }
}
