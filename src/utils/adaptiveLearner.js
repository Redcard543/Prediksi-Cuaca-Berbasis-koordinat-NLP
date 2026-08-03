let _storageAdapter = null;
function _getStorage() {
  if (_storageAdapter) return _storageAdapter;
  try {
    const AS = require('@react-native-async-storage/async-storage').default;
    _storageAdapter = {
      getItem: k => AS.getItem(k),
      setItem: (k, v) => AS.setItem(k, v),
    };
  } catch {
    const _mem = {};
    _storageAdapter = {
      getItem:  k     => Promise.resolve(typeof localStorage !== 'undefined'
        ? localStorage.getItem(k) : (_mem[k] ?? null)),
      setItem: (k, v) => Promise.resolve(typeof localStorage !== 'undefined'
        ? localStorage.setItem(k, v) : (_mem[k] = v)),
    };
  }
  return _storageAdapter;
}

const _SKEY_ACCURACY = 'cuacapoint_accuracy_log_v1';
const _MAX_ACCURACY_LOG = 120;

let _accuracyLog = [];

export function logAccuracyEntry(entry) {
  if (!entry?.predictedEvent || !entry?.actualEvent) return;

  _accuracyLog.push({
    pred:    entry.predictedEvent,
    actual:  entry.actualEvent,
    hour:    entry.hour ?? new Date().getHours(),
    rainP:   entry.rainProbPredicted ?? 0,
    rainA:   entry.rainProbActual ?? 0,
    ts:      entry.timestamp ?? Date.now(),
  });

  if (_accuracyLog.length > _MAX_ACCURACY_LOG) {
    _accuracyLog = _accuracyLog.slice(-_MAX_ACCURACY_LOG);
  }

  _saveAccuracyLog();
}

export function getAccuracyCorrection(windowHours = 24) {
  const cutoff = Date.now() - (windowHours * 60 * 60 * 1000);
  const recent = _accuracyLog.filter(e => e.ts >= cutoff);

  if (recent.length < 4) {
    return { multiplier: 1.0, accuracy: -1, overPredictRate: 0, sampleSize: recent.length };
  }

  const WET_EVENTS = ['gerimis', 'hujan', 'hujan_petir'];

  let correct = 0;
  let overPredict = 0;
  let underPredict = 0;

  for (const e of recent) {
    const predWet   = WET_EVENTS.includes(e.pred);
    const actualWet = WET_EVENTS.includes(e.actual);

    if (predWet === actualWet) correct++;
    else if (predWet && !actualWet) overPredict++;
    else if (!predWet && actualWet) underPredict++;
  }

  const accuracy = correct / recent.length;
  const overRate = overPredict / recent.length;
  const underRate = underPredict / recent.length;

  let multiplier = 1.0;
  if (overRate > 0.3) {

    multiplier = Math.max(0.80, 1.0 - (overRate - 0.2) * 0.5);
  } else if (underRate > 0.3) {

    multiplier = Math.min(1.20, 1.0 + (underRate - 0.2) * 0.5);
  }

  return {
    multiplier: parseFloat(multiplier.toFixed(3)),
    accuracy: parseFloat(accuracy.toFixed(3)),
    overPredictRate: parseFloat(overRate.toFixed(3)),
    sampleSize: recent.length,
  };
}

export function getHourlyCorrection(hour) {

  const hourEntries = _accuracyLog.filter(e =>
    Math.abs(e.hour - hour) <= 1 || Math.abs(e.hour - hour) >= 23
  );

  if (hourEntries.length < 3) {
    return { multiplier: 1.0, sampleSize: hourEntries.length };
  }

  const WET_EVENTS = ['gerimis', 'hujan', 'hujan_petir'];
  let overPredict = 0;
  let underPredict = 0;

  for (const e of hourEntries) {
    const predWet   = WET_EVENTS.includes(e.pred);
    const actualWet = WET_EVENTS.includes(e.actual);
    if (predWet && !actualWet) overPredict++;
    if (!predWet && actualWet) underPredict++;
  }

  const overRate = overPredict / hourEntries.length;
  const underRate = underPredict / hourEntries.length;

  let multiplier = 1.0;
  if (overRate > 0.35) multiplier = Math.max(0.82, 1.0 - (overRate - 0.25) * 0.5);
  else if (underRate > 0.35) multiplier = Math.min(1.18, 1.0 + (underRate - 0.25) * 0.5);

  return {
    multiplier: parseFloat(multiplier.toFixed(3)),
    sampleSize: hourEntries.length,
  };
}

