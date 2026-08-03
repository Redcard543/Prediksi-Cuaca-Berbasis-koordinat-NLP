import React, { useEffect, useState } from 'react';
import Text from '../components/CustomText';
import { View, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, Platform } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { getWmoInfo } from '../utils/wmoHelper';
import { fetchMonthlyForecast } from '../services/weatherApi';
import { analyzeMonthlyForecast } from '../utils/nlpEngine';
import WeatherIcon from '../components/WeatherIcon';

const DAYS_ID = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
const MONTHS_ID = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];

const LV = {
  aman:    { color: '#34d399', bg: 'rgba(52,211,153,0.08)',  dot: '🟢', label: 'Aman' },
  waspada: { color: '#fbbf24', bg: 'rgba(251,191,36,0.08)',  dot: '🟡', label: 'Waspada' },
  siaga:   { color: '#fb923c', bg: 'rgba(251,146,60,0.08)',  dot: '🟠', label: 'Siaga' },
  bahaya:  { color: '#f87171', bg: 'rgba(248,113,113,0.08)', dot: '🔴', label: 'Bahaya' },
};

function rainColor(p) {
  if (p >= 70) return '#f87171';
  if (p >= 50) return '#3b82f6';
  if (p >= 30) return '#60a5fa';
  return null;
}

