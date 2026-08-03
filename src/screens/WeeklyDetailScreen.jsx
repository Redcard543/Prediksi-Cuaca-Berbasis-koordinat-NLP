import React, { useState } from 'react';
import Text from '../components/CustomText';
import { View, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { getWmoInfo } from '../utils/wmoHelper';
import WeatherIcon from '../components/WeatherIcon';

const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const PERIOD_CONFIG = [
  { id: 'dinihari', label: 'Dini Hari', hours: [0, 1, 2, 3, 4, 5], icon: '🌙', category: 'clear', hour: 2 },
  { id: 'pagi', label: 'Pagi', hours: [6, 7, 8, 9, 10, 11], icon: '🌅', category: 'sunrise', hour: 8 },
  { id: 'siang', label: 'Siang', hours: [12, 13, 14, 15, 16], icon: '☀️', category: 'clear', hour: 12 },
  { id: 'sore', label: 'Sore', hours: [17, 18, 19], icon: '🌇', category: 'sunset', hour: 17 },
  { id: 'malam', label: 'Malam', hours: [20, 21, 22, 23], icon: '🌃', category: 'clear', hour: 22 },
];
const LV = {
  aman: { color: '#34d399', bg: 'rgba(52,211,153,0.08)', dot: '🟢', label: 'Aman' },
  waspada: { color: '#fbbf24', bg: 'rgba(251,191,36,0.08)', dot: '🟡', label: 'Waspada' },
  siaga: { color: '#fb923c', bg: 'rgba(251,146,60,0.08)', dot: '🟠', label: 'Siaga' },
  bahaya: { color: '#f87171', bg: 'rgba(248,113,113,0.08)', dot: '🔴', label: 'Bahaya' },
};

function pctColor(p) {
  if (p >= 75) return '#f87171';
  if (p >= 60) return '#3b82f6';
  if (p >= 45) return '#60a5fa';
  if (p >= 30) return '#93c5fd';
  return null;
}

function buildDayHourly(rawData, dayIdx) {
  const h = rawData?.hourly || {};
  const base = dayIdx * 24;
  const sl = arr => (arr || []).slice(base, base + 24);
  return {
    rain: sl(h.precipitation_probability),
    temp: sl(h.temperature_2m),
    wmo: sl(h.weathercode),
    humid: sl(h.relativehumidity_2m),
    wind: sl(h.windspeed_10m),
    time: (h.time || []).slice(base, base + 24).map(t => t ? t.slice(11, 16) : '--'),
  };
}

function getPeriodStats(hourly, period) {
  const idxs = period.hours.filter(i => i < hourly.rain.length);
  if (!idxs.length) return { avgRain: 0, maxRain: 0, avgTemp: 0, hours: [] };
  const rains = idxs.map(i => hourly.rain[i] || 0);
  const temps = idxs.map(i => hourly.temp[i] || 0);
  return {
    avgRain: Math.round(rains.reduce((a, b) => a + b, 0) / rains.length),
    maxRain: Math.round(Math.max(...rains)),
    avgTemp: parseFloat((temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(1)),
    hours: idxs.map(i => ({ time: hourly.time[i], rain: hourly.rain[i] || 0 })),
  };
}

export default function WeeklyDetailScreen({ route, navigation }) {
  const { theme } = useTheme();
  const { result, lat, lon } = route.params;
  const { forecast7d } = result;
  const rawData = result._rawData || null;

  const [selectedDay, setSelectedDay] = useState(0);
  const [expandedPeriod, setExpandedPeriod] = useState(null);

  const day = forecast7d[selectedDay];
  const nlpTop = day?.nlpTop;
  const wmo = getWmoInfo(day?.wmo ?? 0);
  const dispCat = nlpTop?.category ?? wmo.category;
  const lv = LV[day?.level || 'aman'];
  const dayHourly = rawData ? buildDayHourly(rawData, selectedDay) : null;
  const S = makeStyles(theme);

  return (
    <View style={S.bg}>
      <View style={[S.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={[S.back, { color: theme.accent }]}>← Kembali</Text>
        </TouchableOpacity>
        <Text style={[S.headerTitle, { color: theme.text }]}>Prakiraan 7 Hari</Text>
        <View style={{ width: 70 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Day picker */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}
          style={S.dayPickerScroll} contentContainerStyle={S.dayPicker}>
          {forecast7d.map((d, i) => {
            const dateObj = new Date(d.date + 'T00:00:00');
            const dayName = i === 0 ? 'Hari Ini' : DAYS_ID[dateObj.getDay()];
            const dateStr = `${dateObj.getDate()}/${dateObj.getMonth() + 1}`;
            const dlv = LV[d.level || 'aman'];
            const sel = i === selectedDay;
            const dWmo = getWmoInfo(d.wmo ?? 0);
            return (
              <TouchableOpacity key={i}
                style={[S.dayBtn, {
                  backgroundColor: sel ? theme.accentDim : theme.card,
                  borderColor: sel ? theme.accent : theme.border,
                  ...theme.shadowSoft,
                }]}
                onPress={() => { setSelectedDay(i); setExpandedPeriod(null); }}
                activeOpacity={0.7}>
                <Text style={[S.dayBtnName, { color: sel ? theme.accent : theme.textSub }]}>{dayName}</Text>
                <View style={S.dayBtnIcon}><WeatherIcon category={dWmo.category} size={28} hour={12} /></View>
                <Text style={[S.dayBtnDate, { color: theme.textMuted }]}>{dateStr}</Text>
                <Text style={[S.dayBtnRain, { color: dlv.color }]}>{d.rain}%</Text>
                <Text style={{ fontSize: 9 }}>{dlv.dot}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Day summary */}
        {day && (
          <View style={[S.dayCard, { backgroundColor: theme.card, borderColor: theme.border, ...theme.shadowSoft }]}>
            <View style={S.dayCardTop}>
              <View style={{ flex: 1 }}>
                <Text style={[S.dayCardTitle, { color: theme.text }]}>
                  {selectedDay === 0 ? 'Hari Ini' : DAYS_ID[new Date(day.date + 'T00:00:00').getDay()]}
                  {', '}{new Date(day.date + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}
                </Text>
                <Text style={[S.dayCardWmo, { color: theme.textSub }]}>{day.conclusion ?? wmo.label}</Text>
                {day.nlpConf && (
                  <View style={[S.confBadge, { backgroundColor: theme.borderSoft }]}>
                    <Text style={[S.confTxt, { color: theme.textMuted }]}>🎯 Akurasi prediksi: {day.nlpConf}%</Text>
                  </View>
                )}
              </View>
              <View style={S.dayCardRight}>
                <WeatherIcon category={dispCat} size={50} hour={12} />
                <View style={[S.levelBadge, { backgroundColor: lv.bg, borderColor: lv.color }]}>
                  <Text style={[S.levelTxt, { color: lv.color }]}>{lv.dot} {lv.label}</Text>
                </View>
              </View>
            </View>

            <View style={[S.statsRow, { borderTopColor: theme.border }]}>
              <View style={S.statItem}>
                <Text style={[S.statVal, { color: theme.rain }]}>{day.rain}%</Text>
                <Text style={[S.statLbl, { color: theme.textMuted }]}>Peluang hujan</Text>
              </View>
              <View style={[S.statDiv, { backgroundColor: theme.border }]} />
              <View style={S.statItem}>
                <Text style={[S.statVal, { color: theme.temp }]}>{Math.round(day.tempMax)}° / {Math.round(day.tempMin)}°</Text>
                <Text style={[S.statLbl, { color: theme.textMuted }]}>Maks / Min</Text>
              </View>
              <View style={[S.statDiv, { backgroundColor: theme.border }]} />
              <View style={S.statItem}>
                <Text style={[S.statVal, { color: theme.wind }]}>{day.windMax} km/j</Text>
                <Text style={[S.statLbl, { color: theme.textMuted }]}>Angin maks</Text>
              </View>
              <View style={[S.statDiv, { backgroundColor: theme.border }]} />
              <View style={S.statItem}>
                <Text style={[S.statVal, { color: '#fbbf24' }]}>{day.precSum?.toFixed(1) ?? 0} mm</Text>
                <Text style={[S.statLbl, { color: theme.textMuted }]}>Curah hujan</Text>
              </View>
            </View>

            {day.risks?.length > 0 && (
              <View style={S.risksWrap}>
                {day.risks.map((r, j) => (
                  <View key={j} style={[S.riskRow, { backgroundColor: r.color + '0a', borderColor: r.color + '30' }]}>
                    <Text style={S.riskIcon}>{r.icon}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={[S.riskLabel, { color: r.color }]}>{r.label}</Text>
                      <Text style={[S.riskDesc, { color: theme.textSub }]}>{r.desc}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Period detail */}
        <View style={S.sectionTitleRow}>
          <Text style={[S.sectionTitle, { color: theme.textMuted }]}>DETAIL PER WAKTU</Text>
          <View style={[S.sectionLine, { backgroundColor: theme.border }]} />
        </View>

        {PERIOD_CONFIG.map(period => {
          const stats = dayHourly
            ? getPeriodStats(dayHourly, period)
            : {
              avgRain: day?.rain ?? 0, maxRain: day?.rain ?? 0,
              avgTemp: day ? Math.round((day.tempMax + day.tempMin) / 2) : 0, hours: []
            };
          const isExp = expandedPeriod === period.id;
          const barC = pctColor(stats.avgRain) || theme.border;

          return (
            <TouchableOpacity key={period.id}
              style={[S.periodCard, { backgroundColor: theme.card, borderColor: theme.border, ...theme.shadowSoft }]}
              onPress={() => setExpandedPeriod(isExp ? null : period.id)} activeOpacity={0.85}>
              <View style={S.periodTop}>
                <View style={S.periodIcon}><WeatherIcon category={period.category} size={30} hour={period.hour} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={[S.periodLabel, { color: theme.text }]}>{period.label}</Text>
                  <View style={[S.periodBar, { backgroundColor: theme.borderSoft }]}>
                    <View style={[S.periodBarFill, { width: `${Math.min(100, stats.avgRain)}%`, backgroundColor: barC }]} />
                  </View>
                </View>
                <View style={S.periodRight}>
                  <Text style={[S.periodPct, { color: barC }]}>{stats.avgRain}%</Text>
                  <Text style={[S.periodTemp, { color: theme.textSub }]}>{stats.avgTemp}°C</Text>
                  <Text style={[S.chevron, { color: theme.textMuted }]}>{isExp ? '▲' : '▼'}</Text>
                </View>
              </View>

              {isExp && (
                <View style={[S.expandBox, { borderTopColor: theme.border }]}>
                  <Text style={[S.expandTitle, { color: theme.textSub }]}>Peluang hujan per jam:</Text>
                  {stats.hours.length > 0 ? (
                    <View style={S.hourGrid}>
                      {stats.hours.map((h, hi) => {
                        const col = pctColor(h.rain) || theme.border;
                        const isPeak = h.rain === stats.maxRain && h.rain >= 30;
                        return (
                          <View key={hi} style={[S.hourItem, {
                            backgroundColor: (pctColor(h.rain) || '#94a3b8') + '0c',
                            borderColor: isPeak ? col : 'transparent',
                            borderWidth: isPeak ? 1.5 : 1,
                          }]}>
                            <Text style={[S.hourTime, { color: theme.textSub }]}>{h.time}</Text>
                            <Text style={[S.hourPct, { color: col, fontWeight: isPeak ? '800' : '600' }]}>{h.rain}%</Text>
                            {isPeak && <Text style={[S.hourPeak, { color: col }]}>▲ Puncak</Text>}
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <Text style={[S.noData, { color: theme.textSub }]}>
                      {stats.avgRain >= 50 ? `Kemungkinan besar hujan di periode ini (rata-rata ${stats.avgRain}%).`
                        : stats.avgRain >= 25 ? `Ada kemungkinan gerimis di periode ini (${stats.avgRain}%).`
                          : `Kondisi relatif kering di periode ini (${stats.avgRain}%).`}
                    </Text>
                  )}
                </View>
              )}
            </TouchableOpacity>
          );
        })}
        <View style={{ height: 50 }} />
      </ScrollView>
    </View>
  );
}

const makeStyles = t => StyleSheet.create({
  bg: { flex: 1, backgroundColor: t.bg },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 16, paddingTop: 52, borderBottomWidth: 1
  },
  back: { fontSize: 14, width: 70, fontWeight: '500' },
  headerTitle: { fontWeight: '700', fontSize: 16 },
  dayPickerScroll: { maxHeight: 110 },
  dayPicker: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  dayBtn: { borderRadius: 14, padding: 12, alignItems: 'center', borderWidth: 1, minWidth: 76, gap: 3 },
  dayBtnName: { fontSize: 11, fontWeight: '700' },
  dayBtnIcon: { marginVertical: 2, alignItems: 'center', justifyContent: 'center' },
  dayBtnDate: { fontSize: 10 },
  dayBtnRain: { fontSize: 11, fontWeight: '700' },
  dayCard: { margin: 16, borderRadius: 18, padding: 20, borderWidth: 1 },
  dayCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  dayCardTitle: { fontSize: 18, fontWeight: '800' },
  dayCardWmo: { fontSize: 13, marginTop: 4, lineHeight: 19 },
  confBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, marginTop: 6, alignSelf: 'flex-start' },
  confTxt: { fontSize: 10 },
  dayCardRight: { alignItems: 'flex-end', gap: 8 },
  levelBadge: { borderRadius: 8, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5 },
  levelTxt: { fontSize: 12, fontWeight: '700' },
  statsRow: { flexDirection: 'row', borderTopWidth: 1, paddingTop: 14, gap: 4 },
  statItem: { flex: 1, alignItems: 'center' },
  statVal: { fontWeight: '700', fontSize: 14 },
  statLbl: { fontSize: 9, marginTop: 3, textAlign: 'center' },
  statDiv: { width: 1 },
  risksWrap: { marginTop: 12, gap: 8 },
  riskRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 10, padding: 12, borderWidth: 1 },
  riskIcon: { fontSize: 16, marginTop: 1 },
  riskLabel: { fontWeight: '700', fontSize: 12, marginBottom: 2 },
  riskDesc: { fontSize: 11, lineHeight: 17 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginTop: 10, marginBottom: 10 },
  sectionTitle: { fontSize: 10, fontWeight: '700', letterSpacing: 1.8, textTransform: 'uppercase' },
  sectionLine: { flex: 1, height: 1 },
  periodCard: { marginHorizontal: 16, marginBottom: 10, borderRadius: 16, padding: 16, borderWidth: 1 },
  periodTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  periodIcon: { width: 34, alignItems: 'center', justifyContent: 'center' },
  periodLabel: { fontWeight: '700', fontSize: 14, marginBottom: 8 },
  periodBar: { height: 6, borderRadius: 3, overflow: 'hidden' },
  periodBarFill: { height: 6, borderRadius: 3 },
  periodRight: { alignItems: 'flex-end', gap: 3, minWidth: 52 },
  periodPct: { fontWeight: '800', fontSize: 18 },
  periodTemp: { fontSize: 12 },
  chevron: { fontSize: 10 },
  expandBox: { marginTop: 14, paddingTop: 14, borderTopWidth: 1 },
  expandTitle: { fontSize: 11, marginBottom: 10 },
  hourGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hourItem: { borderRadius: 10, padding: 10, alignItems: 'center', minWidth: 62 },
  hourTime: { fontSize: 11 },
  hourPct: { fontSize: 15, marginTop: 2 },
  hourPeak: { fontSize: 9, marginTop: 1 },
  noData: { fontSize: 13, lineHeight: 21 },
});