const _SKEY_SEASONAL = 'cuacapoint_seasonal_v1';

let _seasonalData = {
  recentHumidity: [],
  recentRainDays: 0,
  lastUpdate: 0,
};

export function updateSeasonalData(avgHumidity, isRainDay) {
  const today = new Date().toDateString();
  const lastDay = _seasonalData.lastUpdate
    ? new Date(_seasonalData.lastUpdate).toDateString()
    : '';

  if (today === lastDay) return;

  _seasonalData.recentHumidity.push(avgHumidity);
  if (_seasonalData.recentHumidity.length > 14) {
    _seasonalData.recentHumidity = _seasonalData.recentHumidity.slice(-14);
  }

  _seasonalData.recentRainDays = isRainDay
    ? Math.min(7, (_seasonalData.recentRainDays || 0) + 1)
    : Math.max(0, (_seasonalData.recentRainDays || 0) - 1);

  _seasonalData.lastUpdate = Date.now();
  _saveSeasonalData();
}

export function detectSeason() {
  const humidArr = _seasonalData.recentHumidity;
  if (humidArr.length < 3) {

    const month = new Date().getMonth() + 1;
    if (month >= 11 || month <= 3) return { season: 'hujan', confidence: 40, avgHumid7d: -1 };
    if (month >= 5 && month <= 9)  return { season: 'kemarau', confidence: 40, avgHumid7d: -1 };
    return { season: 'transisi', confidence: 30, avgHumid7d: -1 };
  }

  const recent = humidArr.slice(-7);
  const avgHumid = recent.reduce((a, b) => a + b, 0) / recent.length;
  const rainDays = _seasonalData.recentRainDays;

  let season, confidence;
  if (avgHumid >= 82 && rainDays >= 4) {
    season = 'hujan';
    confidence = Math.min(90, 60 + rainDays * 5);
  } else if (avgHumid < 68 && rainDays <= 1) {
    season = 'kemarau';
    confidence = Math.min(90, 60 + (7 - rainDays) * 5);
  } else if (avgHumid >= 75 && rainDays >= 3) {
    season = 'hujan';
    confidence = 55;
  } else if (avgHumid < 75 && rainDays <= 2) {
    season = 'kemarau';
    confidence = 55;
  } else {
    season = 'transisi';
    confidence = 45;
  }

  return {
    season,
    confidence,
    avgHumid7d: parseFloat(avgHumid.toFixed(1)),
  };
}

export function getSeasonalAdjustment() {
  const { season, confidence } = detectSeason();
  const strength = confidence / 100;

  if (season === 'hujan') {
    return {
      season,

      humidOffset:        Math.round(-3 * strength),
      pressureOffset:     parseFloat((0.3 * strength).toFixed(2)),
      rainThresholdOffset: Math.round(-5 * strength),
      dewpointOffset:     parseFloat((0.5 * strength).toFixed(1)),
      description: 'Musim hujan terdeteksi — threshold dipermudah',
    };
  }

  if (season === 'kemarau') {
    return {
      season,

      humidOffset:        Math.round(4 * strength),
      pressureOffset:     parseFloat((-0.3 * strength).toFixed(2)),
      rainThresholdOffset: Math.round(8 * strength),
      dewpointOffset:     parseFloat((-0.8 * strength).toFixed(1)),
      description: 'Musim kemarau terdeteksi — threshold diperketat',
    };
  }

  return {
    season,
    humidOffset: 0,
    pressureOffset: 0,
    rainThresholdOffset: 0,
    dewpointOffset: 0,
    description: 'Musim transisi — threshold standar',
  };
}

