import React, { useEffect, useRef } from 'react';
import Text from './CustomText';
import { View, StyleSheet, Animated } from 'react-native';
import { useTheme } from '../context/ThemeContext';

export default function AlertCard({ alert }) {
  const { theme } = useTheme();
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (alert.level !== 'extreme') return;
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.015, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1.000, duration: 900, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  return (
    <Animated.View style={[
      styles.card,
      {
        backgroundColor: alert.bgColor || (alert.color + '08'),
        borderColor:      theme.border,
        borderLeftColor:  alert.color,
        transform: [{ scale: pulse }],
        ...theme.shadowSoft,
      }
    ]}>
      <View style={styles.row}>
        <View style={[styles.dot, { backgroundColor: alert.color }]} />
        <Text style={[styles.title, { color: alert.color }]}>{alert.title}</Text>
        {alert.level === 'extreme' && (
          <View style={[styles.badge, { backgroundColor: alert.color }]}>
            <Text style={styles.badgeText}>EKSTREM</Text>
          </View>
        )}
      </View>
      <Text style={[styles.msg, { color: theme.textSub }]}>{alert.message}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card:      { borderRadius: 14, padding: 16, marginBottom: 10,
               borderWidth: 1, borderLeftWidth: 4 },
  row:       { flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 8 },
  dot:       { width: 7, height: 7, borderRadius: 4 },
  title:     { fontWeight: '700', fontSize: 13, flex: 1 },
  badge:     { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  badgeText: { color: '#fff', fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  msg:       { fontSize: 12, lineHeight: 19 },
});
