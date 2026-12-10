export const SPEED_OF_LIGHT = 299_792_458; // m/s
export const FREE_SPACE_IMPEDANCE = 376.730313668; // Ohm

export type PowerUnit =
  | 'dbm'
  | 'dbw'
  | 'kw'
  | 'w'
  | 'mw'
  | 'uw'
  | 'nw'
  | 'pw'
  | 'v_rms'
  | 'mv_rms'
  | 'uv_rms'
  | 'v_peak'
  | 'v_pp'
  | 'dbuv'
  | 'dbv'
  | 'ma_rms';

export interface PowerConversionResult {
  watts: number;
  dbm: number;
  dbw: number;
  kw: number;
  w: number;
  mw: number;
  uw: number;
  nw: number;
  pw: number;
  v_rms: number;
  mv_rms: number;
  uv_rms: number;
  v_peak: number;
  v_pp: number;
  dbuv: number;
  dbv: number;
  ma_rms: number;
}

export function toWatts(value: number, unit: PowerUnit, impedanceOhm: number): number {
  const z = impedanceOhm > 0 ? impedanceOhm : 50;
  switch (unit) {
    case 'dbm':
      return Math.pow(10, (value - 30) / 10);
    case 'dbw':
      return Math.pow(10, value / 10);
    case 'kw':
      return value * 1e3;
    case 'w':
      return value;
    case 'mw':
      return value * 1e-3;
    case 'uw':
      return value * 1e-6;
    case 'nw':
      return value * 1e-9;
    case 'pw':
      return value * 1e-12;
    case 'v_rms':
      return (value * value) / z;
    case 'mv_rms': {
      const v = value * 1e-3;
      return (v * v) / z;
    }
    case 'uv_rms': {
      const v = value * 1e-6;
      return (v * v) / z;
    }
    case 'v_peak': {
      const vRms = value / Math.SQRT2;
      return (vRms * vRms) / z;
    }
    case 'v_pp': {
      const vRms = value / (2 * Math.SQRT2);
      return (vRms * vRms) / z;
    }
    case 'dbuv': {
      const vRms = Math.pow(10, (value - 120) / 20);
      return (vRms * vRms) / z;
    }
    case 'dbv': {
      const vRms = Math.pow(10, value / 20);
      return (vRms * vRms) / z;
    }
    case 'ma_rms': {
      const iRms = value * 1e-3;
      return iRms * iRms * z;
    }
  }
}

export function convertAllPowerUnits(
  value: number,
  unit: PowerUnit,
  impedanceOhm: number
): PowerConversionResult | null {
  if (!Number.isFinite(value) || !Number.isFinite(impedanceOhm) || impedanceOhm <= 0) {
    return null;
  }

  const isLinearUnit =
    unit !== 'dbm' && unit !== 'dbw' && unit !== 'dbuv' && unit !== 'dbv';
  if (isLinearUnit && value <= 0) {
    return null;
  }

  const watts = toWatts(value, unit, impedanceOhm);
  if (!Number.isFinite(watts) || watts <= 0) {
    return null;
  }

  const dbw = 10 * Math.log10(watts);
  const dbm = dbw + 30;
  const vRms = Math.sqrt(watts * impedanceOhm);
  const vPeak = vRms * Math.SQRT2;
  const vPp = 2 * vPeak;
  const dbv = 20 * Math.log10(vRms);
  const dbuv = dbv + 120;
  const iRmsMa = Math.sqrt(watts / impedanceOhm) * 1e3;

  return {
    watts,
    dbm,
    dbw,
    kw: watts / 1e3,
    w: watts,
    mw: watts * 1e3,
    uw: watts * 1e6,
    nw: watts * 1e9,
    pw: watts * 1e12,
    v_rms: vRms,
    mv_rms: vRms * 1e3,
    uv_rms: vRms * 1e6,
    v_peak: vPeak,
    v_pp: vPp,
    dbuv,
    dbv,
    ma_rms: iRmsMa,
  };
}

export type ErrorQuantityMode = 'power' | 'voltage';

export interface DbErrorConversion {
  db: number;
  upperPercent: number;
  lowerPercent: number;
  upperRatio: number;
  lowerRatio: number;
  symmetricApproxPercent: number;
}

