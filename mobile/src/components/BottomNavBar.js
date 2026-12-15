import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

export default function BottomNavBar({ activeTab, onSelectTab, role }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const getTabs = () => {
    if (role === 'teacher') {
      return [
        { id: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
        { id: 'analysis', label: 'Analytics', icon: 'bar-chart-outline', activeIcon: 'bar-chart' },
        { id: 'timetable', label: 'Schedule', icon: 'calendar-outline', activeIcon: 'calendar' },
        { id: 'profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
      ];
    }
    if (role === 'admin') {
      return [
        { id: 'home', label: 'Overview', icon: 'grid-outline', activeIcon: 'grid' },
        { id: 'roster', label: 'Roster', icon: 'people-outline', activeIcon: 'people' },
        { id: 'reports', label: 'Reports', icon: 'stats-chart-outline', activeIcon: 'stats-chart' },
        { id: 'profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
      ];
    }
    if (role === 'superadmin') {
      return [
        { id: 'home', label: 'Colleges', icon: 'business-outline', activeIcon: 'business' },
        { id: 'provision', label: 'Provision', icon: 'add-circle-outline', activeIcon: 'add-circle' },
        { id: 'system', label: 'Network', icon: 'server-outline', activeIcon: 'server' },
        { id: 'profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
      ];
    }
    return [
      { id: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
      { id: 'analysis', label: 'Analytics', icon: 'pie-chart-outline', activeIcon: 'pie-chart' },
      { id: 'calendar', label: 'Calendar', icon: 'calendar-outline', activeIcon: 'calendar' },
      { id: 'timetable', label: 'Timetable', icon: 'time-outline', activeIcon: 'time' },
      { id: 'profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
    ];
  };

  const tabs = getTabs();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.bgSecondary,
          borderTopColor: colors.borderSubtle,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <TouchableOpacity
            key={tab.id}
            style={styles.tabItem}
            onPress={() => onSelectTab(tab.id)}
            activeOpacity={0.7}
          >
            <View
              style={[
                styles.iconPill,
                isActive && { backgroundColor: colors.accentBlueGlow },
              ]}
            >
              <Ionicons
                name={isActive ? tab.activeIcon : tab.icon}
                size={20}
                color={isActive ? colors.accentBlue : colors.textMuted}
              />
            </View>
            <Text
              style={[
                styles.tabLabel,
                { color: isActive ? colors.accentBlue : colors.textMuted },
                isActive && styles.tabLabelActive,
              ]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 6,
    paddingHorizontal: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  iconPill: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 14,
    marginBottom: 2,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  tabLabelActive: {
    fontWeight: '700',
  },
});