export function getLocationCalibration(lat, lon, elevation = null) {

  const isHighland = elevation != null && elevation > 500;
  const isMountain = elevation != null && elevation > 1000;
  const isCoastal  = elevation != null && elevation < 50;

  const isLikelyCoastal = !elevation && (
    (lat >= -7 && lat <= -6 && (lon >= 106 && lon <= 114)) ||
    (lat >= -2 && lat <= 2 && lon >= 104 && lon <= 109)
  );

  if (isMountain) {
    return {
      type: 'pegunungan',
      humidBaseline: 82,
      convectiveBoost: 1.15,
      windDamping: 0.85,
      afternoonRainBoost: 1.2,
      description: 'Lokasi pegunungan — hujan orografik lebih sering',
    };
  }

  if (isHighland) {
    return {
      type: 'dataran_tinggi',
      humidBaseline: 80,
      convectiveBoost: 1.08,
      windDamping: 0.92,
      afternoonRainBoost: 1.1,
      description: 'Dataran tinggi — sedikit lebih sering hujan sore',
    };
  }

  if (isCoastal || isLikelyCoastal) {
    return {
      type: 'pesisir',
      humidBaseline: 84,
      convectiveBoost: 0.95,
      windDamping: 1.1,
      afternoonRainBoost: 0.9,
      description: 'Lokasi pesisir — kelembaban tinggi, angin laut aktif',
    };
  }

  return {
    type: 'dataran_rendah',
    humidBaseline: 78,
    convectiveBoost: 1.0,
    windDamping: 1.0,
    afternoonRainBoost: 1.0,
    description: 'Dataran rendah — pola konvektif standar',
  };
}

export function computeAdaptiveAdjustments(hour, lat, lon, elevation = null) {

  const accuracy24h  = getAccuracyCorrection(24);
  const accuracyHour = getHourlyCorrection(hour);

  const seasonal = getSeasonalAdjustment();

  const location = getLocationCalibration(lat, lon, elevation);

  const combinedMultiplier = parseFloat(
    (accuracy24h.multiplier * accuracyHour.multiplier * location.convectiveBoost).toFixed(3)
  );

  const finalMultiplier = Math.max(0.70, Math.min(1.35, combinedMultiplier));

  return {

    rainScoreMultiplier: finalMultiplier,

    seasonalOffsets: {
      humidOffset:         seasonal.humidOffset,
      pressureOffset:      seasonal.pressureOffset,
      rainThresholdOffset: seasonal.rainThresholdOffset,
      dewpointOffset:      seasonal.dewpointOffset,
    },

    location: {
      type: location.type,
      afternoonRainBoost: location.afternoonRainBoost,
      windDamping: location.windDamping,
    },

    _debug: {
      accuracy24h,
      accuracyHour,
      seasonal,
      location,
      combinedMultiplier,
      finalMultiplier,
    },
  };
}

async function _loadAccuracyLog() {
  try {
    const st = _getStorage();
    const str = await st.getItem(_SKEY_ACCURACY);
    if (str) _accuracyLog = JSON.parse(str) || [];
  } catch (e) {
    console.warn('[AdaptiveLearner] Load accuracy error:', e?.message);
  }
}

function _saveAccuracyLog() {
  try {
    const st = _getStorage();
    st.setItem(_SKEY_ACCURACY, JSON.stringify(_accuracyLog.slice(-_MAX_ACCURACY_LOG)))
      .catch(() => {});
  } catch (_) {}
}

async function _loadSeasonalData() {
  try {
    const st = _getStorage();
    const str = await st.getItem(_SKEY_SEASONAL);
    if (str) _seasonalData = { ...{ recentHumidity: [], recentRainDays: 0, lastUpdate: 0 }, ...JSON.parse(str) };
  } catch (e) {
    console.warn('[AdaptiveLearner] Load seasonal error:', e?.message);
  }
}

function _saveSeasonalData() {
  try {
    const st = _getStorage();
    st.setItem(_SKEY_SEASONAL, JSON.stringify(_seasonalData)).catch(() => {});
  } catch (_) {}
}

export async function initAdaptiveLearner() {
  await Promise.all([
    _loadAccuracyLog(),
    _loadSeasonalData(),
  ]);
}

export function getAdaptiveLearnerInfo() {
  return {
    accuracyLogCount: _accuracyLog.length,
    seasonal: detectSeason(),
    seasonalAdjustment: getSeasonalAdjustment(),
    recentAccuracy: getAccuracyCorrection(24),
  };
}