export function convertDbToPercentError(
  dbValue: number,
  mode: ErrorQuantityMode
): DbErrorConversion | null {
  if (!Number.isFinite(dbValue)) return null;
  const absDb = Math.abs(dbValue);
  const divisor = mode === 'power' ? 10 : 20;
  const upperRatio = Math.pow(10, absDb / divisor);
  const lowerRatio = Math.pow(10, -absDb / divisor);
  const upperPercent = (upperRatio - 1) * 100;
  const lowerPercent = (lowerRatio - 1) * 100; // negative
  const symmetricApproxPercent = (upperPercent + Math.abs(lowerPercent)) / 2;

  return {
    db: absDb,
    upperPercent,
    lowerPercent,
    upperRatio,
    lowerRatio,
    symmetricApproxPercent,
  };
}

export interface PercentToDbConversion {
  percent: number;
  plusDb: number;
  minusDb: number | null;
}

export function convertPercentToDbError(
  percent: number,
  mode: ErrorQuantityMode
): PercentToDbConversion | null {
  if (!Number.isFinite(percent) || percent < 0) return null;
  const factor = mode === 'power' ? 10 : 20;
  const plusDb = factor * Math.log10(1 + percent / 100);
  const minusDb = percent < 100 ? factor * Math.log10(1 - percent / 100) : null;
  return { percent, plusDb, minusDb };
}

export interface UncertaintyBudgetResult {
  combinedPercent: number;
  expandedPercent: number;
  expandedDbPower: number;
  expandedDbVoltage: number;
  coverageFactor: number;
}

export function calculateRssUncertainty(
  componentsPercent: number[],
  coverageFactor: number
): UncertaintyBudgetResult | null {
  if (
    !Number.isFinite(coverageFactor) ||
    coverageFactor <= 0 ||
    componentsPercent.some((v) => !Number.isFinite(v) || v < 0)
  ) {
    return null;
  }
  const sumSq = componentsPercent.reduce((acc, v) => acc + v * v, 0);
  const combinedPercent = Math.sqrt(sumSq);
  const expandedPercent = combinedPercent * coverageFactor;
  const expandedDbPower = 10 * Math.log10(1 + expandedPercent / 100);
  const expandedDbVoltage = 20 * Math.log10(1 + expandedPercent / 100);

  return {
    combinedPercent,
    expandedPercent,
    expandedDbPower,
    expandedDbVoltage,
    coverageFactor,
  };
}

// --- ANTENNA & RF MATCHING ---

export type VswrInputMode = 'vswr' | 'rl' | 'gamma' | 'reflected_pct';

export interface VswrMetrics {
  vswr: number;
  gamma: number;
  returnLossDb: number;
  reflectedPowerPct: number;
  transmittedPowerPct: number;
  mismatchLossDb: number;
  mismatchUncertaintyUpperDb: number | null;
  mismatchUncertaintyLowerDb: number | null;
  qualityTier: 'excellent' | 'good' | 'acceptable' | 'poor';
}

export function calculateVswrMetrics(
  inputValue: number,
  mode: VswrInputMode,
  sourceVswr?: number
): VswrMetrics | null {
  if (!Number.isFinite(inputValue)) return null;

  let gamma: number;
  switch (mode) {
    case 'vswr':
      if (inputValue < 1) return null;
      gamma = (inputValue - 1) / (inputValue + 1);
      break;
    case 'rl':
      if (inputValue < 0) return null;
      gamma = Math.pow(10, -inputValue / 20);
      break;
    case 'gamma':
      if (inputValue < 0 || inputValue >= 1) return null;
      gamma = inputValue;
      break;
    case 'reflected_pct':
      if (inputValue < 0 || inputValue >= 100) return null;
      gamma = Math.sqrt(inputValue / 100);
      break;
  }

  if (!Number.isFinite(gamma) || gamma < 0 || gamma >= 1) return null;

  const vswr = (1 + gamma) / (1 - gamma);
  const returnLossDb = gamma === 0 ? Infinity : -20 * Math.log10(gamma);
  const reflectedPowerPct = gamma * gamma * 100;
  const transmittedPowerPct = (1 - gamma * gamma) * 100;
  const mismatchLossDb = -10 * Math.log10(1 - gamma * gamma);

  let mismatchUncertaintyUpperDb: number | null = null;
  let mismatchUncertaintyLowerDb: number | null = null;

  if (sourceVswr !== undefined && Number.isFinite(sourceVswr) && sourceVswr >= 1) {
    const gammaS = (sourceVswr - 1) / (sourceVswr + 1);
    const product = gammaS * gamma;
    if (product < 1) {
      mismatchUncertaintyUpperDb = 20 * Math.log10(1 + product);
      mismatchUncertaintyLowerDb = 20 * Math.log10(1 - product);
    }
  }

  let qualityTier: VswrMetrics['qualityTier'];
  if (vswr <= 1.2) qualityTier = 'excellent';
  else if (vswr <= 1.5) qualityTier = 'good';
  else if (vswr <= 2.0) qualityTier = 'acceptable';
  else qualityTier = 'poor';

  return {
    vswr,
    gamma,
    returnLossDb,
    reflectedPowerPct,
    transmittedPowerPct,
    mismatchLossDb,
    mismatchUncertaintyUpperDb,
    mismatchUncertaintyLowerDb,
    qualityTier,
  };
}

