import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import HeaderBar from '../components/HeaderBar';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function SuperAdminDashboardScreen({ onNavigate }) {
  const insets = useSafeAreaInsets();
  const { logout, colleges, addCollege, deleteCollege } = useAuth();
  const { colors } = useTheme();
  const [searchTerm, setSearchTerm] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newCol, setNewCol] = useState({
    name: '',
    code: '',
    city: '',
    adminId: '',
    adminPassword: '',
    studentsCount: '',
    teachersCount: '',
  });

  const normalizedSearch = searchTerm.toLowerCase();
  const filteredColleges = colleges.filter(
    (c) =>
      (c.name || '').toLowerCase().includes(normalizedSearch) ||
      (c.code || '').toLowerCase().includes(normalizedSearch) ||
      (c.city || '').toLowerCase().includes(normalizedSearch)
  );

  const totalStudents = colleges.reduce((acc, c) => acc + (Number(c.studentsCount) || 0), 0);
  const totalTeachers = colleges.reduce((acc, c) => acc + (Number(c.teachersCount) || 0), 0);

  const handleAddCollege = async () => {
    const cleanName = newCol.name.trim();
    const cleanCode = newCol.code.trim().toUpperCase();
    const cleanCity = newCol.city.trim();
    const cleanAdminId = newCol.adminId.trim();
    const cleanPass = newCol.adminPassword.trim();

    if (!cleanName || !cleanCode || !cleanCity || !cleanAdminId || !cleanPass) {
      Alert.alert('Missing Fields', 'Fill in Name, Code, City, Admin ID, and Password.');
      return;
    }

    setSubmitting(true);
    const payload = {
      name: cleanName,
      code: cleanCode,
      city: cleanCity,
      adminId: cleanAdminId,
      adminPassword: cleanPass,
      studentsCount: Number(newCol.studentsCount) || 0,
      teachersCount: Number(newCol.teachersCount) || 0,
      plan: 'Enterprise',
      serverUrl: `${cleanCode.toLowerCase()}.smartattendance.edu`,
      createdAt: new Date().toISOString(),
    };

    const res = await addCollege(payload);
    setSubmitting(false);

    if (res.success) {
      setModalVisible(false);
      setNewCol({
        name: '',
        code: '',
        city: '',
        adminId: '',
        adminPassword: '',
        studentsCount: '',
        teachersCount: '',
      });
      Alert.alert('Provisioned', `${payload.name} (${payload.adminId}) added.`);
    }
  };

  const handleDeleteCollege = (college) => {
    Alert.alert(
      'Remove College',
      `Remove "${college.name}" (${college.code})? It will no longer appear on Login or Super Admin.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await deleteCollege(college.id, college.code);
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
      <HeaderBar
        subtitle="Platform"
        onLogout={() => {
          logout();
          onNavigate('Login');
        }}
      />

      <ScrollView
        style={styles.scrollContent}
        contentContainerStyle={[
          styles.scrollContainer,
          { paddingBottom: Math.max(insets.bottom + 24, 40) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>Colleges</Text>
          <View style={[styles.statsRow, { borderTopColor: colors.borderSubtle }]}>
            <View style={styles.statCol}>
              <Text style={[styles.metricVal, { color: colors.accentBlue }]}>{colleges.length}</Text>
              <Text style={[styles.metricLbl, { color: colors.textMuted }]}>Colleges</Text>
            </View>
            <View style={[styles.vDivider, { backgroundColor: colors.borderSubtle }]} />
            <View style={styles.statCol}>
              <Text style={[styles.metricVal, { color: colors.textPrimary }]}>
                {totalStudents.toLocaleString()}
              </Text>
              <Text style={[styles.metricLbl, { color: colors.textMuted }]}>Students</Text>
            </View>
            <View style={[styles.vDivider, { backgroundColor: colors.borderSubtle }]} />
            <View style={styles.statCol}>
              <Text style={[styles.metricVal, { color: colors.textPrimary }]}>
                {totalTeachers.toLocaleString()}
              </Text>
              <Text style={[styles.metricLbl, { color: colors.textMuted }]}>Faculty</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.addBtn, { backgroundColor: colors.accentBlue }]}
          onPress={() => setModalVisible(true)}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text style={styles.addBtnText}>Add College</Text>
        </TouchableOpacity>

        <View
          style={[
            styles.searchWrap,
            { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
          ]}
        >
          <Ionicons name="search-outline" size={16} color={colors.textMuted} />
          <TextInput
            style={[styles.searchInput, { color: colors.textPrimary }]}
            placeholder="Search colleges..."
            placeholderTextColor={colors.textMuted}
            value={searchTerm}
            onChangeText={setSearchTerm}
          />
        </View>

        {filteredColleges.map((c) => (
          <View
            key={c.id || c.code}
            style={[
              styles.collegeCard,
              { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
            ]}
          >
            <View style={styles.cardTop}>
              <View style={[styles.codeTag, { backgroundColor: colors.accentBlueGlow }]}>
                <Text style={[styles.codeTagText, { color: colors.accentBlue }]}>{c.code}</Text>
              </View>
              <View style={styles.cardTopRight}>
                <Text style={[styles.statusActive, { color: colors.present }]}>Active</Text>
                <TouchableOpacity
                  onPress={() => handleDeleteCollege(c)}
                  style={[styles.deleteBtn, { backgroundColor: colors.absentBg }]}
                  accessibilityLabel={`Remove ${c.code}`}
                >
                  <Ionicons name="trash-outline" size={14} color={colors.absent} />
                </TouchableOpacity>
              </View>
            </View>

            <Text style={[styles.collegeName, { color: colors.textPrimary }]}>{c.name}</Text>
            <Text style={[styles.collegeCity, { color: colors.textMuted }]}>
              {c.city || '—'} • {Number(c.studentsCount || 0).toLocaleString()} students •{' '}
              {Number(c.teachersCount || 0).toLocaleString()} faculty
            </Text>
          </View>
        ))}
      </ScrollView>

      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBackdrop }]}>
          <ScrollView contentContainerStyle={styles.modalScrollWrap} keyboardShouldPersistTaps="handled">
            <View style={[styles.modalCard, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Add College</Text>

              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Name</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder="Vasavi College of Engineering"
                placeholderTextColor={colors.textMuted}
                value={newCol.name}
                onChangeText={(text) => setNewCol({ ...newCol, name: text })}
              />

              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Code</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder="VCE"
                placeholderTextColor={colors.textMuted}
                value={newCol.code}
                onChangeText={(text) => setNewCol({ ...newCol, code: text.toUpperCase() })}
              />

              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>City</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder="Hyderabad"
                placeholderTextColor={colors.textMuted}
                value={newCol.city}
                onChangeText={(text) => setNewCol({ ...newCol, city: text })}
              />

              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Admin ID</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder="VCE-ADMIN"
                placeholderTextColor={colors.textMuted}
                value={newCol.adminId}
                onChangeText={(text) => setNewCol({ ...newCol, adminId: text })}
                autoCapitalize="characters"
              />

              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Admin Password</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle, color: colors.textPrimary }]}
                placeholder="Password"
                placeholderTextColor={colors.textMuted}
                value={newCol.adminPassword}
                onChangeText={(text) => setNewCol({ ...newCol, adminPassword: text })}
                secureTextEntry
              />

              <View style={styles.modalActions}>
                <TouchableOpacity style={[styles.cancelBtn, { backgroundColor: colors.bgGlass }]} onPress={() => setModalVisible(false)}>
                  <Text style={[styles.cancelText, { color: colors.textSecondary }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.submitBtn, { backgroundColor: colors.accentBlue }]} onPress={handleAddCollege} disabled={submitting}>
                  {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitText}>Save</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { flex: 1 },
  scrollContainer: { padding: 16, gap: 12 },

  card: { borderRadius: 16, padding: 16, borderWidth: 1 },
  headerTitle: { fontSize: 19, fontWeight: '800' },
  statsRow: { flexDirection: 'row', alignItems: 'center', marginTop: 14, paddingTop: 14, borderTopWidth: 1 },
  statCol: { flex: 1, alignItems: 'center' },
  metricVal: { fontSize: 18, fontWeight: '800' },
  metricLbl: { fontSize: 11, marginTop: 2 },
  vDivider: { width: 1, height: 24 },

  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 13,
  },
  addBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },

  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13 },

  collegeCard: { borderRadius: 14, padding: 14, borderWidth: 1 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardTopRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  deleteBtn: { width: 28, height: 28, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  codeTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7 },
  codeTagText: { fontWeight: '800', fontSize: 12 },
  statusActive: { fontSize: 12, fontWeight: '700' },
  collegeName: { fontSize: 15, fontWeight: '700', marginBottom: 3 },
  collegeCity: { fontSize: 12 },

  modalOverlay: { flex: 1, justifyContent: 'center' },
  modalScrollWrap: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  modalCard: { borderRadius: 18, padding: 20, borderWidth: 1 },
  modalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 8 },
  inputLabel: { fontSize: 12, fontWeight: '600', marginBottom: 5, marginTop: 10 },
  modalInput: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  cancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  cancelText: { fontSize: 13, fontWeight: '700' },
  submitBtn: { flex: 1.5, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  submitText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});
