import { getWmoInfo } from './wmoHelper';
import { runStatisticalInference, bayesianRainProbability } from './statisticalEngine';
import {
  initAdaptiveLearner,
  computeAdaptiveAdjustments,
  logAccuracyEntry,
  updateSeasonalData,
  getAdaptiveLearnerInfo,
} from './adaptiveLearner';
import {
  initMicroModel,
  blendPrediction,
  addTrainingSample,
  getMicroModelInfo,
} from './tfjsMicroModel';

const EVENTS = [
  { id: 'cerah', name: 'Cerah / Berawan Ringan', icon: '☀️', category: 'clear', color: '#fbbf24' },
  { id: 'berawan', name: 'Berawan / Mendung', icon: '☁️', category: 'cloudy', color: '#94a3b8' },
  { id: 'gerimis', name: 'Gerimis / Hujan Ringan', icon: '🌦️', category: 'drizzle', color: '#60a5fa' },
  { id: 'hujan', name: 'Hujan Sedang – Lebat', icon: '🌧️', category: 'rain', color: '#3b82f6' },
  { id: 'hujan_petir', name: 'Hujan Disertai Petir', icon: '⛈️', category: 'storm', color: '#f87171' },
];

const PERIODS = [
  { id: 'dinihari', label: 'Dini Hari', hours: [0, 1, 2, 3, 4, 5], icon: '🌙', category: 'clear', hour: 2 },
  { id: 'pagi', label: 'Pagi', hours: [6, 7, 8, 9, 10, 11], icon: '🌅', category: 'sunrise', hour: 8 },
  { id: 'siang', label: 'Siang', hours: [12, 13, 14, 15, 16], icon: '☀️', category: 'clear', hour: 12 },
  { id: 'sore', label: 'Sore', hours: [17, 18, 19], icon: '🌇', category: 'sunset', hour: 17 },
  { id: 'malam', label: 'Malam', hours: [20, 21, 22, 23], icon: '🌃', category: 'clear', hour: 22 },
];

const TROPIC_BASE = {
  HUMID_NORMAL_MAX: 86,
  HUMID_RAIN_MIN: 88,
  WIND_CONCERN: 35,
  WIND_DANGER: 55,
  PRESSURE_DROP_FAST: 1.5,
  PRESSURE_DROP_SLOW: 0.8,
  TEMP_HOT: 33,
  TEMP_HOT_EARLY: 32,
  DEW_POINT_SAT: 4,
  RAIN_THRESHOLD: 35,
  RAIN_HIGH: 65,
  RAIN_CERTAIN: 85,
};

let TROPIC = { ...TROPIC_BASE };

function applySeasonalOffsets(offsets) {
  TROPIC = {
    ...TROPIC_BASE,
    HUMID_RAIN_MIN: TROPIC_BASE.HUMID_RAIN_MIN + (offsets.humidOffset || 0),
    HUMID_NORMAL_MAX: TROPIC_BASE.HUMID_NORMAL_MAX + (offsets.humidOffset || 0),
    PRESSURE_DROP_FAST: TROPIC_BASE.PRESSURE_DROP_FAST - (offsets.pressureOffset || 0),
    PRESSURE_DROP_SLOW: TROPIC_BASE.PRESSURE_DROP_SLOW - (offsets.pressureOffset || 0),
    RAIN_THRESHOLD: TROPIC_BASE.RAIN_THRESHOLD + (offsets.rainThresholdOffset || 0),
    RAIN_HIGH: TROPIC_BASE.RAIN_HIGH + (offsets.rainThresholdOffset || 0),
    DEW_POINT_SAT: TROPIC_BASE.DEW_POINT_SAT + (offsets.dewpointOffset || 0),
  };
}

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
      getItem: k => Promise.resolve(typeof localStorage !== 'undefined'
        ? localStorage.getItem(k) : (_mem[k] ?? null)),
      setItem: (k, v) => Promise.resolve(typeof localStorage !== 'undefined'
        ? localStorage.setItem(k, v) : (_mem[k] = v)),
    };
  }
  return _storageAdapter;
}

const ADAPTIVE_DEFAULT_WEIGHTS = {
  nwp: 1.0,
  nwp_openweather: 1.0,
  nwp_bmkg: 1.2,
  wmo: 1.0,
  pressure: 1.0,
  humid: 1.0,
  cloud: 1.0,
  temp: 1.0,
  wind: 1.0,
  dewpoint: 1.0,
  cape: 1.0,
  persistence: 1.0,
  ensemble: 1.0,
};

const _SKEY_W = 'cuacapoint_adaptive_weights_v2';
const _SKEY_LOG = 'cuacapoint_prediction_log_v2';
const _MAX_LOG = 250;
const _MIN_CAL = 10;

let _adaptiveWeights = { ...ADAPTIVE_DEFAULT_WEIGHTS };
let _predictionLog = [];

async function _loadAdaptiveData() {
  try {
    const st = _getStorage();
    const [wStr, lStr] = await Promise.all([
      st.getItem(_SKEY_W),
      st.getItem(_SKEY_LOG),
    ]);
    if (wStr) _adaptiveWeights = { ...ADAPTIVE_DEFAULT_WEIGHTS, ...JSON.parse(wStr) };
    if (lStr) _predictionLog = JSON.parse(lStr) || [];
  } catch (e) {
    console.warn('[CuacaPoint AI] Load error:', e?.message);
  }
}

function _saveAdaptiveData() {
  try {
    const st = _getStorage();
    Promise.all([
      st.setItem(_SKEY_W, JSON.stringify(_adaptiveWeights)),
      st.setItem(_SKEY_LOG, JSON.stringify(_predictionLog.slice(-_MAX_LOG))),
    ]).catch(() => { });
  } catch (_) { }
}

function _calibrateAdaptiveWeights() {
  if (_predictionLog.length < _MIN_CAL) return;
  const srcStats = {};
  for (const entry of _predictionLog) {
    const actualIsWet = !['cerah', 'berawan'].includes(entry.actual);
    for (const sig of (entry.signals || [])) {
      if (!srcStats[sig.src]) srcStats[sig.src] = { hit: 0, total: 0 };
      const correct = (sig.val > 0.3) === actualIsWet;
      srcStats[sig.src].total++;
      if (correct) srcStats[sig.src].hit++;
    }
  }
  for (const [src, stat] of Object.entries(srcStats)) {
    if (stat.total < 5) continue;
    const acc = stat.hit / stat.total;

    const targetW = Math.min(1.4, Math.max(0.4, 0.4 + acc * 1.1));
    const oldW = _adaptiveWeights[src] || 1.0;

    _adaptiveWeights[src] = parseFloat((oldW * 0.85 + targetW * 0.15).toFixed(3));
  }
  _saveAdaptiveData();
}

export function initAdaptiveEngine() {
  Promise.all([
    _loadAdaptiveData().then(() => _calibrateAdaptiveWeights()),
    initAdaptiveLearner(),
    initMicroModel(),
  ]).catch(() => { });
}

export function logWeatherFeedback(predicted, actual, signals = []) {
  if (!predicted || !actual) return;
  _predictionLog.push({
    predicted,
    actual,
    signals: signals.map(s => ({ src: s.src, val: s.val })),
    ts: Date.now(),
  });
  if (_predictionLog.length > _MAX_LOG) {
    _predictionLog = _predictionLog.slice(-_MAX_LOG);
  }

  if (_predictionLog.length % 10 === 0) {
    _calibrateAdaptiveWeights();
  } else {
    _saveAdaptiveData();
  }
}

export function getAdaptiveEngineInfo() {
  return {
    logCount: _predictionLog.length,
    weights: { ..._adaptiveWeights },
    active: _predictionLog.length >= _MIN_CAL,
  };
}

function getAnomalyDamping(arr, idx, windowSize = 6) {
  if (!arr || idx < 3) return 1.0;
  const window = arr.slice(Math.max(0, idx - windowSize), idx);
  if (window.length < 3) return 1.0;
  const mean = window.reduce((a, b) => a + b, 0) / window.length;
  const std = Math.sqrt(window.reduce((a, b) => a + (b - mean) ** 2, 0) / window.length);
  if (std < 0.5) return 1.0;
  const z = Math.abs(((arr[idx] ?? mean) - mean) / std);
  if (z > 3.0) return 0.4;
  if (z > 2.5) return 0.6;
  if (z > 2.0) return 0.8;
  return 1.0;
}

function estimateCAPE(temp, dewpoint, humid, pressure) {
  if (temp == null || dewpoint == null || humid == null) {
    return { cape: 0, category: 'tidak_tersedia', lclHeight: 0 };
  }

  const ddp = temp - dewpoint;
  const lclHeight = Math.max(0, 125 * ddp);

  const tParcelLCL = temp - (9.8 * lclHeight / 1000);

  const tEnvLCL = temp - (6.5 * lclHeight / 1000);

  const buoyancy = tParcelLCL - tEnvLCL;

  const pressureFactor = Math.max(0.8, (1020 - (pressure || 1013)) / 30 + 1.0);
  const humidFactor = Math.min(1.3, humid / 75);
  const tempBoost = temp >= 32 ? 1.2 : temp >= 30 ? 1.1 : 1.0;

  const rawCAPE = Math.max(0, buoyancy * 300 * humidFactor * pressureFactor * tempBoost);
  const cape = Math.round(rawCAPE);

  let category;
  if (cape >= 2500) category = 'sangat_tinggi';
  else if (cape >= 1500) category = 'tinggi';
  else if (cape >= 1000) category = 'sedang';
  else if (cape >= 500) category = 'rendah';
  else category = 'stabil';

  return {
    cape,
    category,
    lclHeight: Math.round(lclHeight),
  };
}

function applyTemporalCoherence(rainArr) {
  if (!rainArr || rainArr.length < 3) return rainArr;

  const smoothed = new Array(rainArr.length);
  const W_PREV = 0.2;
  const W_CURR = 0.6;
  const W_NEXT = 0.2;

  smoothed[0] = rainArr[0];

  for (let i = 1; i < rainArr.length - 1; i++) {
    const prev = rainArr[i - 1];
    const curr = rainArr[i];
    const next = rainArr[i + 1];

    const avgNeighbor = (prev + next) / 2;
    const spike = curr - avgNeighbor;

    if (spike > 30) {

      smoothed[i] = Math.round(prev * 0.25 + curr * 0.50 + next * 0.25);
    } else if (spike < -30) {

      smoothed[i] = Math.round(prev * 0.15 + curr * 0.70 + next * 0.15);
    } else {

      smoothed[i] = Math.round(prev * W_PREV + curr * W_CURR + next * W_NEXT);
    }
  }

  smoothed[rainArr.length - 1] = rainArr[rainArr.length - 1];

  return smoothed;
}

function applyWmoCoherence(wmoArr, rainArr) {
  if (!wmoArr || wmoArr.length < 3) return wmoArr;

  const corrected = [...wmoArr];

  for (let i = 1; i < wmoArr.length - 1; i++) {
    const prev = wmoArr[i - 1];
    const curr = wmoArr[i];
    const next = wmoArr[i + 1];

    const prevCalm = prev <= 3;
    const nextCalm = next <= 3;
    const currStorm = curr >= 80;

    if (currStorm && prevCalm && nextCalm) {

      if (rainArr && rainArr[i] < 50) {

        corrected[i] = 61;
      }
    }

    const prevRain = prev >= 51;
    const nextRain = next >= 51;
    const currCalm = curr <= 3;

    if (currCalm && prevRain && nextRain) {

      corrected[i] = 51;
    }
  }

  return corrected;
}