// --- FULL 2-PORT S-PARAMETERS (S11, S21, S12, S22) ---

export interface SParameterInputs {
  s11Db: number; // Input reflection (<= 0 dB for passive port)
  s21Db: number; // Forward transmission (<= 0 dB loss, > 0 dB gain)
  s12Db: number; // Reverse transmission / isolation
  s22Db: number; // Output reflection (<= 0 dB for passive port)
}

export interface SParameterResult {
  s11Mag: number;
  s21Mag: number;
  s12Mag: number;
  s22Mag: number;
  rlInDb: number;
  rlOutDb: number;
  vswrIn: number;
  vswrOut: number;
  insertionLossDb: number; // -S21 (positive = loss, negative = gain)
  forwardGainDb: number; // +S21
  reverseIsolationDb: number; // -S12
  reciprocityDeltaDb: number; // |S21 - S12|
  isReciprocal: boolean;
  isActive: boolean;
  reflectedPowerPct: number; // |S11|^2 * 100
  transmittedPowerPct: number; // |S21|^2 * 100
  absorbedPowerPct: number; // max(0, (1 - |S11|^2 - |S21|^2) * 100) for passive
  reversePowerPct: number; // |S12|^2 * 100
  outputReflectedPowerPct: number; // |S22|^2 * 100
  passivitySum: number; // |S11|^2 + |S21|^2
  mismatchLossInDb: number;
  mismatchLossOutDb: number;
}

export function calculateSParameters(inputs: SParameterInputs): SParameterResult | null {
  const { s11Db, s21Db, s12Db, s22Db } = inputs;
  if (
    !Number.isFinite(s11Db) ||
    !Number.isFinite(s21Db) ||
    !Number.isFinite(s12Db) ||
    !Number.isFinite(s22Db) ||
    s11Db > 0 ||
    s22Db > 0
  ) {
    return null;
  }

  const s11Mag = Math.pow(10, s11Db / 20);
  const s21Mag = Math.pow(10, s21Db / 20);
  const s12Mag = Math.pow(10, s12Db / 20);
  const s22Mag = Math.pow(10, s22Db / 20);

  const rlInDb = -s11Db;
  const rlOutDb = -s22Db;
  const vswrIn = s11Mag >= 0.9999 ? Infinity : (1 + s11Mag) / (1 - s11Mag);
  const vswrOut = s22Mag >= 0.9999 ? Infinity : (1 + s22Mag) / (1 - s22Mag);

  const insertionLossDb = -s21Db;
  const forwardGainDb = s21Db;
  const reverseIsolationDb = -s12Db;
  const reciprocityDeltaDb = Math.abs(s21Db - s12Db);
  const isReciprocal = reciprocityDeltaDb < 0.05;

  const s11Sq = s11Mag * s11Mag;
  const s21Sq = s21Mag * s21Mag;
  const s12Sq = s12Mag * s12Mag;
  const s22Sq = s22Mag * s22Mag;
  const passivitySum = s11Sq + s21Sq;
  const isActive = passivitySum > 1.0005 || s21Db > 0;

  const reflectedPowerPct = s11Sq * 100;
  const transmittedPowerPct = s21Sq * 100;
  const absorbedPowerPct = isActive ? 0 : Math.max(0, (1 - passivitySum) * 100);
  const reversePowerPct = s12Sq * 100;
  const outputReflectedPowerPct = s22Sq * 100;

  const mismatchLossInDb =
    s11Sq >= 0.999999 ? Infinity : -10 * Math.log10(1 - s11Sq);
  const mismatchLossOutDb =
    s22Sq >= 0.999999 ? Infinity : -10 * Math.log10(1 - s22Sq);

  return {
    s11Mag,
    s21Mag,
    s12Mag,
    s22Mag,
    rlInDb,
    rlOutDb,
    vswrIn,
    vswrOut,
    insertionLossDb,
    forwardGainDb,
    reverseIsolationDb,
    reciprocityDeltaDb,
    isReciprocal,
    isActive,
    reflectedPowerPct,
    transmittedPowerPct,
    absorbedPowerPct,
    reversePowerPct,
    outputReflectedPowerPct,
    passivitySum,
    mismatchLossInDb,
    mismatchLossOutDb,
  };
}

