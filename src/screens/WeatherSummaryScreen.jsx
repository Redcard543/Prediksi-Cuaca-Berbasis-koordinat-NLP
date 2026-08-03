import React, { useEffect, useRef } from 'react';
import Text from '../components/CustomText';
import { View, TouchableOpacity, ScrollView, StyleSheet, Animated, StatusBar, Platform, Dimensions } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { getWmoInfo } from '../utils/wmoHelper';
import WeatherIcon from '../components/WeatherIcon';

const { width } = Dimensions.get('window');
const DAYS = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];

function hourCat(rain) {
  if (rain >= 70) return 'storm';
  if (rain >= 50) return 'rain';
  if (rain >= 30) return 'drizzle';
  if (rain >= 15) return 'cloudy';
  return 'clear';
}

export default function WeatherSummaryScreen({ route, navigation }) {
  const { theme, isDark } = useTheme();
  const { result, lat, lon, accuracy, rawData, cityName } = route.params;
  const { current, stats, charts, forecast7d, nlp } = result;
  const wmo = getWmoInfo(current.wmoCode);
  const top = result.regional?.top || nlp.top;
  const conclusion = result.regional?.conclusion || '';
  const locationLabel = cityName || `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`;

  const fadeIn = useRef(new Animated.Value(0)).current;
  const slideUp = useRef(new Animated.Value(40)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeIn, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(slideUp, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]).start();
  }, []);

  return (
    <View style={[S.container, { backgroundColor: theme.bg }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.bg} />
      <ScrollView contentContainerStyle={S.scroll} showsVerticalScrollIndicator={false}>

        {/* ── TOP BAR ──────────────────── */}
        <View style={S.topBar}>
          <TouchableOpacity onPress={() => navigation.navigate('Map')} style={S.topBarBack}>
            <Text style={[S.topBarBtn, { color: theme.accent }]}>← Ubah Lokasi</Text>
          </TouchableOpacity>
          <View style={S.topBarLoc}>
            <Text style={[S.topBarLocIcon, { color: theme.textMuted }]}>📍</Text>
            <Text style={[S.topBarCity, { color: theme.text }]} numberOfLines={1}>
              {locationLabel}
            </Text>
          </View>
        </View>

        {/* ── HERO: TEMP + ICON ────────── */}
        <Animated.View style={[S.hero, { opacity: fadeIn }]}>
          <View style={S.heroLeft}>
            <Text style={[S.heroTemp, { color: theme.text }]}>{current.temp}°</Text>
            <Text style={[S.heroCond, { color: theme.textSub }]}>{wmo.label}</Text>
            <View style={S.hiLoRow}>
              <Text style={[S.hiLo, { color: theme.textMuted }]}>▲ {stats.tempMax}°</Text>
              <Text style={[S.hiLo, { color: theme.textMuted }]}>▼ {stats.tempMin}°</Text>
            </View>
          </View>
          <View style={S.heroRight}>
            <WeatherIcon category={wmo.category} size={150} hour={new Date().getHours()} />
          </View>
        </Animated.View>

        {/* ── DAILY FORECAST CARDS ─────── */}
        <Animated.View style={{ transform: [{ translateY: slideUp }], opacity: fadeIn }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={S.dailyScroll}>
            {forecast7d.slice(0, 5).map((d, i) => {
              const dateObj = new Date(d.date + 'T00:00:00');
              const dayName = i === 0 ? 'Today' : DAYS[dateObj.getDay()];
              const dWmo = getWmoInfo(d.wmo);
              return (
                <View key={i} style={[S.dailyCard, { backgroundColor: theme.card, ...theme.shadow }]}>
                  <Text style={[S.dailyDay, { color: theme.textMuted }]}>{dayName}</Text>
                  <Text style={[S.dailyTemp, { color: theme.text }]}>{Math.round(d.tempMax)}°</Text>
                  <WeatherIcon category={dWmo.category} size={36} hour={12} />
                  <Text style={[S.dailyCond, { color: theme.textMuted }]}>{dWmo.label}</Text>
                </View>
              );
            })}
          </ScrollView>
        </Animated.View>

        {/* ── HOURLY CHART CARD ────────── */}
        <Animated.View style={[S.chartCard, { backgroundColor: theme.card, ...theme.shadow, opacity: fadeIn }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={S.chartInner}>
            {(charts.labels || []).slice(0, 12).map((lbl, i) => {
              const temp = charts.temp?.[i]?.toFixed(0) ?? '--';
              const rain = charts.rain?.[i] ?? 0;
              const wind = charts.wind?.[i]?.toFixed(1) ?? '--';
              const labelHour = parseInt(lbl?.split(':')[0], 10);
              return (
                <View key={i} style={S.chartCol}>
                  <Text style={[S.chartTemp, { color: theme.text }]}>{temp}°</Text>
                  <View style={S.chartDot}>
                    <View style={[S.dot, { backgroundColor: theme.accent }]} />
                  </View>
                  <WeatherIcon category={hourCat(rain)} size={22} hour={isNaN(labelHour) ? undefined : labelHour} />
                  <Text style={[S.chartWind, { color: theme.textMuted }]}>{wind}</Text>
                  <Text style={[S.chartLbl, { color: theme.textMuted }]}>{i === 0 ? 'Now' : lbl}</Text>
                </View>
              );
            })}
            {/* Connect dots with lines (visual) */}
          </ScrollView>
        </Animated.View>

        {/* ── NLP CONCLUSION CARD ──────── */}
        <Animated.View style={[S.nlpCard, { backgroundColor: theme.card, ...theme.shadowSoft, opacity: fadeIn }]}>
          <View style={[S.nlpBadge, { backgroundColor: top.color + '12', borderColor: top.color + '30' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <WeatherIcon category={top.category || 'cloudy'} size={20} hour={12} />
              <Text style={[S.nlpBadgeTxt, { color: top.color }]}>{top.name}</Text>
            </View>
          </View>
          {conclusion ? <Text style={[S.nlpTxt, { color: theme.textSub }]}>{conclusion}</Text> : null}
          <View style={S.nlpStats}>
            <View style={S.nlpStat}><Text style={[S.nlpStatVal, { color: theme.text }]}>{current.humid}%</Text><Text style={[S.nlpStatLbl, { color: theme.textMuted }]}>Kelembaban</Text></View>
            <View style={[S.nlpDiv, { backgroundColor: theme.border }]} />
            <View style={S.nlpStat}><Text style={[S.nlpStatVal, { color: theme.text }]}>{current.wind}</Text><Text style={[S.nlpStatLbl, { color: theme.textMuted }]}>km/j Angin</Text></View>
            <View style={[S.nlpDiv, { backgroundColor: theme.border }]} />
            <View style={S.nlpStat}><Text style={[S.nlpStatVal, { color: theme.text }]}>{current.rain}%</Text><Text style={[S.nlpStatLbl, { color: theme.textMuted }]}>Hujan</Text></View>
          </View>
        </Animated.View>



        {/* ── CTA ──────────────────────── */}
        <TouchableOpacity
          style={[S.cta, { backgroundColor: theme.accent }]}
          onPress={() => navigation.navigate('Dashboard', { result, lat, lon, accuracy, rawData, cityName })}
          activeOpacity={0.85}>
          <Text style={S.ctaTxt}>Lihat Detail Cuaca →</Text>
        </TouchableOpacity>

      </ScrollView>
    </View>
  );
}

const S = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingTop: Platform.OS === 'android' ? 40 : 54, paddingBottom: 32 },

  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
            paddingHorizontal: 24, marginBottom: 8 },
  topBarBack: { paddingVertical: 4 },
  topBarBtn: { fontSize: 14, fontWeight: '600' },
  topBarLoc: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '55%' },
  topBarLocIcon: { fontSize: 12 },
  topBarCity: { fontSize: 13, fontWeight: '600' },
  topBarCoord: { fontSize: 12 },

  hero: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 28, marginBottom: 12 },
  heroLeft: { flex: 1 },
  heroTemp: { fontSize: 84, fontWeight: '200', lineHeight: 88 },
  heroCond: { fontSize: 18, fontWeight: '500', marginTop: 4 },
  hiLoRow: { flexDirection: 'row', gap: 16, marginTop: 10 },
  hiLo: { fontSize: 14, fontWeight: '500' },
  heroRight: { marginRight: -16 },

  dailyScroll: { paddingHorizontal: 24, gap: 10, paddingVertical: 8 },
  dailyCard: { borderRadius: 22, paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center', gap: 5, minWidth: 88 },
  dailyDay: { fontSize: 11, fontWeight: '600', letterSpacing: 0.3 },
  dailyTemp: { fontSize: 26, fontWeight: '700' },
  dailyCond: { fontSize: 10, marginTop: 2, textAlign: 'center' },

  chartCard: { marginHorizontal: 20, borderRadius: 22, marginTop: 16, padding: 16 },
  chartInner: { gap: 6 },
  chartCol: { alignItems: 'center', width: 54, gap: 4 },
  chartTemp: { fontSize: 13, fontWeight: '600' },
  chartDot: { height: 20, justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  chartWind: { fontSize: 10 },
  chartLbl: { fontSize: 10, fontWeight: '500' },

  nlpCard: { marginHorizontal: 20, borderRadius: 22, marginTop: 16, padding: 18 },
  nlpBadge: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 7, alignSelf: 'flex-start', marginBottom: 10 },
  nlpBadgeTxt: { fontWeight: '700', fontSize: 13 },
  nlpTxt: { fontSize: 13, lineHeight: 20, marginBottom: 12 },
  nlpStats: { flexDirection: 'row', alignItems: 'center', paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.06)' },
  nlpStat: { flex: 1, alignItems: 'center' },
  nlpStatVal: { fontSize: 16, fontWeight: '700' },
  nlpStatLbl: { fontSize: 10, marginTop: 3 },
  nlpDiv: { width: 1, height: 28 },

  cta: { marginHorizontal: 20, marginTop: 16, borderRadius: 18, padding: 18, alignItems: 'center' },
  ctaTxt: { color: '#fff', fontWeight: '700', fontSize: 16 },

  adviceCard: { marginHorizontal: 20, marginTop: 12, borderRadius: 16,
                borderWidth: 1, padding: 16 },
  adviceTxt: { fontSize: 14, lineHeight: 22, fontWeight: '500' },
});
