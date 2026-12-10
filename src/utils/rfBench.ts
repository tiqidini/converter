import { SPEED_OF_LIGHT, FREE_SPACE_IMPEDANCE } from './metrology';

export type DetectorType = 'power_meter' | 'receiver';
export type BenchMode = 'estimate' | 'measure';
export type GraphiteRegime = 'fine_dry' | 'coarse_flakes' | 'humid_dense' | 'custom';
export type BenchPowerUnit = 'dbm' | 'w' | 'mw' | 'uw';
export type HornPresetKey = 'p6_23a' | 'compact_x' | 'custom';

export interface HornPresetSpec {
  key: HornPresetKey;
  apertureCm: number;
  vswr: number;
  minFreqGhz: number;
  maxFreqGhz: number;
  getGainDbi: (freqGhz: number) => number;
}

/**
 * Soviet broadband measuring double-ridged horn antenna П6-23А (1–12 GHz, 50 Ohm, 7/3.04 mm).
 * Physical aperture: ~42.5 × 32.5 cm (max linear dimension D ≈ 42.5 cm), VSWR ≤ 1.5.
 * Passport effective area A_eff ≥ 150 cm² (1–6 GHz) and ≥ 130 cm² (6–12 GHz),
 * corresponding to typical gain from ~7 dBi at 1 GHz to ~20 dBi at 10–12 GHz.
 */
export function getP623AGainDbi(freqGhz: number): number {
  const f = Math.max(0.5, Math.min(20, freqGhz));
  const lambdaM = SPEED_OF_LIGHT / (f * 1e9);
  // Passport effective area tapers gently across 1–12 GHz (~150 cm² at <=6 GHz, ~130 cm² above 6 GHz)
  // with realistic double-ridge efficiency factor at the upper edge of the band.
  const aEffM2 =
    f <= 6
      ? 0.015
      : Math.max(0.0085, 0.0135 - ((f - 6) / 6) * 0.0042);
  const rawGainLinear = (4 * Math.PI * aEffM2) / (lambdaM * lambdaM);
  const gainDbi = 10 * Math.log10(Math.max(1.5, rawGainLinear));
  return Math.max(6.5, Math.min(20.5, Math.round(gainDbi * 10) / 10));
}

export const HORN_PRESETS: Record<HornPresetKey, HornPresetSpec> = {
  p6_23a: {
    key: 'p6_23a',
    apertureCm: 42.5,
    vswr: 1.45,
    minFreqGhz: 1,
    maxFreqGhz: 12,
    getGainDbi: getP623AGainDbi,
  },
  compact_x: {
    key: 'compact_x',
    apertureCm: 12,
    vswr: 1.35,
    minFreqGhz: 2,
    maxFreqGhz: 26,
    getGainDbi: () => 15,
  },
  custom: {
    key: 'custom',
    apertureCm: 20,
    vswr: 1.4,
    minFreqGhz: 0.1,
    maxFreqGhz: 100,
    getGainDbi: () => 15,
  },
};

/**
 * Converts a power value entered in dBm, W, mW, or µW into dBm.
 * Returns NaN for non-positive linear power values.
 */
export function benchPowerToDbm(value: number, unit: BenchPowerUnit): number {
  if (!Number.isFinite(value)) return Number.NaN;
  if (unit === 'dbm') return value;
  if (value <= 0) return Number.NaN;
  switch (unit) {
    case 'w':
      return 10 * Math.log10(value) + 30;
    case 'mw':
      return 10 * Math.log10(value);
    case 'uw':
      return 10 * Math.log10(value) - 30;
  }
}

/**
 * Converts a power value in dBm into the requested display/input unit (dBm, W, mW, µW).
 */
export function dbmToBenchPower(dbm: number, unit: BenchPowerUnit): number {
  if (!Number.isFinite(dbm)) return Number.NaN;
  switch (unit) {
    case 'dbm':
      return dbm;
    case 'w':
      return Math.pow(10, (dbm - 30) / 10);
    case 'mw':
      return Math.pow(10, dbm / 10);
    case 'uw':
      return Math.pow(10, (dbm + 30) / 10);
  }
}

export interface GraphiteBenchInputs {
  mode: BenchMode;
  freqGhz: number;
  genPowerDbm: number;
  txGainDbi: number;
  rxGainDbi: number;
  hornApertureCm: number;
  antennaHeightM: number;
  txCableLossDb: number;
  rxCableLossDb: number;
  hornVswr: number;
  distanceM: number;
  detectorType: DetectorType;
  detectorNoiseFloorDbm: number;
  detectorMaxInputDbm: number;
  requiredDynamicMarginDb: number;
  // Estimate mode cloud parameters
  cloudThicknessM: number;
  cloudWidthM: number;
  dustConcentrationGm3: number;
  dustRegime: GraphiteRegime;
  customAlphaDbPerM: number;
  // Measure mode actual readings (in dBm)
  measuredBaselineDbm: number;
  measuredCloudDbm: number;
}