export interface RfLinkInputs {
  freqMhz: number;
  distanceKm: number;
  txPowerDbm: number;
  txCableLossDb: number;
  txGainDbi: number;
  rxGainDbi: number;
  rxCableLossDb: number;
  apertureMeters: number;
}

export interface RfLinkResult {
  wavelengthM: number;
  quarterWaveM: number;
  fsplDb: number;
  eirpDbm: number;
  eirpWatts: number;
  erpDbm: number;
  rxPowerDbm: number;
  rxPowerWatts: number;
  farFieldM: number;
  fresnelRadiusM: number;
}

export function calculateRfLink(inputs: RfLinkInputs): RfLinkResult | null {
  const {
    freqMhz,
    distanceKm,
    txPowerDbm,
    txCableLossDb,
    txGainDbi,
    rxGainDbi,
    rxCableLossDb,
    apertureMeters,
  } = inputs;

  if (
    !Number.isFinite(freqMhz) ||
    freqMhz <= 0 ||
    !Number.isFinite(distanceKm) ||
    distanceKm <= 0 ||
    !Number.isFinite(txPowerDbm) ||
    !Number.isFinite(txCableLossDb) ||
    !Number.isFinite(txGainDbi) ||
    !Number.isFinite(rxGainDbi) ||
    !Number.isFinite(rxCableLossDb) ||
    !Number.isFinite(apertureMeters) ||
    apertureMeters < 0
  ) {
    return null;
  }

  const freqHz = freqMhz * 1e6;
  const distanceM = distanceKm * 1e3;
  const wavelengthM = SPEED_OF_LIGHT / freqHz;
  const quarterWaveM = wavelengthM / 4;
  const fsplDb = 20 * Math.log10((4 * Math.PI * distanceM) / wavelengthM);
  const eirpDbm = txPowerDbm - txCableLossDb + txGainDbi;
  const eirpWatts = Math.pow(10, (eirpDbm - 30) / 10);
  const erpDbm = eirpDbm - 2.15;
  const rxPowerDbm = eirpDbm - fsplDb + rxGainDbi - rxCableLossDb;
  const rxPowerWatts = Math.pow(10, (rxPowerDbm - 30) / 10);
  const farFieldM = (2 * apertureMeters * apertureMeters) / wavelengthM;
  const fresnelRadiusM = 0.5 * Math.sqrt(wavelengthM * distanceM);

  return {
    wavelengthM,
    quarterWaveM,
    fsplDb,
    eirpDbm,
    eirpWatts,
    erpDbm,
    rxPowerDbm,
    rxPowerWatts,
    farFieldM,
    fresnelRadiusM,
  };
}

export interface AntennaFieldResult {
  antennaFactorDbPerM: number;
  gainDbi: number;
  effectiveApertureM2: number;
  fieldStrengthDbuvPerM: number;
  fieldStrengthVPerM: number;
  powerDensityWPerM2: number;
}

