import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, Animated, TouchableOpacity, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAttendance } from '../context/AttendanceContext';

export default function NotificationToast({ notification, onDismiss }) {
  const { colors } = useTheme();
  const { markNotificationRead } = useAttendance() || {};
  const insets = useSafeAreaInsets();
  const [slideAnim] = useState(() => new Animated.Value(-100));
  const [opacityAnim] = useState(() => new Animated.Value(0));
  const useNative = Platform.OS !== 'web';

  const dismissToast = useCallback(() => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: -120,
        duration: 260,
        useNativeDriver: useNative,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: 260,
        useNativeDriver: useNative,
      }),
    ]).start(() => {
      if (onDismiss) onDismiss();
    });
  }, [slideAnim, opacityAnim, useNative, onDismiss]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: useNative,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: useNative,
      }),
    ]).start();

    const timer = setTimeout(() => {
      dismissToast();
    }, 5000);

    return () => clearTimeout(timer);
  }, [slideAnim, opacityAnim, useNative, dismissToast]);

  if (!notification) return null;

  const isWarning = notification.type === 'low_attendance_alert';
  const isInfo = notification.type === 'admin_edit' || notification.type === 'info';
  const accentColor = isWarning
    ? colors.warning
    : isInfo
    ? colors.accentBlue
    : colors.absent;
  const accentBg = isWarning
    ? colors.warningBg
    : isInfo
    ? colors.accentBlueGlow
    : colors.absentBg;
  const accentBorder = isWarning
    ? colors.warningBorder
    : isInfo
    ? colors.accentBlueBorder
    : colors.absentBorder;
  const iconName = isWarning
    ? 'warning-outline'
    : isInfo
    ? 'information-circle-outline'
    : 'notifications-outline';

  const handleTap = () => {
    if (notification.id && markNotificationRead) {
      markNotificationRead(notification.id);
    }
    dismissToast();
  };

  return (
    <Animated.View
      style={[
        styles.toast,
        {
          top: Math.max(insets.top + 8, 16),
          backgroundColor: colors.bgCard,
          borderColor: accentBorder,
          transform: [{ translateY: slideAnim }],
          opacity: opacityAnim,
        },
      ]}
    >
      <TouchableOpacity
        style={styles.toastPressRow}
        onPress={handleTap}
        activeOpacity={0.85}
      >
        <View style={[styles.iconBox, { backgroundColor: accentBg }]}>
          <Ionicons name={iconName} size={20} color={accentColor} />
        </View>
        <View style={styles.content}>
          <Text style={[styles.title, { color: accentColor }]} numberOfLines={1}>
            {notification.title || 'Attendance Alert'}
          </Text>
          <Text style={[styles.message, { color: colors.textSecondary }]} numberOfLines={2}>
            {notification.message}
          </Text>
        </View>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.closeBtn, { backgroundColor: colors.bgGlass }]}
        onPress={dismissToast}
        activeOpacity={0.75}
      >
        <Ionicons name="close" size={14} color={colors.textMuted} />
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    zIndex: 9999,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 10,
  },
  toastPressRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
  },
  title: {
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 2,
  },
  message: {
    fontSize: 12,
    lineHeight: 16,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
