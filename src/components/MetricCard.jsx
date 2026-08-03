import React from 'react';
import Text from './CustomText';
import { View, StyleSheet } from 'react-native';;
import { useTheme } from '../context/ThemeContext';

export default function MetricCard({ label, value, unit, color, sub }) {
  const { theme } = useTheme();
  return (
    <View style={[S.card, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
      <Text style={[S.label, { color: theme.textMuted }]}>{label.toUpperCase()}</Text>
      <View style={S.valueRow}>
        <Text style={[S.value, { color: theme.text }]}>{value}</Text>
        <Text style={[S.unit, { color: theme.textMuted }]}>{unit}</Text>
      </View>
      {sub ? <Text style={[S.sub, { color: theme.textSub }]}>{sub}</Text> : null}
      <View style={[S.accent, { backgroundColor: color + '30' }]}>
        <View style={[S.accentInner, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

const S = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 22,
    padding: 18,
    minHeight: 110,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  label: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  value: {
    fontSize: 28,
    fontWeight: '700',
    lineHeight: 32,
  },
  unit: {
    fontSize: 13,
    fontWeight: '500',
  },
  sub: {
    fontSize: 11,
    marginTop: 8,
    lineHeight: 15,
  },
  accent: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 4,
  },
  accentInner: {
    height: 4,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
});