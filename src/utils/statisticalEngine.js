const CLIMATE_BASELINE = {
  temperature: { mean: 28.5, std: 3.2 },
  humidity: { mean: 78.0, std: 12.0 },
  pressure: { mean: 1010.5, std: 4.5 },
  windSpeed: { mean: 12.0, std: 8.0 },
  precipitation: { mean: 35.0, std: 25.0 },
  cloudCover: { mean: 60.0, std: 25.0 },
  dewpoint: { mean: 23.5, std: 3.0 },
  uvIndex: { mean: 6.0, std: 3.0 },
};

export function calculateZScore(value, param) {
  const base = CLIMATE_BASELINE[param];
  if (!base || value == null) return { z: 0, percentile: 50, category: 'normal' };

  const z = (value - base.mean) / base.std;
  const percentile = Math.round(gaussianCDF(z) * 100);

  let category;
  const absZ = Math.abs(z);
  if (absZ > 3.0) category = 'sangat_ekstrem';
  else if (absZ > 2.5) category = 'ekstrem';
  else if (absZ > 2.0) category = 'anomali';
  else if (absZ > 1.5) category = 'tidak_biasa';
  else if (absZ > 1.0) category = 'sedikit_anomali';
  else category = 'normal';

  return { z: parseFloat(z.toFixed(3)), percentile, category };
}

export function analyzeAllZScores(params) {
  const { temp, humid, pressure, windSpeed, rainProb, cloud, dewpoint, uv } = params;
  const results = {
    temperature: calculateZScore(temp, 'temperature'),
    humidity: calculateZScore(humid, 'humidity'),
    pressure: calculateZScore(pressure, 'pressure'),
    windSpeed: calculateZScore(windSpeed, 'windSpeed'),
    precipitation: calculateZScore(rainProb, 'precipitation'),
    cloudCover: calculateZScore(cloud, 'cloudCover'),
    dewpoint: calculateZScore(dewpoint, 'dewpoint'),
    uvIndex: calculateZScore(uv, 'uvIndex'),
  };

  const zValues = Object.values(results).map(r => Math.abs(r.z));
  const compositeZ = zValues.reduce((a, b) => a + b, 0) / zValues.length;
  const anomalyCount = zValues.filter(z => z > 2.0).length;

  results._composite = {
    avgAbsZ: parseFloat(compositeZ.toFixed(3)),
    anomalyCount,
    isAnomaly: anomalyCount >= 2 || compositeZ > 1.8,
    label: compositeZ > 2.5 ? 'Kondisi cuaca sangat tidak biasa dibanding rata-rata'
      : compositeZ > 1.5 ? 'Beberapa aspek cuaca berbeda dari pola kebiasaan'
        : 'Kondisi cuaca dalam rentang normal',
  };

  return results;
}

const HOURLY_RAIN_PRIOR = {
  0: 0.18, 1: 0.15, 2: 0.12, 3: 0.10, 4: 0.08, 5: 0.07,
  6: 0.08, 7: 0.10, 8: 0.12, 9: 0.15, 10: 0.18, 11: 0.22,
  12: 0.28, 13: 0.32, 14: 0.35, 15: 0.38, 16: 0.35, 17: 0.30,
  18: 0.25, 19: 0.22, 20: 0.20, 21: 0.18, 22: 0.16, 23: 0.15,
};