export type DetectorVerdict = 'optimal' | 'low_margin' | 'below_noise' | 'overload';

export interface GraphiteBenchResult {
  wavelengthM: number;
  wavelengthCm: number;
  farFieldM: number;
  isFarField: boolean;
  fresnelRadiusM: number;
  minClearanceM: number;
  antennaHeightM: number;
  groundClearanceSafe: boolean;
  groundGrazingAngleDeg: number;
  groundPathDiffCm: number;
  groundReflectionInMainLobe: boolean;
  beamwidthDeg: number;
  beamSpotDiameterM: number;
  diffractionSafe: boolean;
  fsplDb: number;
  mismatchLossTotalDb: number;
  eirpDbm: number;
  eirpWatts: number;
  powerDensityAtCloudWPerM2: number;
  // Baseline (clean air)
  baselineRxDbm: number;
  baselineRxWatts: number;
  baselineVoltageV: number;
  // Through graphite dust cloud
  cloudAttenuationDb: number;
  specificAlphaDbPerM: number;
  penetrationPct: number;
  blockedPct: number;
  linearAttenuationRatio: number;
  penetrationDepthM: number | null;
  cloudRxDbm: number;
  cloudRxWatts: number;
  // Detector & dynamic range assessment
  baselineMarginDb: number;
  cloudMarginDb: number;
  overloadRisk: boolean;
  detectorVerdict: DetectorVerdict;
  switchToReceiverRecommended: boolean;
  // Distance planning advisor (when distance is not yet fixed)
  recommendedMinDistM: number;
  recommendedMaxDistM: number;
  recommendedSweetSpotM: number;
  // Estimated expanded uncertainty (k=2) of ΔS21 measurement
  mismatchUncertaintyDb: number;
  estimatedUncertaintyDb: number;
}

/**
 * Physically grounded effective microwave extinction coefficient (dB / (m * (g/m^3)))
 * for airborne conductive graphite particulates in GHz bands (absorption + conductive scattering).
 * Serves as a pre-experiment planning estimate; actual values depend on flake aspect ratio & conductivity.
 */
export function getGraphiteExtinctionCoeff(regime: GraphiteRegime, freqGhz: number): number {
  const fNorm = Math.max(0.1, freqGhz) / 10;
  switch (regime) {
    case 'fine_dry':
      return 0.045 * Math.pow(fNorm, 0.75);
    case 'coarse_flakes':
      return 0.14 * Math.pow(fNorm, 0.85);
    case 'humid_dense':
      return 0.24 * Math.pow(fNorm, 0.9);
    case 'custom':
      return 0;
  }
}

