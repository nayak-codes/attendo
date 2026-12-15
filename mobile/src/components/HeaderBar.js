import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  Modal, ScrollView, TextInput, ActivityIndicator, Alert, Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { loginUser } from '../firebase/authService';

const AVATAR_COLORS = [
  '#1D4ED8', '#4F46E5', '#059669', '#D97706', '#DC2626', '#0284C7', '#7C3AED',
];

export default function HeaderBar({
  title,
  subtitle,
  onLogout,
  linkedProfiles,
  activeProfileId,
  onSwitchProfile,
  onAddProfile,
  onRemoveProfile,
}) {
  const insets = useSafeAreaInsets();
  const { user, colleges } = useAuth();
  const { themeMode, toggleTheme, colors } = useTheme();

  const handleLogout = () => {
    Alert.alert(
      'Sign Out',
      'Sign out of Knapsack?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: () => onLogout && onLogout(),
        },
      ],
      { cancelable: true }
    );
  };

  const [showSwitcher, setShowSwitcher] = useState(false);
  const [showLoginForm, setShowLoginForm] = useState(false);
  const [selectedCollegeCode, setSelectedCollegeCode] = useState(user?.selectedCollegeCode || '');
  const [loginId, setLoginId] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  const isStudent = user?.role === 'student';
  const activeProfile = linkedProfiles?.find((p) => p.id === activeProfileId);
  const displayName = activeProfile ? activeProfile.name : user?.name || 'User';
  const displayInitial = displayName.charAt(0).toUpperCase();
  const activeIndex = activeProfile ? Math.max(0, linkedProfiles.indexOf(activeProfile)) : 0;
  const avatarColor = AVATAR_COLORS[activeIndex % AVATAR_COLORS.length];
  const collegeCode = user?.selectedCollegeCode || user?.collegeCode || '';

  const resetLoginForm = () => {
    setLoginId('');
    setLoginPass('');
    setLoginError('');
    setShowPass(false);
    setSelectedCollegeCode(user?.selectedCollegeCode || '');
  };

  const handleLoginAndAdd = async () => {
    if (!loginId.trim() || !loginPass.trim()) {
      setLoginError('Enter Roll Number and Password.');
      return;
    }
    if (!selectedCollegeCode) {
      setLoginError('Select a college.');
      return;
    }
    if (linkedProfiles?.find((p) => p.rollNo === loginId.trim() || p.collegeId === loginId.trim())) {
      setLoginError('Profile already linked.');
      return;
    }
    setLoginLoading(true);
    setLoginError('');
    try {
      const result = await loginUser(loginId.trim(), loginPass.trim(), 'student');
      if (result.success) {
        const friendUser = result.user;
        const newProfile = {
          id: Date.now().toString(),
          name: friendUser.name || loginId.trim(),
          rollNo: friendUser.rollNo || friendUser.collegeId || loginId.trim(),
          collegeId: friendUser.collegeId || loginId.trim(),
          dept: friendUser.department || 'CSE',
          year: friendUser.year || '3rd Year',
          section: friendUser.section || 'A',
          collegeCode: selectedCollegeCode,
          uid: friendUser.uid,
        };
        onAddProfile && onAddProfile(newProfile);
        resetLoginForm();
        setShowLoginForm(false);
      } else {
        setLoginError(result.error || 'Invalid credentials.');
      }
    } catch (e) {
      setLoginError('Unable to sign in. Try again.');
    } finally {
      setLoginLoading(false);
    }
  };

  return (
    <>
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(insets.top + 8, 14),
            backgroundColor: colors.bgSecondary,
            borderBottomColor: colors.borderSubtle,
          },
        ]}
      >
        {/* Left: Compact Brand + Single Short Subtitle */}
        <View style={styles.brandRow}>
          <Image
            source={require('../../assets/app_logo.png')}
            style={styles.logoBoxImage}
            resizeMode="contain"
          />
          <View style={styles.brandTextWrap}>
            <Text style={[styles.brandTitle, { color: colors.textPrimary }]} numberOfLines={1}>
              {title || (
                <>
                  Knap<Text style={{ color: colors.accentBlue }}>sack</Text>
                </>
              )}
            </Text>
            {subtitle || collegeCode ? (
              <Text style={[styles.brandSubtitle, { color: colors.textMuted }]} numberOfLines={1}>
                {[subtitle, collegeCode].filter(Boolean).join(' • ')}
              </Text>
            ) : null}
          </View>
        </View>

        {/* Right: Clean Actions (Never clips left title) */}
        <View style={styles.userRow}>
          <TouchableOpacity
            style={[styles.iconBtn, { backgroundColor: colors.bgGlass }]}
            onPress={toggleTheme}
            activeOpacity={0.7}
            accessibilityLabel="Toggle theme"
          >
            <Ionicons
              name={themeMode === 'dark' ? 'sunny-outline' : 'moon-outline'}
              size={17}
              color={colors.textSecondary}
            />
          </TouchableOpacity>

          {user && (
            <>
              {isStudent && linkedProfiles ? (
                <TouchableOpacity
                  style={[
                    styles.profileChip,
                    { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle },
                  ]}
                  onPress={() => setShowSwitcher(true)}
                  activeOpacity={0.8}
                  accessibilityLabel={`Switch profile (${displayName})`}
                >
                  <View style={[styles.chipAvatar, { backgroundColor: avatarColor }]}>
                    <Text style={styles.chipAvatarText}>{displayInitial}</Text>
                    <View style={[styles.activeDot, { borderColor: colors.bgSecondary }]} />
                  </View>
                  <Ionicons name="chevron-down" size={12} color={colors.textMuted} />
                </TouchableOpacity>
              ) : null}

              {onLogout && (
                <TouchableOpacity
                  style={[styles.iconBtn, { backgroundColor: colors.absentBg }]}
                  onPress={handleLogout}
                  activeOpacity={0.75}
                  accessibilityLabel="Sign out"
                >
                  <Ionicons name="log-out-outline" size={17} color={colors.absent} />
                </TouchableOpacity>
              )}
            </>
          )}
        </View>
      </View>

      {/* Profile Switcher Sheet */}
      <Modal
        visible={showSwitcher}
        animationType="slide"
        transparent={true}
        onRequestClose={() => {
          setShowSwitcher(false);
          setShowLoginForm(false);
          resetLoginForm();
        }}
      >
        <TouchableOpacity
          style={[styles.modalBackdrop, { backgroundColor: colors.overlayBackdrop }]}
          activeOpacity={1}
          onPress={() => {
            setShowSwitcher(false);
            setShowLoginForm(false);
            resetLoginForm();
          }}
        />
        <View
          style={[
            styles.switcherSheet,
            {
              backgroundColor: colors.bgSecondary,
              borderColor: colors.borderSubtle,
              paddingBottom: Math.max(insets.bottom + 20, 30),
            },
          ]}
        >
          <View style={[styles.handleBar, { backgroundColor: colors.borderStrong }]} />

          {!showLoginForm ? (
            <>
              <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>Accounts</Text>
              <Text style={[styles.sheetSub, { color: colors.textMuted }]}>
                Switch between linked student accounts
              </Text>

              <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
                {linkedProfiles &&
                  linkedProfiles.map((profile, idx) => {
                    const isActive = profile.id === activeProfileId;
                    const pColor = AVATAR_COLORS[idx % AVATAR_COLORS.length];
                    const isMe = profile.id === 'self';
                    return (
                      <TouchableOpacity
                        key={profile.id}
                        style={[
                          styles.profileListRow,
                          { borderBottomColor: colors.borderSubtle },
                          isActive && { backgroundColor: colors.accentBlueGlow, borderRadius: 12 },
                        ]}
                        onPress={() => {
                          onSwitchProfile && onSwitchProfile(profile.id);
                          setShowSwitcher(false);
                        }}
                        activeOpacity={0.8}
                      >
                        <View style={[styles.switcherAvatar, { backgroundColor: pColor }]}>
                          <Text style={styles.switcherAvatarText}>
                            {profile.name.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.switcherName, { color: colors.textPrimary }]}>
                            {profile.name}
                          </Text>
                          <Text style={[styles.switcherRoll, { color: colors.textMuted }]}>
                            {profile.rollNo} • Sec {profile.section}
                          </Text>
                        </View>
                        {isActive ? (
                          <Ionicons name="checkmark-circle" size={22} color={colors.accentBlue} />
                        ) : (
                          !isMe && (
                            <TouchableOpacity
                              style={[styles.removeBtn, { backgroundColor: colors.absentBg }]}
                              onPress={() =>
                                Alert.alert('Remove Account', `Remove ${profile.name}?`, [
                                  { text: 'Cancel', style: 'cancel' },
                                  {
                                    text: 'Remove',
                                    style: 'destructive',
                                    onPress: () => onRemoveProfile && onRemoveProfile(profile.id),
                                  },
                                ])
                              }
                            >
                              <Ionicons name="close" size={14} color={colors.absent} />
                            </TouchableOpacity>
                          )
                        )}
                      </TouchableOpacity>
                    );
                  })}
              </ScrollView>

              <TouchableOpacity
                style={[
                  styles.addBtn,
                  { borderColor: colors.accentBlueBorder, backgroundColor: colors.accentBlueGlow },
                ]}
                onPress={() => {
                  setShowLoginForm(true);
                  setLoginError('');
                }}
                activeOpacity={0.85}
              >
                <Ionicons name="person-add-outline" size={17} color={colors.accentBlue} />
                <Text style={[styles.addBtnText, { color: colors.accentBlue }]}>
                  Add Student Account
                </Text>
              </TouchableOpacity>
            </>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <TouchableOpacity
                style={styles.backLinkRow}
                onPress={() => {
                  setShowLoginForm(false);
                  resetLoginForm();
                }}
              >
                <Ionicons name="arrow-back" size={17} color={colors.accentBlue} />
                <Text style={{ fontSize: 13, color: colors.accentBlue, fontWeight: '700' }}>
                  Back
                </Text>
              </TouchableOpacity>

              <Text style={[styles.sheetTitle, { color: colors.textPrimary, marginBottom: 14 }]}>
                Link Student Account
              </Text>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
                {(colleges || []).map((c) => {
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
                    >
                      <Text
                        style={[
                          styles.pillCode,
                          { color: isSelected ? colors.accentBlue : colors.textPrimary },
                        ]}
                      >
                        {c.code}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View
                style={[
                  styles.inputWrapper,
                  { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle },
                ]}
              >
                <Ionicons name="person-outline" size={17} color={colors.textMuted} style={styles.inputIcon} />
                <TextInput
                  value={loginId}
                  onChangeText={(v) => {
                    setLoginId(v);
                    setLoginError('');
                  }}
                  placeholder="Roll Number"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="characters"
                  style={[styles.inputText, { color: colors.textPrimary }]}
                />
              </View>

              <View
                style={[
                  styles.inputWrapper,
                  { backgroundColor: colors.bgPrimary, borderColor: colors.borderSubtle },
                ]}
              >
                <Ionicons name="lock-closed-outline" size={17} color={colors.textMuted} style={styles.inputIcon} />
                <TextInput
                  value={loginPass}
                  onChangeText={(v) => {
                    setLoginPass(v);
                    setLoginError('');
                  }}
                  placeholder="Password"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry={!showPass}
                  style={[styles.inputText, { color: colors.textPrimary, flex: 1 }]}
                />
                <TouchableOpacity onPress={() => setShowPass((v) => !v)} style={{ padding: 4 }}>
                  <Ionicons
                    name={showPass ? 'eye-off-outline' : 'eye-outline'}
                    size={17}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>
              </View>

              {loginError ? (
                <Text style={[styles.errorText, { color: colors.absent }]}>{loginError}</Text>
              ) : null}

              <TouchableOpacity
                style={[
                  styles.loginBtn,
                  { backgroundColor: loginLoading ? colors.textMuted : colors.accentBlue },
                ]}
                onPress={handleLoginAndAdd}
                disabled={loginLoading}
                activeOpacity={0.85}
              >
                {loginLoading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.loginBtnText}>Link Account</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          )}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  logoBoxImage: { width: 34, height: 34, borderRadius: 9 },
  brandTextWrap: { flex: 1, minWidth: 0 },
  brandTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  brandSubtitle: { fontSize: 11, fontWeight: '500', marginTop: 1 },

  userRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 4,
    paddingRight: 7,
    paddingVertical: 4,
    borderRadius: 18,
    borderWidth: 1,
  },
  chipAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  chipAvatarText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  activeDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#10B981',
    borderWidth: 1.5,
    position: 'absolute',
    bottom: -1,
    right: -1,
  },

  modalBackdrop: { flex: 1 },
  switcherSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    maxHeight: '82%',
  },
  handleBar: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 14 },
  sheetTitle: { fontSize: 18, fontWeight: '800', marginBottom: 2 },
  sheetSub: { fontSize: 12, marginBottom: 14 },

  profileListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    paddingHorizontal: 8,
    marginBottom: 4,
  },
  switcherAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switcherAvatarText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  switcherName: { fontSize: 14, fontWeight: '700' },
  switcherRoll: { fontSize: 12, marginTop: 1 },
  removeBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
    marginTop: 12,
  },
  addBtnText: { fontSize: 13, fontWeight: '700' },

  backLinkRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 12 },
  collegePill: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 8,
  },
  pillCode: { fontSize: 13, fontWeight: '700' },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  inputIcon: { marginRight: 9 },
  inputText: { flex: 1, paddingVertical: 11, fontSize: 14 },
  errorText: { fontSize: 12, fontWeight: '600', marginBottom: 10 },
  loginBtn: { borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 4 },
  loginBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
});
