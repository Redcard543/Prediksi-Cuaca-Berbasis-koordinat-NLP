import { XMLParser } from 'fast-xml-parser';

const BASE = 'https://api.open-meteo.com/v1/forecast';

const HOURLY_PARAMS = [
  'precipitation_probability',
  'precipitation',
  'temperature_2m',
  'apparent_temperature',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'relative_humidity_2m',
  'dewpoint_2m',
  'weather_code',
  'cloud_cover',
  'visibility',
  'surface_pressure',
  'uv_index',
  'is_day',
].join(',');

const DAILY_PARAMS = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'apparent_temperature_max',
  'apparent_temperature_min',
  'precipitation_sum',
  'precipitation_probability_max',
  'wind_speed_10m_max',
  'wind_gusts_10m_max',
  'uv_index_max',
  'sunrise',
  'sunset',
].join(',');

const BASE_CONFIG = {
  timezone: 'Asia/Jakarta',
  forecast_days: 7,
  wind_speed_unit: 'kmh',
  timeformat: 'iso8601',
};

const HOURLY_KEY_MAP = {
  wind_speed_10m: 'windspeed_10m',
  wind_direction_10m: 'winddirection_10m',
  wind_gusts_10m: 'windgusts_10m',
  relative_humidity_2m: 'relativehumidity_2m',
  weather_code: 'weathercode',
  cloud_cover: 'cloudcover',
};
const DAILY_KEY_MAP = {
  weather_code: 'weathercode',
  wind_speed_10m_max: 'windspeed_10m_max',
  wind_gusts_10m_max: 'windgusts_10m_max',
};

function normalizeKeys(obj, keyMap) {
  if (!obj) return obj;
  const result = {};
  for (const [key, value] of Object.entries(obj)) {
    result[keyMap[key] || key] = value;
  }
  return result;
}

async function fetchModel(lat, lon, model) {
  const params = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    hourly: HOURLY_PARAMS,
    daily: DAILY_PARAMS,
    ...BASE_CONFIG,
    ...(model ? { models: model } : {}),
  });
  const res = await fetch(`${BASE}?${params}`);
  if (!res.ok) throw new Error(`Open-Meteo ${model || 'best_match'}: HTTP ${res.status}`);
  const data = await res.json();

  if (data.hourly) data.hourly = normalizeKeys(data.hourly, HOURLY_KEY_MAP);
  if (data.daily)  data.daily  = normalizeKeys(data.daily, DAILY_KEY_MAP);
  return data;
}

function mergeHourly(best, ecmwf) {
  const merged = {};
  const keys = Object.keys(best.hourly || {});

  for (const key of keys) {
    const bArr = best.hourly[key] || [];
    const eArr = ecmwf?.hourly?.[key] || [];

    if (key === 'time') {
      merged[key] = bArr;
      continue;
    }

    const first48 = bArr.slice(0, 48);
    const rest = eArr.length >= 168
      ? eArr.slice(48, 168)
      : bArr.slice(48, 168);

    merged[key] = [...first48, ...rest];
  }

  return merged;
}

function mergeDaily(best, ecmwf) {
  if (!ecmwf?.daily) return best.daily;

  const merged = {};
  const keys = Object.keys(best.daily || {});

  for (const key of keys) {
    const bArr = best.daily[key] || [];
    const eArr = ecmwf.daily[key] || [];

    if (key === 'time') {
      merged[key] = bArr;
      continue;
    }

    merged[key] = [
      bArr[0] ?? eArr[0],
      bArr[1] ?? eArr[1],
      eArr[2] ?? bArr[2],
      eArr[3] ?? bArr[3],
      eArr[4] ?? bArr[4],
      eArr[5] ?? bArr[5],
      eArr[6] ?? bArr[6],
    ].filter(v => v !== undefined);
  }

  return merged;
}

function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

