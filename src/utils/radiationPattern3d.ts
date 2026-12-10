/**
 * Pure physics & geometry utilities for the interactive 3D RF Experiment Bench
 * and 3D Horn Antenna Radiation Patterns (Диаграмма направленности / ДН).
 * Kept free of Three.js/DOM dependencies so every formula is unit-testable with node:test.
 */

export type CameraPresetKey = 'overview' | 'side' | 'top' | 'tx_horn' | 'cloud';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CameraPresetConfig {
  position: Vec3Tuple;
  target: Vec3Tuple;
}

export interface Bench3DLayout {
  sceneSpan: number;
  txX: number;
  rxX: number;
  antennaY: number;
  hardwareScale: number;
  cloudVisualThickness: number;
  cloudVisualWidth: number;
  cloudVisualHeight: number;
  fresnelVisualRadius: number;
  farFieldVisualX: number;
  farFieldVisibleInSpan: boolean;
  patternRadius: number;
  cameraPresets: Record<CameraPresetKey, CameraPresetConfig>;
}

/**
 * Standard cardinal sine: sin(x) / x with removable singularity at x = 0.
 */
function sinc(x: number): number {
  if (Math.abs(x) < 1e-6) return 1;
  return Math.sin(x) / x;
}

/**
 * Evaluates a physically calibrated 3D electric-field radiation pattern amplitude (0..1)
 * for a pyramidal / double-ridged horn antenna (such as П6-23А, ~42.5 × 32.5 cm aperture).
 *
 * - thetaRad: polar angle from boresight axis in [0, PI] (0 = straight ahead, PI = rear).
 * - phiRad: azimuth angle around boresight in [0, 2*PI] (introduces realistic E/H-plane asymmetry).
 * - beamwidthDeg: -3 dB full beamwidth (theta_3dB) in degrees.
 *
 * Calibration:
 * - At theta = 0: amplitude = 1.0 (0.0 dB).
 * - At theta = beamwidthDeg / 2 (averaged over phi, or at phi = PI/4): power = 0.5 (-3.01 dB).
 * - First sidelobe peaks around -13.5 to -16 dB; second sidelobe around -20 to -22 dB.
 * - Rear hemisphere (theta > PI/2) has a smooth backlobe around -24 to -27 dB.
 */
export function evaluateHornPatternField(
  thetaRad: number,
  phiRad: number,
  beamwidthDeg: number
): number {
  const theta = Math.max(0, Math.min(Math.PI, Math.abs(thetaRad)));
  const clampedBw = Math.max(4, Math.min(160, beamwidthDeg));
  const halfBwRad = ((clampedBw / 2) * Math.PI) / 180;

  // Mild E/H-plane ellipticity (~±8%) matching rectangular pyramidal horn aperture ratio (42.5 × 32.5 cm).
  // Note: cos(2*phi) = 0 at phi = PI/4 so the 45° plane matches nominal halfBwRad exactly.
  const effectiveHalfBw = halfBwRad * (1 + 0.08 * Math.cos(2 * phiRad));

  // sinc(u) hits 1/sqrt(2) (-3.01 dB power) at u = 1.3915574
  const U_3DB = 1.3915574;
  // Obliquity factor (1 + cos(theta))/2 smoothly tapers wide angles toward zero at theta = PI
  const obliquityAt3Db = 0.5 * (1 + Math.cos(effectiveHalfBw));
  const obliquity = 0.5 * (1 + Math.cos(theta));

  // Normalize obliquity compensation inside main lobe so -3 dB stays exact at theta = effectiveHalfBw
  const obliquityComp = obliquityAt3Db > 0.2 ? Math.min(1.15, obliquity / obliquityAt3Db) : obliquity;

  if (theta <= Math.PI * 0.55) {
    const u = U_3DB * (theta / Math.max(0.02, effectiveHalfBw));
    const apertureFactor = Math.abs(sinc(u));
    // Gentle aperture taper suppresses high-order sidelobes realistically (double-ridged horn)
    const sidelobeTaper = u <= Math.PI ? 1.0 : Math.max(0.45, Math.exp(-0.085 * (u - Math.PI)));
    // Blend obliquity so boresight (theta=0) stays exactly 1.0
    const mainWeight = Math.min(1, theta / Math.max(0.02, effectiveHalfBw));
    const effObliquity = 1 - mainWeight + mainWeight * Math.min(1, obliquityComp);
    const forwardField = apertureFactor * sidelobeTaper * effObliquity;

    // Tiny smooth floor near rear transition so backlobe merges continuously
    const rearBlend =
      theta > Math.PI * 0.45
        ? ((theta - Math.PI * 0.45) / (Math.PI * 0.1)) * 0.045
        : 0;
    return Math.max(0.008, Math.min(1, Math.max(forwardField, rearBlend)));
  }

  // Rear hemisphere: realistic waveguide/flange diffraction backlobe (~ -24..-27 dB)
  const backAngle = Math.PI - theta; // 0 directly behind horn
  const backLobe = 0.056 * Math.pow(Math.cos(backAngle * 0.9), 2) + 0.018 * Math.abs(Math.sin(backAngle * 3));
  return Math.max(0.01, Math.min(0.12, backLobe));
}

