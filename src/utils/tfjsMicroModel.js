import * as tf from '@tensorflow/tfjs';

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

const SKEY_WEIGHTS   = 'cuacapoint_tfjs_weights_v1';
const SKEY_TRAINLOG  = 'cuacapoint_tfjs_trainlog_v1';
const SKEY_META      = 'cuacapoint_tfjs_meta_v1';
const MAX_TRAINLOG   = 500;
const MIN_SAMPLES    = 15;
const TRAIN_EPOCHS   = 3;
const LEARNING_RATE  = 0.005;
const INPUT_SIZE     = 14;

const NORM_RANGES = {
  rainProb:    { min: 0,     max: 100   },
  humidity:    { min: 30,    max: 100   },
  pressure:    { min: 990,   max: 1030  },
  windSpeed:   { min: 0,     max: 80    },
  cloudCover:  { min: 0,     max: 100   },
  temperature: { min: 18,    max: 42    },
  dewpoint:    { min: 15,    max: 30    },
  wmoCode:     { min: 0,     max: 99    },
  bayesian:    { min: 0,     max: 100   },
  convergence: { min: 0,     max: 1     },
  cape:        { min: 0,     max: 3000  },
  persistence: { min: -1,    max: 1     },

  hourSin:     { min: -1,    max: 1     },
  hourCos:     { min: -1,    max: 1     },
};

let _model       = null;
let _isReady     = false;
let _trainLog    = [];
let _meta        = {
  totalTrained: 0,
  lastTrainTs:  0,
  avgLoss:      -1,
  version:      1,
};

function _createModel() {
  const model = tf.sequential();

  model.add(tf.layers.dense({
    inputShape: [INPUT_SIZE],
    units: 24,
    activation: 'relu',
    kernelInitializer: 'glorotUniform',
  }));

  model.add(tf.layers.dense({
    units: 12,
    activation: 'relu',
    kernelInitializer: 'glorotUniform',
  }));

  model.add(tf.layers.dense({
    units: 1,
    activation: 'sigmoid',
  }));

  model.compile({
    optimizer: tf.train.adam(LEARNING_RATE),
    loss: 'binaryCrossentropy',
    metrics: ['accuracy'],
  });

  return model;
}

function _normalize(value, key) {
  const range = NORM_RANGES[key];
  if (!range || value == null) return 0.5;
  return Math.max(0, Math.min(1, (value - range.min) / (range.max - range.min)));
}

function _encodeHour(hour) {
  const rad = (hour / 24) * 2 * Math.PI;
  return [Math.sin(rad), Math.cos(rad)];
}

export function buildInputVector(rawData) {
  const {
    rainProb = 0,
    humidity = 78,
    pressure = 1013,
    windSpeed = 0,
    cloudCover = 50,
    temperature = 28,
    dewpoint = 23,
    wmoCode = 0,
    bayesianPosterior = 50,
    ensembleConvergence = 0.5,
    cape = 500,
    persistenceVal = 0,
    hour = 12,
  } = rawData;

  const [hourSin, hourCos] = _encodeHour(hour);

  return [
    _normalize(rainProb, 'rainProb'),
    _normalize(humidity, 'humidity'),
    _normalize(pressure, 'pressure'),
    _normalize(windSpeed, 'windSpeed'),
    _normalize(cloudCover, 'cloudCover'),
    _normalize(temperature, 'temperature'),
    _normalize(dewpoint, 'dewpoint'),
    _normalize(wmoCode, 'wmoCode'),
    _normalize(bayesianPosterior, 'bayesian'),
    _normalize(ensembleConvergence, 'convergence'),
    _normalize(cape, 'cape'),
    _normalize(persistenceVal, 'persistence'),
    hourSin,
    hourCos,
  ];
}

