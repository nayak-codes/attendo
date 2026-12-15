import React, { useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { getInitials } from '../data/mockData';

export default function StudentCard({ student, status, onToggle }) {
  const { colors } = useTheme();
  const isPresent = status === 'present';
  const initials = getInitials(student.name);
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePress = () => {
    Animated.sequence([
      Animated.timing(scaleAnim, { toValue: 0.94, duration: 75, useNativeDriver: true }),
      Animated.timing(scaleAnim, { toValue: 1, duration: 110, useNativeDriver: true }),
    ]).start();
    onToggle(student.id);
  };

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={handlePress}
      style={{ flex: 1, margin: 5 }}
    >
      <Animated.View
        style={[
          styles.card,
          {
            backgroundColor: colors.bgCard,
            borderColor: isPresent ? colors.presentBorder : colors.absentBorder,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      >
        <View
          style={[
            styles.topBar,
            { backgroundColor: isPresent ? colors.present : colors.absent },
          ]}
        />

        <View style={styles.topRow}>
          <Text style={[styles.rollNo, { color: colors.textMuted }]}>{student.rollNo}</Text>
          <View
            style={[
              styles.badge,
              { backgroundColor: isPresent ? colors.presentBg : colors.absentBg },
            ]}
          >
            <Ionicons
              name={isPresent ? 'checkmark' : 'close'}
              size={12}
              color={isPresent ? colors.present : colors.absent}
            />
          </View>
        </View>

        <View
          style={[
            styles.avatar,
            { backgroundColor: isPresent ? colors.accentBlue : colors.absent },
          ]}
        >
          <Text style={styles.avatarText}>{initials}</Text>
        </View>

        <Text style={[styles.name, { color: colors.textPrimary }]} numberOfLines={1}>
          {student.name}
        </Text>
        <Text style={[styles.dept, { color: colors.textMuted }]}>
          {student.department} • Sec {student.section}
        </Text>

        <View
          style={[
            styles.hintBox,
            { backgroundColor: isPresent ? colors.presentBg : colors.absentBg },
          ]}
        >
          <Ionicons
            name={isPresent ? 'checkmark-circle' : 'close-circle'}
            size={13}
            color={isPresent ? colors.present : colors.absent}
          />
          <Text style={[styles.hintText, { color: isPresent ? colors.present : colors.absent }]}>
            {isPresent ? 'Present' : 'Absent'}
          </Text>
        </View>
      </Animated.View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    overflow: 'hidden',
    paddingTop: 12,
    paddingHorizontal: 10,
    paddingBottom: 10,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
  },
  topRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  rollNo: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  badge: {
    width: 20,
    height: 20,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  name: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 2,
  },
  dept: {
    fontSize: 10,
    textAlign: 'center',
    marginBottom: 8,
  },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    width: '100%',
  },
  hintText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