export function calculateAntennaField(
  freqMhz: number,
  gainOrAfValue: number,
  mode: 'gain_dbi' | 'af_db_m',
  rxVoltageDbuv: number,
  impedanceOhm = 50
): AntennaFieldResult | null {
  if (
    !Number.isFinite(freqMhz) ||
    freqMhz <= 0 ||
    !Number.isFinite(gainOrAfValue) ||
    !Number.isFinite(rxVoltageDbuv) ||
    !Number.isFinite(impedanceOhm) ||
    impedanceOhm <= 0
  ) {
    return null;
  }

  const freqHz = freqMhz * 1e6;
  const wavelengthM = SPEED_OF_LIGHT / freqHz;
  // Exact formula: AF = 20*log10( (9.73 / lambda) * sqrt(50 / Z0) ) - G_dBi
  // More generally: AF_lin = sqrt(4*pi*Z_vac / (Z0 * lambda^2 * G_lin))
  const afOffsetDb =
    10 * Math.log10((4 * Math.PI * FREE_SPACE_IMPEDANCE) / (impedanceOhm * wavelengthM * wavelengthM));

  let antennaFactorDbPerM: number;
  let gainDbi: number;

  if (mode === 'gain_dbi') {
    gainDbi = gainOrAfValue;
    antennaFactorDbPerM = afOffsetDb - gainDbi;
  } else {
    antennaFactorDbPerM = gainOrAfValue;
    gainDbi = afOffsetDb - antennaFactorDbPerM;
  }

  const gainLinear = Math.pow(10, gainDbi / 10);
  const effectiveApertureM2 = ((wavelengthM * wavelengthM) / (4 * Math.PI)) * gainLinear;
  const fieldStrengthDbuvPerM = rxVoltageDbuv + antennaFactorDbPerM;
  const fieldStrengthVPerM = Math.pow(10, (fieldStrengthDbuvPerM - 120) / 20);
  const powerDensityWPerM2 = (fieldStrengthVPerM * fieldStrengthVPerM) / FREE_SPACE_IMPEDANCE;

  return {
    antennaFactorDbPerM,
    gainDbi,
    effectiveApertureM2,
    fieldStrengthDbuvPerM,
    fieldStrengthVPerM,
    powerDensityWPerM2,
  };
}

// --- PULSE VOLTAGE & PULSED RF ---

export type PulseSignalType = 'video' | 'rf';

export interface PulseInputs {
  peakVoltageV: number;
  pulseWidthUs: number;
  periodUs: number;
  impedanceOhm: number;
  riseTimeNs: number;
  scopeRiseTimeNs: number;
  signalType: PulseSignalType;
}

export interface PulseResult {
  dutyCyclePct: number;
  dutyCycleRatio: number;
  dutyFactorQ: number; // Скважность T/tau
  dutyCycleDb: number; // 10*log10(D)
  prfHz: number;
  avgVoltageV: number;
  rmsVoltageV: number;
  peakPowerW: number;
  peakPowerDbm: number;
  avgPowerW: number;
  avgPowerDbm: number;
  pulseEnergyJ: number;
  signalBandwidthMhz: number;
  recommendedScopeBwMhz: number;
  correctedRiseTimeNs: number | null;
}

export function calculatePulseMetrics(inputs: PulseInputs): PulseResult | null {
  const {
    peakVoltageV,
    pulseWidthUs,
    periodUs,
    impedanceOhm,
    riseTimeNs,
    scopeRiseTimeNs,
    signalType,
  } = inputs;

  if (
    !Number.isFinite(peakVoltageV) ||
    peakVoltageV <= 0 ||
    !Number.isFinite(pulseWidthUs) ||
    pulseWidthUs <= 0 ||
    !Number.isFinite(periodUs) ||
    periodUs <= 0 ||
    pulseWidthUs > periodUs ||
    !Number.isFinite(impedanceOhm) ||
    impedanceOhm <= 0 ||
    !Number.isFinite(riseTimeNs) ||
    riseTimeNs <= 0
  ) {
    return null;
  }

  const dutyCycleRatio = pulseWidthUs / periodUs;
  const dutyCyclePct = dutyCycleRatio * 100;
  const dutyFactorQ = periodUs / pulseWidthUs;
  const dutyCycleDb = 10 * Math.log10(dutyCycleRatio);
  const prfHz = 1e6 / periodUs;

  // For video (rectangular DC) pulse:
  //   V_avg = V_peak * D
  //   V_rms = V_peak * sqrt(D)
  //   P_peak = V_peak^2 / Z0
  //   P_avg = P_peak * D
  // For RF-modulated pulse (sine carrier of peak amplitude V_peak during pulse):
  //   During pulse, V_rms_pulse = V_peak / sqrt(2), so P_peak (pulse-envelope RMS power) = V_peak^2 / (2 * Z0)
  //   V_avg_envelope = V_peak * D
  //   V_rms_total = (V_peak / sqrt(2)) * sqrt(D)
  //   P_avg = P_peak * D
  const peakPowerW =
    signalType === 'video'
      ? (peakVoltageV * peakVoltageV) / impedanceOhm
      : (peakVoltageV * peakVoltageV) / (2 * impedanceOhm);

  const avgPowerW = peakPowerW * dutyCycleRatio;
  const peakPowerDbm = 10 * Math.log10(peakPowerW * 1e3);
  const avgPowerDbm = 10 * Math.log10(avgPowerW * 1e3);

  const avgVoltageV = peakVoltageV * dutyCycleRatio;
  const rmsVoltageV =
    signalType === 'video'
      ? peakVoltageV * Math.sqrt(dutyCycleRatio)
      : (peakVoltageV / Math.SQRT2) * Math.sqrt(dutyCycleRatio);

  const pulseEnergyJ = peakPowerW * (pulseWidthUs * 1e-6);

  // 10%-90% rise time to -3 dB Gaussian bandwidth: BW = 0.35 / t_r
  const signalBandwidthMhz = (0.35 / (riseTimeNs * 1e-9)) / 1e6;
  const recommendedScopeBwMhz = signalBandwidthMhz * 5; // <= ~2% rise-time measurement error

  let correctedRiseTimeNs: number | null = null;
  if (
    Number.isFinite(scopeRiseTimeNs) &&
    scopeRiseTimeNs > 0 &&
    riseTimeNs > scopeRiseTimeNs
  ) {
    correctedRiseTimeNs = Math.sqrt(
      riseTimeNs * riseTimeNs - scopeRiseTimeNs * scopeRiseTimeNs
    );
  }

  return {
    dutyCyclePct,
    dutyCycleRatio,
    dutyFactorQ,
    dutyCycleDb,
    prfHz,
    avgVoltageV,
    rmsVoltageV,
    peakPowerW,
    peakPowerDbm,
    avgPowerW,
    avgPowerDbm,
    pulseEnergyJ,
    signalBandwidthMhz,
    recommendedScopeBwMhz,
    correctedRiseTimeNs,
  };
}

