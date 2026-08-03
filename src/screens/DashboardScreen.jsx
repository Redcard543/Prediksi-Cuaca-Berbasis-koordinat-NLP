import React, { useState } from 'react';
import Text from '../components/CustomText';
import { View, ScrollView, TouchableOpacity, StyleSheet, Dimensions, Switch, Platform } from 'react-native';
import { LineChart } from 'react-native-gifted-charts';
import { useTheme } from '../context/ThemeContext';
import { getWmoInfo, getWindDirection, getUvLabel, getVisibilityLabel } from '../utils/wmoHelper';
import AlertCard from '../components/AlertCard';
import HourlyTimeline from '../components/HourlyTimeline';
import PeriodCard from '../components/PeriodCard';
import WeatherIcon from '../components/WeatherIcon';
import MetricIcon from '../components/MetricIcon';

const { width } = Dimensions.get('window');
const CHART_W = width - 48;
const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function hourCat(rain) {
  if (rain >= 70) return 'storm';
  if (rain >= 50) return 'rain';
  if (rain >= 30) return 'drizzle';
  if (rain >= 15) return 'cloudy';
  return 'clear';
}

export default function DashboardScreen({ route, navigation }) {
  const { theme, isDark, toggleTheme } = useTheme();
  const { result, lat, lon, accuracy, rawData, cityName } = route.params;
  const { current, stats, charts, rainWindows, periodAnalysis, forecast7d, weeklyRisk, nlp } = result;
  const [chartTab, setChartTab] = useState('rain');
  const [expandedDay, setExpandedDay] = useState(null);
  const wmo = getWmoInfo(current.wmoCode);
  const locationLabel = cityName || `${lat.toFixed(4)}°`;
  const S = makeStyles(theme);

  const chartConfigs = {
    rain: { data: charts.rain, color: theme.rain, unit: '%', label: 'Hujan' },
    temp: { data: charts.temp, color: theme.temp, unit: '°C', label: 'Suhu' },
    wind: { data: charts.wind, color: theme.wind, unit: 'km/j', label: 'Angin' },
    humid: { data: charts.humid, color: theme.humid, unit: '%', label: 'Lembab' },
    uv: { data: charts.uv, color: theme.uv, unit: 'idx', label: 'UV' },
    prec: { data: charts.prec, color: '#818cf8', unit: 'mm', label: 'Curah' },
  };
  const ac = chartConfigs[chartTab];
  const chartData = (ac.data || []).map((v, i) => ({ value: v ?? 0, label: i % 4 === 0 ? (charts.labels?.[i] ?? '') : '' }));

  return (
    <ScrollView style={[S.bg, { backgroundColor: theme.bg }]} showsVerticalScrollIndicator={false}>
      {/* ── HEADER ───────────────── */}
      <View style={[S.header, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
        <View style={S.headerTop}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={S.backRow}>
            <Text style={[S.backArrow, { color: theme.accent }]}>←</Text>
            <Text style={[S.backTxt, { color: theme.textMuted }]}>Kembali</Text>
          </TouchableOpacity>
          <View style={S.themeRow}>
            <View style={{ transform: [{ scale: 0.8 }] }}>
              <WeatherIcon category="clear" size={28} hour={isDark ? 2 : 12} />
            </View>
            <Switch value={!isDark} onValueChange={toggleTheme}
              trackColor={{ false: '#1a3050', true: '#bae6fd' }}
              thumbColor={isDark ? '#38bdf8' : '#4A6CF7'}
              style={{ transform: [{ scaleX: 0.78 }, { scaleY: 0.78 }] }} />
          </View>
        </View>
        <View style={S.headerRow}>
          <WeatherIcon category={wmo.category} size={64} hour={new Date().getHours()} />
          <View style={S.headerInfo}>
            <Text style={[S.headerTemp, { color: theme.text }]}>
              {current.temp}°
              <Text style={[S.headerCond, { color: theme.textSub }]}>  {wmo.label}</Text>
            </Text>
            <Text style={[S.headerHiLo, { color: theme.textMuted }]}>
              ▲ {stats.tempMax}°  ▼ {stats.tempMin}°  ·  Terasa {current.feels}°
            </Text>
            <View style={S.headerLocRow}>
              <Text style={{ fontSize: 12, color: theme.accent }}>📍 </Text>
              <Text style={[S.headerCoord, { color: theme.textMuted }]}>
                {locationLabel}{accuracy ? ` · ±${accuracy}m` : ''}
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* ── 3-DAY MINI FORECAST ──────── */}
      <View style={[S.card, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
        <Text style={[S.cardLabel, { color: theme.textMuted }]}>PRAKIRAAN CUACA</Text>
        {forecast7d.slice(0, 3).map((d, i) => {
          const dateObj = new Date(d.date + 'T00:00:00');
          const dayName = i === 0 ? 'Hari Ini' : DAYS[dateObj.getDay()];
          const dWmo = getWmoInfo(d.wmo);
          return (
            <View key={i} style={[S.miniRow, i < 2 && { borderBottomWidth: 1, borderBottomColor: theme.border }]}>
              <WeatherIcon category={dWmo.category} size={26} hour={12} />
              <View style={{ flex: 1 }}>
                <Text style={[S.miniDayTxt, { color: theme.text }]}>{dayName}</Text>
                <Text style={[S.miniCondTxt, { color: theme.textMuted }]}>{dWmo.label}</Text>
              </View>
              <Text style={[S.miniTemp, { color: theme.text }]}>{Math.round(d.tempMax)}° / {Math.round(d.tempMin)}°</Text>
            </View>
          );
        })}
        <TouchableOpacity onPress={() => navigation.navigate('MonthlyForecast', { lat, lon })} style={S.forecastLink}>
          <Text style={[S.forecastLinkTxt, { color: theme.accent }]}>Lihat 30 hari →</Text>
        </TouchableOpacity>
      </View>

      {/* ── HOURLY CHART ─────────────── */}
      <View style={[S.card, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
        <Text style={[S.cardLabel, { color: theme.textMuted }]}>PRAKIRAAN PER JAM</Text>
        <Text style={{ fontSize: 11, color: theme.textMuted, marginBottom: 12, lineHeight: 16 }}>
          Angka suhu & ikon di bawah berasal langsung dari data satelit cuaca global — belum diproses AI.
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={S.hourlyInner}>
            {(charts.labels || []).slice(0, 12).map((lbl, i) => {
              const temp = charts.temp?.[i]?.toFixed(0) ?? '--';
              const rain = charts.rain?.[i] ?? 0;
              const wind = charts.wind?.[i]?.toFixed(1) ?? '--';
              const labelHour = parseInt(lbl?.split(':')[0], 10);
              return (
                <View key={i} style={S.hourCol}>
                  <Text style={[S.hourTemp, { color: theme.text }]}>{temp}°</Text>
                  <View style={[S.hourDot, { backgroundColor: theme.accent }]} />
                  <WeatherIcon category={hourCat(rain)} size={20} hour={isNaN(labelHour) ? undefined : labelHour} />
                  <Text style={[S.hourWind, { color: theme.textMuted }]}>{wind}</Text>
                  <Text style={[S.hourLbl, { color: theme.textMuted }]}>{i === 0 ? 'Now' : lbl}</Text>
                </View>
              );
            })}
          </View>
        </ScrollView>
      </View>

      {/* ── DETAILS GRID ───────────────── */}
      <View style={{ paddingTop: 22 }}>
        <Text style={[S.sectionTitle, { color: theme.textMuted, paddingHorizontal: 24 }]}>KONDISI SAAT INI</Text>
        <View style={S.detailGrid}>
          <View style={[S.detailCard, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
            <View style={S.detailHeader}><MetricIcon type="wind" size={24} /><Text style={[S.detailLabel, { color: theme.textMuted }]}>ANGIN</Text></View>
            <Text style={[S.detailVal, { color: theme.text }]}>{current.wind}<Text style={S.detailUnit}> km/j</Text></Text>
            <Text style={[S.detailSub, { color: theme.textMuted }]}>{getWindDirection(current.windDir)}</Text>
          </View>
          <View style={[S.detailCard, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
            <View style={S.detailHeader}><MetricIcon type="therm" size={24} /><Text style={[S.detailLabel, { color: theme.textMuted }]}>TERASA</Text></View>
            <Text style={[S.detailVal, { color: theme.text }]}>{current.feels}<Text style={S.detailUnit}>°</Text></Text>
            <Text style={[S.detailSub, { color: theme.textMuted }]}>Suhu {current.temp}°</Text>
          </View>
        </View>
        <View style={S.detailGrid}>
          <View style={[S.detailCard, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
            <View style={S.detailHeader}><MetricIcon type="uv" size={24} /><Text style={[S.detailLabel, { color: theme.textMuted }]}>UV INDEX</Text></View>
            <Text style={[S.detailVal, { color: theme.text }]}>{current.uv}</Text>
            <Text style={[S.detailSub, { color:
              current.uv >= 11 ? '#f87171' : current.uv >= 8 ? '#fb923c' :
              current.uv >= 6 ? '#fbbf24' : '#2EAA7A' }]}>
              {current.uv >= 11 ? '🔵 Ekstrem — wajib tabir surya'
                : current.uv >= 8 ? '🟠 Sangat tinggi — pakai SPF 50+'
                : current.uv >= 6 ? '🟡 Tinggi — hindari 10–14.00'
                : current.uv >= 3 ? '🟢 Sedang — aman beraktivitas'
                : '🟢 Rendah — aman'}
            </Text>
          </View>
          <View style={[S.detailCard, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
            <View style={S.detailHeader}><MetricIcon type="pressure" size={24} /><Text style={[S.detailLabel, { color: theme.textMuted }]}>TEKANAN UDARA</Text></View>
            <Text style={[S.detailVal, { color: theme.text }]}>{current.pressure}<Text style={S.detailUnit}> hPa</Text></Text>
            <Text style={[S.detailSub, { color: theme.textMuted }]}>
              {current.pressure > 1015 ? '↑ Stabil — cuaca cenderung cerah'
                : current.pressure < 1005 ? '↓ Rendah — cuaca bisa memburuk'
                : '→ Normal'}
            </Text>
          </View>
        </View>
        <View style={S.detailGrid}>
          <View style={[S.detailCard, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
            <View style={S.detailHeader}><MetricIcon type="humid" size={24} /><Text style={[S.detailLabel, { color: theme.textMuted }]}>KELEMBABAN</Text></View>
            <Text style={[S.detailVal, { color: theme.text }]}>{current.humid}<Text style={S.detailUnit}>%</Text></Text>
            <Text style={[S.detailSub, { color: theme.textMuted }]}>
              {current.humid >= 90 ? '💧 Sangat lembab — potensi hujan'
                : current.humid >= 75 ? '💧 Lembab — terasa gerah'
                : current.humid < 50 ? '🚫 Kering — minum lebih banyak'
                : '✅ Nyaman'}
            </Text>
          </View>
          <View style={[S.detailCard, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
            <View style={S.detailHeader}><MetricIcon type="visibility" size={24} /><Text style={[S.detailLabel, { color: theme.textMuted }]}>JARAK PANDANG</Text></View>
            <Text style={[S.detailVal, { color: theme.text }]}>{(current.visibility / 1000).toFixed(1)}<Text style={S.detailUnit}> km</Text></Text>
            <Text style={[S.detailSub, { color: theme.textMuted }]}>
              {current.visibility >= 10000 ? '👁️ Sangat jelas'
                : current.visibility >= 5000 ? '👁️ Jelas'
                : current.visibility >= 1000 ? '🌫️ Agak berkabut'
                : '🌫️ Berkabut — hati-hati berkendara'}
            </Text>
          </View>
        </View>
        <View style={S.detailGrid}>
          <View style={[S.detailCard, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
            <View style={S.detailHeader}><MetricIcon type="rain" size={24} /><Text style={[S.detailLabel, { color: theme.textMuted }]}>CURAH HUJAN</Text></View>
            <Text style={[S.detailVal, { color: theme.text }]}>{stats.totalPrec}<Text style={S.detailUnit}> mm</Text></Text>
            <Text style={[S.detailSub, { color: theme.textMuted }]}>24 jam ke depan</Text>
          </View>
          <View style={[S.detailCard, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
            <View style={S.detailHeader}><MetricIcon type="cloud" size={24} /><Text style={[S.detailLabel, { color: theme.textMuted }]}>AWAN</Text></View>
            <Text style={[S.detailVal, { color: theme.text }]}>{current.cloud}<Text style={S.detailUnit}>%</Text></Text>
            <Text style={[S.detailSub, { color: theme.textMuted }]}>Tutupan awan</Text>
          </View>
        </View>
      </View>

      {/* ── ALERTS ─────────────────────── */}
      {(result.regional?.alerts || nlp.alerts).length > 0 && (
        <View style={S.section}>
          <Text style={[S.sectionTitle, { color: theme.textMuted }]}>PERINGATAN</Text>
          {(result.regional?.alerts || nlp.alerts).map(a => <AlertCard key={a.id} alert={a} />)}
        </View>
      )}

      {/* ── POLA HARIAN ────────────────── */}
      <View style={S.section}>
        <Text style={[S.sectionTitle, { color: theme.textMuted }]}>POLA HARI INI</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
          {periodAnalysis.filter(p => p.dominant).map(p => <PeriodCard key={p.id} period={p} />)}
        </ScrollView>
      </View>

      {/* ── AI TIMELINE ────────────────── */}
      <View style={S.section}>
        <Text style={[S.sectionTitle, { color: theme.textMuted }]}>PREDIKSI AI</Text>
        <Text style={{ fontSize: 11, color: theme.textMuted, marginBottom: 12, lineHeight: 16 }}>
          AI menganalisis 6 sinyal cuaca sekaligus untuk menentukan kapan persisnya hujan akan terjadi, seberapa lama, dan seberapa deras — bukan sekadar menampilkan angka dari satelit.
        </Text>
        <HourlyTimeline charts={charts} rainWindows={rainWindows} />
      </View>

      {/* ── GRAFIK ─────────────────────── */}
      <View style={S.section}>
        <Text style={[S.sectionTitle, { color: theme.textMuted }]}>GRAFIK 24 JAM</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {Object.entries(chartConfigs).map(([key, cfg]) => (
              <TouchableOpacity key={key}
                style={[S.tab, { backgroundColor: chartTab === key ? cfg.color : theme.card, borderColor: chartTab === key ? cfg.color : theme.border }]}
                onPress={() => setChartTab(key)} activeOpacity={0.7}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: chartTab === key ? '#fff' : theme.textSub }}>{cfg.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
        <View style={[S.chartCardOuter, { backgroundColor: theme.card, ...theme.shadowSoft }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <LineChart data={chartData} spacing={45} initialSpacing={20} height={150}
              color={ac.color} thickness={2.5} curved hideDataPoints
              startFillColor={ac.color} startOpacity={0.1} endOpacity={0}
              backgroundColor="transparent" xAxisColor={theme.border} yAxisColor={theme.border}
              yAxisTextStyle={{ color: theme.textMuted, fontSize: 9 }}
              xAxisLabelTextStyle={{ color: theme.textMuted, fontSize: 9 }}
              noOfSections={4} rulesColor={theme.borderSoft}
              pointerConfig={{
                pointerStripHeight: 130, pointerStripColor: ac.color + '30', pointerStripWidth: 1,
                pointerColor: ac.color, radius: 5, pointerLabelWidth: 70, pointerLabelHeight: 32,
                activatePointersOnLongPress: false, autoAdjustPointerLabelPosition: true,
                pointerLabelComponent: (items) => (
                  <View style={[S.tooltip, { backgroundColor: theme.card, borderColor: ac.color }]}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: ac.color }}>{items[0]?.value?.toFixed(1)} {ac.unit}</Text>
                  </View>
                ),
              }} />
          </ScrollView>
        </View>
      </View>

      {/* ── 7-DAY FORECAST ─────────────── */}
      <View style={S.section}>
        <Text style={[S.sectionTitle, { color: theme.textMuted }]}>PRAKIRAAN 7 HARI</Text>

        {forecast7d.map((d, i) => {
          const dateObj = new Date(d.date + 'T00:00:00');
          const dayName = i === 0 ? 'Hari Ini' : DAYS[dateObj.getDay()];
          const dWmo = getWmoInfo(d.wmo);
          const rainPct = d.rain ?? 0;
          const rainCol = rainPct >= 70 ? '#E05555' : rainPct >= 50 ? '#4A90D9' : rainPct >= 30 ? '#60a5fa' : theme.textSub;
          const LV = { aman: '#2EAA7A', waspada: '#D9961A', siaga: '#fb923c', bahaya: '#E05555' };
          const isExpanded = expandedDay === i;
          return (
            <TouchableOpacity key={i} activeOpacity={0.7} onPress={() => setExpandedDay(isExpanded ? null : i)}
              style={[S.fcRow, { backgroundColor: theme.card, borderColor: theme.border, ...theme.shadowSoft }]}>
              <View style={{ width: 52 }}>
                <Text style={[S.fcDay, { color: theme.text }]}>{dayName}</Text>
                <Text style={{ fontSize: 10, color: theme.textMuted }}>{dateObj.getDate()}/{dateObj.getMonth() + 1}</Text>
              </View>
              <WeatherIcon category={dWmo.category} size={28} hour={12} />
              <Text style={[S.fcCond, { color: theme.textSub }]} numberOfLines={isExpanded ? undefined : 2}>{d.conclusion ?? dWmo.label}</Text>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: rainCol }}>{rainPct}%</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={{ fontSize: 11, color: theme.textSub }}>{Math.round(d.tempMax)}°/{Math.round(d.tempMin)}°</Text>
                  <Text style={{ fontSize: 10, color: theme.textMuted, marginTop: 1 }}>{isExpanded ? '▲' : '▼'}</Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ── NLP ─────────────────────────── */}
      <View style={S.section}>
        <Text style={[S.sectionTitle, { color: theme.textMuted }]}>KONKLUSI REGIONAL</Text>
        <Text style={{ fontSize: 11, color: theme.textMuted, marginBottom: 10, lineHeight: 16 }}>
          Skor di bawah menunjukkan seberapa kuat AI mengarah ke tiap kondisi (bukan peluang hujan)
        </Text>
        {(result.regional?.events || nlp.events).map((e, i) => (
          <View key={i} style={S.probRow}>
            <View style={{ width: 130, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <WeatherIcon category={e.category || 'cloudy'} size={16} hour={12} />
              <Text style={{ fontSize: 11, color: theme.textSub, flex: 1 }}>{e.name}</Text>
            </View>
            <View style={[S.probTrack, { backgroundColor: theme.borderSoft }]}>
              <View style={[S.probFill, { width: `${e.prob}%`, backgroundColor: e.color }]} />
            </View>
            <Text style={{ fontSize: 12, fontWeight: '700', width: 36, textAlign: 'right', color: e.color }}>{e.prob}%</Text>
          </View>
        ))}
        <View style={[S.card, { backgroundColor: theme.card, ...theme.shadowSoft, padding: 18, marginTop: 10 }]}>
          {result.regional && <Text style={[{ fontSize: 14, lineHeight: 22, color: theme.text, fontWeight: 'bold', marginBottom: 8 }]}>{result.regional.conclusion}</Text>}
          <Text style={[{ fontSize: 14, lineHeight: 22, color: theme.text }]}>{nlp.narasi}</Text>
        </View>
      </View>

      {/* ── NAV ─────────────────────────── */}
      <View style={S.navBtns}>
        <TouchableOpacity style={[S.navBtn, { backgroundColor: theme.accent }]} activeOpacity={0.85}
          onPress={() => navigation.navigate('WeeklyDetail', { result: { ...result, _rawData: rawData }, lat, lon, cityName })}>
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>Lihat Detail 7 Hari →</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[S.navBtn, { backgroundColor: theme.card, borderWidth: 1.5, borderColor: theme.accent }]}
          onPress={() => navigation.navigate('Hourly', { result, lat, lon, cityName })} activeOpacity={0.7}>
          <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 15 }}>Detail Jam Per Jam →</Text>
        </TouchableOpacity>
      </View>
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const makeStyles = (theme) => StyleSheet.create({
  bg: { flex: 1 },
  header: {
    paddingTop: Platform.OS === 'android' ? 42 : 56, paddingHorizontal: 24, paddingBottom: 20,
    borderBottomLeftRadius: 0, borderBottomRightRadius: 0, marginBottom: 4
  },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backArrow: { fontSize: 18, fontWeight: '300' },
  backTxt: { fontSize: 14, fontWeight: '500' },
  themeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  headerInfo: { flex: 1 },
  headerTemp: { fontSize: 36, fontWeight: '200', lineHeight: 40 },
  headerCond: { fontSize: 17, fontWeight: '500', color: theme.textSub },
  headerHiLo: { fontSize: 12, marginTop: 5, fontWeight: '500' },
  headerCoord: { fontSize: 11, marginTop: 3 },
  headerLocRow: { flexDirection: 'row', alignItems: 'center', marginTop: 3 },

  card: { marginHorizontal: 20, borderRadius: 22, padding: 18, marginTop: 12 },
  cardLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1.3, marginBottom: 14 },
  miniRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
  miniDayTxt: { fontSize: 13, fontWeight: '600' },
  miniCondTxt: { fontSize: 11, marginTop: 2 },
  miniTemp: { fontSize: 13, fontWeight: '600' },
  forecastLink: { alignItems: 'flex-end', paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.border, marginTop: 4 },
  forecastLinkTxt: { fontSize: 12, fontWeight: '600' },

  hourlyInner: { flexDirection: 'row', gap: 4 },
  hourCol: { alignItems: 'center', width: 52, gap: 4 },
  hourTemp: { fontSize: 12, fontWeight: '600' },
  hourDot: { width: 5, height: 5, borderRadius: 3 },
  hourWind: { fontSize: 9 },
  hourLbl: { fontSize: 10, fontWeight: '500' },

  section: { paddingHorizontal: 24, paddingTop: 22 },
  sectionTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4, marginBottom: 12, paddingHorizontal: 0 },

  detailGrid: { flexDirection: 'row', gap: 12, paddingHorizontal: 24, marginBottom: 12 },
  detailCard: { flex: 1, borderRadius: 22, padding: 18 },
  detailHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  detailLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1.2 },
  detailVal: { fontSize: 28, fontWeight: '700', marginTop: 4 },
  detailUnit: { fontSize: 14, fontWeight: '400' },
  detailSub: { fontSize: 11, marginTop: 6 },

  chartCardOuter: { marginHorizontal: 20, borderRadius: 22, padding: 14, overflow: 'hidden' },

  tab: { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7, borderWidth: 1 },
  tooltip: { padding: 7, borderRadius: 10, borderWidth: 1, alignItems: 'center' },

  weekBox: { borderRadius: 16, borderWidth: 1, padding: 14, marginBottom: 10 },
  fcRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 18, marginBottom: 8, gap: 10, borderWidth: 1 },
  fcDay: { fontWeight: '600', fontSize: 13 },
  fcCond: { flex: 1, fontSize: 12 },

  probRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, paddingHorizontal: 0 },
  probTrack: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  probFill: { height: 6, borderRadius: 3 },

  navBtns: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 4, gap: 10 },
  navBtn: { borderRadius: 22, padding: 18, alignItems: 'center' },
});