function multiWindowPressureTrend(pressArr, idx) {
  if (!pressArr || pressArr.length < 6) {
    return { trend3h: 0, trend6h: 0, trend12h: 0, systemType: 'unknown', description: 'Data tekanan tidak cukup' };
  }

  const safe = (i) => (pressArr[i] != null ? pressArr[i] : null);
  const pressNow = safe(idx);

  const press3h = safe(idx - 3) ?? pressNow;
  const trend3h = pressNow != null && press3h != null
    ? parseFloat((pressNow - press3h).toFixed(2)) : 0;

  const press6h = safe(idx - 6) ?? safe(idx - 3) ?? pressNow;
  const trend6h = pressNow != null && press6h != null
    ? parseFloat((pressNow - press6h).toFixed(2)) : 0;

  const press12h = safe(idx - 12) ?? safe(idx - 6) ?? pressNow;
  const trend12h = pressNow != null && press12h != null
    ? parseFloat((pressNow - press12h).toFixed(2)) : 0;

  let systemType, description;

  if (trend3h <= -2.0 && Math.abs(trend12h) < 3.0) {

    systemType = 'konvektif';
    description = 'Penurunan tekanan cepat → hujan konvektif lokal (durasi pendek, intensitas tinggi)';
  } else if (trend12h <= -4.0) {

    systemType = 'skala_besar';
    description = 'Penurunan tekanan 12 jam → sistem cuaca besar (hujan berkepanjangan)';
  } else if (trend6h <= -2.5 && trend12h <= -3.0) {

    systemType = 'menengah';
    description = 'Penurunan tekanan 6 jam → sistem cuaca menengah masuk';
  } else if (trend12h >= 4.0) {

    systemType = 'membaik';
    description = 'Kenaikan tekanan 12 jam → cuaca membaik secara bertahap';
  } else if (trend6h >= 2.0) {
    systemType = 'membaik_cepat';
    description = 'Kenaikan tekanan cepat 6 jam → cuaca segera membaik';
  } else {
    systemType = 'stabil';
    description = 'Tekanan relatif stabil — tidak ada sistem cuaca signifikan';
  }

  return { trend3h, trend6h, trend12h, systemType, description };
}

function computePersistenceSignal(rainArr, wmoArr, idx, pressureTendency) {
  if (!rainArr || idx < 2) {
    return { val: 0, label: 'Data historis tidak cukup', persistType: 'neutral' };
  }

  const recentRain = [];
  const recentWmo = [];
  for (let i = Math.max(0, idx - 3); i < idx; i++) {
    if (rainArr[i] != null) recentRain.push(rainArr[i]);
    if (wmoArr && wmoArr[i] != null) recentWmo.push(wmoArr[i]);
  }

  if (recentRain.length < 2) {
    return { val: 0, label: 'Data historis tidak cukup', persistType: 'neutral' };
  }

  const avgRecentRain = recentRain.reduce((a, b) => a + b, 0) / recentRain.length;
  const maxRecentWmo = recentWmo.length ? Math.max(...recentWmo) : 0;
  const trendStable = Math.abs(pressureTendency?.trend3h ?? 0) < 1.0;

  const allWet = recentRain.every(r => r >= 40);
  const allDry = recentRain.every(r => r < 25);

  if (allDry && trendStable) {

    return { val: -0.8, label: 'Persistensi: cerah 3 jam + tren stabil → tetap cerah', persistType: 'cerah' };
  }

  if (allWet && maxRecentWmo >= 61) {

    return { val: 0.9, label: 'Persistensi: hujan 3 jam → kemungkinan berlanjut', persistType: 'hujan' };
  }

  if (allWet) {
    return { val: 0.5, label: 'Persistensi: cuaca basah 3 jam terakhir', persistType: 'basah' };
  }

  if (allDry) {
    return { val: -0.4, label: 'Persistensi: cerah 3 jam terakhir', persistType: 'cerah_ringan' };
  }

  return { val: 0, label: 'Persistensi: cuaca berubah-ubah', persistType: 'transisi' };
}

function calculateTropicalHeatIndex(tempC, humid) {
  if (tempC == null || humid == null) {
    return { heatIndex: tempC || 0, category: 'tidak_tersedia', advice: '', danger: false };
  }

  const T = tempC * 9 / 5 + 32;
  const R = humid;

  let HI;
  if (T < 80) {

    HI = 0.5 * (T + 61.0 + ((T - 68.0) * 1.2) + (R * 0.094));
  } else {
    HI = -42.379 + 2.04901523 * T + 10.14333127 * R
      - 0.22475541 * T * R - 0.00683783 * T * T
      - 0.05481717 * R * R + 0.00122874 * T * T * R
      + 0.00085282 * T * R * R - 0.00000199 * T * T * R * R;

    if (R < 13 && T >= 80 && T <= 112) {
      HI -= ((13 - R) / 4) * Math.sqrt((17 - Math.abs(T - 95)) / 17);
    }

    if (R > 85 && T >= 80 && T <= 87) {
      HI += ((R - 85) / 10) * ((87 - T) / 5);
    }
  }

  const heatIndexC = parseFloat(((HI - 32) * 5 / 9).toFixed(1));

  let category, advice, danger;

  if (heatIndexC >= 52) {
    category = 'bahaya_ekstrem';
    advice = '🚫 BAHAYA EKSTREM! Hindari semua aktivitas luar. Risiko heat stroke sangat tinggi.';
    danger = true;
  } else if (heatIndexC >= 42) {
    category = 'bahaya';
    advice = '⚠️ Bahaya panas! Batasi aktivitas luar. Minum air minimal 3L/hari.';
    danger = true;
  } else if (heatIndexC >= 35) {
    category = 'waspada_tinggi';
    advice = '🌡️ Panas terasa berat. Hindari olahraga berat 10.00–15.00. Gunakan topi.';
    danger = false;
  } else if (heatIndexC >= 30) {
    category = 'waspada';
    advice = '☀️ Cukup panas dan lembab. Minum air teratur, istirahat berkala.';
    danger = false;
  } else {
    category = 'nyaman';
    advice = '✅ Suhu nyaman untuk aktivitas luar ruangan.';
    danger = false;
  }

  return {
    heatIndex: heatIndexC,
    feelsLikeDiff: parseFloat((heatIndexC - tempC).toFixed(1)),
    category,
    advice,
    danger,
  };
}

const ENSEMBLE_TRUST = {
  openmeteo: 0.30,
  openweather: 0.30,
  bmkg: 0.40,
};

function analyzeEnsembleSpread(rainProb, wmoCode, owPrecip, bmkgWmo) {

  const openmeteoWet = rainProb >= 40 || wmoCode >= 51;
  const openweatherWet = owPrecip != null && owPrecip > 0.3;
  const bmkgWet = bmkgWmo != null && bmkgWmo >= 21;

  const hasOW = owPrecip != null;
  const hasBMKG = bmkgWmo != null;
  const availableModels = 1 + (hasOW ? 1 : 0) + (hasBMKG ? 1 : 0);

  if (availableModels < 2) {
    return {
      spreadType: 'unavailable',
      spreadScore: 0,
      signalVal: 0,
      label: 'Ensemble: hanya 1 model tersedia',
      convergence: 0,
      modelAgreement: {},
    };
  }

  const signals = [
    { model: 'openmeteo', wet: openmeteoWet, trust: ENSEMBLE_TRUST.openmeteo },
  ];
  if (hasOW) signals.push({ model: 'openweather', wet: openweatherWet, trust: ENSEMBLE_TRUST.openweather });
  if (hasBMKG) signals.push({ model: 'bmkg', wet: bmkgWet, trust: ENSEMBLE_TRUST.bmkg });

  const totalTrust = signals.reduce((s, m) => s + m.trust, 0);
  signals.forEach(m => m.trustNorm = m.trust / totalTrust);

  const wetVotes = signals.filter(m => m.wet);
  const dryVotes = signals.filter(m => !m.wet);
  const wetWeight = wetVotes.reduce((s, m) => s + m.trustNorm, 0);
  const dryWeight = dryVotes.reduce((s, m) => s + m.trustNorm, 0);

  const convergence = parseFloat(Math.max(wetWeight, dryWeight).toFixed(3));

  const spreadScore = parseFloat((1.0 - convergence).toFixed(3));

  let spreadType, signalVal, label;

  if (convergence >= 0.95) {

    spreadType = 'konvergen_kuat';
    if (wetWeight > dryWeight) {
      signalVal = 1.2;
      label = `Ensemble: semua model sepakat HUJAN (${Math.round(convergence * 100)}%)`;
    } else {
      signalVal = -1.0;
      label = `Ensemble: semua model sepakat CERAH (${Math.round(convergence * 100)}%)`;
    }
  } else if (convergence >= 0.70) {

    spreadType = 'konvergen';
    if (wetWeight > dryWeight) {
      signalVal = 0.6;
      label = `Ensemble: mayoritas model prediksi HUJAN (${Math.round(wetWeight * 100)}%)`;
    } else {
      signalVal = -0.5;
      label = `Ensemble: mayoritas model prediksi CERAH (${Math.round(dryWeight * 100)}%)`;
    }
  } else {

    spreadType = 'divergen';
    signalVal = 0;

    if (hasBMKG && bmkgWet && !openmeteoWet) {
      signalVal = 0.4;
      label = 'Ensemble: BMKG prediksi hujan ≠ model global → prioritas BMKG';
    } else if (hasBMKG && !bmkgWet && openmeteoWet) {

      signalVal = -0.3;
      label = 'Ensemble: model global prediksi hujan ≠ BMKG → perlu verifikasi';
    } else {
      label = `Ensemble: model tidak sepakat (spread ${Math.round(spreadScore * 100)}%)`;
    }
  }

  return {
    spreadType,
    spreadScore,
    signalVal: parseFloat(signalVal.toFixed(2)),
    label,
    convergence,
    modelAgreement: {
      openmeteo: { wet: openmeteoWet, trust: ENSEMBLE_TRUST.openmeteo },
      openweather: hasOW ? { wet: openweatherWet, trust: ENSEMBLE_TRUST.openweather } : null,
      bmkg: hasBMKG ? { wet: bmkgWet, trust: ENSEMBLE_TRUST.bmkg } : null,
    },
  };
}

function applyConfidenceDecay(confidence, dayIndex) {
  if (dayIndex <= 0) return confidence;

  const linearPenalty = dayIndex * 0.08;
  const accelPenalty = Math.pow(dayIndex, 1.3) * 0.012;
  const decayFactor = Math.max(0.40, 1.0 - linearPenalty - accelPenalty);

  return Math.round(confidence * decayFactor);
}

