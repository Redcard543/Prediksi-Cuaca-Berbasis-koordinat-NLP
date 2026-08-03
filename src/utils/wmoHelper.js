const WMO_MAP = {
  0:  { label: 'Cerah',                icon: '☀️',  category: 'clear'   },
  1:  { label: 'Sebagian Berawan',     icon: '🌤️', category: 'clear'   },
  2:  { label: 'Berawan',              icon: '⛅',  category: 'cloudy'  },
  3:  { label: 'Mendung',              icon: '☁️',  category: 'cloudy'  },
  45: { label: 'Berkabut',             icon: '🌫️', category: 'fog'     },
  48: { label: 'Kabut Tebal',          icon: '🌫️', category: 'fog'     },
  51: { label: 'Gerimis Ringan',       icon: '🌦️', category: 'drizzle' },
  53: { label: 'Gerimis',              icon: '🌦️', category: 'drizzle' },
  55: { label: 'Gerimis Lebat',        icon: '🌧️', category: 'drizzle' },
  61: { label: 'Hujan Ringan',         icon: '🌧️', category: 'rain'    },
  63: { label: 'Hujan Sedang',         icon: '🌧️', category: 'rain'    },
  65: { label: 'Hujan Lebat',          icon: '🌧️', category: 'rain'    },
  80: { label: 'Hujan Lokal Ringan',   icon: '🌦️', category: 'shower'  },
  81: { label: 'Hujan Lokal Sedang',   icon: '🌧️', category: 'shower'  },
  82: { label: 'Hujan Lokal Lebat',    icon: '🌧️', category: 'shower'  },
  95: { label: 'Hujan Disertai Petir', icon: '⛈️', category: 'storm'   },
};

const TROPICAL_REMAP = {
  71: 63,
  73: 65,
  75: 65,
  77: 63,
  85: 81,
  86: 82,
  96: 95,
  99: 95,
};

export function getWmoInfo(code) {
  if (code === null || code === undefined) {
    return { label: '—', icon: '❓', category: 'unknown' };
  }

  const c = TROPICAL_REMAP[code] ?? code;
  if (WMO_MAP[c]) return WMO_MAP[c];
  if (c <= 1)  return WMO_MAP[1];
  if (c <= 3)  return WMO_MAP[3];
  if (c <= 49) return WMO_MAP[45];
  if (c <= 55) return WMO_MAP[53];
  if (c <= 65) return WMO_MAP[63];
  if (c <= 82) return WMO_MAP[81];
  if (c <= 99) return WMO_MAP[95];
  return { label: 'Tidak Diketahui', icon: '❓', category: 'unknown' };
}

export function getCategoryGradient(category, isDark) {
  const G = {
    clear:   isDark ? ['#0a1628','#0f2744','#071020'] : ['#4fc3f7','#0288d1','#0277bd'],
    cloudy:  isDark ? ['#1a1f2e','#252b3d','#141828'] : ['#90a4ae','#607d8b','#546e7a'],
    fog:     isDark ? ['#1a1e20','#252a2c','#141718'] : ['#b0bec5','#90a4ae','#78909c'],
    drizzle: isDark ? ['#0a1e2e','#0f2d42','#071624'] : ['#4dd0e1','#0097a7','#00838f'],
    rain:    isDark ? ['#091828','#0d2240','#06101e'] : ['#1565c0','#1976d2','#1565c0'],
    shower:  isDark ? ['#0a1828','#0e2240','#071220'] : ['#0d47a1','#1565c0','#0d47a1'],
    storm:   isDark ? ['#150a28','#1e1040','#100820'] : ['#4a148c','#6a1b9a','#4a148c'],
    unknown: isDark ? ['#111','#1a1a1a','#111'] : ['#607d8b','#78909c','#607d8b'],
  };
  return G[category] || G.unknown;
}

export function getWindDirection(deg) {
  if (deg === null || deg === undefined) return '—';
  const dirs = ['U','TL','T','TG','S','BD','B','BL'];
  return dirs[Math.round((deg || 0) / 45) % 8];
}

export function getUvLabel(uv) {
  if (uv === null || uv === undefined) return '—';
  if (uv <= 2)  return 'Rendah';
  if (uv <= 5)  return 'Sedang';
  if (uv <= 7)  return 'Tinggi';
  if (uv <= 10) return 'Sangat Tinggi';
  return 'Ekstrem';
}

export function getVisibilityLabel(m) {
  if (!m) return '—';
  if (m >= 10000) return 'Sangat Baik';
  if (m >= 5000)  return 'Baik';
  if (m >= 2000)  return 'Cukup';
  if (m >= 1000)  return 'Buruk';
  return 'Sangat Buruk';
}