export default function MonthlyForecastScreen({ route, navigation }) {
  const { theme } = useTheme();
  const { lat, lon } = route.params;
  const S = makeStyles(theme);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [monthlyResult, setMonthlyResult] = useState(null);
  const [expandedWeek, setExpandedWeek] = useState(0);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const rawData = await fetchMonthlyForecast(lat, lon);
        if (cancelled) return;
        const analyzed = analyzeMonthlyForecast(rawData);
        setMonthlyResult(analyzed);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [lat, lon, retryCount]);

  if (loading) {
    return (
      <View style={[S.center, { backgroundColor: theme.bg }]}>
        <View style={[S.loadingCard, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
          <ActivityIndicator size="large" color={theme.accent} />
          <Text style={[S.loadingTitle, { color: theme.text }]}>Memuat Prediksi 30 Hari</Text>
          <Text style={[S.loadingSub, { color: theme.textMuted }]}>
            Mengambil data dari Ensemble API...
          </Text>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[S.center, { backgroundColor: theme.bg }]}>
        <View style={[S.loadingCard, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
          <Text style={{ fontSize: 40, marginBottom: 12 }}>⚠️</Text>
          <Text style={[S.loadingTitle, { color: '#f87171' }]}>Gagal Memuat Data</Text>
          <Text style={[S.loadingSub, { color: theme.textMuted }]}>{error}</Text>
          <TouchableOpacity
            style={[S.retryBtn, { backgroundColor: theme.accent }]}
            onPress={() => { setRetryCount(c => c + 1); }}
          >
            <Text style={{ color: '#fff', fontWeight: '700' }}>Coba Lagi</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginTop: 12 }}>
            <Text style={{ color: theme.accent, fontWeight: '600' }}>← Kembali</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const { days, summary, weeklyBreakdown } = monthlyResult;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {}
      <View style={[S.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={[S.back, { color: theme.accent }]}>← Kembali</Text>
        </TouchableOpacity>
        <Text style={[S.headerTitle, { color: theme.text }]}>Prediksi 30 Hari</Text>
        <View style={{ width: 70 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {}
        <View style={[S.summaryCard, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
          <Text style={[S.sectionLabel, { color: theme.textMuted }]}>RINGKASAN BULANAN</Text>

          <View style={S.summaryGrid}>
            <View style={[S.summaryItem, { backgroundColor: theme.bg }]}>
              <View style={{ marginBottom: 6 }}><WeatherIcon category="rain" size={36} hour={12} /></View>
              <Text style={[S.summaryVal, { color: '#3b82f6' }]}>{summary.totalHujan}</Text>
              <Text style={[S.summaryLbl, { color: theme.textMuted }]}>Hari Hujan</Text>
            </View>
            <View style={[S.summaryItem, { backgroundColor: theme.bg }]}>
              <View style={{ marginBottom: 6 }}><WeatherIcon category="clear" size={36} hour={12} /></View>
              <Text style={[S.summaryVal, { color: '#fbbf24' }]}>{summary.totalCerah}</Text>
              <Text style={[S.summaryLbl, { color: theme.textMuted }]}>Hari Cerah</Text>
            </View>
            <View style={[S.summaryItem, { backgroundColor: theme.bg }]}>
              <View style={{ marginBottom: 6 }}><WeatherIcon category="cloudy" size={36} hour={12} /></View>
              <Text style={[S.summaryVal, { color: '#94a3b8' }]}>{summary.totalMendung}</Text>
              <Text style={[S.summaryLbl, { color: theme.textMuted }]}>Berawan</Text>
            </View>
          </View>

          <View style={[S.summaryStatsRow, { borderTopColor: theme.border }]}>
            <View style={S.summaryStatItem}>
              <Text style={[S.summaryStatVal, { color: theme.temp }]}>
                {summary.avgTempMax}° / {summary.avgTempMin}°
              </Text>
              <Text style={[S.summaryStatLbl, { color: theme.textMuted }]}>Rata-rata Suhu</Text>
            </View>
            <View style={[S.summaryStatDiv, { backgroundColor: theme.border }]} />
            <View style={S.summaryStatItem}>
              <Text style={[S.summaryStatVal, { color: '#60a5fa' }]}>
                {summary.totalPrecip} mm
              </Text>
              <Text style={[S.summaryStatLbl, { color: theme.textMuted }]}>Total Curah Hujan</Text>
            </View>
          </View>

          <View style={[S.trendBox, {
            backgroundColor: summary.trend === 'memburuk' ? 'rgba(248,113,113,0.06)' :
              summary.trend === 'membaik' ? 'rgba(52,211,153,0.06)' : 'rgba(148,163,184,0.06)',
            borderColor: summary.trend === 'memburuk' ? '#f87171' :
              summary.trend === 'membaik' ? '#34d399' : theme.border,
          }]}>
            <Text style={[{ fontSize: 13, lineHeight: 20, color: theme.text }]}>
              {summary.trendText}
            </Text>
          </View>
        </View>

        {}
        <View style={[S.legendCard, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
          <Text style={[S.sectionLabel, { color: theme.textMuted }]}>ZONA AKURASI</Text>
          <View style={S.legendRow}>
            <View style={S.legendItem}>
              <Text style={{ fontSize: 12 }}>🟢</Text>
              <Text style={[S.legendTxt, { color: '#2EAA7A' }]}>Hari 1–7</Text>
            </View>
            <View style={S.legendItem}>
              <Text style={{ fontSize: 12 }}>🟡</Text>
              <Text style={[S.legendTxt, { color: '#D9961A' }]}>Hari 8–16</Text>
            </View>
            <View style={S.legendItem}>
              <Text style={{ fontSize: 12 }}>⚪</Text>
              <Text style={[S.legendTxt, { color: '#94a3b8' }]}>Hari 17–30</Text>
            </View>
          </View>
        </View>

        {}
        {weeklyBreakdown.map((week, wIdx) => {
          const isExpanded = expandedWeek === wIdx;
          const startD = new Date(week.startDate + 'T00:00:00');
          const endD   = new Date(week.endDate + 'T00:00:00');
          const weekLabel = `Minggu ${week.weekNum}`;
          const dateRange = `${startD.getDate()} ${MONTHS_ID[startD.getMonth()]} – ${endD.getDate()} ${MONTHS_ID[endD.getMonth()]}`;

          return (
            <View key={wIdx}>
              {}
              <TouchableOpacity
                style={[S.weekHeader, {
                  backgroundColor: theme.card,
                  borderColor: isExpanded ? theme.accent : theme.border,
                  ...theme.shadowSoft,
                }]}
                onPress={() => setExpandedWeek(isExpanded ? null : wIdx)}
                activeOpacity={0.8}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[S.weekTitle, { color: theme.text }]}>{weekLabel}</Text>
                  <Text style={[S.weekRange, { color: theme.textMuted }]}>{dateRange}</Text>
                </View>
                <View style={S.weekStats}>
                  <View style={S.weekStatChip}>
                    <View style={{ transform: [{ scale: 0.7 }], marginRight: -4, marginLeft: -4 }}><WeatherIcon category="rain" size={24} hour={12} /></View>
                    <Text style={[S.weekStatNum, { color: '#3b82f6' }]}>{week.rainDays}</Text>
                  </View>
                  <View style={S.weekStatChip}>
                    <View style={{ transform: [{ scale: 0.7 }], marginRight: -4, marginLeft: -4 }}><WeatherIcon category="clear" size={24} hour={12} /></View>
                    <Text style={[S.weekStatNum, { color: '#fbbf24' }]}>{week.cerahDays}</Text>
                  </View>
                  <Text style={[S.weekStatTemp, { color: theme.textSub }]}>
                    {week.avgTempMax}°/{week.avgTempMin}°
                  </Text>
                </View>
                <Text style={[S.chevron, { color: theme.textMuted }]}>
                  {isExpanded ? '▲' : '▼'}
                </Text>
              </TouchableOpacity>

              {}
              {isExpanded && week.days.map((day, dIdx) => {
                const dateObj = new Date(day.date + 'T00:00:00');
                const dayName = DAYS_ID[dateObj.getDay()];
                const dateStr = `${dateObj.getDate()}/${dateObj.getMonth() + 1}`;
                const dWmo = getWmoInfo(day.wmo);
                const lv = LV[day.level || 'aman'];
                const rCol = rainColor(day.rain) || theme.textSub;
                const conf = day.confidence;

                return (
                  <View
                    key={dIdx}
                    style={[S.dayRow, {
                      backgroundColor: theme.card,
                      borderColor: theme.border,
                      borderLeftColor: conf.color,
                      borderLeftWidth: 3,
                      ...theme.shadowSoft,
                    }]}
                  >
                    {}
                    <View style={{ width: 48 }}>
                      <Text style={[S.dayName, { color: theme.text }]}>{dayName}</Text>
                      <Text style={[S.dayDate, { color: theme.textMuted }]}>{dateStr}</Text>
                    </View>

                    {}
                    <WeatherIcon category={dWmo.category} size={24} hour={12} />

                    {}
                    <Text style={[S.dayCond, { color: theme.textSub }]} numberOfLines={2}>
                      {day.conclusion}
                    </Text>

                    {}
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: rCol }}>
                        {day.rain}%
                      </Text>
                      <Text style={{ fontSize: 11, color: theme.textSub }}>
                        {Math.round(day.tempMax)}°/{Math.round(day.tempMin)}°
                      </Text>
                    </View>

                    {}
                    <Text style={{ fontSize: 10 }}>{conf.emoji}</Text>
                  </View>
                );
              })}
            </View>
          );
        })}

        {}
        <View style={[S.disclaimerCard, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
          <Text style={[S.disclaimerTitle, { color: theme.textMuted }]}>ℹ️ CATATAN</Text>
          <Text style={[S.disclaimerText, { color: theme.textSub }]}>
            Data prediksi menggunakan model GFS Seamless dari Open-Meteo Ensemble API.{'\n\n'}
            • Hari 1–7: Akurasi tinggi (resolusi data optimal){'\n'}
            • Hari 8–16: Akurasi sedang (tetap layak digunakan){'\n'}
            • Hari 17–30: Estimasi tren (untuk perencanaan umum saja){'\n\n'}
            Prediksi jangka panjang bersifat indikatif dan dapat berubah seiring waktu.
            Selalu cek ulang prakiraan menjelang tanggal yang dituju.
          </Text>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const makeStyles = (t) => StyleSheet.create({
  center: {
    flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24,
  },
  loadingCard: {
    borderRadius: 22, padding: 32, alignItems: 'center', width: '100%', maxWidth: 320,
  },
  loadingTitle: {
    fontSize: 17, fontWeight: '700', marginTop: 18,
  },
  loadingSub: {
    fontSize: 13, marginTop: 6, textAlign: 'center',
  },
  retryBtn: {
    borderRadius: 14, paddingHorizontal: 28, paddingVertical: 12, marginTop: 18,
  },

  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 16,
    paddingTop: Platform.OS === 'android' ? 46 : 56,
    borderBottomWidth: 1,
  },
  back: { fontSize: 14, width: 70, fontWeight: '500' },
  headerTitle: { fontWeight: '700', fontSize: 16 },

  summaryCard: {
    margin: 16, borderRadius: 22, padding: 20,
  },
  sectionLabel: {
    fontSize: 10, fontWeight: '700', letterSpacing: 1.3, marginBottom: 16,
  },
  summaryGrid: {
    flexDirection: 'row', gap: 10, marginBottom: 16,
  },
  summaryItem: {
    flex: 1, borderRadius: 14, padding: 14, alignItems: 'center', gap: 4,
  },
  summaryEmoji: { fontSize: 22 },
  summaryVal: { fontSize: 24, fontWeight: '800' },
  summaryLbl: { fontSize: 10, fontWeight: '600' },
  summaryStatsRow: {
    flexDirection: 'row', borderTopWidth: 1, paddingTop: 14, gap: 4,
  },
  summaryStatItem: { flex: 1, alignItems: 'center' },
  summaryStatVal: { fontWeight: '700', fontSize: 15 },
  summaryStatLbl: { fontSize: 9, marginTop: 3, textAlign: 'center' },
  summaryStatDiv: { width: 1 },
  trendBox: {
    borderRadius: 12, borderWidth: 1, padding: 12, marginTop: 14,
  },

  legendCard: {
    marginHorizontal: 16, marginBottom: 12, borderRadius: 16, padding: 16,
  },
  legendRow: {
    flexDirection: 'row', justifyContent: 'space-around',
  },
  legendItem: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  legendTxt: { fontSize: 12, fontWeight: '600' },

  weekHeader: {
    flexDirection: 'row', alignItems: 'center',
    marginHorizontal: 16, marginTop: 10, borderRadius: 16,
    padding: 16, borderWidth: 1, gap: 10,
  },
  weekTitle: { fontWeight: '700', fontSize: 15 },
  weekRange: { fontSize: 11, marginTop: 2 },
  weekStats: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  weekStatChip: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  weekStatNum: { fontWeight: '700', fontSize: 13 },
  weekStatTemp: { fontSize: 12, fontWeight: '600' },
  chevron: { fontSize: 11, marginLeft: 4 },

  dayRow: {
    flexDirection: 'row', alignItems: 'center',
    marginHorizontal: 16, marginTop: 6,
    borderRadius: 14, padding: 12, borderWidth: 1, gap: 8,
  },
  dayName: { fontWeight: '600', fontSize: 12 },
  dayDate: { fontSize: 10 },
  dayCond: { flex: 1, fontSize: 11 },

  disclaimerCard: {
    margin: 16, borderRadius: 18, padding: 18,
  },
  disclaimerTitle: {
    fontSize: 11, fontWeight: '700', letterSpacing: 1, marginBottom: 10,
  },
  disclaimerText: {
    fontSize: 12, lineHeight: 19,
  },
});
