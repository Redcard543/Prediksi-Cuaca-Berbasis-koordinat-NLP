import React from 'react';
import Text from './CustomText';
import { View, ScrollView, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import WeatherIcon from './WeatherIcon';

const INTENSITY_COLOR = {
  petir:   '#f87171',
  lebat:   '#3b82f6',
  sedang:  '#60a5fa',
  ringan:  '#93c5fd',
  gerimis: '#bfdbfe',
};

const INTENSITY_LABEL = {
  petir:   'Petir',
  lebat:   'Lebat',
  sedang:  'Sedang',
  ringan:  'Ringan',
  gerimis: 'Gerimis',
};

const INTENSITY_CAT = {
  petir:   'storm',
  lebat:   'rain',
  sedang:  'rain',
  ringan:  'drizzle',
  gerimis: 'drizzle',
};

function pctColor(pct) {
  if (pct >= 75) return '#f87171';
  if (pct >= 50) return '#3b82f6';
  if (pct >= 35) return '#60a5fa';
  return null;
}

export default function HourlyTimeline({ charts, rainWindows }) {
  const { theme } = useTheme();

  const rwMap = {};
  rainWindows.forEach(w => {
    for (let h = w.startHour; h <= w.endHour; h++) rwMap[h] = w;
  });

  const S = makeStyles(theme);

  return (
    <View>
      {/* ── Ringkasan window AI ─────────────────────────── */}
      <View style={[S.summaryBox, { backgroundColor: theme.card, borderColor: theme.border, ...theme.shadowSoft }]}>
        <Text style={[S.summaryTitle, { color: theme.accent }]}>
          Prediksi AI — Jadwal Hujan Radius ±1 km
        </Text>
        <Text style={{ fontSize: 10, color: theme.textMuted, marginBottom: 10, lineHeight: 15 }}>
          Hasil analisis AI dari 6 sinyal atmosfer. Bukan angka langsung dari satelit.
        </Text>
        {rainWindows.length === 0 ? (
          <Text style={[S.noRain, { color: theme.textSub }]}>
            ✅ Tidak ada potensi hujan signifikan dalam 24 jam ke depan
          </Text>
        ) : (
          rainWindows.map((w, i) => (
            <View key={i} style={[S.windowRow, {
              backgroundColor: INTENSITY_COLOR[w.intensity] + '0a',
              borderColor:     INTENSITY_COLOR[w.intensity] + '30',
            }]}>
              {/* Jam + badge intensitas */}
              <View style={S.windowTop}>
                <Text style={[S.windowTime, { color: INTENSITY_COLOR[w.intensity] }]}>
                  🕐 {w.startLabel}
                  {!w.ongoing && w.endLabel ? ` → ${w.endLabel}` : ' → berlanjut'}
                </Text>
                <View style={[S.intensBadge, { backgroundColor: INTENSITY_COLOR[w.intensity] }]}>
                  <WeatherIcon category={INTENSITY_CAT[w.intensity] || 'rain'} size={14} hour={12} />
                  <Text style={S.intensText}>{INTENSITY_LABEL[w.intensity] || w.intensity}</Text>
                </View>
              </View>

              {/* Statistik detail */}
              <View style={S.windowDetail}>
                <View style={S.windowStat}>
                  <Text style={[S.windowStatVal, { color: INTENSITY_COLOR[w.intensity] }]}>
                    {w.peakRain}%
                  </Text>
                  <Text style={[S.windowStatLbl, { color: theme.textMuted }]}>Puncak</Text>
                </View>
                <View style={[S.dividerV, { backgroundColor: theme.border }]} />
                <View style={S.windowStat}>
                  <Text style={[S.windowStatVal, { color: theme.text }]}>
                    {w.durationMins && w.durationMins < 90
                      ? `~${w.durationMins} mnt`
                      : `±${w.durationHrs} jam`}
                  </Text>
                  <Text style={[S.windowStatLbl, { color: theme.textMuted }]}>Durasi</Text>
                </View>
                <View style={[S.dividerV, { backgroundColor: theme.border }]} />
                <View style={S.windowStat}>
                  <Text style={[S.windowStatVal, { color: theme.text }]}>
                    {w.avgPrec > 0 ? `${w.avgPrec} mm/j` : '—'}
                  </Text>
                  <Text style={[S.windowStatLbl, { color: theme.textMuted }]}>Curah</Text>
                </View>
                {w.peakLabel && w.peakLabel !== w.startLabel && (
                  <>
                    <View style={[S.dividerV, { backgroundColor: theme.border }]} />
                    <View style={S.windowStat}>
                      <Text style={[S.windowStatVal, { color: theme.text }]}>{w.peakLabel}</Text>
                      <Text style={[S.windowStatLbl, { color: theme.textMuted }]}>Jam puncak</Text>
                    </View>
                  </>
                )}
              </View>
            </View>
          ))
        )}
      </View>

      {/* ── Grafik bar per jam ──────────────────────────── */}
      <Text style={[S.chartTitle, { color: theme.textMuted }]}>
        Peluang Hujan Per Jam (%)
      </Text>
      <Text style={{ fontSize: 10, color: theme.textMuted, marginBottom: 8, lineHeight: 15 }}>
        Data langsung dari satelit cuaca global — belum diproses AI.
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={S.timelineRow}>
          {(charts.labels || []).map((lbl, i) => {
            const pct      = charts.rain?.[i] ?? 0;
            const temp     = charts.temp?.[i]?.toFixed(0) ?? '--';
            const wnd      = rwMap[i];
            const isRain   = !!wnd;
            const barColor = isRain ? INTENSITY_COLOR[wnd.intensity] : theme.border;
            const barH     = Math.max(3, Math.round(pct * 0.6));
            const col      = pctColor(pct) || theme.textMuted;

            return (
              <View key={i} style={S.hourCol}>
                <Text style={[S.hourTemp, { color: theme.temp ?? '#fbbf24' }]}>{temp}°</Text>
                <View style={[S.barTrack, { backgroundColor: theme.borderSoft }]}>
                  <View style={[S.barFill, { height: barH, backgroundColor: barColor }]} />
                </View>
                <Text style={[S.hourPct, { color: col, fontWeight: pct >= 35 ? '700' : '400' }]}>
                  {pct}%
                </Text>
                <Text style={[S.hourLbl, { color: theme.textMuted }]}>{lbl}</Text>
                {isRain && (
                  <View style={[S.activeDot, { backgroundColor: INTENSITY_COLOR[wnd.intensity] }]} />
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* Legenda */}
      <View style={S.legend}>
        {[
          { color: '#f87171', label: '≥75% Petir'   },
          { color: '#3b82f6', label: '≥50% Lebat'   },
          { color: '#60a5fa', label: '≥35% Sedang'  },
        ].map((l, i) => (
          <View key={i} style={S.legendItem}>
            <View style={[S.legendDot, { backgroundColor: l.color }]} />
            <Text style={[S.legendTxt, { color: theme.textMuted }]}>{l.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const makeStyles = t => StyleSheet.create({
  summaryBox:    { borderRadius: 16, padding: 16, borderWidth: 1, marginBottom: 14 },
  summaryTitle:  { fontWeight: '700', fontSize: 13, marginBottom: 14, letterSpacing: 0.2 },
  windowRow:     { borderRadius: 12, padding: 14, marginBottom: 8, borderWidth: 1 },
  windowTop:     { flexDirection: 'row', justifyContent: 'space-between',
                   alignItems: 'center', marginBottom: 10 },
  windowTime:    { fontWeight: '700', fontSize: 14 },
  intensBadge:   { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, flexDirection: 'row', alignItems: 'center', gap: 4 },
  intensText:    { color: '#fff', fontSize: 11, fontWeight: '700' },
  windowDetail:  { flexDirection: 'row', alignItems: 'center', gap: 4 },
  windowStat:    { flex: 1, alignItems: 'center' },
  windowStatVal: { fontWeight: '700', fontSize: 14 },
  windowStatLbl: { fontSize: 10, marginTop: 3 },
  dividerV:      { width: 1, height: 28 },
  noRain:        { fontSize: 13, textAlign: 'center', paddingVertical: 10 },
  chartTitle:    { fontSize: 10, letterSpacing: 1.5, textTransform: 'uppercase',
                   marginBottom: 10, marginTop: 4 },
  timelineRow:   { flexDirection: 'row', gap: 2, paddingHorizontal: 2, paddingBottom: 6 },
  hourCol:       { alignItems: 'center', width: 52, gap: 3 },
  hourTemp:      { fontSize: 10, fontWeight: '600' },
  barTrack:      { width: 26, height: 60, borderRadius: 6,
                   justifyContent: 'flex-end', overflow: 'hidden' },
  barFill:       { width: '100%', borderRadius: 5, minHeight: 3 },
  hourPct:       { fontSize: 11 },
  hourLbl:       { fontSize: 10 },
  activeDot:     { width: 6, height: 6, borderRadius: 3 },
  legend:        { flexDirection: 'row', gap: 14, marginTop: 8, paddingHorizontal: 2 },
  legendItem:    { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot:     { width: 6, height: 6, borderRadius: 3 },
  legendTxt:     { fontSize: 10 },
});