export function predict(rawData) {

  if (!_model || !_isReady || _meta.totalTrained < MIN_SAMPLES) {
    return {
      probability: -1,
      confidence: 0,
      active: false,
      reason: _meta.totalTrained < MIN_SAMPLES
        ? `Butuh ${MIN_SAMPLES - _meta.totalTrained} sampel lagi`
        : 'Model belum diinisialisasi',
    };
  }

  const inputVec = buildInputVector(rawData);

  const inputTensor = tf.tensor2d([inputVec], [1, INPUT_SIZE]);
  const outputTensor = _model.predict(inputTensor);
  const result = outputTensor.dataSync()[0];
  inputTensor.dispose();
  outputTensor.dispose();

  const trainConfidence = Math.min(90, Math.round(
    30 + (_meta.totalTrained / MAX_TRAINLOG) * 60
  ));

  return {
    probability: Math.round(result * 100),
    confidence: trainConfidence,
    active: true,
    totalTrained: _meta.totalTrained,
    avgLoss: _meta.avgLoss,
  };
}

export function blendPrediction(engineScore, rawData) {
  const micro = predict(rawData);

  if (!micro.active || micro.probability < 0) {
    return {
      blendedScore: engineScore,
      microPrediction: micro,
      blendWeight: 0,
      source: 'engine_only',
    };
  }

  const microSignal = (micro.probability / 100) * 8.0 - 3.0;

  const trainingProgress = Math.min(1.0, _meta.totalTrained / 200);
  const blendWeight = 0.10 + trainingProgress * 0.25;

  const blendedScore = parseFloat(
    ((1 - blendWeight) * engineScore + blendWeight * microSignal).toFixed(3)
  );

  return {
    blendedScore,
    microPrediction: micro,
    blendWeight: parseFloat(blendWeight.toFixed(3)),
    source: 'blended',
  };
}

export function addTrainingSample(rawData, actualRainProb) {
  if (rawData == null || actualRainProb == null) return;

  const inputVec = buildInputVector(rawData);
  const target = Math.max(0, Math.min(1, actualRainProb / 100));

  _trainLog.push({
    input: inputVec,
    target,
    ts: Date.now(),
  });

  if (_trainLog.length > MAX_TRAINLOG) {
    _trainLog = _trainLog.slice(-MAX_TRAINLOG);
  }

  _saveTrainLog().catch(() => {});

  if (_trainLog.length >= MIN_SAMPLES && _trainLog.length % 5 === 0) {
    trainModel().catch(() => {});
  }
}

export async function trainModel(epochs = TRAIN_EPOCHS) {
  if (!_model || _trainLog.length < MIN_SAMPLES) {
    return { loss: -1, accuracy: -1, samples: _trainLog.length };
  }

  const inputs  = _trainLog.map(s => s.input);
  const targets = _trainLog.map(s => [s.target]);

  const xs = tf.tensor2d(inputs,  [inputs.length, INPUT_SIZE]);
  const ys = tf.tensor2d(targets, [targets.length, 1]);

  try {

    const result = await _model.fit(xs, ys, {
      epochs,
      batchSize: Math.min(32, inputs.length),
      shuffle: true,
      verbose: 0,
    });

    const finalLoss = result.history.loss[result.history.loss.length - 1];

    const accHistory = result.history.acc || result.history.accuracy;
    const finalAcc  = accHistory
      ? accHistory[accHistory.length - 1]
      : -1;

    _meta.totalTrained = _trainLog.length;
    _meta.lastTrainTs  = Date.now();
    _meta.avgLoss      = parseFloat(finalLoss.toFixed(4));

    await _saveWeights();
    _saveMeta();

    return {
      loss:     parseFloat(finalLoss.toFixed(4)),
      accuracy: finalAcc >= 0 ? parseFloat(finalAcc.toFixed(4)) : -1,
      samples:  inputs.length,
      epochs,
    };
  } finally {

    xs.dispose();
    ys.dispose();
  }
}

async function _saveWeights() {
  if (!_model) return;
  try {
    const weights = [];
    for (const layer of _model.layers) {
      const layerWeights = layer.getWeights();
      const layerData = [];
      for (const w of layerWeights) {
        layerData.push({
          shape: w.shape,
          data: Array.from(w.dataSync()),
        });
      }
      weights.push(layerData);
    }
    const st = _getStorage();
    await st.setItem(SKEY_WEIGHTS, JSON.stringify(weights));
  } catch (e) {
    console.warn('[MicroModel] Save weights error:', e?.message);
  }
}