// --- FORMATTING HELPERS ---

const EXP_SUP_DIGITS: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '-': '⁻',
};

function formatScientificNotation(value: number, fractionDigits: number): string {
  const [mantissaRaw, expRaw] = value.toExponential(fractionDigits).split('e');
  const mantissa = mantissaRaw.replace('.', ',').replace('-', '−');
  const expNum = Number(expRaw);
  const expStr = String(expNum)
    .split('')
    .map((ch) => EXP_SUP_DIGITS[ch] ?? ch)
    .join('');
  return `${mantissa} × 10${expStr}`;
}

export function formatMetrologyNumber(value: number, maxDecimals = 4): string {
  if (!Number.isFinite(value)) return '∞';
  const abs = Math.abs(value);
  if (abs === 0) return '0,00';
  if (abs >= 1e7 || (abs > 0 && abs < 1e-4)) {
    return formatScientificNotation(value, 3);
  }
  const decimals = abs >= 1000 ? 2 : abs >= 100 ? 2 : abs >= 10 ? 3 : maxDecimals;
  return value.toLocaleString('ru-RU', {
    minimumFractionDigits: Math.min(2, decimals),
    maximumFractionDigits: decimals,
  });
}

export function formatSignedDb(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '∞';
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${value.toLocaleString('ru-RU', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatMetricWithPrefix(
  value: number,
  baseUnit: string
): { formatted: string; unit: string } {
  if (!Number.isFinite(value)) return { formatted: '∞', unit: baseUnit };
  const abs = Math.abs(value);
  if (abs === 0) return { formatted: '0,00', unit: baseUnit };

  const prefixes: Array<{ threshold: number; scale: number; prefix: string }> = [
    { threshold: 1e9, scale: 1e-9, prefix: 'Г' },
    { threshold: 1e6, scale: 1e-6, prefix: 'М' },
    { threshold: 1e3, scale: 1e-3, prefix: 'к' },
    { threshold: 1, scale: 1, prefix: '' },
    { threshold: 1e-3, scale: 1e3, prefix: 'м' },
    { threshold: 1e-6, scale: 1e6, prefix: 'мк' },
    { threshold: 1e-9, scale: 1e9, prefix: 'н' },
    { threshold: 1e-12, scale: 1e12, prefix: 'п' },
  ];

  for (const p of prefixes) {
    if (abs >= p.threshold) {
      return {
        formatted: formatMetrologyNumber(value * p.scale, 3),
        unit: `${p.prefix}${baseUnit}`,
      };
    }
  }

  return {
    formatted: formatScientificNotation(value, 2),
    unit: baseUnit,
  };
}
