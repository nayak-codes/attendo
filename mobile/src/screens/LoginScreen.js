import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
  Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

const ROLE_OPTIONS = [
  { id: 'student', label: 'Student' },
  { id: 'teacher', label: 'Faculty' },
  { id: 'admin', label: 'Admin' },
];

const INFO_CONTENT = {
  terms: {
    title: 'Terms of Use',
    body: 'Knapsack is provided for authorized campus attendance and timetable access. Please keep your institutional credentials private.',
  },
  privacy: {
    title: 'Privacy Policy',
    body: 'Knapsack stores only the institutional ID, attendance records, and timetable data needed for your campus account.',
  },
  support: {
    title: 'Help',
    body: 'Need a password reset or roster update? Contact your department coordinator or college administrator.',
  },
};

export default function LoginScreen({ onNavigate }) {
  const insets = useSafeAreaInsets();
  const { colleges, login } = useAuth();
  const { colors, themeMode, toggleTheme } = useTheme();

  const [loginMode, setLoginMode] = useState('college');
  const [selectedCollegeCode, setSelectedCollegeCode] = useState('');
  const [role, setRole] = useState('student');
  const [collegeId, setCollegeId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [infoModalKey, setInfoModalKey] = useState(null);

  useEffect(() => {
    if (colleges.length === 0) {
      if (selectedCollegeCode) setSelectedCollegeCode('');
      return;
    }
    if (!colleges.some((c) => c.code === selectedCollegeCode)) {
      setSelectedCollegeCode(colleges[0].code);
    }
  }, [colleges, selectedCollegeCode]);

  const handleLogin = async () => {
    setLoading(true);
    setError('');

    try {
      if (loginMode === 'superadmin') {
        if (!password.trim()) {
          setError('Enter your Super Admin password.');
          return;
        }
        const result = await login('SUPERADMIN', password.trim(), 'superadmin');
        if (result.success) {
          onNavigate('SuperAdminDashboard');
        } else {
          setError(result.error || 'Authentication failed.');
        }
        return;
      }

      if (!selectedCollegeCode) {
        setError('No college selected. Add a college from Platform Admin first.');
        return;
      }

      if (!collegeId.trim() || !password.trim()) {
        setError('Enter both ID and password.');
        return;
      }

      const result = await login(collegeId.trim(), password.trim(), role, selectedCollegeCode);
      if (result.success) {
        const dest =
          role === 'admin'
            ? 'AdminDashboard'
            : role === 'teacher'
            ? 'TeacherDashboard'
            : 'StudentDashboard';
        onNavigate(dest);
      } else {
        setError(result.error || 'Invalid credentials. Please try again.');
      }
    } catch (err) {
      setError('Connection failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRoleSelect = (selectedRole) => {
    setError('');
    if (selectedRole === 'superadmin') {
      setLoginMode('superadmin');
    } else {
      setLoginMode('college');
      setRole(selectedRole);
    }
  };

  const roleIdLabel =
    role === 'teacher' ? 'Faculty ID' : role === 'admin' ? 'Admin ID' : 'Roll Number';

  const roleIdPlaceholder =
    role === 'teacher'
      ? `${selectedCollegeCode || 'COL'}-T-001`
      : role === 'admin'
      ? `${selectedCollegeCode || 'COL'}-ADMIN`
      : `${selectedCollegeCode || 'COL'}2101`;

  const activeInfo = infoModalKey ? INFO_CONTENT[infoModalKey] : null;

  return (
    <KeyboardAvoidingView
      style={[styles.screenContainer, { backgroundColor: colors.bgPrimary }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 12}
    >
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top + 8, 16) }]}>
        <View />
        <TouchableOpacity
          style={[styles.themeBtn, { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle }]}
          onPress={toggleTheme}
          activeOpacity={0.75}
          accessibilityLabel="Toggle color theme"
        >
          <Ionicons
            name={themeMode === 'dark' ? 'sunny-outline' : 'moon-outline'}
            size={18}
            color={colors.textSecondary}
          />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.contentContainer,
          { paddingBottom: Math.max(insets.bottom + 36, 48) },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.brandBox}>
          <Image
            source={require('../../assets/app_logo.png')}
            style={styles.logoImage}
            resizeMode="contain"
          />
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            Knap<Text style={{ color: colors.accentBlue }}>sack</Text>
          </Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            Smart Campus Attendance
          </Text>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
          ]}
        >
          <View style={styles.cardHeaderRow}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
              {loginMode === 'superadmin' ? 'Platform Admin' : 'Sign in'}
            </Text>
            {loginMode === 'superadmin' && (
              <TouchableOpacity
                style={styles.backToCollegeBtn}
                onPress={() => {
                  setLoginMode('college');
                  setError('');
                }}
              >
                <Ionicons name="arrow-back" size={14} color={colors.accentBlue} />
                <Text style={[styles.backToCollegeText, { color: colors.accentBlue }]}>
                  College Login
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {loginMode === 'college' ? (
            <>
              <View style={[styles.roleSegmentWrap, { backgroundColor: colors.bgGlass }]}>
                {ROLE_OPTIONS.map((item) => {
                  const isActive = role === item.id;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[
                        styles.roleSegmentBtn,
                        isActive && {
                          backgroundColor: colors.bgCard,
                          shadowColor: '#0F172A',
                          shadowOffset: { width: 0, height: 1 },
                          shadowOpacity: 0.08,
                          shadowRadius: 3,
                          elevation: 2,
                        },
                      ]}
                      onPress={() => handleRoleSelect(item.id)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.roleSegmentText,
                          { color: isActive ? colors.textPrimary : colors.textMuted },
                          isActive && { fontWeight: '700' },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.label, { color: colors.textSecondary }]}>College</Text>
              {colleges.length === 0 ? (
                <View
                  style={[
                    styles.collegeEmptyBox,
                    { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle },
                  ]}
                >
                  <Ionicons name="business-outline" size={16} color={colors.textMuted} />
                  <Text style={[styles.collegeEmptyText, { color: colors.textMuted }]}>
                    No colleges provisioned yet. Use Platform Admin below to add one.
                  </Text>
                </View>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.collegeScroll}
                >
                  {colleges.map((c) => {
                    const isSelected = selectedCollegeCode === c.code;
                    return (
                      <TouchableOpacity
                        key={c.code}
                        style={[
                          styles.collegePill,
                          {
                            backgroundColor: isSelected ? colors.accentBlueGlow : colors.bgPrimary,
                            borderColor: isSelected ? colors.accentBlue : colors.borderSubtle,
                          },
                        ]}
                        onPress={() => setSelectedCollegeCode(c.code)}
                        activeOpacity={0.75}
                      >
                        <Text
                          style={[
                            styles.collegePillCode,
                            { color: isSelected ? colors.accentBlue : colors.textPrimary },
                          ]}
                        >
                          {c.code}
                        </Text>
                        <Text style={[styles.collegePillCity, { color: colors.textMuted }]} numberOfLines={1}>
                          {c.city}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              <Text style={[styles.label, { color: colors.textSecondary }]}>{roleIdLabel}</Text>
              <View
                style={[
                  styles.inputWrapper,
                  { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle },
                ]}
              >
                <TextInput
                  style={[styles.input, { color: colors.textPrimary }]}
                  placeholder={roleIdPlaceholder}
                  placeholderTextColor={colors.textMuted}
                  value={collegeId}
                  onChangeText={(v) => {
                    setCollegeId(v);
                    if (error) setError('');
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            </>
          ) : (
            <>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Admin ID</Text>
              <View
                style={[
                  styles.inputWrapper,
                  { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle },
                ]}
              >
                <TextInput
                  style={[styles.input, { color: colors.accentPurple, fontWeight: '700' }]}
                  value="SUPERADMIN"
                  editable={false}
                />
              </View>
            </>
          )}

          <Text style={[styles.label, { color: colors.textSecondary }]}>Password</Text>
          <View
            style={[
              styles.inputWrapper,
              { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle },
            ]}
          >
            <TextInput
              style={[styles.input, { color: colors.textPrimary }]}
              placeholder="Enter password"
              placeholderTextColor={colors.textMuted}
              secureTextEntry={!showPassword}
              value={password}
              onChangeText={(v) => {
                setPassword(v);
                if (error) setError('');
              }}
            />
            <TouchableOpacity
              onPress={() => setShowPassword(!showPassword)}
              style={styles.eyeBtn}
              accessibilityLabel="Toggle password visibility"
            >
              <Ionicons
                name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                size={18}
                color={colors.textMuted}
              />
            </TouchableOpacity>
          </View>

          {error ? (
            <Text style={[styles.errorText, { color: colors.absent }]}>{error}</Text>
          ) : null}

          <TouchableOpacity
            style={[
              styles.submitBtn,
              {
                backgroundColor:
                  loginMode === 'superadmin' ? colors.accentPurple : colors.accentBlue,
              },
            ]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitBtnText}>Sign In</Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.footerContainer}>
          <View style={styles.footerLinksRow}>
            <TouchableOpacity onPress={() => setInfoModalKey('terms')}>
              <Text style={[styles.footerLinkText, { color: colors.textMuted }]}>Terms</Text>
            </TouchableOpacity>
            <Text style={[styles.footerDot, { color: colors.textMuted }]}>•</Text>
            <TouchableOpacity onPress={() => setInfoModalKey('privacy')}>
              <Text style={[styles.footerLinkText, { color: colors.textMuted }]}>Privacy</Text>
            </TouchableOpacity>
            <Text style={[styles.footerDot, { color: colors.textMuted }]}>•</Text>
            <TouchableOpacity onPress={() => setInfoModalKey('support')}>
              <Text style={[styles.footerLinkText, { color: colors.textMuted }]}>Help</Text>
            </TouchableOpacity>
            {loginMode === 'college' && (
              <>
                <Text style={[styles.footerDot, { color: colors.textMuted }]}>•</Text>
                <TouchableOpacity onPress={() => handleRoleSelect('superadmin')}>
                  <Text style={[styles.footerLinkText, { color: colors.textMuted }]}>
                    Super Admin
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={!!activeInfo}
        animationType="fade"
        transparent
        onRequestClose={() => setInfoModalKey(null)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlayBackdrop }]}>
          <View
            style={[
              styles.infoModalCard,
              { backgroundColor: colors.bgCard, borderColor: colors.borderSubtle },
            ]}
          >
            <Text style={[styles.infoModalTitle, { color: colors.textPrimary }]}>
              {activeInfo?.title}
            </Text>
            <Text style={[styles.infoModalBody, { color: colors.textSecondary }]}>
              {activeInfo?.body}
            </Text>
            <TouchableOpacity
              style={[styles.infoConfirmBtn, { backgroundColor: colors.accentBlue }]}
              onPress={() => setInfoModalKey(null)}
            >
              <Text style={styles.infoConfirmText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screenContainer: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 4,
  },
  themeBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollView: { flex: 1 },
  contentContainer: {
    paddingHorizontal: 20,
    paddingTop: 18,
    alignItems: 'center',
  },
  brandBox: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logoImage: {
    width: 60,
    height: 60,
    borderRadius: 15,
    marginBottom: 10,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
    fontWeight: '500',
  },
  card: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  backToCollegeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  backToCollegeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  roleSegmentWrap: {
    flexDirection: 'row',
    borderRadius: 11,
    padding: 3,
    marginBottom: 14,
  },
  roleSegmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  roleSegmentText: {
    fontSize: 13,
    fontWeight: '600',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 6,
  },
  collegeScroll: {
    marginBottom: 10,
  },
  collegeEmptyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 10,
  },
  collegeEmptyText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  collegePill: {
    borderWidth: 1.5,
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 8,
    minWidth: 88,
  },
  collegePillCode: {
    fontSize: 13,
    fontWeight: '800',
  },
  collegePillCity: {
    fontSize: 11,
    marginTop: 1,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  input: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 15,
  },
  eyeBtn: {
    padding: 6,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 10,
  },
  submitBtn: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  footerContainer: {
    marginTop: 22,
    alignItems: 'center',
  },
  footerLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  footerLinkText: {
    fontSize: 12,
    fontWeight: '600',
  },
  footerDot: {
    fontSize: 12,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  infoModalCard: {
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
  },
  infoModalTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 8,
  },
  infoModalBody: {
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 16,
  },
  infoConfirmBtn: {
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  infoConfirmText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
