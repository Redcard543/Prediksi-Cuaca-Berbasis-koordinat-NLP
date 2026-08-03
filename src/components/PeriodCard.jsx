import React from 'react';
import Text from './CustomText';
import { View, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import WeatherIcon from './WeatherIcon';

const PERIOD_TINT = {
  'Pagi':       '#fbbf24',
  'Siang':      '#f59e0b',
  'Sore':       '#fb923c',
  'Malam':      '#60a5fa',
  'Dini Hari':  '#94a3b8',
};

function rainColor(pct) {
  if (pct >= 70) return '#f87171';
  if (pct >= 50) return '#3b82f6';
  if (pct >= 30) return '#60a5fa';
  return null;
}

function periodToCategory(dominant) {
  if (!dominant) return 'clear';
  const name = (dominant.name || '').toLowerCase();
  if (name.includes('hujan lebat') || name.includes('petir')) return 'storm';
  if (name.includes('hujan')) return 'rain';
  if (name.includes('gerimis')) return 'drizzle';
  if (name.includes('berawan') || name.includes('mendung')) return 'cloudy';
  return 'clear';
}

// Map period label to representative hour for day/night icon
function periodToHour(label) {
  switch (label) {
    case 'Dini Hari': return 3;
    case 'Pagi':      return 8;
    case 'Siang':     return 12;
    case 'Sore':      return 16;
    case 'Malam':     return 21;
    default:          return 12;
  }
}

export default function PeriodCard({ period }) {
  const { theme } = useTheme();
  if (!period?.dominant) return null;

  const accentColor = PERIOD_TINT[period.label] || '#94a3b8';
  const rCol = rainColor(period.avgRain) || theme.textSub;

  return (
    <View style={[styles.card, {
      backgroundColor: theme.card,
      borderColor: theme.border,
      ...theme.shadowSoft,
    }]}>
      <View style={[styles.accentBar, { backgroundColor: accentColor }]} />
      <Text style={[styles.periodLabel, { color: theme.textSub }]}>{period.label}</Text>
      <WeatherIcon category={periodToCategory(period.dominant)} size={32} hour={periodToHour(period.label)} />
      <Text style={[styles.temp, { color: theme.text }]}>{period.avgTemp}°</Text>
      <Text style={[styles.rain, { color: rCol }]}>{period.avgRain}%</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card:        { borderRadius: 18, padding: 14, alignItems: 'center',
                 borderWidth: 1, minWidth: 80, width: 88, gap: 4, overflow: 'hidden' },
  accentBar:   { position: 'absolute', top: 0, left: 0, right: 0, height: 3, borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  periodLabel: { fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4, fontWeight: '600' },
  temp:        { fontSize: 17, fontWeight: '700' },
  rain:        { fontSize: 12, fontWeight: '600', marginTop: 2 },
});