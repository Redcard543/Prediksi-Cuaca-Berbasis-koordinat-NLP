import React, { useState } from 'react';
import Text from '../components/CustomText';
import { View, TextInput, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Alert, StatusBar, Switch } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Location from 'expo-location';
import { useTheme } from '../context/ThemeContext';
import { fetchRegionalWeather }   from '../services/weatherApi';
import { analyzeWeather, aggregateRegionalNlp } from '../utils/nlpEngine';
import WeatherIcon from '../components/WeatherIcon';

export default function HomeScreen({ navigation }) {
  const { theme, isDark, toggleTheme } = useTheme();
  const [lat, setLat]         = useState('');
  const [lon, setLon]         = useState('');
  const [loading, setLoading] = useState(false);
  const [gpsMsg, setGpsMsg]   = useState('');
  const [accuracy, setAccuracy] = useState(null);

  const getGPS = async () => {
    setGpsMsg('Meminta izin lokasi...');
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Izin Ditolak', 'Aktifkan izin lokasi di pengaturan HP.');
      setGpsMsg('');
      return;
    }
    setGpsMsg('Mendeteksi posisi GPS... 🛰️');
    try {
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation,
      });
      const la = pos.coords.latitude.toFixed(6);
      const lo = pos.coords.longitude.toFixed(6);
      const ac = Math.round(pos.coords.accuracy);
      setLat(String(la));
      setLon(String(lo));
      setAccuracy(ac);
      setGpsMsg(`✅ Koordinat terdeteksi (±${ac}m akurasi)`);
    } catch (e) {
      setGpsMsg(`❌ GPS gagal: ${e.message}`);
    }
  };

  const predict = async () => {
    const la = parseFloat(lat);
    const lo = parseFloat(lon);
    if (isNaN(la) || isNaN(lo)) {
      Alert.alert('Koordinat tidak valid', 'Masukkan angka desimal yang benar.');
      return;
    }
    if (la < -90 || la > 90 || lo < -180 || lo > 180) {
      Alert.alert('Di luar jangkauan', 'Koordinat harus dalam batas geografis yang valid.');
      return;
    }
    setLoading(true);
    try {
      const rawRegional = await fetchRegionalWeather(la, lo);
      const analyzedRegional = rawRegional.map(raw =>
        analyzeWeather(raw, raw.meta.lat, raw.meta.lon)
      );
      const result = aggregateRegionalNlp(analyzedRegional, rawRegional.map(r => r.meta));

      navigation.navigate('Dashboard', { result, lat: la, lon: lo, accuracy, rawData: rawRegional[0] });
    } catch (e) {
      Alert.alert('Gagal mengambil data', e.message);
    } finally {
      setLoading(false);
    }
  };

  const isValid = lat.trim() !== '' && lon.trim() !== '';
  const S = makeStyles(theme);

  return (
    <ScrollView style={S.bg} contentContainerStyle={S.wrap}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={theme.bg}
      />

      {}
      <View style={S.header}>
        <View>
          <Text style={S.logo}>CuacaPoint</Text>
          <Text style={S.tagline}>Prediksi Cuaca · Radius ±1 km</Text>
        </View>
        <View style={S.themeRow}>
          <View style={{ transform: [{ scale: 0.8 }] }}>
            <WeatherIcon category="clear" size={28} hour={isDark ? 2 : 12} />
          </View>
          <Switch
            value={!isDark}
            onValueChange={toggleTheme}
            trackColor={{ false: '#1e3050', true: '#bae6fd' }}
            thumbColor={isDark ? '#38bdf8' : '#0284c7'}
          />
        </View>
      </View>

      {}
      <View style={[S.infoCard, theme.shadowSoft]}>
        <Text style={S.infoText}>
          Data cuaca diambil dari grid{' '}
          <Text style={{ color: theme.accent, fontWeight: '700' }}>±1 km</Text>
          {' '}dari koordinat yang kamu tentukan menggunakan Open-Meteo API resolusi tinggi.
        </Text>
      </View>

      {}
      <TouchableOpacity
        style={[S.gpsBtn, theme.shadowSoft]}
        onPress={getGPS}
        activeOpacity={0.7}
      >
        <Text style={S.gpsTxt}>📡  Deteksi GPS Otomatis</Text>
      </TouchableOpacity>

      {gpsMsg ? (
        <View style={S.gpsMsgBox}>
          <Text style={[S.gpsMsg, { color: gpsMsg.includes('✅') ? theme.success : theme.textSub }]}>
            {gpsMsg}
          </Text>
          {accuracy && accuracy < 20 && (
            <Text style={[S.accuracyBadge, { backgroundColor: theme.success + '18', color: theme.success }]}>
              Akurasi Tinggi
            </Text>
          )}
        </View>
      ) : null}

      {}
      <View style={S.divRow}>
        <View style={S.divLine} />
        <Text style={S.divTxt}>atau input manual</Text>
        <View style={S.divLine} />
      </View>

      {}
      <View style={S.inputRow}>
        <View style={S.inputWrap}>
          <Text style={S.inputLabel}>LATITUDE</Text>
          <TextInput
            style={S.input}
            value={lat}
            onChangeText={setLat}
            placeholder="-3.595196"
            placeholderTextColor={theme.textMuted}
            keyboardType="numeric"
          />
        </View>
        <View style={S.inputWrap}>
          <Text style={S.inputLabel}>LONGITUDE</Text>
          <TextInput
            style={S.input}
            value={lon}
            onChangeText={setLon}
            placeholder="98.672226"
            placeholderTextColor={theme.textMuted}
            keyboardType="numeric"
          />
        </View>
      </View>

      {}
      <Text style={[S.exampleTitle, { color: theme.textMuted }]}>Contoh koordinat:</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 24 }}>
        {[
          { name: 'Medan',    lat: '3.5896',  lon: '98.6738'  },
          { name: 'Jakarta',  lat: '-6.2088', lon: '106.8456' },
          { name: 'Bali',     lat: '-8.4095', lon: '115.1889' },
          { name: 'Makassar', lat: '-5.1477', lon: '119.4327' },
        ].map(loc => (
          <TouchableOpacity
            key={loc.name}
            style={[S.locChip, { backgroundColor: theme.accentDim, borderColor: theme.border }]}
            onPress={() => { setLat(loc.lat); setLon(loc.lon); setGpsMsg(''); }}
            activeOpacity={0.7}
          >
            <Text style={[S.locChipTxt, { color: theme.accent }]}>📍 {loc.name}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {}
      <TouchableOpacity
        style={[S.predictBtn, !isValid && S.predictOff]}
        onPress={predict}
        disabled={!isValid || loading}
        activeOpacity={0.85}
      >
        {loading ? (
          <LinearGradient
            colors={[theme.accent, theme.accentDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={S.predictGradient}
          >
            <ActivityIndicator color="#fff" />
          </LinearGradient>
        ) : isValid ? (
          <LinearGradient
            colors={[theme.accent, theme.accentDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={S.predictGradient}
          >
            <Text style={S.predictTxt}>⚡  Mulai Prediksi Cuaca</Text>
          </LinearGradient>
        ) : (
          <View style={S.predictGradient}>
            <Text style={[S.predictTxt, { color: theme.textMuted }]}>⚡  Mulai Prediksi Cuaca</Text>
          </View>
        )}
      </TouchableOpacity>

      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

const makeStyles = (theme) => StyleSheet.create({
  bg:           { flex: 1, backgroundColor: theme.bg },
  wrap:         { padding: 24, paddingTop: 56 },

  header:       { flexDirection: 'row', justifyContent: 'space-between',
                  alignItems: 'flex-start', marginBottom: 28 },
  logo:         { fontSize: 28, fontWeight: '800', color: theme.text, letterSpacing: -0.5 },
  tagline:      { fontSize: 12, color: theme.accent, marginTop: 4, letterSpacing: 0.5 },
  themeRow:     { flexDirection: 'row', alignItems: 'center', gap: 8 },
  themeIcon:    { fontSize: 18 },

  infoCard:     { backgroundColor: theme.card, borderRadius: 14,
                  padding: 16, marginBottom: 24, borderWidth: 1, borderColor: theme.border },
  infoText:     { fontSize: 12, color: theme.textSub, lineHeight: 19 },

  gpsBtn:       { backgroundColor: theme.card, borderWidth: 1.5,
                  borderColor: theme.accent, borderRadius: 14,
                  padding: 16, alignItems: 'center', marginBottom: 12 },
  gpsTxt:       { color: theme.accent, fontWeight: '700', fontSize: 15 },

  gpsMsgBox:    { flexDirection: 'row', alignItems: 'center', gap: 8,
                  marginBottom: 14, flexWrap: 'wrap' },
  gpsMsg:       { fontSize: 12 },
  accuracyBadge:{ fontSize: 10, fontWeight: '700', paddingHorizontal: 8,
                  paddingVertical: 3, borderRadius: 6, overflow: 'hidden' },

  divRow:       { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
  divLine:      { flex: 1, height: 1, backgroundColor: theme.border },
  divTxt:       { fontSize: 11, color: theme.textMuted },

  inputRow:     { flexDirection: 'row', gap: 14, marginBottom: 20 },
  inputWrap:    { flex: 1 },
  inputLabel:   { fontSize: 10, color: theme.accent, letterSpacing: 1.5, marginBottom: 8,
                  fontWeight: '600' },
  input:        { backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border,
                  borderRadius: 14, padding: 16, color: theme.text, fontSize: 15 },

  exampleTitle: { fontSize: 11, marginBottom: 10 },
  locChip:      { borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10,
                  marginRight: 8, borderWidth: 1 },
  locChipTxt:   { fontSize: 13, fontWeight: '600' },

  predictBtn:   { borderRadius: 16, overflow: 'hidden', marginTop: 4 },
  predictOff:   { opacity: 0.45 },
  predictGradient: { padding: 18, alignItems: 'center', borderRadius: 16 },
  predictTxt:   { color: '#fff', fontWeight: '800', fontSize: 16 },
});
