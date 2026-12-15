import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { useTheme } from '../context/ThemeContext';

export default function SplashScreen({ onFinish }) {
  const { colors } = useTheme();
  const logoScale = useRef(new Animated.Value(0.86)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const screenOpacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.spring(logoScale, {
          toValue: 1,
          friction: 7,
          tension: 75,
          useNativeDriver: true,
        }),
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 380,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(textOpacity, {
        toValue: 1,
        duration: 280,
        useNativeDriver: true,
      }),
      Animated.delay(700),
      Animated.timing(screenOpacity, {
        toValue: 0,
        duration: 320,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onFinish && onFinish();
    });
  }, []);

  return (
    <Animated.View
      style={[
        styles.container,
        { backgroundColor: colors.bgPrimary, opacity: screenOpacity },
      ]}
    >
      <View style={styles.centerContent}>
        <Animated.View
          style={[
            styles.logoCard,
            {
              backgroundColor: colors.bgCard,
              borderColor: colors.borderSubtle,
              opacity: logoOpacity,
              transform: [{ scale: logoScale }],
            },
          ]}
        >
          <Animated.Image
            source={require('../../assets/app_logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
        </Animated.View>

        <Animated.View style={{ opacity: textOpacity, alignItems: 'center', marginTop: 18 }}>
          <Text style={[styles.appName, { color: colors.textPrimary }]}>
            Knap<Text style={{ color: colors.accentBlue }}>sack</Text>
          </Text>
          <Text style={[styles.tagline, { color: colors.textMuted }]}>
            Campus Attendance
          </Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  logoCard: {
    width: 108,
    height: 108,
    borderRadius: 26,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 6,
  },
  logo: {
    width: 82,
    height: 82,
    borderRadius: 18,
  },
  appName: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  tagline: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 4,
  },
});