function applyHourlyConfidenceDecay(confidence, hoursAhead) {
  if (hoursAhead <= 3) return confidence;

  let penalty;
  if (hoursAhead <= 8) {
    penalty = (hoursAhead - 3) * 2;
  } else if (hoursAhead <= 16) {
    penalty = 10 + (hoursAhead - 8) * 3;
  } else {
    penalty = 34 + (hoursAhead - 16) * 4;
  }

  return Math.max(25, Math.round(confidence * (1 - penalty / 100)));
}

function crossValidate(params) {
  const {
    rainProb, wmoCode, humid, pressure,
    pressureTrend, humidTrend, windSpeed,
    windTrend, cloud, temp, hour,
    dewpoint,
    dampings = {},
    openweatherPrecip,
    bmkgWmoCode,
    pressureTendency,
    persistence,
    ensembleSpread,
  } = params;

  const signals = [];

  if (rainProb >= TROPIC.RAIN_CERTAIN) signals.push({ src: 'nwp', val: 2.0, label: 'Model NWP: hampir pasti hujan' });
  else if (rainProb >= TROPIC.RAIN_HIGH) signals.push({ src: 'nwp', val: 1.5, label: 'Model NWP: hujan kemungkinan besar' });
  else if (rainProb >= TROPIC.RAIN_THRESHOLD) signals.push({ src: 'nwp', val: 1.0, label: 'Model NWP: potensi hujan' });
  else if (rainProb < 15) signals.push({ src: 'nwp', val: -1.5, label: 'Model NWP: cerah' });
  else signals.push({ src: 'nwp', val: -0.5, label: 'Model NWP: relatif cerah' });

  if (dampings.rain) signals[signals.length - 1].val *= dampings.rain;

  if (wmoCode >= 95) signals.push({ src: 'wmo', val: 2.0, label: 'WMO: hujan+petir' });
  else if (wmoCode >= 80) signals.push({ src: 'wmo', val: 1.5, label: 'WMO: hujan lokal lebat' });
  else if (wmoCode >= 61) signals.push({ src: 'wmo', val: 1.0, label: 'WMO: hujan' });
  else if (wmoCode >= 51) signals.push({ src: 'wmo', val: 0.5, label: 'WMO: gerimis' });
  else if (wmoCode <= 1) signals.push({ src: 'wmo', val: -1.0, label: 'WMO: cerah' });
  else signals.push({ src: 'wmo', val: 0.0, label: 'WMO: berawan' });

  if (pressureTendency && pressureTendency.systemType !== 'unknown') {

    if (pressureTendency.systemType === 'konvektif') {
      signals.push({ src: 'pressure', val: 1.5, label: `Tekanan ↓${pressureTendency.trend3h}hPa/3jam → konvektif lokal` });
    } else if (pressureTendency.systemType === 'skala_besar') {
      signals.push({ src: 'pressure', val: 2.0, label: `Tekanan ↓${pressureTendency.trend12h}hPa/12jam → sistem besar (hujan lama)` });
    } else if (pressureTendency.systemType === 'menengah') {
      signals.push({ src: 'pressure', val: 1.3, label: `Tekanan ↓${pressureTendency.trend6h}hPa/6jam → sistem menengah` });
    } else if (pressureTendency.systemType === 'membaik') {
      signals.push({ src: 'pressure', val: -1.5, label: `Tekanan ↑${pressureTendency.trend12h}hPa/12jam → cuaca membaik` });
    } else if (pressureTendency.systemType === 'membaik_cepat') {
      signals.push({ src: 'pressure', val: -1.0, label: `Tekanan ↑${pressureTendency.trend6h}hPa/6jam → segera membaik` });
    } else {
      signals.push({ src: 'pressure', val: 0.0, label: 'Tekanan stabil (multi-window)' });
    }
  } else {

    if (pressureTrend <= -TROPIC.PRESSURE_DROP_FAST) signals.push({ src: 'pressure', val: 1.8, label: 'Tekanan turun cepat → hujan mendekat' });
    else if (pressureTrend <= -TROPIC.PRESSURE_DROP_SLOW) signals.push({ src: 'pressure', val: 0.8, label: 'Tekanan turun → mendung/hujan' });
    else if (pressureTrend >= 1.5) signals.push({ src: 'pressure', val: -1.2, label: 'Tekanan naik → membaik' });
    else signals.push({ src: 'pressure', val: 0.0, label: 'Tekanan stabil' });
  }

  if (dampings.press) signals[signals.length - 1].val *= dampings.press;

  if (humid >= TROPIC.HUMID_RAIN_MIN && humidTrend > 3) {
    signals.push({ src: 'humid', val: 1.5, label: 'Kelembaban tinggi & naik → hujan segera' });
  } else if (humid >= TROPIC.HUMID_RAIN_MIN) {
    signals.push({ src: 'humid', val: 0.8, label: 'Kelembaban tinggi' });
  } else if (humid < 65) {
    signals.push({ src: 'humid', val: -1.0, label: 'Kelembaban rendah → cerah' });
  } else {
    signals.push({ src: 'humid', val: 0.0, label: 'Kelembaban normal (tropis)' });
  }

  if (dampings.humid) signals[signals.length - 1].val *= dampings.humid;

  if (cloud >= 85) signals.push({ src: 'cloud', val: 1.2, label: 'Awan tebal' });
  else if (cloud >= 60) signals.push({ src: 'cloud', val: 0.5, label: 'Berawan' });
  else if (cloud < 25) signals.push({ src: 'cloud', val: -1.0, label: 'Langit cerah' });
  else signals.push({ src: 'cloud', val: 0.0, label: 'Sebagian berawan' });

  if (dampings.cloud) signals[signals.length - 1].val *= dampings.cloud;

  const isSiangHari = hour >= 10 && hour <= 16;
  if (isSiangHari && temp >= TROPIC.TEMP_HOT && humid >= 78) {
    signals.push({ src: 'temp', val: 1.0, label: 'Panas lembab siang → konvektif' });
  } else if (isSiangHari && temp >= TROPIC.TEMP_HOT) {
    signals.push({ src: 'temp', val: 0.3, label: 'Panas siang → mungkin konvektif' });
  } else if (isSiangHari && temp >= TROPIC.TEMP_HOT_EARLY && humid >= 80) {

    signals.push({ src: 'temp', val: 0.5, label: 'Panas awal → konvektif potensial' });
  } else {
    signals.push({ src: 'temp', val: 0.0, label: 'Suhu normal' });
  }

  if (windSpeed >= TROPIC.WIND_DANGER) signals.push({ src: 'wind', val: 1.5, label: 'Angin kencang → sistem cuaca aktif' });
  else if (windSpeed >= TROPIC.WIND_CONCERN) signals.push({ src: 'wind', val: 0.5, label: 'Angin sedang' });
  else if (windTrend > 8) signals.push({ src: 'wind', val: 0.8, label: 'Angin menguat → cuaca memburuk' });
  else if (windTrend < -5 && windSpeed < 10) signals.push({ src: 'wind', val: -0.5, label: 'Angin melemah → membaik' });
  else signals.push({ src: 'wind', val: 0.0, label: 'Angin tenang' });

  if (dampings.wind) signals[signals.length - 1].val *= dampings.wind;

  if (dewpoint != null && temp != null) {
    const ddp = temp - dewpoint;
    if (ddp < TROPIC.DEW_POINT_SAT) signals.push({ src: 'dewpoint', val: 1.6, label: `DDP ${ddp.toFixed(1)}°C → udara jenuh, hujan segera` });
    else if (ddp < TROPIC.DEW_POINT_SAT + 3) signals.push({ src: 'dewpoint', val: 0.8, label: `DDP ${ddp.toFixed(1)}°C → mendekati jenuh` });
    else if (ddp > 15) signals.push({ src: 'dewpoint', val: -0.8, label: `DDP ${ddp.toFixed(1)}°C → udara kering` });
    else signals.push({ src: 'dewpoint', val: 0.0, label: `DDP ${ddp.toFixed(1)}°C → normal` });
  }

  if (openweatherPrecip != null) {
    if (openweatherPrecip >= 7.5) signals.push({ src: 'nwp_openweather', val: 2.0, label: `OpenWeather: hujan lebat (${openweatherPrecip.toFixed(1)}mm)` });
    else if (openweatherPrecip >= 2.5) signals.push({ src: 'nwp_openweather', val: 1.2, label: `OpenWeather: hujan sedang (${openweatherPrecip.toFixed(1)}mm)` });
    else if (openweatherPrecip >= 0.5) signals.push({ src: 'nwp_openweather', val: 0.7, label: `OpenWeather: hujan ringan (${openweatherPrecip.toFixed(1)}mm)` });
    else if (openweatherPrecip > 0) signals.push({ src: 'nwp_openweather', val: 0.3, label: `OpenWeather: gerimis (${openweatherPrecip.toFixed(1)}mm)` });
    else signals.push({ src: 'nwp_openweather', val: -0.5, label: 'OpenWeather: cerah' });
  }

  if (bmkgWmoCode != null) {
    if (bmkgWmoCode >= 95) signals.push({ src: 'nwp_bmkg', val: 2.0, label: 'BMKG: hujan petir' });
    else if (bmkgWmoCode >= 80 && bmkgWmoCode < 95) signals.push({ src: 'nwp_bmkg', val: 1.3, label: 'BMKG: hujan lokal' });
    else if (bmkgWmoCode >= 60) signals.push({ src: 'nwp_bmkg', val: 1.5, label: 'BMKG: hujan sedang-lebat' });
    else if (bmkgWmoCode >= 21) signals.push({ src: 'nwp_bmkg', val: 0.8, label: 'BMKG: hujan ringan' });
    else if (bmkgWmoCode >= 4) signals.push({ src: 'nwp_bmkg', val: 0.0, label: 'BMKG: berawan tebal/kabut' });
    else if (bmkgWmoCode <= 3) signals.push({ src: 'nwp_bmkg', val: -1.0, label: 'BMKG: cerah/berawan' });
    else signals.push({ src: 'nwp_bmkg', val: 0.0, label: 'BMKG: tidak diketahui' });
  }

  if (temp != null && dewpoint != null && humid != null) {
    const capeResult = estimateCAPE(temp, dewpoint, humid, pressure);
    if (capeResult.category === 'sangat_tinggi') {
      signals.push({ src: 'cape', val: 2.0, label: `CAPE ~${capeResult.cape} J/kg → badai kuat sangat mungkin` });
    } else if (capeResult.category === 'tinggi') {
      signals.push({ src: 'cape', val: 1.4, label: `CAPE ~${capeResult.cape} J/kg → konveksi kuat` });
    } else if (capeResult.category === 'sedang') {
      signals.push({ src: 'cape', val: 0.8, label: `CAPE ~${capeResult.cape} J/kg → konveksi sedang` });
    } else if (capeResult.category === 'rendah') {
      signals.push({ src: 'cape', val: 0.3, label: `CAPE ~${capeResult.cape} J/kg → konveksi ringan` });
    } else {
      signals.push({ src: 'cape', val: -0.3, label: `CAPE ~${capeResult.cape} J/kg → atmosfer stabil` });
    }
  }

  if (persistence) {
    signals.push({ src: 'persistence', val: persistence.val, label: persistence.label });
  }

  if (ensembleSpread && ensembleSpread.spreadType !== 'unavailable') {
    signals.push({ src: 'ensemble', val: ensembleSpread.signalVal, label: ensembleSpread.label });
  }

  const totalSignal = signals.reduce((sum, s) => sum + s.val, 0);

  const positives = signals.filter(s => s.val > 0.3).length;
  const negatives = signals.filter(s => s.val < -0.3).length;
  const neutral = signals.length - positives - negatives;
  const agreement = Math.abs(positives - negatives) / signals.length;
  const confidence = Math.round(40 + agreement * 55 + (neutral < 2 ? 5 : 0));

  return {
    totalSignal,
    confidence: Math.min(95, confidence),
    signals,
    positives,
    negatives,
  };
}