export function bayesianRainProbability(params) {
  const { rainProb, humid, pressure, pressureTrend, cloud, temp, dewpoint, hour, windSpeed } = params;

  const prior = HOURLY_RAIN_PRIOR[hour] ?? 0.20;

  const likelihoods = [];

  if (humid != null) {
    const lh = humid >= 90 ? 0.92 : humid >= 85 ? 0.78 : humid >= 75 ? 0.55 : humid >= 65 ? 0.35 : 0.15;
    likelihoods.push({ src: 'humidity', value: lh, weight: 1.2 });
  }

  if (pressureTrend != null) {
    const lh = pressureTrend <= -2.0 ? 0.88 : pressureTrend <= -1.0 ? 0.70 : pressureTrend <= -0.5 ? 0.55 : pressureTrend >= 1.5 ? 0.12 : 0.35;
    likelihoods.push({ src: 'pressure_trend', value: lh, weight: 1.3 });
  }

  if (cloud != null) {
    const lh = cloud >= 90 ? 0.85 : cloud >= 75 ? 0.65 : cloud >= 50 ? 0.40 : 0.15;
    likelihoods.push({ src: 'cloud', value: lh, weight: 1.0 });
  }

  if (dewpoint != null && temp != null) {
    const ddp = temp - dewpoint;
    const lh = ddp < 3 ? 0.90 : ddp < 5 ? 0.72 : ddp < 8 ? 0.45 : 0.18;
    likelihoods.push({ src: 'dewpoint', value: lh, weight: 1.4 });
  }

  if (rainProb != null) {
    const lh = Math.min(0.95, Math.max(0.05, rainProb / 100));
    likelihoods.push({ src: 'nwp', value: lh, weight: 1.5 });
  }

  if (windSpeed != null) {
    const lh = windSpeed >= 50 ? 0.80 : windSpeed >= 35 ? 0.60 : windSpeed >= 20 ? 0.40 : 0.25;
    likelihoods.push({ src: 'wind', value: lh, weight: 0.7 });
  }

  let logSum = 0, wSum = 0;
  for (const l of likelihoods) {
    logSum += l.weight * Math.log(Math.max(0.01, l.value));
    wSum += l.weight;
  }
  const combinedLikelihood = wSum > 0 ? Math.exp(logSum / wSum) : 0.5;

  const evidence = combinedLikelihood * prior + (1 - combinedLikelihood) * (1 - prior);
  const posterior = evidence > 0 ? (combinedLikelihood * prior) / evidence : prior;

  return {
    prior: Math.round(prior * 100),
    likelihood: Math.round(combinedLikelihood * 100),
    posterior: Math.round(Math.min(0.98, Math.max(0.02, posterior)) * 100),
    likelihoods,
    evidenceStrength: combinedLikelihood > 0.7 ? 'kuat' : combinedLikelihood > 0.4 ? 'sedang' : 'lemah',
  };
}

export function confidenceInterval(arr, confidence = 0.95) {
  if (!arr || arr.length < 3) return { lower: 0, upper: 100, margin: 50, mean: 50 };

  const n = arr.length;
  const mean = arr.reduce((a, b) => a + b, 0) / n;
  const variance = arr.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (n - 1);
  const std = Math.sqrt(variance);
  const se = std / Math.sqrt(n);

  const zCrit = confidence === 0.99 ? 2.576 : confidence === 0.90 ? 1.645 : 1.96;
  const margin = zCrit * se;

  return {
    mean: parseFloat(mean.toFixed(1)),
    std: parseFloat(std.toFixed(2)),
    lower: parseFloat(Math.max(0, mean - margin).toFixed(1)),
    upper: parseFloat(Math.min(100, mean + margin).toFixed(1)),
    margin: parseFloat(margin.toFixed(1)),
    sampleSize: n,
  };
}

export function rainConfidenceAnalysis(hourlyRain, dailyRain) {
  const ci24h = confidenceInterval(hourlyRain);
  const ci7d = confidenceInterval(dailyRain);

  return {
    hourly: {
      ...ci24h,
      interpretation: ci24h.margin < 8 ? 'Prediksi ini sangat konsisten dan dapat diandalkan' :
        ci24h.margin < 15 ? 'Prediksi ini cukup dapat diandalkan' : 'Prediksi ini masih memiliki ketidakpastian yang cukup besar',
    },
    weekly: {
      ...ci7d,
      interpretation: ci7d.margin < 10 ? 'Pola cuaca mingguan terlihat stabil' :
        ci7d.margin < 20 ? 'Pola cuaca mingguan cukup stabil' : 'Pola cuaca mingguan masih belum pasti dan bisa berubah',
    },
  };
}

