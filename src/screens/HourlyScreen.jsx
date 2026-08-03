import React, { useState } from 'react';
import Text from '../components/CustomText';
import { View, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { getWmoInfo } from '../utils/wmoHelper';

const IC = { badai:'#f87171', lebat:'#3b82f6', sedang:'#60a5fa', ringan:'#93c5fd', gerimis:'#bfdbfe' };
const PARAMS = [
  { key:'rain', unit:'%',   title:'Hujan' },
  { key:'temp', unit:'°C',  title:'Suhu' },
  { key:'wind', unit:'km/j',title:'Angin' },
  { key:'humid',unit:'%',   title:'Lembab' },
  { key:'uv',   unit:'idx', title:'UV' },
  { key:'prec', unit:'mm',  title:'Curah' },
];

export default function HourlyScreen({ route, navigation }) {
  const { theme } = useTheme();
  const { result } = route.params;
  const { charts, rainWindows } = result;
  const [activeParam, setActiveParam] = useState('rain');

  const rwMap = {};
  rainWindows.forEach(w => { for (let h = w.startHour; h <= w.endHour; h++) rwMap[h] = w; });
  const S = makeStyles(theme);

  return (
    <View style={S.bg}>
      <View style={[S.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={[S.backTxt, { color: theme.accent }]}>← Dashboard</Text>
        </TouchableOpacity>
        <Text style={[S.headerTitle, { color: theme.text }]}>Detail Jam Per Jam</Text>
        <View style={{ width: 80 }} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false}
        style={[S.tabScroll, { borderBottomColor: theme.border }]}
        contentContainerStyle={S.tabContent}>
        {PARAMS.map(p => {
          const on = activeParam === p.key;
          return (
            <TouchableOpacity key={p.key}
              style={[S.tab, { backgroundColor: on ? theme.accent : theme.card, borderColor: on ? theme.accent : theme.border }]}
              onPress={() => setActiveParam(p.key)} activeOpacity={0.7}>
              <Text style={[S.tabTxt, { color: on ? '#fff' : theme.textSub, fontWeight: on ? '700' : '500' }]}>
                {p.title}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
        {rainWindows.length > 0 && (
          <View style={[S.legendBox, { backgroundColor: theme.card, borderColor: theme.border, ...theme.shadowSoft }]}>
            <Text style={[S.legendTitle, { color: theme.accent }]}>Prediksi AI — Window Hujan</Text>
            {rainWindows.map((w, i) => (
              <Text key={i} style={[S.legendItem, { color: theme.textSub }]}>
                <Text style={{ color: IC[w.intensity], fontWeight: '700' }}>{w.intensity.toUpperCase()}</Text>
                {`  ${w.startLabel} → ${w.ongoing ? 'berlanjut' : w.endLabel}  (${w.durationHrs} jam · puncak ${w.peakRain}%)`}
              </Text>
            ))}
          </View>
        )}

        {(charts.labels || []).map((lbl, i) => {
          const rw = rwMap[i], isR = !!rw;
          const rP = charts.rain?.[i] ?? 0;
          const tmp = charts.temp?.[i]?.toFixed(1) ?? '--';
          const hum = charts.humid?.[i] ?? '--';
          const vals = { rain:`${rP}%`, temp:`${tmp}°C`, wind:`${charts.wind?.[i]?.toFixed(0)??'--'} km/j`,
            humid:`${hum}%`, uv:`${charts.uv?.[i]?.toFixed(1)??'--'}`, prec:`${charts.prec?.[i]?.toFixed(2)??'--'} mm` };
          const rowBg = isR ? IC[rw.intensity]+'0c' : i%2===0 ? theme.card : theme.cardAlt;

          return (
            <View key={i} style={[S.row, { backgroundColor: rowBg }]}>
              <Text style={[S.colTime, { color: theme.textSub }]}>{lbl}</Text>
              {isR ? <View style={[S.rainDot, { backgroundColor: IC[rw.intensity] }]} /> : <View style={S.rainDotEmpty} />}
              <Text style={[S.colMain, { color: isR ? IC[rw.intensity] : theme.text, fontWeight: isR ? '700' : '500' }]}>{vals[activeParam]}</Text>
              <Text style={[S.colSub, { color: theme.textMuted }]}>{tmp}° · 💧{hum}%</Text>
              <View style={S.miniBarWrap}>
                <View style={[S.miniBar, { width: `${rP}%`, backgroundColor: isR ? IC[rw.intensity] : theme.border }]} />
              </View>
            </View>
          );
        })}
        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const makeStyles = t => StyleSheet.create({
  bg:          { flex:1, backgroundColor: t.bg },
  header:      { flexDirection:'row', justifyContent:'space-between', alignItems:'center',
                 paddingHorizontal:20, paddingVertical:16, paddingTop:52, borderBottomWidth:1 },
  backTxt:     { fontSize:14, width:80, fontWeight:'500' },
  headerTitle: { fontWeight:'700', fontSize:16 },
  tabScroll:   { maxHeight:56, borderBottomWidth:1 },
  tabContent:  { paddingHorizontal:16, paddingVertical:10, gap:8 },
  tab:         { borderRadius:20, paddingHorizontal:14, paddingVertical:8, borderWidth:1 },
  tabTxt:      { fontSize:13 },
  legendBox:   { margin:16, borderRadius:14, padding:16, borderWidth:1 },
  legendTitle: { fontWeight:'700', fontSize:13, marginBottom:10 },
  legendItem:  { fontSize:12, marginBottom:5, lineHeight:18 },
  row:         { flexDirection:'row', alignItems:'center', paddingHorizontal:18, paddingVertical:14, gap:10 },
  colTime:     { width:50, fontSize:13, fontWeight:'600' },
  rainDot:     { width:8, height:8, borderRadius:4, flexShrink:0 },
  rainDotEmpty:{ width:8, height:8 },
  colMain:     { width:90, fontSize:14 },
  colSub:      { flex:1, fontSize:11 },
  miniBarWrap: { width:70, height:8, backgroundColor:t.borderSoft, borderRadius:4, overflow:'hidden' },
  miniBar:     { height:8, borderRadius:4 },
});