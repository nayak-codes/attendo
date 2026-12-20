import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  Modal, ScrollView, TextInput, ActivityIndicator, Alert, Image, Animated, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useAttendance } from '../context/AttendanceContext';
import { useTheme } from '../context/ThemeContext';
import { loginUser } from '../firebase/authService';

const formatLocalYYYYMMDD = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const formatNotifTimestamp = (notif) => {
  const ms =
    notif?.createdAtMs ||
    (typeof notif?.createdAt?.toMillis === 'function' ? notif.createdAt.toMillis() : 0);
  if (ms > 0) {
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    const d = new Date(ms);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }
  const rawDate = String(notif?.date || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    const now = new Date();
    if (rawDate === formatLocalYYYYMMDD(now)) return 'Today';
    const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (rawDate === formatLocalYYYYMMDD(yest)) return 'Yesterday';
    const [yy, mm, dd] = rawDate.split('-').map(Number);
    const parsed = new Date(yy, mm - 1, dd);
    return parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }
  return rawDate || 'Today';
};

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
  extraNotifications = [],
  onNotificationPress,
  showNotificationBell,
}) {
  const insets = useSafeAreaInsets();
  const { user, colleges } = useAuth();
  const {
    notifications: firestoreNotifs = [],
    readLocalAlertIds = [],
    markNotificationRead,
    markAllNotificationsRead,
  } = useAttendance() || {};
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
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifFilter, setNotifFilter] = useState('all');
  const [showLoginForm, setShowLoginForm] = useState(false);
  const [selectedCollegeCode, setSelectedCollegeCode] = useState(user?.selectedCollegeCode || '');
  const [loginId, setLoginId] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [bellRingAnim] = useState(() => new Animated.Value(0));
  const [badgePulseAnim] = useState(() => new Animated.Value(1));
  const prevUnreadCountRef = useRef(0);

  const actorRole = String(user?.role || '').toLowerCase();
  const isStudent = actorRole === 'student';
  const canShowNotifs =
    typeof showNotificationBell === 'boolean'
      ? showNotificationBell
      : Boolean(user && (isStudent || actorRole === 'teacher'));

  const allNotifications = useMemo(() => {
    const readLocalSet = new Set(readLocalAlertIds || []);
    const map = new Map();

    (extraNotifications || []).forEach((item) => {
      if (!item || !item.id) return;
      map.set(item.id, {
        ...item,
        isLocal: true,
        read: Boolean(item.read) || readLocalSet.has(item.id),
      });
    });

    (firestoreNotifs || []).forEach((item) => {
      if (!item || !item.id) return;
      if (!map.has(item.id)) {
        map.set(item.id, {
          ...item,
          isLocal: false,
          read: Boolean(item.read),
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => {
      if (Boolean(a.read) !== Boolean(b.read)) return a.read ? 1 : -1;
      const ma =
        a.createdAtMs ||
        (typeof a.createdAt?.toMillis === 'function' ? a.createdAt.toMillis() : 0) ||
        (a.date ? Date.parse(a.date) || 0 : 0);
      const mb =
        b.createdAtMs ||
        (typeof b.createdAt?.toMillis === 'function' ? b.createdAt.toMillis() : 0) ||
        (b.date ? Date.parse(b.date) || 0 : 0);
      return mb - ma;
    });
  }, [extraNotifications, firestoreNotifs, readLocalAlertIds]);

  const unreadNotifications = useMemo(
    () => allNotifications.filter((n) => !n.read),
    [allNotifications]
  );
  const unreadCount = unreadNotifications.length;
  const hasUrgentUnread = unreadNotifications.some(
    (n) => n.type === 'absent' || n.type === 'absent_alert' || n.type === 'low_attendance_alert'
  );
  const visibleNotifications = notifFilter === 'unread' ? unreadNotifications : allNotifications;

  useEffect(() => {
    const useNative = Platform.OS !== 'web';
    if (unreadCount > 0 && unreadCount >= prevUnreadCountRef.current) {
      bellRingAnim.stopAnimation();
      bellRingAnim.setValue(0);
      Animated.sequence([
        Animated.timing(bellRingAnim, { toValue: 1, duration: 90, useNativeDriver: useNative }),
        Animated.timing(bellRingAnim, { toValue: -1, duration: 110, useNativeDriver: useNative }),
        Animated.timing(bellRingAnim, { toValue: 0.75, duration: 100, useNativeDriver: useNative }),
        Animated.timing(bellRingAnim, { toValue: -0.5, duration: 90, useNativeDriver: useNative }),
        Animated.timing(bellRingAnim, { toValue: 0, duration: 90, useNativeDriver: useNative }),
      ]).start();
    }
    prevUnreadCountRef.current = unreadCount;

    badgePulseAnim.stopAnimation();
    if (unreadCount > 0) {
      const pulseLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(badgePulseAnim, { toValue: 1.15, duration: 850, useNativeDriver: useNative }),
          Animated.timing(badgePulseAnim, { toValue: 1, duration: 850, useNativeDriver: useNative }),
        ])
      );
      pulseLoop.start();
      return () => pulseLoop.stop();
    }
    badgePulseAnim.setValue(1);
    return undefined;
  }, [unreadCount, bellRingAnim, badgePulseAnim]);

  const bellRotation = bellRingAnim.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-16deg', '0deg', '16deg'],
  });

  const handleOpenNotifItem = (item) => {
    if (!item) return;
    if (!item.read && markNotificationRead) {
      markNotificationRead(item.id, Boolean(item.isLocal));
    }
    if (typeof item.onPress === 'function') {
      setShowNotifications(false);
      item.onPress();
    } else if (typeof onNotificationPress === 'function') {
      setShowNotifications(false);
      onNotificationPress(item);
    }
  };

  const handleMarkAllRead = () => {
    if (!markAllNotificationsRead) return;
    const localIds = allNotifications
      .filter((n) => n.isLocal && !n.read)
      .map((n) => n.id);
    markAllNotificationsRead(localIds);
  };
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
          {canShowNotifs && (
            <TouchableOpacity
              style={[
                styles.iconBtn,
                styles.notifBellBtn,
                unreadCount > 0
                  ? {
                      backgroundColor: hasUrgentUnread ? colors.absentBg : colors.accentBlueGlow,
                      borderColor: hasUrgentUnread ? colors.absentBorder : colors.accentBlueBorder,
                      borderWidth: 1,
                    }
                  : { backgroundColor: colors.bgGlass },
              ]}
              onPress={() => setShowNotifications(true)}
              activeOpacity={0.75}
              accessibilityLabel={`Notifications (${unreadCount} unread)`}
            >
              <Animated.View style={{ transform: [{ rotate: bellRotation }] }}>
                <Ionicons
                  name={unreadCount > 0 ? 'notifications' : 'notifications-outline'}
                  size={17}
                  color={
                    unreadCount > 0
                      ? hasUrgentUnread
                        ? colors.absent
                        : colors.accentBlue
                      : colors.textSecondary
                  }
                />
              </Animated.View>
              {unreadCount > 0 && (
                <Animated.View
                  style={[
                    styles.notifBadgePill,
                    {
                      backgroundColor: hasUrgentUnread ? colors.absent : colors.accentBlue,
                      borderColor: colors.bgSecondary,
                      transform: [{ scale: badgePulseAnim }],
                    },
                  ]}
                >
                  <Text style={styles.notifBadgeText}>
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </Text>
                </Animated.View>
              )}
            </TouchableOpacity>
          )}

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

      {/* Live Notifications Drawer */}
      <Modal
        visible={showNotifications}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowNotifications(false)}
      >
        <TouchableOpacity
          style={[styles.modalBackdrop, { backgroundColor: colors.overlayBackdrop }]}
          activeOpacity={1}
          onPress={() => setShowNotifications(false)}
        />
        <View
          style={[
            styles.notifSheet,
            {
              backgroundColor: colors.bgSecondary,
              borderColor: colors.borderSubtle,
              paddingBottom: Math.max(insets.bottom + 18, 26),
            },
          ]}
        >
          <View style={[styles.handleBar, { backgroundColor: colors.borderStrong }]} />

          <View style={styles.notifSheetHead}>
            <View style={styles.notifTitleWrap}>
              <Text style={[styles.sheetTitle, { color: colors.textPrimary, marginBottom: 0 }]}>
                Notifications
              </Text>
              <Text style={[styles.notifSubCount, { color: colors.textMuted }]}>
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
              </Text>
            </View>

            <View style={styles.notifHeadActions}>
              {unreadCount > 0 && (
                <TouchableOpacity
                  onPress={handleMarkAllRead}
                  style={styles.markAllBtn}
                  activeOpacity={0.7}
                >
                  <Ionicons name="checkmark-done-outline" size={14} color={colors.accentBlue} />
                  <Text style={[styles.markAllText, { color: colors.accentBlue }]}>
                    Mark all read
                  </Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={() => setShowNotifications(false)}
                style={[styles.notifCloseBtn, { backgroundColor: colors.bgGlass }]}
                activeOpacity={0.75}
              >
                <Ionicons name="close" size={16} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          <View
            style={[
              styles.notifFilterBar,
              { backgroundColor: colors.bgGlass, borderColor: colors.borderSubtle },
            ]}
          >
            {[
              { id: 'all', label: `All (${allNotifications.length})` },
              { id: 'unread', label: `Unread (${unreadCount})` },
            ].map((tab) => {
              const active = notifFilter === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  style={[
                    styles.notifFilterItem,
                    active && [styles.notifFilterActive, { backgroundColor: colors.bgCard }],
                  ]}
                  onPress={() => setNotifFilter(tab.id)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontWeight: active ? '700' : '600',
                      color: active ? colors.textPrimary : colors.textMuted,
                    }}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {visibleNotifications.length === 0 ? (
            <View style={styles.notifEmptyWrap}>
              <View style={[styles.notifEmptyIcon, { backgroundColor: colors.presentBg }]}>
                <Ionicons name="checkmark-done-circle-outline" size={30} color={colors.present} />
              </View>
              <Text style={[styles.notifEmptyTitle, { color: colors.textPrimary }]}>
                {notifFilter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
              </Text>
              <Text style={[styles.notifEmptySub, { color: colors.textMuted }]}>
                {isStudent
                  ? 'Absence alerts, faculty reminders, and live class updates appear here.'
                  : 'Open roll calls, today absentees, low-attendance alerts, and admin updates appear here.'}
              </Text>
            </View>
          ) : (
            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              <View style={styles.notifList}>
                {visibleNotifications.map((item) => {
                  const type = item.type || 'absent';
                  const isRed = type === 'absent' || type === 'absent_alert';
                  const isWarn = type === 'low_attendance_alert' || type === 'warning';
                  const isGreen = type === 'present' || type === 'safe';

                  const toneColor = isRed
                    ? colors.absent
                    : isWarn
                    ? colors.warning
                    : isGreen
                    ? colors.present
                    : colors.accentBlue;
                  const toneBg = isRed
                    ? colors.absentBg
                    : isWarn
                    ? colors.warningBg
                    : isGreen
                    ? colors.presentBg
                    : colors.accentBlueGlow;
                  const iconName = isRed
                    ? 'alert-circle-outline'
                    : isWarn
                    ? 'warning-outline'
                    : isGreen
                    ? 'shield-checkmark-outline'
                    : type === 'open_slot' || type === 'live'
                    ? 'radio-outline'
                    : 'notifications-outline';

                  const contextText =
                    item.context ||
                    [item.subject, item.section ? `Sec ${item.section}` : '']
                      .filter(Boolean)
                      .join(' • ');

                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[
                        styles.notifCard,
                        {
                          backgroundColor: item.read ? colors.bgPrimary : colors.bgCard,
                          borderColor: colors.borderSubtle,
                          borderLeftWidth: item.read ? 1 : 3.5,
                          borderLeftColor: item.read ? colors.borderSubtle : toneColor,
                        },
                      ]}
                      onPress={() => handleOpenNotifItem(item)}
                      activeOpacity={0.8}
                    >
                      <View style={[styles.notifIconBox, { backgroundColor: toneBg }]}>
                        <Ionicons name={iconName} size={17} color={toneColor} />
                      </View>

                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.notifCardTop}>
                          <Text
                            style={[styles.notifCardTitle, { color: colors.textPrimary }]}
                            numberOfLines={2}
                          >
                            {item.title || (isRed ? 'Attendance Alert' : 'Notification')}
                          </Text>
                          <View style={styles.notifMetaRight}>
                            {!item.read && (
                              <View style={[styles.unreadDot, { backgroundColor: toneColor }]} />
                            )}
                            <Text style={[styles.notifTimeText, { color: colors.textMuted }]}>
                              {formatNotifTimestamp(item)}
                            </Text>
                          </View>
                        </View>

                        {contextText ? (
                          <Text
                            style={[styles.notifContextText, { color: toneColor }]}
                            numberOfLines={1}
                          >
                            {contextText}
                          </Text>
                        ) : null}

                        <Text
                          style={[
                            styles.notifCardMsg,
                            { color: item.read ? colors.textMuted : colors.textSecondary },
                          ]}
                        >
                          {item.message}
                        </Text>

                        {(item.actionLabel || !item.read) && (
                          <View style={styles.notifCardFoot}>
                            {item.actionLabel ? (
                              <View style={styles.notifActionLink}>
                                <Text style={[styles.notifActionText, { color: colors.accentBlue }]}>
                                  {item.actionLabel}
                                </Text>
                                <Ionicons name="arrow-forward" size={12} color={colors.accentBlue} />
                              </View>
                            ) : (
                              <View />
                            )}

                            {!item.read && (
                              <TouchableOpacity
                                onPress={(e) => {
                                  if (e && typeof e.stopPropagation === 'function') {
                                    e.stopPropagation();
                                  }
                                  if (markNotificationRead) {
                                    markNotificationRead(item.id, Boolean(item.isLocal));
                                  }
                                }}
                                hitSlop={8}
                                style={styles.notifMarkReadInline}
                              >
                                <Text style={[styles.notifMarkReadText, { color: colors.textMuted }]}>
                                  Mark read
                                </Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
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
  notifBellBtn: {
    position: 'relative',
  },
  notifBadgePill: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    borderWidth: 1.5,
    paddingHorizontal: 3.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    lineHeight: 11,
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

  notifSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    maxHeight: '86%',
  },
  notifSheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  notifTitleWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  notifSubCount: {
    fontSize: 12,
    fontWeight: '600',
  },
  notifHeadActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 4,
    paddingVertical: 5,
  },
  markAllText: {
    fontSize: 12,
    fontWeight: '700',
  },
  notifCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifFilterBar: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 11,
    borderWidth: 1,
    gap: 4,
    marginBottom: 12,
  },
  notifFilterItem: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
  },
  notifFilterActive: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 1,
  },
  notifEmptyWrap: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
  },
  notifEmptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  notifEmptyTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  notifEmptySub: {
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 5,
    lineHeight: 18,
  },
  notifList: {
    gap: 8,
    paddingBottom: 8,
  },
  notifCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    borderRadius: 14,
    borderWidth: 1,
    padding: 13,
  },
  notifIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  notifCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  notifMetaRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingTop: 2,
  },
  unreadDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  notifCardTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    flex: 1,
    lineHeight: 18,
  },
  notifTimeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  notifContextText: {
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 2,
  },
  notifCardMsg: {
    fontSize: 12.5,
    lineHeight: 17.5,
    marginTop: 3,
  },
  notifCardFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  notifActionLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  notifActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  notifMarkReadInline: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  notifMarkReadText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});