/**
 * Evaluates the relative power gain in dB (0 dB at boresight, clamped to [minDb, 0]).
 */
export function evaluateHornPatternDb(
  thetaRad: number,
  phiRad: number,
  beamwidthDeg: number,
  minDb = -30
): number {
  const field = evaluateHornPatternField(thetaRad, phiRad, beamwidthDeg);
  const db = 20 * Math.log10(Math.max(1e-5, field));
  return Math.max(minDb, Math.min(0, db));
}

/**
 * Converts relative dB gain (0..minDb) into a normalized 3D polar lobe radius in [0.03, 1.0]
 * using a logarithmic CST/HFSS-style dB scale with subtle power sharpening so the main lobe
 * stays sharply focused while sidelobes and nulls remain clearly sculpted.
 */
export function patternDbToNormalizedRadius(relDb: number, minDb = -30): number {
  const span = Math.max(1, -minDb);
  const t = Math.max(0, Math.min(1, (relDb - minDb) / span));
  return 0.03 + 0.97 * Math.pow(t, 1.32);
}

/**
 * Scientific RF heatmap colormap (0 dB crimson-coral -> -3 dB gold -> -10 dB emerald -> -18 dB sky -> -30 dB deep indigo).
 * Returns normalized RGB floats [r, g, b] in 0..1 suitable for Three.js BufferAttribute vertex colors.
 */
export function gainDbToHeatmapRgb(relDb: number, minDb = -30): [number, number, number] {
  const span = Math.max(1, -minDb);
  const t = Math.max(0, Math.min(1, (relDb - minDb) / span));

  // Color stops from t = 0 (minDb, null/backlobe) to t = 1 (0 dB, peak boresight)
  const stops: Array<{ t: number; rgb: [number, number, number] }> = [
    { t: 0.0, rgb: [0.18, 0.21, 0.56] }, // -30 dB: deep cobalt indigo
    { t: 0.35, rgb: [0.06, 0.65, 0.91] }, // -19.5 dB: electric sky cyan (sidelobes)
    { t: 0.65, rgb: [0.08, 0.78, 0.52] }, // -10.5 dB: vivid emerald
    { t: 0.87, rgb: [0.99, 0.76, 0.08] }, // -3.9 dB: amber gold (around -3 dB contour)
    { t: 1.0, rgb: [0.98, 0.26, 0.22] }, // 0 dB: radiant coral-crimson peak
  ];

  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (t >= a.t && t <= b.t) {
      const local = (t - a.t) / Math.max(1e-6, b.t - a.t);
      return [
        a.rgb[0] + (b.rgb[0] - a.rgb[0]) * local,
        a.rgb[1] + (b.rgb[1] - a.rgb[1]) * local,
        a.rgb[2] + (b.rgb[2] - a.rgb[2]) * local,
      ];
    }
  }
  return stops[stops.length - 1].rgb;
}

/**
 * Computes consistent 3D scene coordinates, visual scaling, and adaptive camera presets
 * so distances from 2 m up to 100+ m all look balanced, readable, and true to engineering geometry.
 */