async function fetchOpenWeather(lat, lon) {
  const apiKey = process.env.EXPO_PUBLIC_OPENWEATHER_API_KEY;
  if (!apiKey || apiKey === 'YOUR_OPENWEATHER_API_KEY_HERE') {
    return null;
  }

  const url = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${apiKey}&units=metric`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`OpenWeather HTTP ${res.status}`);
    const data = await res.json();

    const hourlyMap = {};
    for (const item of data.list) {
      const date = new Date(item.dt * 1000);
      const isoTime = date.toISOString().slice(0, 13) + ':00';
      hourlyMap[isoTime] = {
        precipitation: item.rain ? (item.rain['3h'] || 0) / 3 : 0,
        weathercode: item.weather[0].id,
      };
    }
    return hourlyMap;
  } catch (err) {
    console.warn('OpenWeather fetch gagal:', err.message);
    return null;
  }
}

let _bmkgCache    = null;
let _bmkgCacheTs  = 0;
const BMKG_CACHE_TTL = 30 * 60 * 1000;

async function _fetchBmkgData() {
  const now = Date.now();
  if (_bmkgCache && (now - _bmkgCacheTs) < BMKG_CACHE_TTL) {
    return _bmkgCache;
  }
  const res = await fetch('https://data.bmkg.go.id/DataMKG/MEWS/DigitalForecast/DigitalForecast-Indonesia.xml');
  if (!res.ok) throw new Error(`BMKG HTTP ${res.status}`);
  const xmlData = await res.text();
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });
  const jsonObj = parser.parse(xmlData);
  _bmkgCache   = jsonObj?.data?.forecast?.area || [];
  _bmkgCacheTs = now;
  return _bmkgCache;
}

function _extractBmkgForCoord(areas, lat, lon) {
  let closestArea = null;
  let minDistance = Infinity;
  for (const area of areas) {
    if (!area['@_latitude'] || !area['@_longitude']) continue;
    const areaLat = parseFloat(area['@_latitude']);
    const areaLon = parseFloat(area['@_longitude']);
    const dist = calculateDistance(lat, lon, areaLat, areaLon);
    if (dist < minDistance) {
      minDistance = dist;
      closestArea = area;
    }
  }
  if (!closestArea) return null;

  const hourlyMap = {};
  const weatherParam = closestArea.parameter?.find(p => p['@_id'] === 'weather');
  if (weatherParam && weatherParam.timerange) {
    const timeRanges = Array.isArray(weatherParam.timerange) ? weatherParam.timerange : [weatherParam.timerange];
    for (const tr of timeRanges) {
      const datetimeStr = tr['@_datetime'];
      if (!datetimeStr || datetimeStr.length < 12) continue;
      const year  = datetimeStr.substring(0, 4);
      const month = datetimeStr.substring(4, 6);
      const day   = datetimeStr.substring(6, 8);
      const hour  = datetimeStr.substring(8, 10);
      const isoTime = `${year}-${month}-${day}T${hour}:00`;
      const rawVal = typeof tr.value === 'object' ? (tr.value['#text'] ?? tr.value?.['$t'] ?? 0) : tr.value;
      hourlyMap[isoTime] = { weathercode: parseInt(rawVal, 10) || 0 };
    }
  }
  return hourlyMap;
}

async function fetchBmkg(lat, lon) {
  try {
    const areas = await _fetchBmkgData();
    return _extractBmkgForCoord(areas, lat, lon);
  } catch (err) {
    console.warn('BMKG fetch gagal:', err.message);
    return null;
  }
}

export async function fetchWeather(lat, lon) {

  const [bestResult, ecmwfResult, owResult, bmkgResult] = await Promise.allSettled([
    fetchModel(lat, lon, null),
    fetchModel(lat, lon, 'ecmwf_ifs025'),
    fetchOpenWeather(lat, lon),
    fetchBmkg(lat, lon)
  ]);

  if (bestResult.status === 'rejected') {
    throw new Error(`Gagal mengambil data cuaca: ${bestResult.reason?.message}`);
  }

  const bestData = bestResult.value;
  const ecmwfData = ecmwfResult.status === 'fulfilled' ? ecmwfResult.value : null;
  const owData = owResult.status === 'fulfilled' ? owResult.value : null;
  const bmkgData = bmkgResult.status === 'fulfilled' ? bmkgResult.value : null;

  if (!ecmwfData) {
    console.warn('ECMWF fetch gagal, menggunakan best_match saja');
  }

  const owHourly = [];
  const bmkgHourly = [];

  if (bestData.hourly && bestData.hourly.time) {
    for (const timeStr of bestData.hourly.time) {
      owHourly.push(owData?.[timeStr] || null);
      bmkgHourly.push(bmkgData?.[timeStr] || null);
    }
  }

  return {
    ...bestData,
    hourly: mergeHourly(bestData, ecmwfData),
    daily: mergeDaily(bestData, ecmwfData),
    openweather_hourly: owHourly,
    bmkg_hourly: bmkgHourly,

    _models: {
      shortTerm: 'best_match (0–48 jam)',
      mediumTerm: 'ecmwf_ifs025 (48–168 jam)',
      ecmwfOk: !!ecmwfData,
      openWeatherOk: !!owData,
      bmkgOk: !!bmkgData
    },
  };
}

function generateSurroundingCoordinates(lat, lon) {

  const d = 0.0135;
  return [
    { lat: lat + d, lon: lon },
    { lat: lat - d / 2, lon: lon + d * 0.866 },
    { lat: lat - d / 2, lon: lon - d * 0.866 },
  ];
}

const ENSEMBLE_BASE = 'https://ensemble-api.open-meteo.com/v1/ensemble';

const ENSEMBLE_DAILY_PARAMS = [
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_sum',
  'precipitation_probability_max',
  'wind_speed_10m_max',
  'uv_index_max',
].join(',');

const ENSEMBLE_HOURLY_PARAMS = [
  'weather_code',
  'precipitation_probability',
].join(',');

export async function fetchMonthlyForecast(lat, lon) {
  const params = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    daily: ENSEMBLE_DAILY_PARAMS,
    hourly: ENSEMBLE_HOURLY_PARAMS,
    models: 'gfs_seamless',
    forecast_days: 30,
    timezone: 'Asia/Jakarta',
    wind_speed_unit: 'kmh',
    timeformat: 'iso8601',
  });

  const res = await fetch(`${ENSEMBLE_BASE}?${params}`);
  if (!res.ok) throw new Error(`Ensemble API: HTTP ${res.status}`);
  const data = await res.json();

  if (data.hourly) data.hourly = normalizeKeys(data.hourly, HOURLY_KEY_MAP);
  if (data.daily)  data.daily  = normalizeKeys(data.daily, DAILY_KEY_MAP);
  return data;
}

export async function fetchRegionalWeather(lat, lon) {
  const surroundingCoords = generateSurroundingCoordinates(lat, lon);
  const allCoords = [
    { lat, lon, isCenter: true, name: 'Pusat' },
    ...surroundingCoords.map((c, i) => ({
      ...c,
      isCenter: false,
      name: ['Utara', 'Tenggara', 'Barat Daya'][i]
    }))
  ];

  const results = await Promise.all(
    allCoords.map(c =>
      fetchWeather(c.lat, c.lon)
        .then(data => ({ ...data, meta: c }))
        .catch(err => {
          console.warn(`Gagal fetch regional cuaca untuk titik ${c.name} (${c.lat}, ${c.lon}):`, err.message);
          return null;
        })
    )
  );

  if (!results[0]) {
    throw new Error('Gagal mengambil data cuaca untuk titik utama.');
  }

  return results.filter(r => r !== null);
}
