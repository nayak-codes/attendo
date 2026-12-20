import React, { useState, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { AttendanceProvider, useAttendance } from './src/context/AttendanceContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';

import LoginScreen from './src/screens/LoginScreen';
import TeacherDashboardScreen from './src/screens/TeacherDashboardScreen';
import AttendanceScreen from './src/screens/AttendanceScreen';
import AttendancePreviewScreen from './src/screens/AttendancePreviewScreen';
import StudentDashboardScreen from './src/screens/StudentDashboardScreen';
import AdminDashboardScreen from './src/screens/AdminDashboardScreen';
import SuperAdminDashboardScreen from './src/screens/SuperAdminDashboardScreen';
import NotificationToast from './src/components/NotificationToast';
import SplashScreen from './src/screens/SplashScreen';

// Notification bridge: listens for new absent notifications and shows a toast
function NotificationBridge() {
  const { notifications } = useAttendance();
  const [activeToast, setActiveToast] = useState(null);
  const [shownIds, setShownIds] = useState(new Set());

  useEffect(() => {
    const newNotif = notifications.find(n => !n.read && !shownIds.has(n.id));
    if (newNotif && !activeToast) {
      setActiveToast(newNotif);
      setShownIds(prev => new Set([...prev, newNotif.id]));
    }
  }, [notifications, activeToast, shownIds]);

  if (!activeToast) return null;

  return (
    <NotificationToast
      notification={activeToast}
      onDismiss={() => setActiveToast(null)}
    />
  );
}

function MainApp() {
  const [currentScreen, setCurrentScreen] = useState('Login');
  const [screenData, setScreenData] = useState(null);
  const [showSplash, setShowSplash] = useState(true);
  const { colors, themeMode } = useTheme();
  const { user } = useAuth();

  useEffect(() => {
    if (user) {
      if (user.role === 'superadmin') {
        setCurrentScreen('SuperAdminDashboard');
      } else if (user.role === 'admin') {
        setCurrentScreen('AdminDashboard');
      } else if (user.role === 'teacher') {
        setCurrentScreen('TeacherDashboard');
      } else {
        setCurrentScreen('StudentDashboard');
      }
    } else {
      setCurrentScreen('Login');
    }
  }, [user]);

  const navigateTo = (screenName, data = null) => {
    setScreenData(data);
    setCurrentScreen(screenName);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
      {showSplash ? (
        <SplashScreen onFinish={() => setShowSplash(false)} />
      ) : (
        <>
          <StatusBar
            style={themeMode === 'dark' ? 'light' : 'dark'}
            backgroundColor={colors.bgSecondary}
          />
          <View style={styles.screenWrapper}>
            {currentScreen === 'Login' && (
              <LoginScreen onNavigate={navigateTo} />
            )}
            {currentScreen === 'TeacherDashboard' && (
              <TeacherDashboardScreen onNavigate={navigateTo} />
            )}
            {currentScreen === 'Attendance' && (
              <AttendanceScreen sessionInfo={screenData || {}} onNavigate={navigateTo} />
            )}
            {currentScreen === 'AttendancePreview' && (
              <AttendancePreviewScreen data={screenData || {}} onNavigate={navigateTo} />
            )}
            {currentScreen === 'StudentDashboard' && (
              <StudentDashboardScreen onNavigate={navigateTo} />
            )}
            {currentScreen === 'AdminDashboard' && (
              <AdminDashboardScreen onNavigate={navigateTo} />
            )}
            {currentScreen === 'SuperAdminDashboard' && (
              <SuperAdminDashboardScreen onNavigate={navigateTo} />
            )}
          </View>
          <NotificationBridge />
        </>
      )}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <AttendanceProvider>
            <MainApp />
          </AttendanceProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 0,
  },
  screenWrapper: {
    flex: 1,
    minHeight: 0,
  },
});
