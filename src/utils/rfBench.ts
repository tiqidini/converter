import { SPEED_OF_LIGHT, FREE_SPACE_IMPEDANCE } from './metrology';

export type DetectorType = 'power_meter' | 'receiver';
export type BenchMode = 'estimate' | 'measure';
export type GraphiteRegime = 'fine_dry' | 'coarse_flakes' | 'humid_dense' | 'custom';

export interface GraphiteBenchInputs {
  mode: BenchMode;
  freqGhz: number;
  genPowerDbm: number;
  txGainDbi: number;
  rxGainDbi: number;
  hornApertureCm: number;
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
  // Measure mode actual readings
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

  // Approximate pyramidal horn -3 dB beamwidth: theta_3dB ≈ 65 * lambda / D (clamped to physical 180°)
  const beamwidthDeg = Math.min(180, (65 * wavelengthM) / apertureM);
  const halfAngleRad = ((beamwidthDeg / 2) * Math.PI) / 180;
  const beamSpotDiameterM =
    beamwidthDeg >= 160
      ? distanceM
      : 2 * (distanceM / 2) * Math.tan(halfAngleRad);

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
  const recommendedMinDistM = Math.max(0.3, farFieldM);
  const recommendedMaxDistM = Math.max(recommendedMinDistM, Math.min(100, rawMaxDistM));
  // Sweet spot: comfortably beyond far-field (1.5× R_ff) but well within dynamic range
  const recommendedSweetSpotM = Math.min(
    recommendedMaxDistM,
    Math.max(recommendedMinDistM * 1.4, cloudThicknessM + 0.8)
  );

  // Expanded uncertainty (k=2) for relative attenuation ΔS21 = P0 - P1
  // Includes detector linearity (~0.15 dB for power meter, ~0.25 dB for receiver),
  // generator short-term drift (~0.08 dB), mismatch (u = M/sqrt(2)), and multipath (~0.3 dB)
  const uLinearity = detectorType === 'power_meter' ? 0.15 : 0.25;
  const uGenDrift = 0.08;
  const uMismatch = mismatchUncertaintyDb / Math.SQRT2;
  const uMultipath = diffractionSafe && isFarField ? 0.2 : 0.65;
  const uCombined = Math.sqrt(
    uLinearity * uLinearity +
      uGenDrift * uGenDrift +
      uMismatch * uMismatch +
      uMultipath * uMultipath
  );
  const estimatedUncertaintyDb = 2 * uCombined;

  // Keep reference to FREE_SPACE_IMPEDANCE if needed for E-field at cloud
  void FREE_SPACE_IMPEDANCE;

  return {
    wavelengthM,
    wavelengthCm,
    farFieldM,
    isFarField,
    fresnelRadiusM,
    minClearanceM,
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