async function _loadWeights() {
  if (!_model) return false;
  try {
    const st = _getStorage();
    const str = await st.getItem(SKEY_WEIGHTS);
    if (!str) return false;

    const weights = JSON.parse(str);
    for (let i = 0; i < _model.layers.length; i++) {
      if (weights[i]) {
        const tensors = weights[i].map(w =>
          tf.tensor(w.data, w.shape)
        );
        _model.layers[i].setWeights(tensors);

        tensors.forEach(t => t.dispose());
      }
    }
    return true;
  } catch (e) {
    console.warn('[MicroModel] Load weights error:', e?.message);
    return false;
  }
}

async function _saveTrainLog() {
  try {
    const st = _getStorage();

    const trimmed = _trainLog.slice(-MAX_TRAINLOG);
    await st.setItem(SKEY_TRAINLOG, JSON.stringify(trimmed));
  } catch (_) {}
}

async function _loadTrainLog() {
  try {
    const st = _getStorage();
    const str = await st.getItem(SKEY_TRAINLOG);
    if (str) _trainLog = JSON.parse(str) || [];
  } catch (e) {
    console.warn('[MicroModel] Load train log error:', e?.message);
  }
}

function _saveMeta() {
  try {
    const st = _getStorage();
    st.setItem(SKEY_META, JSON.stringify(_meta)).catch(() => {});
  } catch (_) {}
}

async function _loadMeta() {
  try {
    const st = _getStorage();
    const str = await st.getItem(SKEY_META);
    if (str) _meta = { ..._meta, ...JSON.parse(str) };
  } catch (e) {
    console.warn('[MicroModel] Load meta error:', e?.message);
  }
}

export async function initMicroModel() {
  try {

    await tf.setBackend('cpu');
    await tf.ready();

    _model = _createModel();

    const [weightsLoaded] = await Promise.all([
      _loadWeights(),
      _loadTrainLog(),
      _loadMeta(),
    ]);

    _isReady = true;

    console.log(
      `[MicroModel] ✅ Ready | Backend: ${tf.getBackend()} | ` +
      `Weights: ${weightsLoaded ? 'loaded' : 'fresh'} | ` +
      `Samples: ${_trainLog.length} | Trained: ${_meta.totalTrained}`
    );

    return { ready: true, totalTrained: _meta.totalTrained };
  } catch (e) {
    console.warn('[MicroModel] Init error:', e?.message);
    _isReady = false;
    return { ready: false, totalTrained: 0 };
  }
}

export function getMicroModelInfo() {
  return {
    ready:          _isReady,
    active:         _isReady && _meta.totalTrained >= MIN_SAMPLES,
    backend:        _isReady ? tf.getBackend() : 'none',
    architecture:   `${INPUT_SIZE}→24→12→1`,
    totalParams:    673,
    weightsSize:    '~5 KB',
    totalTrained:   _meta.totalTrained,
    trainLogSize:   _trainLog.length,
    minSamples:     MIN_SAMPLES,
    samplesNeeded:  Math.max(0, MIN_SAMPLES - _meta.totalTrained),
    avgLoss:        _meta.avgLoss,
    lastTrainTs:    _meta.lastTrainTs,
    lastTrainDate:  _meta.lastTrainTs
      ? new Date(_meta.lastTrainTs).toLocaleString('id-ID')
      : 'Belum pernah',
    version:        _meta.version,
  };
}

export async function resetMicroModel() {
  try {
    if (_model) _model.dispose();
    _model = _createModel();
    _trainLog = [];
    _meta = { totalTrained: 0, lastTrainTs: 0, avgLoss: -1, version: 1 };

    const st = _getStorage();
    await Promise.all([
      st.setItem(SKEY_WEIGHTS, ''),
      st.setItem(SKEY_TRAINLOG, '[]'),
      st.setItem(SKEY_META, JSON.stringify(_meta)),
    ]);

    console.log('[MicroModel] 🔄 Reset complete');
    return true;
  } catch (e) {
    console.warn('[MicroModel] Reset error:', e?.message);
    return false;
  }
}