function getHourlyWeights(hour) {

  if (hour >= 0 && hour <= 5) {
    return { nwp: 1.0, nwp_openweather: 0.9, nwp_bmkg: 0.8, wmo: 1.0, pressure: 1.3, humid: 1.2, cloud: 0.8, temp: 0.5, wind: 0.7, dewpoint: 1.1, cape: 0.5, persistence: 1.0, ensemble: 1.0 };
  }

  if (hour >= 6 && hour <= 9) {
    return { nwp: 1.2, nwp_openweather: 1.0, nwp_bmkg: 1.1, wmo: 1.0, pressure: 1.2, humid: 1.0, cloud: 1.0, temp: 0.8, wind: 0.8, dewpoint: 1.0, cape: 0.8, persistence: 1.0, ensemble: 1.0 };
  }

  if (hour >= 10 && hour <= 16) {
    return { nwp: 1.0, nwp_openweather: 1.0, nwp_bmkg: 1.3, wmo: 1.1, pressure: 0.9, humid: 1.0, cloud: 1.2, temp: 1.4, wind: 1.0, dewpoint: 1.3, cape: 1.4, persistence: 0.8, ensemble: 1.0 };
  }

  if (hour >= 17 && hour <= 18) {
    return { nwp: 1.1, nwp_openweather: 1.1, nwp_bmkg: 1.2, wmo: 1.2, pressure: 1.3, humid: 1.1, cloud: 1.1, temp: 0.7, wind: 1.3, dewpoint: 1.1, cape: 1.2, persistence: 0.9, ensemble: 1.0 };
  }

  return { nwp: 1.2, nwp_openweather: 1.1, nwp_bmkg: 0.9, wmo: 1.1, pressure: 1.1, humid: 1.0, cloud: 0.9, temp: 0.5, wind: 0.8, dewpoint: 1.0, cape: 0.6, persistence: 1.1, ensemble: 1.0 };
}

function weightedSignal(cvResult, hour) {
  const hourW = getHourlyWeights(hour);
  let weighted = 0;
  cvResult.signals.forEach(s => {
    const wH = hourW[s.src] || 1.0;
    const wA = _adaptiveWeights[s.src] || 1.0;
    weighted += s.val * wH * wA;
  });
  return weighted;
}

function computeTrends(hourlyPress, hourlyHumid, hourlyWind, idx) {

  const safe = (arr, i) => (arr && arr[i] != null) ? arr[i] : null;

  const pressNow = safe(hourlyPress, idx);
  const press3h = safe(hourlyPress, idx - 3) ?? pressNow;
  const humidNow = safe(hourlyHumid, idx);
  const humid3h = safe(hourlyHumid, idx - 3) ?? humidNow;
  const windNow = safe(hourlyWind, idx);
  const wind3h = safe(hourlyWind, idx - 3) ?? windNow;

  return {
    pressureTrend: pressNow != null && press3h != null
      ? parseFloat((pressNow - press3h).toFixed(2)) : 0,
    humidTrend: humidNow != null && humid3h != null
      ? parseFloat((humidNow - humid3h).toFixed(1)) : 0,
    windTrend: windNow != null && wind3h != null
      ? parseFloat((windNow - wind3h).toFixed(1)) : 0,
  };
}

function classifyEvent(weightedSig, rainProb, wmoCode, confidence) {

  if (wmoCode >= 95 && weightedSig > 0) return 'hujan_petir';
  if (wmoCode >= 80 && weightedSig > 0) return 'hujan';
  if (wmoCode >= 61 && weightedSig > 0) return 'hujan';
  if (wmoCode >= 51 && weightedSig > 0) return 'gerimis';

  if (weightedSig >= 5.5) return 'hujan_petir';
  else if (weightedSig >= 3.5) return 'hujan';
  else if (weightedSig >= 2.0) return 'gerimis';
  else if (weightedSig >= 0.5) return 'berawan';
  else return 'cerah';
}

function buildEventProbabilities(weightedSig, rainProb, wmoCode, hybridAgreement = 0) {

  let probs = { cerah: 0, berawan: 0, gerimis: 0, hujan: 0, hujan_petir: 0 };

  const pHujan = rainProb;
  const pTidakHujan = 100 - rainProb;

  probs.cerah = Math.round(pTidakHujan * 0.55);
  probs.berawan = Math.round(pTidakHujan * 0.45);
  probs.gerimis = Math.round(pHujan * 0.25);
  probs.hujan = Math.round(pHujan * 0.50);
  probs.hujan_petir = Math.round(pHujan * 0.25);

  const hybridBoost = 1.0 + (hybridAgreement * 0.15);
  const shift = weightedSig * 4 * hybridBoost;
  probs.hujan_petir = Math.max(0, probs.hujan_petir + (shift > 0 ? shift * 0.4 : 0));
  probs.hujan = Math.max(0, probs.hujan + (shift > 0 ? shift * 0.4 : -shift * 0.3));
  probs.gerimis = Math.max(0, probs.gerimis + (shift > 0 ? shift * 0.2 : 0));
  probs.berawan = Math.max(0, probs.berawan + (shift < 0 ? -shift * 0.5 : 0));
  probs.cerah = Math.max(0, probs.cerah + (shift < 0 ? -shift * 0.5 : 0));

  if (wmoCode >= 95) { probs.hujan_petir = Math.max(probs.hujan_petir, 55); }
  if (wmoCode >= 80) { probs.hujan = Math.max(probs.hujan, 50); }
  if (wmoCode === 0) { probs.cerah = Math.max(probs.cerah, 55); }

  const total = Object.values(probs).reduce((a, b) => a + b, 0) || 1;
  return EVENTS.map(e => ({
    ...e,
    prob: Math.min(99, Math.max(1, Math.round(probs[e.id] / total * 100))),
  })).sort((a, b) => b.prob - a.prob);
}

const WIN = {
  CONFIRM_MIN: 3,
  GAP_THRESHOLD: 25,
  GAP_MIN_HRS: 1,
  VALLEY_DROP: 20,
  MAX_CONVECTIVE: 3,
  MAX_SYSTEM: 6,
};

function detectRainWindows(hourlyRain, hourlyPrec, hourlyWmo,
  hourlyPress, hourlyHumid, hourlyWind, labels) {
  const N = Math.min(hourlyRain.length, 24);

  const rainFlag = new Array(N).fill(false);
  for (let i = 0; i < N; i++) {
    const trends = computeTrends(hourlyPress, hourlyHumid, hourlyWind, i);
    let confirm = 0;

    if (hourlyRain[i] >= TROPIC.RAIN_THRESHOLD) confirm++;
    if (hourlyWmo[i] >= 51) confirm++;
    if (trends.pressureTrend < -TROPIC.PRESSURE_DROP_SLOW) confirm++;
    if (trends.humidTrend > 5) confirm++;
    if (i > 0 && hourlyRain[i - 1] >= TROPIC.RAIN_THRESHOLD - 10) confirm++;
    if (i < N - 1 && hourlyRain[i + 1] >= TROPIC.RAIN_THRESHOLD - 10) confirm++;

    rainFlag[i] = confirm >= WIN.CONFIRM_MIN || hourlyWmo[i] >= 61;
  }

  const rawBlocks = [];
  let inRain = false, start = -1;
  for (let i = 0; i < N; i++) {
    if (rainFlag[i] && !inRain) { inRain = true; start = i; }
    if (!rainFlag[i] && inRain) { inRain = false; rawBlocks.push([start, i - 1]); }
  }
  if (inRain && start >= 0) rawBlocks.push([start, N - 1]);

  const splitBlocks = [];
  for (const [bs, be] of rawBlocks) {
    if (be - bs < WIN.MAX_CONVECTIVE) {

      splitBlocks.push([bs, be]);
      continue;
    }

    const blockRain = hourlyRain.slice(bs, be + 1);
    const peakVal = Math.max(...blockRain);
    const valleys = [];

    for (let j = 1; j < blockRain.length - 1; j++) {
      const prev = blockRain[j - 1];
      const cur = blockRain[j];
      const next = blockRain[j + 1];

      const isValley = cur < prev && cur < next
        && (peakVal - cur) >= WIN.VALLEY_DROP
        && cur < TROPIC.RAIN_THRESHOLD + 10;
      if (isValley) valleys.push(j);
    }

    if (valleys.length === 0) {

      splitBlocks.push([bs, be]);
    } else {

      let segStart = bs;
      for (const v of valleys) {
        const segEnd = bs + v - 1;
        if (segEnd >= segStart) splitBlocks.push([segStart, segEnd]);
        segStart = bs + v + 1;
      }
      if (segStart <= be) splitBlocks.push([segStart, be]);
    }
  }

  const finalBlocks = [];
  for (const [bs, be] of splitBlocks) {
    const sliceRain = hourlyRain.slice(bs, be + 1);
    const sliceWmo = hourlyWmo.slice(bs, be + 1);
    const maxWmo = Math.max(...sliceWmo);
    const rawDur = be - bs + 1;

    let maxDur;
    if (maxWmo >= 95) maxDur = 4;
    else if (maxWmo >= 80 || Math.max(...sliceRain) >= 70) maxDur = WIN.MAX_CONVECTIVE;
    else maxDur = WIN.MAX_SYSTEM;

    if (rawDur <= maxDur) {
      finalBlocks.push([bs, be, false]);
    } else {

      const peakIdx = sliceRain.indexOf(Math.max(...sliceRain));
      const newStart = Math.max(bs, bs + peakIdx - Math.floor(maxDur / 2));
      const newEnd = Math.min(be, newStart + maxDur - 1);
      finalBlocks.push([newStart, newEnd, false]);
    }
  }

  const windows = [];
  for (const [bs, be, ongoing] of finalBlocks) {
    const isLastBlock = be === N - 1 && rainFlag[N - 1];
    _pushWindow(windows, hourlyRain, hourlyPrec, hourlyWmo,
      hourlyPress, hourlyHumid, labels,
      bs, be, isLastBlock);
  }

  return windows;
}