export function compute3DBenchLayout(params: {
  distanceM: number;
  antennaHeightM: number;
  farFieldM: number;
  fresnelRadiusM: number;
  cloudThicknessM: number;
  cloudWidthM: number;
}): Bench3DLayout {
  const safeDist = Math.max(1, Math.min(500, params.distanceM));
  const safeHeight = Math.max(0.4, Math.min(12, params.antennaHeightM));

  // True 1:1 physical meters up to 24 m; gentle logarithmic compression beyond 24 m
  // so 50 m and 100 m experiments remain cleanly legible without turning horns into specks.
  const sceneSpan =
    safeDist <= 24 ? safeDist : 24 + Math.log2(1 + (safeDist - 24) / 8) * 7.5;
  const distScale = sceneSpan / safeDist;

  const txX = -sceneSpan / 2;
  const rxX = sceneSpan / 2;

  // Keep true antenna height at <=24 m; gently preserve proportions at huge ranges
  const antennaY = Math.max(0.75, Math.min(6.0, safeHeight * Math.max(0.75, Math.min(1.0, distScale * 1.15))));

  // Subtle hardware readability scaling on long outdoor spans (1.0x at <=10 m, ~1.35x at 15 m, max 1.85x)
  const hardwareScale = Math.max(1.0, Math.min(1.85, sceneSpan / 11));

  // Cloud dimensions mapped onto scene coordinates and safely bounded between TX and RX apertures
  const cloudVisualThickness = Math.max(
    0.55,
    Math.min(sceneSpan * 0.42, params.cloudThicknessM * distScale)
  );
  const cloudVisualWidth = Math.max(
    1.1,
    Math.min(sceneSpan * 0.65, params.cloudWidthM * Math.max(0.6, distScale))
  );
  const cloudVisualHeight = Math.max(
    1.4,
    Math.min(antennaY * 1.55, Math.max(params.fresnelRadiusM * 2.4, cloudVisualWidth * 0.75))
  );

  // 1st Fresnel zone radius at midpoint (clamped gently so tiny high-GHz Fresnel zones remain visible)
  const fresnelVisualRadius = Math.max(
    0.26,
    Math.min(antennaY * 0.96, params.fresnelRadiusM * Math.max(0.7, distScale))
  );

  // Far-field gate position measured from TX horn along +X
  const farFieldDistVisual = params.farFieldM * distScale;
  const farFieldVisibleInSpan = farFieldDistVisual > 0.6 && farFieldDistVisual < sceneSpan - 0.5;
  const farFieldVisualX = txX + Math.min(sceneSpan * 0.92, Math.max(0.9, farFieldDistVisual));

  // 3D radiation pattern lobe radius: generously sized so main lobe & sidelobes command attention
  const patternRadius = Math.max(1.6, Math.min(sceneSpan * 0.36, 5.2));

  const overviewDist = Math.max(10.8, sceneSpan * 1.02);
  const cameraPresets: Record<CameraPresetKey, CameraPresetConfig> = {
    overview: {
      position: {
        x: sceneSpan * 0.04,
        y: antennaY + sceneSpan * 0.27 + 1.35,
        z: overviewDist,
      },
      target: {
        x: 0,
        y: antennaY * 0.85,
        z: 0.15,
      },
    },
    side: {
      position: {
        x: 0,
        y: antennaY + sceneSpan * 0.07 + 0.45,
        z: Math.max(10.5, sceneSpan * 1.04),
      },
      target: {
        x: 0,
        y: antennaY * 0.78,
        z: 0,
      },
    },
    top: {
      position: {
        x: 0,
        y: Math.max(11.0, sceneSpan * 0.96),
        z: sceneSpan * 0.16,
      },
      target: {
        x: 0,
        y: antennaY * 0.45,
        z: 0,
      },
    },
    tx_horn: {
      position: {
        x: txX + 2.75 * hardwareScale + 1.35,
        y: antennaY + 1.15 * hardwareScale + 0.25,
        z: 3.35 * hardwareScale + 1.3,
      },
      target: {
        x: txX + 0.55 * hardwareScale,
        y: antennaY * 0.86,
        z: 0.2,
      },
    },
    cloud: {
      position: {
        x: sceneSpan * 0.18 + cloudVisualThickness * 0.8,
        y: antennaY + 1.15,
        z: Math.max(4.0, cloudVisualWidth * 1.5 + 1.6),
      },
      target: {
        x: 0,
        y: antennaY * 0.92,
        z: 0,
      },
    },
  };

  return {
    sceneSpan,
    txX,
    rxX,
    antennaY,
    hardwareScale,
    cloudVisualThickness,
    cloudVisualWidth,
    cloudVisualHeight,
    fresnelVisualRadius,
    farFieldVisualX,
    farFieldVisibleInSpan,
    patternRadius,
    cameraPresets,
  };
}
