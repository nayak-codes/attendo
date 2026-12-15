import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';

/**
 * Low-contrast editorial brand watermark displayed at the bottom of Home feeds.
 */
export default function BrandWatermark({ style }) {
  const { colors } = useTheme();
  const softColor = colors.isDark ? 'rgba(248, 250, 252, 0.11)' : 'rgba(15, 23, 42, 0.13)';
  const strongColor = colors.isDark ? 'rgba(248, 250, 252, 0.22)' : 'rgba(15, 23, 42, 0.24)';

  return (
    <View style={[styles.wrap, style]} accessible={false}>
      <Text style={[styles.brandLine, { color: softColor }]} numberOfLines={1}>
        knap<Text style={{ color: strongColor }}>sack</Text>
      </Text>
      <Text
        style={[styles.quoteLine, { color: softColor }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
      >
        show up. <Text style={{ color: strongColor }}>stand out.</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingTop: 14,
    paddingBottom: 6,
    paddingHorizontal: 4,
  },
  brandLine: {
    fontSize: 31,
    fontWeight: '900',
    lineHeight: 34,
    letterSpacing: -1,
  },
  quoteLine: {
    fontSize: 28,
    fontWeight: '800',
    lineHeight: 32,
    letterSpacing: -0.9,
  },
});