export function calculateGraphiteBench(inputs: GraphiteBenchInputs): GraphiteBenchResult | null {
  const {
    mode,
    freqGhz,
    genPowerDbm,
    txGainDbi,
    rxGainDbi,
    hornApertureCm,
    antennaHeightM,
    txCableLossDb,
    rxCableLossDb,
    hornVswr,
    distanceM,
    detectorType,
    detectorNoiseFloorDbm,
    detectorMaxInputDbm,
    requiredDynamicMarginDb,
    cloudThicknessM,
    cloudWidthM,
    dustConcentrationGm3,
    dustRegime,
    customAlphaDbPerM,
    measuredBaselineDbm,
    measuredCloudDbm,
  } = inputs;

  if (
    !Number.isFinite(freqGhz) ||
    freqGhz <= 0 ||
    !Number.isFinite(distanceM) ||
    distanceM <= 0 ||
    !Number.isFinite(hornApertureCm) ||
    hornApertureCm <= 0 ||
    !Number.isFinite(antennaHeightM) ||
    antennaHeightM <= 0 ||
    !Number.isFinite(hornVswr) ||
    hornVswr < 1 ||
    !Number.isFinite(cloudThicknessM) ||
    cloudThicknessM <= 0 ||
    !Number.isFinite(genPowerDbm) ||
    !Number.isFinite(txGainDbi) ||
    !Number.isFinite(rxGainDbi) ||
    !Number.isFinite(txCableLossDb) ||
    txCableLossDb < 0 ||
    !Number.isFinite(rxCableLossDb) ||
    rxCableLossDb < 0 ||
    !Number.isFinite(detectorNoiseFloorDbm) ||
    !Number.isFinite(detectorMaxInputDbm) ||
    !Number.isFinite(requiredDynamicMarginDb) ||
    requiredDynamicMarginDb < 0
  ) {
    return null;
  }

  const freqHz = freqGhz * 1e9;
  const wavelengthM = SPEED_OF_LIGHT / freqHz;
  const wavelengthCm = wavelengthM * 100;
  const apertureM = hornApertureCm / 100;

  // Fraunhofer far-field boundary: R_ff = 2 * D^2 / lambda
  const farFieldM = (2 * apertureM * apertureM) / wavelengthM;
  const isFarField = distanceM >= farFieldM;

  // First Fresnel zone radius at midpoint: r1 = 0.5 * sqrt(lambda * R)
  const fresnelRadiusM = 0.5 * Math.sqrt(wavelengthM * distanceM);
  const minClearanceM = 0.6 * fresnelRadiusM;
  const groundClearanceSafe = antennaHeightM >= minClearanceM;

  // Two-ray ground reflection geometry (equal Tx/Rx antenna heights h above ground)
  const groundGrazingAngleDeg = (Math.atan((2 * antennaHeightM) / distanceM) * 180) / Math.PI;
  const reflectedPathM = Math.sqrt(distanceM * distanceM + 4 * antennaHeightM * antennaHeightM);
  const groundPathDiffCm = (reflectedPathM - distanceM) * 100;

  // Approximate pyramidal/ridged horn -3 dB beamwidth: theta_3dB ≈ 65 * lambda / D (clamped to physical 180°)
  const beamwidthDeg = Math.min(180, (65 * wavelengthM) / apertureM);
  const halfAngleRad = ((beamwidthDeg / 2) * Math.PI) / 180;
  const beamSpotDiameterM =
    beamwidthDeg >= 160
      ? distanceM
      : 2 * (distanceM / 2) * Math.tan(halfAngleRad);

  // Ground reflection falls inside the horn's main -3 dB lobe when grazing angle <= half beamwidth
  const groundReflectionInMainLobe = groundGrazingAngleDeg <= beamwidthDeg / 2;

  // Cloud width should cover at least the 1st Fresnel diameter (or 80% of beam spot) to avoid edge diffraction bypass
  const safeCloudWidthM = Math.max(2 * fresnelRadiusM, beamSpotDiameterM * 0.8);
  const diffractionSafe =
    Number.isFinite(cloudWidthM) && cloudWidthM >= safeCloudWidthM;

  // Horn mismatch loss (two horns: Tx + Rx)
  const gamma = (hornVswr - 1) / (hornVswr + 1);
  const singleMismatchLossDb = -10 * Math.log10(Math.max(1e-6, 1 - gamma * gamma));
  const mismatchLossTotalDb = 2 * singleMismatchLossDb;

  // Mismatch uncertainty between cable/generator and horn (worst-case 20*log10(1 + gamma^2))
  const mismatchUncertaintyDb = 20 * Math.log10(1 + gamma * gamma);

  // Free-space path loss: FSPL = 20 * log10(4 * pi * R / lambda)
  const fsplDb = 20 * Math.log10((4 * Math.PI * distanceM) / wavelengthM);

  // EIRP & Power flux density at cloud plane (midpoint R/2)
  const eirpDbm = genPowerDbm - txCableLossDb - singleMismatchLossDb + txGainDbi;
  const eirpWatts = Math.pow(10, (eirpDbm - 30) / 10);
  const rMid = Math.max(0.05, distanceM / 2);
  const powerDensityAtCloudWPerM2 = eirpWatts / (4 * Math.PI * rMid * rMid);

  // Theoretical baseline received power (clean air)
  const theoreticalBaselineDbm =
    eirpDbm - fsplDb + rxGainDbi - singleMismatchLossDb - rxCableLossDb;

  let baselineRxDbm: number;
  let cloudAttenuationDb: number;
  let specificAlphaDbPerM: number;
  let cloudRxDbm: number;

  if (mode === 'measure') {
    if (!Number.isFinite(measuredBaselineDbm) || !Number.isFinite(measuredCloudDbm)) {
      return null;
    }
    baselineRxDbm = measuredBaselineDbm;
    cloudRxDbm = measuredCloudDbm;
    cloudAttenuationDb = Math.max(0, measuredBaselineDbm - measuredCloudDbm);
    specificAlphaDbPerM = cloudAttenuationDb / cloudThicknessM;
  } else {
    if (
      !Number.isFinite(dustConcentrationGm3) ||
      dustConcentrationGm3 < 0 ||
      !Number.isFinite(customAlphaDbPerM) ||
      customAlphaDbPerM < 0
    ) {
      return null;
    }
    baselineRxDbm = theoreticalBaselineDbm;
    specificAlphaDbPerM =
      dustRegime === 'custom'
        ? customAlphaDbPerM
        : getGraphiteExtinctionCoeff(dustRegime, freqGhz) * dustConcentrationGm3;
    cloudAttenuationDb = specificAlphaDbPerM * cloudThicknessM;
    cloudRxDbm = baselineRxDbm - cloudAttenuationDb;
  }

  const baselineRxWatts = Math.pow(10, (baselineRxDbm - 30) / 10);
  const baselineVoltageV = Math.sqrt(baselineRxWatts * 50);
  const cloudRxWatts = Math.pow(10, (cloudRxDbm - 30) / 10);

  const linearAttenuationRatio = Math.pow(10, cloudAttenuationDb / 10);
  const penetrationPct = Math.pow(10, -cloudAttenuationDb / 10) * 100;
  const blockedPct = Math.max(0, 100 - penetrationPct);
  // 1/e power penetration depth = 10*log10(e) / alpha ≈ 4.3429 / alpha
  const penetrationDepthM = specificAlphaDbPerM > 1e-6 ? 4.3429448 / specificAlphaDbPerM : null;

  const baselineMarginDb = baselineRxDbm - detectorNoiseFloorDbm;
  const cloudMarginDb = cloudRxDbm - detectorNoiseFloorDbm;
  const overloadRisk = baselineRxDbm > detectorMaxInputDbm - 3;

  let detectorVerdict: DetectorVerdict = 'optimal';
  if (overloadRisk) {
    detectorVerdict = 'overload';
  } else if (cloudMarginDb < 3) {
    detectorVerdict = 'below_noise';
  } else if (cloudMarginDb < 12) {
    detectorVerdict = 'low_margin';
  }

  const switchToReceiverRecommended =
    detectorType === 'power_meter' && (cloudMarginDb < 12 || baselineMarginDb < requiredDynamicMarginDb);

  // Distance planning advisor:
  // Max allowable FSPL such that baselineRxDbm - requiredDynamicMarginDb >= detectorNoiseFloorDbm + 10 dB headroom
  const targetMinBaselineDbm = detectorNoiseFloorDbm + requiredDynamicMarginDb + 10;
  const maxAllowedFsplDb =
    eirpDbm + rxGainDbi - singleMismatchLossDb - rxCableLossDb - targetMinBaselineDbm;
  const rawMaxDistM = (wavelengthM / (4 * Math.PI)) * Math.pow(10, maxAllowedFsplDb / 20);
  const recommendedMinDistM = Math.max(0.5, farFieldM);
  const recommendedMaxDistM = Math.max(recommendedMinDistM, Math.min(500, rawMaxDistM));
  // Sweet spot: comfortably beyond far-field (1.25× R_ff) but well within dynamic range
  const recommendedSweetSpotM = Math.min(
    recommendedMaxDistM,
    Math.max(recommendedMinDistM * 1.25, cloudThicknessM + 2.0)
  );

  // Expanded uncertainty (k=2) for relative attenuation ΔS21 = P0 - P1
  const uLinearity = detectorType === 'power_meter' ? 0.15 : 0.25;
  const uGenDrift = 0.08;
  const uMismatch = mismatchUncertaintyDb / Math.SQRT2;
  const uMultipath =
    diffractionSafe && isFarField && groundClearanceSafe && !groundReflectionInMainLobe
      ? 0.2
      : groundClearanceSafe && isFarField
        ? 0.45
        : 0.75;
  const uCombined = Math.sqrt(
    uLinearity * uLinearity +
      uGenDrift * uGenDrift +
      uMismatch * uMismatch +
      uMultipath * uMultipath
  );
  const estimatedUncertaintyDb = 2 * uCombined;

  void FREE_SPACE_IMPEDANCE;

  return {
    wavelengthM,
    wavelengthCm,
    farFieldM,
    isFarField,
    fresnelRadiusM,
    minClearanceM,
    antennaHeightM,
    groundClearanceSafe,
    groundGrazingAngleDeg,
    groundPathDiffCm,
    groundReflectionInMainLobe,
    beamwidthDeg,
    beamSpotDiameterM,
    diffractionSafe,
    fsplDb,
    mismatchLossTotalDb,
    eirpDbm,
    eirpWatts,
    powerDensityAtCloudWPerM2,
    baselineRxDbm,
    baselineRxWatts,
    baselineVoltageV,
    cloudAttenuationDb,
    specificAlphaDbPerM,
    penetrationPct,
    blockedPct,
    linearAttenuationRatio,
    penetrationDepthM,
    cloudRxDbm,
    cloudRxWatts,
    baselineMarginDb,
    cloudMarginDb,
    overloadRisk,
    detectorVerdict,
    switchToReceiverRecommended,
    recommendedMinDistM,
    recommendedMaxDistM,
    recommendedSweetSpotM,
    mismatchUncertaintyDb,
    estimatedUncertaintyDb,
  };
}