function _pushWindow(windows, rain, prec, wmo, press, humid,
  labels, s, e, ongoing) {
  const sliceRain = rain.slice(s, e + 1);
  const slicePrec = prec.slice(s, e + 1);
  const sliceWmo = wmo.slice(s, e + 1);
  const maxRain = Math.max(...sliceRain);
  const maxWmo = Math.max(...sliceWmo);
  const peakIdx = sliceRain.indexOf(maxRain);

  const prevRain = s > 0 ? rain[s - 1] : 0;
  const rampRate = Math.max(rain[s] - prevRain, 1);
  const minsToStart = Math.round(((TROPIC.RAIN_THRESHOLD - prevRain) / rampRate) * 60);
  const startMins = Math.max(0, Math.min(50, minsToStart));
  const startLabel = _addMins(labels[s] || '00:00', startMins);

  let endLabel = null;
  if (!ongoing) {
    const nextRain = e < rain.length - 1 ? rain[e + 1] : 0;
    const fadeRate = Math.max(rain[e] - nextRain, 1);
    const minsToEnd = Math.round(((rain[e] - TROPIC.RAIN_THRESHOLD) / fadeRate) * 60);
    endLabel = _addMins(labels[e] || '23:00', Math.max(0, Math.min(55, minsToEnd)));
  }

  const startM = s * 60 + startMins;
  let endM = ongoing ? null : (e * 60 + (endLabel ? parseInt(endLabel.split(':')[1] || 0) : 0));

  if (!ongoing && endM !== null && endM <= startM) {
    endM = startM + 30;
    endLabel = _addMins(labels[s] || '00:00', startMins + 30);
  }

  const durationMins = endM !== null ? endM - startM : null;
  const durationHrs = durationMins
    ? parseFloat((durationMins / 60).toFixed(1))
    : e - s + 1;

  const isConvective = (e - s) <= 2 && maxRain >= 55;

  let peakM = (s + peakIdx) * 60;
  let finalPeakLabel = labels[s + peakIdx] || labels[s] || '—';

  if (peakM < startM) {
    finalPeakLabel = startLabel;
  } else if (endM !== null && peakM > endM) {
    finalPeakLabel = endLabel;
  }

  windows.push({
    startHour: s,
    endHour: e,
    startLabel,
    endLabel,
    peakLabel: finalPeakLabel,
    durationHrs: durationHrs,
    durationMins,
    isConvective,
    peakRain: Math.round(maxRain),
    avgPrec: parseFloat((slicePrec.reduce((a, b) => a + b, 0) / slicePrec.length).toFixed(1)),
    intensity: _classifyTropical(maxRain, maxWmo),
    wmoCode: maxWmo,
    ongoing,
  });
}

