import React, { useState, useEffect, useRef } from 'react';
import Text from '../components/CustomText';
import { View, TextInput, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator, Alert, StatusBar, Animated, Dimensions, Switch, Platform } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import * as Location from 'expo-location';
import { useTheme } from '../context/ThemeContext';
import { fetchRegionalWeather } from '../services/weatherApi';
import { analyzeWeather, aggregateRegionalNlp } from '../utils/nlpEngine';
import WeatherIcon from '../components/WeatherIcon';

const { width } = Dimensions.get('window');
const PENTAGON_R = 0.0135;

const DARK_MAP = [
  { elementType: 'geometry', stylers: [{ color: '#1a2138' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8ec3b9' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1a2138' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2a3655' }] },
  { featureType: 'water', elementType: 'geometry.fill', stylers: [{ color: '#0e1626' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
];

function makePentagon(lat, lon) {
  const names = ['Utara', 'Timur Laut', 'Tenggara', 'Barat Daya', 'Barat Laut'];
  const bearings = [0, 72, 144, 216, 288];
  return bearings.map((b, i) => {
    const rad = (b * Math.PI) / 180;
    return {
      lat: lat + PENTAGON_R * Math.cos(rad),
      lon: lon + PENTAGON_R * Math.sin(rad),
      name: names[i],
      bearing: b,
      isCenter: false,
    };
  });
}

export default function MapScreen({ navigation }) {
  const { theme, isDark, toggleTheme } = useTheme();
  const [lat, setLat] = useState('');
  const [lon, setLon] = useState('');
  const [gpsLat, setGpsLat] = useState(null);
  const [gpsLon, setGpsLon] = useState(null);
  const [accuracy, setAccuracy] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('init');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [cityName, setCityName] = useState('');
  const mapRef = useRef(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const reverseGeocode = async (la, lo) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${la}&lon=${lo}&format=json&accept-language=id`,
        { headers: { 'User-Agent': 'CuacaPoint/1.0' } }
      );
      const data = await res.json();
      const a = data.address || {};
      const name = a.city || a.town || a.village || a.county || a.state || 'Lokasi Saya';
      const region = a.state ? (name !== a.state ? `, ${a.state}` : '') : '';
      setCityName(`${name}${region}`);
    } catch (_) {
      setCityName('Lokasi Saya');
    }
  };

  useEffect(() => {
    (async () => {
      setGpsStatus('loading');
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGpsStatus('fail');
        setShowManual(true);
        return;
      }
      try {
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.BestForNavigation,
        });
        const la = parseFloat(pos.coords.latitude.toFixed(6));
        const lo = parseFloat(pos.coords.longitude.toFixed(6));
        const ac = Math.round(pos.coords.accuracy);
        setGpsLat(la);
        setGpsLon(lo);
        setLat(String(la));
        setLon(String(lo));
        setAccuracy(ac);
        setGpsStatus('done');
        reverseGeocode(la, lo);
        Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
      } catch (e) {
        setGpsStatus('fail');
        setShowManual(true);
      }
    })();
  }, []);

  const centerLat = parseFloat(lat) || gpsLat;
  const centerLon = parseFloat(lon) || gpsLon;
  const hasCoords = centerLat != null && centerLon != null && !isNaN(centerLat) && !isNaN(centerLon);

  const allPoints = hasCoords
    ? [
        { lat: centerLat, lon: centerLon, name: 'Lokasi Saya', isCenter: true },
        ...makePentagon(centerLat, centerLon),
      ]
    : [];

  const selectedPoint = allPoints[selectedIdx] || allPoints[0];

  const mapRegion = hasCoords
    ? {
        latitude: centerLat,
        longitude: centerLon,
        latitudeDelta: 0.045,
        longitudeDelta: 0.045,
      }
    : null;

  const applyManual = () => {
    const la = parseFloat(lat);
    const lo = parseFloat(lon);
    if (isNaN(la) || isNaN(lo) || la < -90 || la > 90 || lo < -180 || lo > 180) {
      Alert.alert('Koordinat tidak valid', 'Masukkan koordinat dalam batas geografis yang benar.');
      return;
    }
    setGpsLat(la);
    setGpsLon(lo);
    setGpsStatus('done');
    setSelectedIdx(0);
    setShowManual(false);
    reverseGeocode(la, lo);
    Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }).start();
    if (mapRef.current) {
      mapRef.current.animateToRegion({
        latitude: la, longitude: lo,
        latitudeDelta: 0.045, longitudeDelta: 0.045,
      }, 600);
    }
  };

  const predict = async () => {
    if (!selectedPoint) return;
    const la = selectedPoint.lat;
    const lo = selectedPoint.lon;
    setLoading(true);
    try {
      const rawRegional = await fetchRegionalWeather(la, lo);
      const analyzedRegional = rawRegional.map(raw =>
        analyzeWeather(raw, raw.meta.lat, raw.meta.lon)
      );
      const result = aggregateRegionalNlp(analyzedRegional, rawRegional.map(r => r.meta));
      navigation.navigate('WeatherSummary', {
        result, lat: la, lon: lo, accuracy, rawData: rawRegional[0], cityName,
      });
    } catch (e) {
      Alert.alert('Gagal mengambil data', e.message);
    } finally {
      setLoading(false);
    }
  };

  const S = makeStyles(theme);

  if (gpsStatus === 'init' || gpsStatus === 'loading') {
    return (
      <View style={[S.loadWrap, { backgroundColor: theme.bg }]}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.bg} />
        <WeatherIcon category="clear" size={100} hour={new Date().getHours()} />
        <Text style={[S.loadTitle, { color: theme.text }]}>CuacaPoint</Text>
        <Text style={[S.loadSub, { color: theme.textMuted }]}>Mendeteksi lokasi GPS...</Text>
        <ActivityIndicator size="large" color={theme.accent} style={{ marginTop: 28 }} />
        <View style={[S.loadStepRow]}>
          <View style={[S.loadStep, { backgroundColor: theme.accent }]}>
            <Text style={S.loadStepTxt}>1 GPS</Text>
          </View>
          <View style={[S.loadStepLine, { backgroundColor: theme.border }]} />
          <View style={[S.loadStep, { backgroundColor: theme.border }]}>
            <Text style={[S.loadStepTxt, { color: theme.textMuted }]}>2 Data</Text>
          </View>
          <View style={[S.loadStepLine, { backgroundColor: theme.border }]} />
          <View style={[S.loadStep, { backgroundColor: theme.border }]}>
            <Text style={[S.loadStepTxt, { color: theme.textMuted }]}>3 Analisis</Text>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={S.container}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.bg} />

      {}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {}
        <View style={S.panelHeader}>
          <View>
            <Text style={[S.panelLogo, { color: theme.text }]}>CuacaPoint</Text>
            <Text style={[S.panelTag, { color: theme.accent }]}>Prediksi Cuaca · Radius ±1.5 km</Text>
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
              style={{ transform: [{ scaleX: 0.8 }, { scaleY: 0.8 }] }}
            />
          </View>
        </View>

        {}
        {hasCoords && mapRegion ? (
          <Animated.View style={[S.mapWrap, { opacity: fadeAnim }]}>
            <MapView
              ref={mapRef}
              style={S.map}
              initialRegion={mapRegion}
              customMapStyle={isDark ? DARK_MAP : []}
              showsUserLocation={false}
              showsCompass={false}
              showsMyLocationButton={false}
              toolbarEnabled={false}
            >
              {allPoints.map((pt, i) => (
                <Marker
                  key={i}
                  coordinate={{ latitude: pt.lat, longitude: pt.lon }}
                  onPress={() => setSelectedIdx(i)}
                  anchor={{ x: 0.5, y: 0.5 }}
                >
                  <View style={S.marker}>
                    <View style={[
                      S.markerDot,
                      {
                        backgroundColor: selectedIdx === i ? theme.mapMarker : theme.mapMarkerOff,
                        width: pt.isCenter ? 16 : 10,
                        height: pt.isCenter ? 16 : 10,
                        borderRadius: pt.isCenter ? 8 : 5,
                      },
                    ]} />
                    {selectedIdx === i && (
                      <View style={[S.markerPulse, { borderColor: theme.mapMarker }]} />
                    )}
                  </View>
                </Marker>
              ))}
            </MapView>

            {}
            <View style={[S.floatingChip, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}>
              <Text style={S.chipIcon}>📍</Text>
              <View style={{ flex: 1 }}>
                <Text style={[S.chipTitle, { color: theme.text }]}>
                  {cityName || selectedPoint?.name || 'Lokasi'}
                </Text>
                <Text style={[S.chipCoord, { color: theme.textSub }]}>
                  {selectedPoint?.lat.toFixed(4)}°, {selectedPoint?.lon.toFixed(4)}°
                  {selectedIdx === 0 && accuracy ? `  ·  ±${accuracy}m` : ''}
                </Text>
              </View>
            </View>
          </Animated.View>
        ) : (
          <View style={[S.mapPlaceholder, { backgroundColor: isDark ? '#111827' : '#e2e8f0' }]}>
            <Text style={{ fontSize: 48, marginBottom: 12 }}>🗺️</Text>
            <Text style={[S.placeholderTxt, { color: theme.textSub }]}>
              Masukkan koordinat untuk melihat peta
            </Text>
          </View>
        )}

        {}
        <View style={S.controlsWrap}>

          {}
          {hasCoords && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={S.chipScroll}
              nestedScrollEnabled>
              {allPoints.map((pt, i) => {
                const active = selectedIdx === i;
                return (
                  <TouchableOpacity
                    key={i}
                    style={[S.pointChip, {
                      backgroundColor: active ? theme.accent : theme.card,
                      borderColor: active ? theme.accent : theme.border,
                    }]}
                    onPress={() => {
                      setSelectedIdx(i);
                      if (mapRef.current) {
                        mapRef.current.animateToRegion({
                          latitude: pt.lat, longitude: pt.lon,
                          latitudeDelta: 0.035, longitudeDelta: 0.035,
                        }, 400);
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={[S.pointChipTxt, { color: active ? '#fff' : theme.textSub }]}>
                      {pt.isCenter ? '📍' : '◉'} {pt.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {}
          {gpsStatus === 'done' && accuracy && (
            <View style={[S.gpsBadge, {
              backgroundColor: accuracy < 20 ? theme.success + '15' : theme.accent + '12',
              borderColor: accuracy < 20 ? theme.success + '30' : theme.accent + '25',
            }]}>
              <Text style={[S.gpsBadgeTxt, {
                color: accuracy < 20 ? theme.success : theme.accent,
              }]}>
                🛰️ GPS {accuracy < 20 ? 'Akurasi Tinggi' : 'Terdeteksi'} · ±{accuracy}m
              </Text>
            </View>
          )}

          {}
          <TouchableOpacity
            style={[S.manualToggle, { borderColor: theme.border }]}
            onPress={() => setShowManual(!showManual)}
            activeOpacity={0.7}
          >
            <Text style={[S.manualToggleTxt, { color: theme.textSub }]}>
              {showManual ? '▲ Sembunyikan input manual' : '▼ Input koordinat manual'}
            </Text>
          </TouchableOpacity>

          {showManual && (
            <View style={S.manualWrap}>
              <View style={S.inputRow}>
                <View style={S.inputCol}>
                  <Text style={[S.inputLabel, { color: theme.accent }]}>LATITUDE</Text>
                  <TextInput
                    style={[S.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
                    value={lat}
                    onChangeText={setLat}
                    placeholder="-3.595196"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="numeric"
                  />
                </View>
                <View style={S.inputCol}>
                  <Text style={[S.inputLabel, { color: theme.accent }]}>LONGITUDE</Text>
                  <TextInput
                    style={[S.input, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
                    value={lon}
                    onChangeText={setLon}
                    placeholder="98.672226"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="numeric"
                  />
                </View>
              </View>
              <TouchableOpacity
                style={[S.applyBtn, { backgroundColor: theme.card, borderColor: theme.accent }]}
                onPress={applyManual}
                activeOpacity={0.7}
              >
                <Text style={[S.applyBtnTxt, { color: theme.accent }]}>📍 Terapkan Koordinat</Text>
              </TouchableOpacity>
            </View>
          )}

          {}
          <TouchableOpacity
            style={[S.predictBtn, { backgroundColor: hasCoords ? theme.accent : theme.border }, !hasCoords && { opacity: 0.35 }]}
            onPress={predict}
            disabled={!hasCoords || loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <View style={S.predictInner}>
                <ActivityIndicator color="#fff" size="small" />
                <Text style={[S.predictTxt, { marginLeft: 10 }]}>Menganalisis...</Text>
              </View>
            ) : (
              <View style={S.predictInner}>
                <Text style={S.predictTxt}>Mulai Prediksi Cuaca</Text>
              </View>
            )}
          </TouchableOpacity>

        </View>
      </ScrollView>

      {}
      {loading && (
        <View style={S.overlay}>
          <View style={[S.overlayCard, { backgroundColor: theme.card, ...theme.shadow }]}>
            <ActivityIndicator size="large" color={theme.accent} />
            <Text style={[S.overlayTxt, { color: theme.text }]}>Menganalisis Cuaca</Text>
            <Text style={[S.overlaySub, { color: theme.textSub }]}>Mengambil data multi-sumber...</Text>
            <View style={S.overlaySteps}>
              {['GPS', 'Open-Meteo', 'NLP AI'].map((step, i) => (
                <View key={i} style={S.overlayStepRow}>
                  <ActivityIndicator size="small" color={theme.accent} style={{ opacity: 0.7 }} />
                  <Text style={[S.overlayStepTxt, { color: theme.textSub }]}>{step}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const makeStyles = (theme) => StyleSheet.create({
  container:     { flex: 1, backgroundColor: theme.bg },

  loadWrap:      { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadIcon:      { fontSize: 52, marginBottom: 14 },
  loadTitle:     { fontSize: 26, fontWeight: '700', letterSpacing: -0.3 },
  loadSub:       { fontSize: 13, marginTop: 6, letterSpacing: 0.2 },

  panelHeader:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
                   paddingHorizontal: 24, paddingTop: Platform.OS === 'android' ? 42 : 56, paddingBottom: 14 },
  panelLogo:     { fontSize: 24, fontWeight: '700', letterSpacing: -0.3 },
  panelTag:      { fontSize: 11, marginTop: 4, letterSpacing: 0.2 },
  themeRow:      { flexDirection: 'row', alignItems: 'center', gap: 6 },

  mapWrap:       { height: 280, marginHorizontal: 20, borderRadius: 22, overflow: 'hidden',
                   ...Platform.select({
                     ios: { shadowColor: '#A0A5BE', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.14, shadowRadius: 14 },
                     android: { elevation: 5 },
                   }) },
  map:           { flex: 1 },
  mapPlaceholder:{ height: 220, marginHorizontal: 20, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  placeholderTxt:{ fontSize: 13, marginTop: 4 },

  marker:        { alignItems: 'center', justifyContent: 'center', width: 40, height: 40 },
  markerDot:     { borderWidth: 2.5, borderColor: '#fff', ...Platform.select({
    ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 4 },
    android: { elevation: 6 },
  }) },
  markerPulse:   { position: 'absolute', width: 30, height: 30, borderRadius: 15,
                   borderWidth: 2, opacity: 0.4 },

  floatingChip:  { position: 'absolute', top: 12, left: 12, right: 12,
                   flexDirection: 'row', alignItems: 'center',
                   gap: 10, padding: 12, borderRadius: 14, borderWidth: 1,
                   ...Platform.select({
                     ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12 },
                     android: { elevation: 8 },
                   }) },
  chipIcon:      { fontSize: 18 },
  chipTitle:     { fontSize: 13, fontWeight: '700' },
  chipCoord:     { fontSize: 11, marginTop: 1 },

  controlsWrap:  { paddingHorizontal: 24, paddingTop: 18 },

  chipScroll:    { marginBottom: 14 },
  pointChip:     { borderRadius: 24, paddingHorizontal: 18, paddingVertical: 12,
                   marginRight: 10, borderWidth: 1.5, minWidth: 80, alignItems: 'center' },
  pointChipTxt:  { fontSize: 13, fontWeight: '600' },

  gpsBadge:      { borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10,
                   marginBottom: 14, borderWidth: 1, flexDirection: 'row',
                   alignItems: 'center', gap: 8 },
  gpsBadgeTxt:   { fontSize: 12, fontWeight: '600', flex: 1 },

  manualToggle:  { paddingVertical: 14, alignItems: 'center', borderTopWidth: 1, marginBottom: 14 },
  manualToggleTxt: { fontSize: 13, fontWeight: '500' },
  manualWrap:    { marginBottom: 16 },
  inputRow:      { flexDirection: 'row', gap: 12, marginBottom: 14 },
  inputCol:      { flex: 1 },
  inputLabel:    { fontSize: 10, letterSpacing: 1.4, marginBottom: 8, fontWeight: '700' },
  input:         { borderWidth: 1.5, borderRadius: 16, padding: 14, fontSize: 15 },
  applyBtn:      { borderRadius: 16, borderWidth: 1.5, padding: 15, alignItems: 'center' },
  applyBtnTxt:   { fontWeight: '700', fontSize: 14 },

  predictBtn:    { borderRadius: 22, paddingVertical: 18, paddingHorizontal: 24,
                   alignItems: 'center', marginTop: 10 },
  predictInner:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  predictTxt:    { color: '#fff', fontWeight: '700', fontSize: 16, letterSpacing: 0.4 },

  loadStepRow:   { flexDirection: 'row', alignItems: 'center', marginTop: 36 },
  loadStep:      { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7 },
  loadStepTxt:   { fontSize: 12, fontWeight: '700', color: '#fff' },
  loadStepLine:  { width: 24, height: 2, marginHorizontal: 4 },

  overlay:       { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.45)',
                   justifyContent: 'center', alignItems: 'center', zIndex: 99 },
  overlayCard:   { borderRadius: 24, padding: 32, alignItems: 'center', width: width * 0.78 },
  overlayTxt:    { fontSize: 17, fontWeight: '700', marginTop: 18, marginBottom: 4 },
  overlaySub:    { fontSize: 12, marginBottom: 16, textAlign: 'center' },
  overlaySteps:  { gap: 10, alignSelf: 'stretch' },
  overlayStepRow:{ flexDirection: 'row', alignItems: 'center', gap: 10,
                   paddingHorizontal: 8, paddingVertical: 6,
                   borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.04)' },
  overlayStepTxt:{ fontSize: 13, fontWeight: '500' },
});