export function generateReasoningChain(zScores, bayesian, cv) {
  const reasons = [];

  const evLabel = { kuat: 'kuat', sedang: 'cukup mendukung', lemah: 'belum meyakinkan' };
  if (bayesian.posterior >= 65) {
    reasons.push({
      type: 'rain_high',
      text: `Kombinasi kelembaban, tekanan, dan tutupan awan saat ini ${evLabel[bayesian.evidenceStrength] || 'cukup'} mendukung turunnya hujan dalam waktu dekat.`,
    });
  } else if (bayesian.posterior < 35) {
    reasons.push({
      type: 'rain_low',
      text: `Kondisi atmosfer saat ini — tekanan stabil, kelembaban tidak terlalu tinggi — tidak banyak mendukung terbentuknya hujan.`,
    });
  }

  const anomalies = [];
  if (zScores.humidity?.category !== 'normal' && zScores.humidity?.z > 1.0)
    anomalies.push(`kelembaban udara ${zScores.humidity.z > 0 ? 'lebih tinggi' : 'lebih rendah'} dari biasanya`);
  if (zScores.pressure?.category !== 'normal' && zScores.pressure?.z < -1.0)
    anomalies.push(`tekanan udara sedang menurun`);
  if (zScores.temperature?.category !== 'normal')
    anomalies.push(`suhu udara ${zScores.temperature.z > 0 ? 'lebih panas' : 'lebih dingin'} dari rata-rata`);

  if (anomalies.length > 0) {
    reasons.push({
      type: 'anomaly',
      text: `Kondisi tidak biasa terdeteksi: ${anomalies.join(', ')}.`,
    });
  }

  if (cv && cv.confidence >= 80) {
    reasons.push({
      type: 'consensus',
      text: `Semua indikator cuaca (suhu, angin, tekanan, kelembaban, dll.) menunjukkan arah yang sama, sehingga AI cukup yakin dengan prediksi ini.`,
    });
  } else if (cv && cv.confidence < 55) {
    reasons.push({
      type: 'divergence',
      text: `Beberapa indikator cuaca memberikan sinyal yang berlawanan satu sama lain. Prediksi ini masih memiliki ketidakpastian — disarankan tetap berjaga-jaga.`,
    });
  }

  return reasons;
}

export function generateSmartConclusion(params) {
  const { zScores, bayesian, ciData, top, periods, hour, cv } = params;
  const lines = [];

  const posterior = bayesian?.posterior ?? 0;
  if (posterior >= 75) {
    lines.push(`Peluang hujan hari ini sangat tinggi (${posterior}%).`);
  } else if (posterior >= 50) {
    lines.push(`Peluang hujan hari ini cukup besar (${posterior}%).`);
  } else if (posterior >= 30) {
    lines.push(`Peluang hujan hari ini berada di angka ${posterior}%.`);
  } else {
    lines.push(`Kondisi cuaca cenderung cerah dengan peluang hujan rendah (${posterior}%).`);
  }

  const composite = zScores?._composite;
  if (composite?.isAnomaly) {
    lines.push(`Terdapat ${composite.anomalyCount} aspek cuaca yang menyimpang dari pola kebiasaan.`);
  }

  if (ciData?.hourly) {
    const ci = ciData.hourly;
    lines.push(`Dalam 24 jam ke depan, peluang hujan bergerak di kisaran ${ci.lower}% sampai ${ci.upper}%.`);
  }

  if (periods && periods.length > 0) {
    const riskPeriods = periods.filter(p => p.avgRain >= 50);
    const safePeriods = periods.filter(p => p.avgRain < 25);
    if (riskPeriods.length > 0 && safePeriods.length > 0) {
      const riskNames = riskPeriods.map(p => p.label.toLowerCase()).join(' dan ');
      const safeNames = safePeriods.map(p => p.label.toLowerCase()).join(' dan ');
      lines.push(`Waktu berisiko hujan: ${riskNames}. Waktu aman cerah: ${safeNames}.`);
    }
  }

  return lines.join(' ');
}