function _addMins(label, mins) {
  if (!label || !label.includes(':')) return label;
  const [h, m] = label.split(':').map(Number);
  const total = h * 60 + (m || 0) + mins;
  const hh = String(Math.floor(total / 60) % 24).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function _classifyTropical(maxRain, wmoCode) {
  if (wmoCode >= 95 || maxRain >= 88) return 'petir';
  if (wmoCode >= 80 || maxRain >= 70) return 'lebat';
  if (wmoCode >= 63 || maxRain >= 52) return 'sedang';
  if (wmoCode >= 51 || maxRain >= 35) return 'ringan';
  return 'gerimis';
}

function analyzePeriods(hourlyData) {
  const { rain, temp, wmo, humid, press, wind, openweather_hourly, bmkg_hourly } = hourlyData;

  const medianOf = arr => {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 !== 0 ? s[m] : (s[m - 1] + s[m]) / 2;
  };

  return PERIODS.map(period => {
    const idxs = period.hours.filter(h => h < rain.length);
    if (!idxs.length) return { ...period, avgRain: 0, avgTemp: 0, dominant: null };

    const vals = key => idxs.map(i => (hourlyData[key]?.[i]) || 0);
    const avg = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
    const max = arr => Math.max(...arr);

    const rainVals = vals('rain');

    const medRain = medianOf(rainVals);
    const maxRain = max(rainVals);
    const maxWmo = max(vals('wmo'));
    const avgHumid = avg(vals('humid'));
    const avgWind = avg(vals('wind'));
    const avgTemp = avg(vals('temp'));

    const midHour = idxs[Math.floor(idxs.length / 2)];
    const trends = computeTrends(press, humid, wind, midHour);
    const cv = crossValidate({
      rainProb: medRain,
      wmoCode: maxWmo,
      humid: avgHumid,
      pressure: press[midHour] || 1013,
      pressureTrend: trends.pressureTrend,
      humidTrend: trends.humidTrend,
      windSpeed: avgWind,
      windTrend: trends.windTrend,
      cloud: 0,
      temp: avgTemp,
      hour: midHour,
      openweatherPrecip: openweather_hourly ? openweather_hourly[midHour]?.precipitation : null,
      bmkgWmoCode: bmkg_hourly ? bmkg_hourly[midHour]?.weathercode : null,
    });

    const wSig = weightedSignal(cv, midHour);
    const events = buildEventProbabilities(wSig, medRain, maxWmo);
    const wmoInfo = getWmoInfo(maxWmo);

    return {
      ...period,
      avgRain: Math.round(medRain),
      maxRain: Math.round(maxRain),
      avgTemp: parseFloat(avgTemp.toFixed(1)),
      avgHumid: Math.round(avgHumid),
      dominant: events[0],
      confidence: cv.confidence,
      wmoInfo,
    };
  });
}

function detectConvectivePattern(periods, stats) {
  const pagi = periods.find(p => p.id === 'pagi');
  const siang = periods.find(p => p.id === 'siang');
  const sore = periods.find(p => p.id === 'sore');

  const patterns = [];

  if (pagi?.avgRain < 25 && siang?.avgTemp >= 32 && sore?.avgRain >= 45) {
    patterns.push({
      id: 'konvektif_sore',
      label: 'Pola Konvektif Tropis',
      desc: 'Pagi cerah → siang panas → sore berpotensi hujan lokal. Pola umum di Indonesia.',
    });
  }

  const allRainy = periods.filter(p => p.avgRain >= 55).length;
  if (allRainy >= 3) {
    patterns.push({
      id: 'hujan_menerus',
      label: 'Hujan Berkepanjangan',
      desc: 'Potensi hujan hampir sepanjang hari. Mungkin terkait sistem cuaca skala besar.',
    });
  }

  if (stats.morningWind >= TROPIC.WIND_CONCERN) {
    patterns.push({
      id: 'angin_pagi',
      label: 'Angin Kencang Pagi',
      desc: 'Angin kencang di pagi hari dapat mengindikasikan sistem cuaca aktif.',
    });
  }

  return patterns;
}

function generateNarasi(windows, periods, top, stats, cv, lat, lon, rain24Next3, modelStatus = {}) {

  let rainDesc;
  if (windows.length === 0) {
    rainDesc = 'Tidak ada tanda-tanda hujan yang berarti dalam 24 jam ke depan.';
  } else {
    const parts = windows.map(w => {
      const nm = {
        petir: 'hujan disertai petir',
        lebat: 'hujan lebat',
        sedang: 'hujan sedang',
        ringan: 'hujan ringan',
        gerimis: 'gerimis',
      }[w.intensity] || 'hujan';

      let s = `${nm} diperkirakan mulai sekitar pukul ${w.startLabel}`;
      if (w.peakLabel && w.peakLabel !== w.startLabel) {
        s += `, mencapai puncaknya sekitar pukul ${w.peakLabel}`;
      }
      if (!w.ongoing && w.endLabel) {
        s += `, dan berangsur mereda sekitar pukul ${w.endLabel}`;
      } else if (w.ongoing) {
        s += ` dan diperkirakan berlanjut`;
      }
      if (w.isConvective) s += ' (hujan lokal akibat pemanasan siang hari)';
      if (w.avgPrec > 0) s += ` — intensitas sekitar ${w.avgPrec} mm per jam`;
      return s;
    });
    rainDesc = parts.length === 1
      ? `Terdeteksi potensi ${parts[0]}.`
      : `Terdeteksi ${parts.length} periode hujan yang berbeda:\n` +
      parts.map((p, i) => `  ${i + 1}. ${p}`).join('\n');
  }

  let trendTxt = '';
  if (rain24Next3 && rain24Next3.length >= 2) {
    const now0 = rain24Next3[0] ?? 0;
    const next3 = rain24Next3[rain24Next3.length - 1] ?? 0;
    const delta = next3 - now0;
    if (delta >= 20 && next3 >= TROPIC.RAIN_THRESHOLD) trendTxt = 'Perhatian: Peluang hujan meningkat cukup tajam dalam 1 hingga 3 jam ke depan.';
    else if (delta >= 12 && next3 >= TROPIC.RAIN_THRESHOLD) trendTxt = 'Kondisi cuaca cenderung memburuk dalam beberapa jam ke depan. Sebaiknya bersiap-siap.';
    else if (delta <= -15 && now0 >= TROPIC.RAIN_THRESHOLD) trendTxt = 'Kabar baik: cuaca diperkirakan berangsur membaik dalam 1 hingga 3 jam ke depan.';
  }

  const patterns = detectConvectivePattern(periods, stats);
  const patternTxt = patterns.length > 0
    ? patterns.map(p => `${p.label} — ${p.desc}`).join('\n') : '';

  const confLabel = cv.confidence >= 80 ? 'Tinggi'
    : cv.confidence >= 60 ? 'Sedang' : 'Rendah';

  let saran;
  if (top.id === 'hujan_petir') {
    saran = 'Sebaiknya hindari aktivitas di area terbuka saat hujan berlangsung. Waspadai petir dan potensi genangan air.';
  } else if (top.id === 'hujan') {
    saran = 'Jangan lupa siapkan payung atau jas hujan sebelum bepergian. Jalan bisa menjadi licin saat hujan.';
  } else if (top.id === 'gerimis') {
    saran = 'Bawa perlengkapan hujan ringan sebagai langkah antisipasi.';
  } else if (stats.maxUv >= 8) {
    saran = 'Cuaca cerah dengan sinar matahari yang terik. Gunakan tabir surya dan hindari paparan langsung antara pukul 10.00 hingga 14.00.';
  } else {
    saran = 'Kondisi cuaca baik dan mendukung untuk beraktivitas di luar ruangan.';
  }

  const zona = (lat >= -8 && lat <= 6) ? 'kepulauan Indonesia'
    : lat < 0 ? 'wilayah selatan Indonesia' : 'wilayah utara Indonesia';

  const lines = [
    `Informasi Lokasi: Koordinat (${lat.toFixed(4)}°, ${lon.toFixed(4)}°) di wilayah ${zona}.`,
    `Tingkat Keyakinan Prediksi: ${confLabel} (${cv.confidence}%)\n`,
    rainDesc,
  ];
  if (trendTxt) lines.push(trendTxt);
  if (patternTxt) lines.push(patternTxt);
  lines.push('');
  lines.push(`Rekomendasi: ${saran}`);
  lines.push('');

  const sources = ['Open-Meteo'];
  if (modelStatus.openWeatherOk) sources.push('OpenWeather');
  if (modelStatus.bmkgOk) sources.push('BMKG');
  if (modelStatus.ecmwfOk) sources.push('ECMWF');
  lines.push(`Sumber Analisis: ${sources.join(', ')} (${sources.length} integrasi data)`);

  return lines.join('\n');
}

function generateAlerts(windows, stats, hourlyWmo) {
  const alerts = [];
  const petirWin = windows.find(w => w.intensity === 'petir');
  const lebatWin = windows.find(w => w.intensity === 'lebat' || w.intensity === 'petir');

  if (petirWin) {
    alerts.push({
      id: 'petir', level: 'extreme',
      title: '⛈️ Hujan Disertai Petir',
      message: `Berpotensi hujan lebat disertai petir mulai sekitar pukul ${petirWin.startLabel}. Hindari berada di area terbuka dan tempat tinggi.`,
      color: '#f87171', bgColor: 'rgba(239,68,68,0.10)',
    });
  } else if (lebatWin) {
    alerts.push({
      id: 'hujan_lebat', level: 'high',
      title: '🌧️ Hujan Lebat',
      message: `Hujan lebat diperkirakan turun sekitar pukul ${lebatWin.startLabel} dan berlangsung selama kurang lebih ${lebatWin.durationHrs} jam.`,
      color: '#fb923c', bgColor: 'rgba(251,146,60,0.10)',
    });
  }

  if (stats.maxWind > TROPIC.WIND_DANGER) {
    alerts.push({
      id: 'angin', level: 'high',
      title: '💨 Angin Kencang',
      message: `Kecepatan angin bisa mencapai ${stats.maxWind} km/jam. Waspadai benda-benda ringan yang mudah terbang dan pohon yang bisa tumbang.`,
      color: '#a78bfa', bgColor: 'rgba(167,139,250,0.10)',
    });
  }

  if (stats.maxUv >= 8) {
    alerts.push({
      id: 'uv', level: 'moderate',
      title: '☀️ Sinar UV Tinggi',
      message: `Indeks UV mencapai ${stats.maxUv} (${stats.maxUv >= 11 ? 'Ekstrem' : 'Sangat Tinggi'}). Gunakan tabir surya SPF 50+ dan hindari sinar matahari langsung antara pukul 10.00 hingga 14.00.`,
      color: '#fbbf24', bgColor: 'rgba(251,191,36,0.10)',
    });
  }

  return alerts;
}

function analyzeDailyNlp(hourlyData, dayIdx, owHourly = [], bmkgHourly = []) {
  const h = hourlyData;
  const base = dayIdx * 24;
  const sl = arr => (arr || []).slice(base, base + 24);

  const rain24 = sl(h.precipitation_probability);
  const wmo24 = sl(h.weathercode);
  const humid24 = sl(h.relativehumidity_2m);
  const wind24 = sl(h.windspeed_10m);
  const press24 = sl(h.surface_pressure);
  const cloud24 = sl(h.cloudcover);
  const temp24 = sl(h.temperature_2m);

  if (!rain24.length) return null;

  const avg = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
  const max = arr => arr.length ? Math.max(...arr) : 0;
  const median = arr => {
    if (!arr.length) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0
      ? sorted[mid]
      : (sorted[mid - 1] + sorted[mid]) / 2;
  };

  const medianRain = median(rain24);
  const avgRain = avg(rain24);

  const nlpRain = Math.round((medianRain * 0.65) + (avgRain * 0.35));
  const maxRain = max(rain24);
  const maxWind = max(wind24);
  const avgHumid = avg(humid24);
  const avgPress = avg(press24);
  const avgCloud = avg(cloud24);
  const avgTemp = avg(temp24);

  const pressFirst = avg(press24.slice(0, 3));
  const pressLast = avg(press24.slice(-3));
  const pressureTrend = parseFloat((pressLast - pressFirst).toFixed(2));

  const humidFirst = avg(humid24.slice(0, 3));
  const humidLast = avg(humid24.slice(-3));
  const humidTrend = parseFloat((humidLast - humidFirst).toFixed(1));

  const dayWmo = wmo24.slice(9, 19).filter(Boolean);
  const wmoMode = dayWmo.length
    ? dayWmo.sort((a, b) =>
      dayWmo.filter(v => v === b).length - dayWmo.filter(v => v === a).length
    )[0]
    : max(wmo24);

  const midHour = 12;

  const owDay = owHourly.slice(base, base + 24);
  const bmkgDay = bmkgHourly.slice(base, base + 24);
  const owMid = owDay[midHour] || null;
  const bmkgMid = bmkgDay[midHour] || null;

  const cv = crossValidate({
    rainProb: nlpRain,
    wmoCode: wmoMode,
    humid: avgHumid,
    pressure: avgPress,
    pressureTrend,
    humidTrend,
    windSpeed: maxWind,
    windTrend: 0,
    cloud: avgCloud,
    temp: avgTemp,
    hour: midHour,
    openweatherPrecip: owMid?.precipitation ?? null,
    bmkgWmoCode: bmkgMid?.weathercode ?? null,
  });

  const wSig = weightedSignal(cv, midHour);

  let hybridAgree = 0;
  if (owMid?.precipitation > 0) hybridAgree++;
  if (bmkgMid?.weathercode >= 21) hybridAgree++;

  const events = buildEventProbabilities(wSig, nlpRain, wmoMode, hybridAgree);
  const top = events[0];

  const periods = analyzePeriods({
    rain: rain24,
    temp: temp24,
    wmo: wmo24,
    humid: humid24,
    press: press24,
    wind: wind24,
    openweather_hourly: owDay,
    bmkg_hourly: bmkgDay,
  });

  const conclusion = buildDailyConclusion(top, nlpRain, maxRain, maxWind, pressureTrend, periods);

  return {
    nlpTop: top,
    nlpEvents: events,
    nlpConf: cv.confidence,
    conclusion,
    periods,
    avgRain: nlpRain,
    maxRain: Math.round(maxRain),
    dominantWmo: wmoMode,
  };
}

function buildDailyConclusion(top, avgRain, maxRain, maxWind, pressureTrend, periods) {
  const sore = periods.find(p => p.id === 'sore');
  const siang = periods.find(p => p.id === 'siang');
  const pagi = periods.find(p => p.id === 'pagi');

  if (pagi?.avgRain < 25 && sore?.avgRain >= 50) {
    return `Pagi cerah, potensi hujan lokal sore hari (~${Math.round(sore.avgRain)}%)`;
  }

  if (avgRain >= 65) {
    return `Berpotensi hujan hampir sepanjang hari (~${Math.round(avgRain)}%)`;
  }

  if (siang?.avgRain >= 55) {
    return `Hujan berpeluang besar di siang hari (~${Math.round(siang.avgRain)}%)`;
  }

  if (pressureTrend < -2 && avgRain >= 40) {
    return `Cuaca cenderung memburuk, peluang hujan ${Math.round(avgRain)}%`;
  }

  if (top.id === 'hujan_petir') return `Waspada hujan dengan petir (~${top.prob}%)`;
  if (top.id === 'hujan') return `Berpeluang hujan ${Math.round(avgRain)}% sepanjang hari`;
  if (top.id === 'gerimis') return `Kemungkinan gerimis ringan (~${Math.round(avgRain)}%)`;
  if (top.id === 'berawan') return `Berawan, peluang hujan rendah (~${Math.round(avgRain)}%)`;
  return `Cerah hingga berawan, peluang hujan ${Math.round(avgRain)}%`;
}

export function analyzeWeeklyRisk(forecast7d) {
  let dryStreak = 0;

  const days = forecast7d.map((day, i) => {
    const risks = [];
    let score = 0;

    if (day.wmo >= 95) {
      risks.push({
        type: 'hujan_petir', icon: '⛈️', label: 'Hujan Disertai Petir',
        desc: 'Potensi hujan lebat dengan kilat. Hindari area terbuka.',
        color: '#f87171'
      });
      score += 35;
    }

    const prevPrec = i > 0 ? forecast7d[i - 1].precSum : 0;
    if (day.precSum > 60) {
      risks.push({
        type: 'banjir', icon: '🌊', label: 'Potensi Banjir',
        desc: `Curah hujan ${day.precSum.toFixed(1)} mm. Waspadai genangan dan aliran deras.`,
        color: '#3b82f6'
      });
      score += 30;
    } else if (day.precSum > 25 && prevPrec > 25) {
      risks.push({
        type: 'banjir', icon: '🌊', label: 'Waspada Genangan',
        desc: 'Hujan lebat dua hari berturut berpotensi menyebabkan genangan.',
        color: '#60a5fa'
      });
      score += 15;
    }

    if (day.windMax > TROPIC.WIND_DANGER) {
      risks.push({
        type: 'angin', icon: '💨', label: 'Angin Kencang',
        desc: `Angin ${day.windMax} km/jam. Waspadai pohon dan baliho.`,
        color: '#a78bfa'
      });
      score += 25;
    }

    if (day.uvMax >= 11) {
      risks.push({
        type: 'uv', icon: '🌡️', label: 'UV Ekstrem',
        desc: `Indeks UV ${day.uvMax}. Hindari paparan matahari pukul 10.00–14.00.`,
        color: '#fb923c'
      });
      score += 15;
    }

    if (day.precSum < 1 && day.rain < 20) dryStreak++;
    else dryStreak = 0;
    if (dryStreak >= 5) {
      risks.push({
        type: 'kekeringan', icon: '🏜️', label: 'Potensi Kekeringan',
        desc: `${dryStreak} hari tanpa hujan. Cadangan air perlu diperhatikan.`,
        color: '#eab308'
      });
      score += 20;
    }

    let level = 'aman';
    if (score >= 35) level = 'bahaya';
    else if (score >= 20) level = 'siaga';
    else if (score >= 8) level = 'waspada';

    return { ...day, risks, level, score };
  });

  const highestRiskDay = days.reduce((a, b) => b.score > a.score ? b : a, days[0]);
  const hasExtreme = days.some(d => d.level === 'bahaya');
  const hasSiaga = days.some(d => d.level === 'siaga');
  const allRiskTypes = [...new Set(days.flatMap(d => d.risks.map(r => r.type)))];

  let weekSummary;
  if (hasExtreme) {
    weekSummary = `⚠️ Kondisi BERBAHAYA terdeteksi minggu ini. Waspada pada hari ${new Date(highestRiskDay.date + 'T00:00:00')
        .toLocaleDateString('id-ID', { weekday: 'long' })}.`;
  } else if (hasSiaga) {
    weekSummary = '🟠 Kondisi SIAGA terdeteksi. Pantau cuaca berkala.';
  } else if (allRiskTypes.length > 0) {
    weekSummary = '🟡 Potensi gangguan cuaca ringan minggu ini. Tetap waspada.';
  } else {
    weekSummary = '🟢 Kondisi cuaca relatif AMAN untuk 7 hari ke depan.';
  }

  return { days, highestRiskDay, allRiskTypes, weekSummary, hasExtreme, hasSiaga };
}

let _engineInitialized = false;

export function analyzeWeather(data, lat, lon) {

  if (!_engineInitialized) {
    _engineInitialized = true;
    initAdaptiveEngine();
  }
  const h = data.hourly || {};
  const d = data.daily || {};
  const now = new Date().getHours();

  const elevation = data.elevation ?? null;
  const adaptive = computeAdaptiveAdjustments(now, lat, lon, elevation);

  applySeasonalOffsets(adaptive.seasonalOffsets);

  const slice = arr => (arr || []).slice(now, now + 24);

  const rain24 = slice(h.precipitation_probability);
  const prec24 = slice(h.precipitation);
  const temp24 = slice(h.temperature_2m);
  const feels24 = slice(h.apparent_temperature);
  const wind24 = slice(h.windspeed_10m);
  const windDir24 = slice(h.winddirection_10m);
  const gusts24 = slice(h.windgusts_10m);
  const humid24 = slice(h.relativehumidity_2m);
  const dew24 = slice(h.dewpoint_2m);
  const wmo24 = slice(h.weathercode);
  const cloud24 = slice(h.cloudcover);
  const vis24 = slice(h.visibility);
  const press24 = slice(h.surface_pressure);
  const uv24 = slice(h.uv_index);
  const isDay24 = slice(h.is_day);
  const labels24 = (h.time || []).slice(now, now + 24).map(t => t.slice(11, 16));

  const owPrecip24 = slice((data.openweather_hourly || []).map(ow => ow?.precipitation ?? null));
  const bmkgWmo24 = slice((data.bmkg_hourly || []).map(b => b?.weathercode ?? null));

  const avg = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
  const max = arr => arr.length ? Math.max(...arr) : 0;
  const min = arr => arr.length ? Math.min(...arr) : 0;
  const cur = arr => arr[0] ?? 0;

  const median = arr => {
    if (!arr.length) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0
      ? sorted[mid]
      : (sorted[mid - 1] + sorted[mid]) / 2;
  };

  const currentTrends = computeTrends(
    h.surface_pressure || [],
    h.relativehumidity_2m || [],
    h.windspeed_10m || [],
    now,
  );

  const pressureTendency = multiWindowPressureTrend(h.surface_pressure || [], now);

  const persistence = computePersistenceSignal(
    h.precipitation_probability || [],
    h.weathercode || [],
    now,
    pressureTendency,
  );

  const heatIndex = calculateTropicalHeatIndex(cur(temp24), cur(humid24));

  const rain24Raw = [...rain24];
  const rain24Smoothed = applyTemporalCoherence(rain24);
  const wmo24Corrected = applyWmoCoherence(wmo24, rain24Smoothed);

  const ensembleSpread = analyzeEnsembleSpread(
    cur(rain24Smoothed), cur(wmo24Corrected),
    cur(owPrecip24),
    cur(bmkgWmo24),
  );

  const dampings = {
    rain: getAnomalyDamping(h.precipitation_probability || [], now),
    press: getAnomalyDamping(h.surface_pressure || [], now),
    humid: getAnomalyDamping(h.relativehumidity_2m || [], now),
    wind: getAnomalyDamping(h.windspeed_10m || [], now),
    cloud: getAnomalyDamping(h.cloudcover || [], now),
  };

  const cv = crossValidate({
    rainProb: cur(rain24Smoothed),
    wmoCode: cur(wmo24Corrected),
    humid: cur(humid24),
    pressure: cur(press24),
    pressureTrend: currentTrends.pressureTrend,
    humidTrend: currentTrends.humidTrend,
    windSpeed: cur(wind24),
    windTrend: currentTrends.windTrend,
    cloud: cur(cloud24),
    temp: cur(temp24),
    dewpoint: cur(dew24),
    dampings,
    hour: now,
    openweatherPrecip: cur(owPrecip24),
    bmkgWmoCode: cur(bmkgWmo24),
    pressureTendency,
    persistence,
    ensembleSpread,
  });

  const currentCAPE = estimateCAPE(cur(temp24), cur(dew24), cur(humid24), cur(press24));

  let wSig = weightedSignal(cv, now);

  wSig = parseFloat((wSig * adaptive.rainScoreMultiplier).toFixed(3));

  if (now >= 14 && now <= 19 && adaptive.location.afternoonRainBoost !== 1.0) {
    wSig = parseFloat((wSig * adaptive.location.afternoonRainBoost).toFixed(3));
  }

  let microModelResult = null;
  try {

    const quickBayesian = bayesianRainProbability({
      rainProb: cur(rain24Smoothed), humid: cur(humid24),
      pressure: cur(press24), pressureTrend: currentTrends.pressureTrend,
      cloud: cur(cloud24), temp: cur(temp24), dewpoint: cur(dew24),
      hour: now, windSpeed: cur(wind24),
    });

    const microInput = {
      rainProb: cur(rain24Smoothed),
      humidity: cur(humid24),
      pressure: cur(press24),
      windSpeed: cur(wind24),
      cloudCover: cur(cloud24),
      temperature: cur(temp24),
      dewpoint: cur(dew24),
      wmoCode: cur(wmo24Corrected),
      bayesianPosterior: quickBayesian.posterior,
      ensembleConvergence: ensembleSpread?.convergence ?? 0.5,
      cape: currentCAPE?.cape ?? 500,
      persistenceVal: persistence?.val ?? 0,
      hour: now,
    };
    microModelResult = blendPrediction(wSig, microInput);
    wSig = microModelResult.blendedScore;
  } catch (e) {
    console.warn('[CuacaPoint AI] Micro-Model blend error:', e?.message);
  }

  let curHybridAgree = 0;
  if (cur(owPrecip24) > 0) curHybridAgree++;
  if (cur(bmkgWmo24) >= 21) curHybridAgree++;

  const events = buildEventProbabilities(wSig, cur(rain24Smoothed), cur(wmo24Corrected), curHybridAgree);
  const top = events[0];

  const maxWind = max(wind24);
  const maxUv = max(uv24);
  const medianRain = median(rain24Smoothed);
  const stats = {
    avgRain: Math.round(avg(rain24Smoothed)),
    medianRain: Math.round(medianRain),
    maxRain: Math.round(max(rain24Smoothed)),
    maxWind: Math.round(maxWind),
    minWind: Math.round(min(wind24)),
    tempMax: parseFloat(max(temp24).toFixed(1)),
    tempMin: parseFloat(min(temp24).toFixed(1)),
    maxUv: parseFloat(maxUv.toFixed(1)),
    totalPrec: parseFloat(prec24.reduce((a, b) => a + b, 0).toFixed(1)),
    morningWind: parseFloat(avg(wind24.slice(0, 6)).toFixed(1)),
    pressureTrend: currentTrends.pressureTrend,
    pressureTendency,
    cape: currentCAPE,
    heatIndex,
  };

  const current = {
    rain: cur(rain24),
    temp: parseFloat(cur(temp24).toFixed(1)),
    feels: parseFloat(cur(feels24).toFixed(1)),
    wind: parseFloat(cur(wind24).toFixed(1)),
    windDir: cur(windDir24),
    gusts: parseFloat(cur(gusts24).toFixed(1)),
    humid: cur(humid24),
    dew: parseFloat(cur(dew24).toFixed(1)),
    wmoCode: cur(wmo24),
    cloud: cur(cloud24),
    visibility: cur(vis24),
    pressure: parseFloat(cur(press24).toFixed(1)),
    uv: parseFloat(cur(uv24).toFixed(1)),
    isDay: cur(isDay24) === 1,

    confidence: cv.confidence,
    pressureTrend: currentTrends.pressureTrend,
    humidTrend: currentTrends.humidTrend,
    prediction: classifyEvent(wSig, cur(rain24Smoothed), cur(wmo24Corrected), cv.confidence),
    cape: currentCAPE,
    heatIndex,
    pressureTendency,
    persistence,
    ensembleSpread,
  };

  const rainWindows = detectRainWindows(
    rain24Smoothed, prec24, wmo24Corrected, press24, humid24, wind24, labels24,
  );

  const periodAnalysis = analyzePeriods({
    rain: h.precipitation_probability || [],
    temp: h.temperature_2m || [],
    wmo: h.weathercode || [],
    humid: h.relativehumidity_2m || [],
    press: h.surface_pressure || [],
    wind: h.windspeed_10m || [],
    openweather_hourly: data.openweather_hourly || [],
    bmkg_hourly: data.bmkg_hourly || [],
  });

  const rain24Next3 = rain24.slice(0, 4);

  const modelStatus = data._models || {};

  const narasi = generateNarasi(
    rainWindows, periodAnalysis, top,
    { ...stats, maxUv }, cv, lat, lon,
    rain24Next3,
    modelStatus,
  );

  const alerts = generateAlerts(rainWindows, { ...stats, maxUv }, wmo24);

  const charts = {
    labels: labels24,
    rain: rain24,
    temp: temp24,
    wind: wind24,
    humid: humid24,
    uv: uv24,
    prec: prec24,
    cloud: cloud24,
    press: press24,
  };

  const forecast7d = (d.time || []).map((date, i) => {
    const base = {
      date,
      wmo: d.weathercode?.[i] ?? 0,
      tempMax: d.temperature_2m_max?.[i] ?? 0,
      tempMin: d.temperature_2m_min?.[i] ?? 0,
      rain: d.precipitation_probability_max?.[i] ?? 0,
      precSum: d.precipitation_sum?.[i] ?? 0,
      windMax: d.windspeed_10m_max?.[i] ?? 0,
      uvMax: d.uv_index_max?.[i] ?? 0,
      sunrise: d.sunrise?.[i] ?? '',
      sunset: d.sunset?.[i] ?? '',
    };

    const dailyNlp = analyzeDailyNlp(h, i, data.openweather_hourly || [], data.bmkg_hourly || []);

    if (dailyNlp) {

      const decayedConf = applyConfidenceDecay(dailyNlp.nlpConf, i);
      return {
        ...base,
        wmo: dailyNlp.dominantWmo,

        rain: dailyNlp.avgRain,

        nlpTop: dailyNlp.nlpTop,
        nlpEvents: dailyNlp.nlpEvents,
        nlpConf: decayedConf,
        nlpConfRaw: dailyNlp.nlpConf,
        conclusion: dailyNlp.conclusion,
        periods: dailyNlp.periods,
      };
    }

    return base;
  });

  const weeklyRisk = analyzeWeeklyRisk(forecast7d);

  try {
    const todayActualWmo = (h.weathercode || [])[now] ?? 0;
    const todayActualEvent = classifyEvent(1.0, cur(rain24), todayActualWmo, 80);
    const prevPrediction = top.id;

    if (todayActualWmo > 0 && prevPrediction) {
      logWeatherFeedback(prevPrediction, todayActualEvent, cv.signals);

      logAccuracyEntry({
        predictedEvent: prevPrediction,
        actualEvent: todayActualEvent,
        hour: now,
        rainProbPredicted: cur(rain24),
        rainProbActual: todayActualWmo >= 51 ? 70 : todayActualWmo >= 3 ? 30 : 10,
      });

      const actualRainForModel = todayActualWmo >= 61 ? 85
        : todayActualWmo >= 51 ? 55
          : todayActualWmo >= 3 ? 20 : 5;
      try {

        const trainBayesian = bayesianRainProbability({
          rainProb: cur(rain24), humid: cur(humid24),
          pressure: cur(press24), pressureTrend: currentTrends.pressureTrend,
          cloud: cur(cloud24), temp: cur(temp24), dewpoint: cur(dew24),
          hour: now, windSpeed: cur(wind24),
        });

        addTrainingSample({
          rainProb: cur(rain24),
          humidity: cur(humid24),
          pressure: cur(press24),
          windSpeed: cur(wind24),
          cloudCover: cur(cloud24),
          temperature: cur(temp24),
          dewpoint: cur(dew24),
          wmoCode: todayActualWmo,
          bayesianPosterior: trainBayesian.posterior,
          ensembleConvergence: ensembleSpread?.convergence ?? 0.5,
          cape: currentCAPE?.cape ?? 500,
          persistenceVal: persistence?.val ?? 0,
          hour: now,
        }, actualRainForModel);
      } catch (_) { }
    }
  } catch (_) { }

  try {
    const avgHumidToday = avg(humid24);
    const isRainDay = median(rain24) >= 50;
    updateSeasonalData(avgHumidToday, isRainDay);
  } catch (_) { }

  let statistical = null;
  try {
    statistical = runStatisticalInference(
      {
        temp: cur(temp24), humid: cur(humid24), pressure: cur(press24),
        windSpeed: cur(wind24), rainProb: cur(rain24), cloud: cur(cloud24),
        dewpoint: cur(dew24), uv: cur(uv24), hour: now,
        pressureTrend: currentTrends.pressureTrend,
      },
      cv,
      periodAnalysis,
      forecast7d,
      rain24,
    );
  } catch (e) {
    console.warn('[CuacaPoint AI] Statistical inference error:', e?.message);
  }

  return {
    current,
    stats,
    charts,
    rainWindows,
    periodAnalysis,
    forecast7d: weeklyRisk.days,
    weeklyRisk,
    nlp: { events, top, second: events[1], narasi, alerts, cv },

    statistical,

    adaptive: {
      rainScoreMultiplier: adaptive.rainScoreMultiplier,
      season: adaptive._debug.seasonal,
      locationType: adaptive.location.type,
      accuracy: adaptive._debug.accuracy24h,
      learnerInfo: getAdaptiveLearnerInfo(),
    },

    microModel: {
      ...(microModelResult || {}),
      info: getMicroModelInfo(),
    },

    ensembleSpread,
  };
}

export function aggregateRegionalNlp(analyzedResults, metaList = []) {
  if (!analyzedResults || !analyzedResults.length) return null;

  const main = analyzedResults[0];
  if (analyzedResults.length === 1) return main;

  const aggregatedEventsMap = {};
  EVENTS.forEach(e => {
    aggregatedEventsMap[e.id] = { ...e, prob: 0 };
  });

  analyzedResults.forEach(res => {
    res.nlp.events.forEach(e => {
      aggregatedEventsMap[e.id].prob += e.prob;
    });
  });

  const numPoints = analyzedResults.length;
  let aggregatedEvents = Object.values(aggregatedEventsMap).map(e => ({
    ...e,
    prob: Math.round(e.prob / numPoints)
  })).sort((a, b) => b.prob - a.prob);

  const totalProb = aggregatedEvents.reduce((sum, e) => sum + e.prob, 0);
  if (totalProb > 0) {
    aggregatedEvents = aggregatedEvents.map(e => ({
      ...e,
      prob: Math.min(99, Math.max(1, Math.round((e.prob / totalProb) * 100)))
    }));

    aggregatedEvents.sort((a, b) => b.prob - a.prob);
  }

  const top = aggregatedEvents[0];
  const second = aggregatedEvents[1];

  const alertMap = new Map();
  analyzedResults.forEach((res, index) => {
    const locName = metaList[index] ? metaList[index].name : `Area ${index + 1}`;
    res.nlp.alerts.forEach(alert => {
      if (!alertMap.has(alert.id)) {
        alertMap.set(alert.id, {
          ...alert,
          message: `[${locName}] ${alert.message}`
        });
      } else {
        const existing = alertMap.get(alert.id);
        if ((alert.level === 'extreme' && existing.level !== 'extreme') ||
          (alert.level === 'high' && existing.level === 'moderate')) {
          alertMap.set(alert.id, {
            ...alert,
            message: `[${locName}] ${alert.message}`
          });
        }
      }
    });
  });

  const aggregatedAlerts = Array.from(alertMap.values());

  const cerahCount = analyzedResults.filter(r => r.nlp.top.id === 'cerah' || r.nlp.top.id === 'berawan').length;
  const hujanCount = analyzedResults.filter(r => r.nlp.top.id === 'hujan' || r.nlp.top.id === 'hujan_petir' || r.nlp.top.id === 'gerimis').length;

  let regionalConclusion = `Berdasarkan analisis spasial yang mencakup titik pusat dan 3 titik sekitarnya (radius ±1,5 km), kondisi cuaca di wilayah ini paling kuat mengarah ke ${top.name.toLowerCase()}.`;

  if (cerahCount > 0 && hujanCount > 0) {
    regionalConclusion += ` Namun, tidak semua titik pengamatan menunjukkan kondisi yang sama — ada variasi spasial yang menandakan potensi hujan yang bersifat lokal dan tidak merata di area sekitar.`;
  } else if (hujanCount === analyzedResults.length) {
    regionalConclusion += ` Seluruh ${analyzedResults.length} titik pengamatan menunjukkan potensi hujan — artinya cuaca buruk ini bersifat luas, bukan sekadar hujan lokal.`;
  } else if (cerahCount === analyzedResults.length) {
    regionalConclusion += ` Semua ${analyzedResults.length} titik pengamatan menunjukkan kondisi serupa — cuaca di area ini stabil dan seragam.`;
  }

  return {
    ...main,
    regional: {
      events: aggregatedEvents,
      top: top,
      second: second,
      alerts: aggregatedAlerts,
      conclusion: regionalConclusion,
      pointsAnalyzed: numPoints,
      rawResults: analyzedResults
    }
  };
}

export function analyzeMonthlyForecast(monthlyData) {
  const d = monthlyData.daily || {};
  const h = monthlyData.hourly || {};
  const totalDays = (d.time || []).length;

  function deriveDailyWmo(dayIdx) {
    const base = dayIdx * 24;
    const dayHours = (h.weathercode || []).slice(base + 6, base + 18);
    if (!dayHours.length) return 0;

    const freq = {};
    let maxF = 0, mode = 0;
    for (const code of dayHours) {
      if (code == null) continue;
      freq[code] = (freq[code] || 0) + 1;
      if (freq[code] > maxF) { maxF = freq[code]; mode = code; }
    }
    return mode;
  }

  function getDayRiskLevel(day) {
    let score = 0;
    if (day.wmo >= 95) score += 35;
    if (day.precSum > 60) score += 30;
    else if (day.precSum > 25) score += 15;
    if (day.windMax > TROPIC.WIND_DANGER) score += 25;
    if (day.uvMax >= 11) score += 15;
    if (score >= 35) return 'bahaya';
    if (score >= 20) return 'siaga';
    if (score >= 8) return 'waspada';
    return 'aman';
  }

  function getConfidenceZone(dayIdx) {
    if (dayIdx < 7) return { zone: 'high', label: 'Akurasi Tinggi', color: '#2EAA7A', emoji: '🟢' };
    if (dayIdx < 16) return { zone: 'medium', label: 'Akurasi Sedang', color: '#D9961A', emoji: '🟡' };
    return { zone: 'low', label: 'Estimasi Tren', color: '#94a3b8', emoji: '⚪' };
  }

  function getDailyConclusion(day) {
    const wmo = getWmoInfo(day.wmo);
    if (day.rain >= 70) return `Potensi hujan tinggi (~${day.rain}%)`;
    if (day.rain >= 45) return `Berpeluang hujan (~${day.rain}%)`;
    if (day.rain >= 25) return `Kemungkinan gerimis (~${day.rain}%)`;
    if (day.wmo >= 51) return wmo.label;
    return `Cerah hingga berawan (~${day.rain}%)`;
  }

  const days = (d.time || []).map((date, i) => {
    const rain = d.precipitation_probability_max?.[i] ?? 0;
    const precSum = d.precipitation_sum?.[i] ?? 0;
    const windMax = d.windspeed_10m_max?.[i] ?? 0;
    const uvMax = d.uv_index_max?.[i] ?? 0;
    const tempMax = d.temperature_2m_max?.[i] ?? 0;
    const tempMin = d.temperature_2m_min?.[i] ?? 0;
    const wmo = deriveDailyWmo(i);
    const confidence = getConfidenceZone(i);

    const day = { date, rain, precSum, windMax, uvMax, tempMax, tempMin, wmo };
    const level = getDayRiskLevel(day);
    const conclusion = getDailyConclusion(day);

    return {
      ...day,
      level,
      conclusion,
      confidence,
      dayIndex: i,
    };
  });

  const totalHujan = days.filter(d => d.rain >= 50).length;
  const totalCerah = days.filter(d => d.rain < 25 && d.wmo < 51).length;
  const totalMendung = totalDays - totalHujan - totalCerah;
  const avgTempMax = days.length ? parseFloat((days.reduce((s, d) => s + d.tempMax, 0) / days.length).toFixed(1)) : 0;
  const avgTempMin = days.length ? parseFloat((days.reduce((s, d) => s + d.tempMin, 0) / days.length).toFixed(1)) : 0;
  const totalPrecip = parseFloat(days.reduce((s, d) => s + d.precSum, 0).toFixed(1));
  const maxWindDay = days.reduce((a, b) => b.windMax > a.windMax ? b : a, days[0]);

  const weeklyBreakdown = [];
  for (let w = 0; w < Math.ceil(totalDays / 7); w++) {
    const weekDays = days.slice(w * 7, (w + 1) * 7);
    const wRain = weekDays.filter(d => d.rain >= 50).length;
    const wCerah = weekDays.filter(d => d.rain < 25 && d.wmo < 51).length;
    const wAvgMax = weekDays.length ? parseFloat((weekDays.reduce((s, d) => s + d.tempMax, 0) / weekDays.length).toFixed(1)) : 0;
    const wAvgMin = weekDays.length ? parseFloat((weekDays.reduce((s, d) => s + d.tempMin, 0) / weekDays.length).toFixed(1)) : 0;
    const wPrec = parseFloat(weekDays.reduce((s, d) => s + d.precSum, 0).toFixed(1));
    const worstDay = weekDays.reduce((a, b) => b.rain > a.rain ? b : a, weekDays[0]);

    weeklyBreakdown.push({
      weekNum: w + 1,
      startDate: weekDays[0]?.date,
      endDate: weekDays[weekDays.length - 1]?.date,
      days: weekDays,
      rainDays: wRain,
      cerahDays: wCerah,
      avgTempMax: wAvgMax,
      avgTempMin: wAvgMin,
      totalPrecip: wPrec,
      worstDay,
    });
  }

  const firstWeekRain = weeklyBreakdown[0]?.rainDays ?? 0;
  const lastWeekRain = weeklyBreakdown[weeklyBreakdown.length - 1]?.rainDays ?? 0;
  let trend;
  if (lastWeekRain > firstWeekRain + 1) trend = 'memburuk';
  else if (lastWeekRain < firstWeekRain - 1) trend = 'membaik';
  else trend = 'stabil';

  const summary = {
    totalDays,
    totalHujan,
    totalCerah,
    totalMendung,
    avgTempMax,
    avgTempMin,
    totalPrecip,
    maxWindDay: maxWindDay ? { date: maxWindDay.date, windMax: maxWindDay.windMax } : null,
    trend,
    trendText: trend === 'memburuk'
      ? '📈 Tren cuaca cenderung memburuk menjelang akhir bulan.'
      : trend === 'membaik'
        ? '📉 Tren cuaca cenderung membaik menjelang akhir bulan.'
        : '➡️ Cuaca relatif stabil sepanjang periode 30 hari.',
  };

  return { days, summary, weeklyBreakdown };
}