export function generateWeeklyNarrative(forecast7d) {
  if (!forecast7d || forecast7d.length < 3) return '';

  const rainDays = forecast7d.filter(d => (d.rain ?? 0) >= 50);
  const dryDays = forecast7d.filter(d => (d.rain ?? 0) < 25);
  const lines = [];

  const firstHalf = forecast7d.slice(0, 3);
  const secondHalf = forecast7d.slice(3);
  const avgFirst = firstHalf.reduce((s, d) => s + (d.rain ?? 0), 0) / firstHalf.length;
  const avgSecond = secondHalf.length ? secondHalf.reduce((s, d) => s + (d.rain ?? 0), 0) / secondHalf.length : 0;

  if (avgSecond > avgFirst + 15) {
    lines.push('📈 Cuaca diprediksi semakin buruk menjelang akhir minggu. Persiapkan perlengkapan hujan Anda.');
  } else if (avgSecond < avgFirst - 15) {
    lines.push('📉 Kabar baik — cuaca diprediksi akan berangsur membaik dalam beberapa hari ke depan.');
  } else {
    lines.push('➡️ Pola cuaca cenderung stabil sepanjang minggu ini, tanpa perubahan yang berarti.');
  }

  if (rainDays.length > 0) {
    const worst = rainDays.reduce((a, b) => (b.rain ?? 0) > (a.rain ?? 0) ? b : a);
    const worstDate = new Date(worst.date + 'T00:00:00');
    const dayName = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][worstDate.getDay()];
    lines.push(`⚠️ Hari yang perlu paling diwaspadai adalah ${dayName} dengan peluang hujan sekitar ${worst.rain}%.`);
  }

  lines.push(`📊 Secara keseluruhan: diperkirakan ${rainDays.length} hari berpotensi hujan dan ${dryDays.length} hari cenderung cerah dari total ${forecast7d.length} hari prakiraan.`);

  return lines.join('\n');
}

export function generateContextualAdvice(params) {
  const { bayesian, zScores, top, hour } = params;
  const advice = [];

  const posterior = bayesian?.posterior ?? 0;

  if (posterior >= 70) {
    advice.push({ icon: '🌂', text: 'Peluang hujan tinggi — sangat disarankan membawa payung dan jas hujan saat bepergian.', priority: 'high' });
    if (hour >= 6 && hour <= 9) {
      advice.push({ icon: '⏰', text: 'Pertimbangkan untuk berangkat lebih awal agar tidak terjebak hujan di siang hari.', priority: 'medium' });
    }
  } else if (posterior >= 40) {
    advice.push({ icon: '☂️', text: 'Ada kemungkinan hujan — sebaiknya bawa payung untuk berjaga-jaga.', priority: 'medium' });
  } else {
    advice.push({ icon: '✅', text: 'Cuaca diprediksi cerah dan mendukung untuk beraktivitas di luar ruangan.', priority: 'low' });
  }

  if (zScores?.uvIndex?.z > 1.5) {
    advice.push({ icon: '🕶️', text: 'Sinar matahari sangat terik hari ini — gunakan tabir surya (SPF 50+) dan hindari paparan langsung antara pukul 10.00–14.00.', priority: 'high' });
  }

  if (zScores?.windSpeed?.z > 2.0) {
    advice.push({ icon: '💨', text: 'Angin bertiup lebih kencang dari biasanya — waspadai benda-benda ringan yang mudah terbang dan hati-hati saat berkendara.', priority: 'high' });
  }

  return advice;
}

export function runStatisticalInference(currentData, cvResult, periods, forecast7d, hourlyRain) {
  const { temp, humid, pressure, windSpeed, rainProb, cloud, dewpoint, uv, hour, pressureTrend } = currentData;

  const zScores = analyzeAllZScores({ temp, humid, pressure, windSpeed, rainProb, cloud, dewpoint, uv });

  const bayesian = bayesianRainProbability({
    rainProb, humid, pressure, pressureTrend,
    cloud, temp, dewpoint, hour, windSpeed,
  });

  const dailyRain = (forecast7d || []).map(d => d.rain ?? 0);
  const ciData = rainConfidenceAnalysis(hourlyRain || [], dailyRain);

  const reasoning = generateReasoningChain(zScores, bayesian, cvResult);
  const conclusion = generateSmartConclusion({
    zScores, bayesian, ciData,
    top: cvResult?.signals?.[0], periods, hour, cv: cvResult,
  });
  const weeklyNarrative = generateWeeklyNarrative(forecast7d);
  const advice = generateContextualAdvice({ bayesian, zScores, hour });

  return {

    zScores,
    bayesian,
    confidenceIntervals: ciData,

    reasoning,
    conclusion,
    weeklyNarrative,
    advice,
  };
}

function gaussianCDF(x) {
  if (x < -6) return 0;
  if (x > 6) return 1;

  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.SQRT2;
  const t = 1.0 / (1.0 + p * absX);
  const y = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-absX * absX);

  return 0.5 * (1.0 + sign * y);
}
