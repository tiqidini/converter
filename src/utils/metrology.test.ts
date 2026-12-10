import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertAllPowerUnits,
  convertDbToPercentError,
  convertPercentToDbError,
  calculateRssUncertainty,
  calculateVswrMetrics,
  calculateSParameters,
  calculateRfLink,
  calculateAntennaField,
  calculatePulseMetrics,
  formatMetrologyNumber,
  formatMetricWithPrefix,
} from './metrology';
import {
  calculateGraphiteBench,
  benchPowerToDbm,
  dbmToBenchPower,
  getP623AGainDbi,
  HORN_PRESETS,
} from './rfBench';
import {
  classifyRfPowerLevel,
  calculateRssVarianceShares,
  sampleStandingWaveEnvelope,
  classifyEmcFieldLevel,
} from './visualizations';
import {
  parseLocaleNumber,
  stepNumericString,
  toggleNumericSign,
} from './inputHelpers';
import { parseMathTokens, mathToPlainText } from './mathFormat';
import {
  evaluateHornPatternDb,
  evaluateHornPatternField,
  patternDbToNormalizedRadius,
  gainDbToHeatmapRgb,
  compute3DBenchLayout,
} from './radiationPattern3d';

function assertApprox(actual: number, expected: number, tolerance = 1e-3) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `Expected ${actual} to be within ${tolerance} of ${expected}`
  );
}

test('0 dBm at 50 Ohm equals 1 mW, 0.2236 V rms, 106.99 dBuV', () => {
  const res = convertAllPowerUnits(0, 'dbm', 50);
  assert.ok(res);
  assertApprox(res.mw, 1, 1e-6);
  assertApprox(res.w, 0.001, 1e-9);
  assertApprox(res.dbw, -30, 1e-6);
  assertApprox(res.v_rms, Math.sqrt(0.05), 1e-6);
  assertApprox(res.dbuv, 106.9897, 1e-3);
  assertApprox(res.ma_rms, Math.sqrt(0.001 / 50) * 1000, 1e-4);
});

test('30 dBm at 50 Ohm equals 1 W, 1000 mW, 1e6 uW, 7.0711 V rms', () => {
  const res = convertAllPowerUnits(30, 'dbm', 50);
  assert.ok(res);
  assertApprox(res.w, 1, 1e-6);
  assertApprox(res.mw, 1000, 1e-4);
  assertApprox(res.uw, 1_000_000, 1e-1);
  assertApprox(res.v_rms, Math.sqrt(50), 1e-4);
});

test('30 dBm at 75 Ohm scales RMS voltage properly', () => {
  const res = convertAllPowerUnits(30, 'dbm', 75);
  assert.ok(res);
  assertApprox(res.v_rms, Math.sqrt(75), 1e-4);
});

test('rejects zero or negative linear power values', () => {
  assert.equal(convertAllPowerUnits(0, 'mw', 50), null);
  assert.equal(convertAllPowerUnits(-5, 'v_rms', 50), null);
});

test('dB to percent error for power and voltage modes', () => {
  const pwr = convertDbToPercentError(3.0103, 'power');
  assert.ok(pwr);
  assertApprox(pwr.upperPercent, 100, 0.05);
  assertApprox(pwr.lowerPercent, -50, 0.05);

  const volt = convertDbToPercentError(6.0206, 'voltage');
  assert.ok(volt);
  assertApprox(volt.upperRatio, 2, 1e-3);
  assertApprox(volt.lowerRatio, 0.5, 1e-3);

  const back = convertPercentToDbError(10, 'power');
  assert.ok(back);
  assertApprox(back.plusDb, 0.4139, 1e-3);
  assertApprox(back.minusDb ?? 0, -0.4576, 1e-3);
});

test('RSS uncertainty budget calculates combined and expanded uncertainty', () => {
  const u = calculateRssUncertainty([3, 4], 2);
  assert.ok(u);
  assertApprox(u.combinedPercent, 5, 1e-6);
  assertApprox(u.expandedPercent, 10, 1e-6);
  assertApprox(u.expandedDbPower, 10 * Math.log10(1.1), 1e-4);
});

test('VSWR 1.5 yields Gamma 0.2, RL 13.979 dB, 4% reflected, 0.177 dB mismatch loss', () => {
  const m = calculateVswrMetrics(1.5, 'vswr', 1.2);
  assert.ok(m);
  assertApprox(m.gamma, 0.2, 1e-6);
  assertApprox(m.returnLossDb, 13.9794, 1e-3);
  assertApprox(m.reflectedPowerPct, 4, 1e-5);
  assertApprox(m.transmittedPowerPct, 96, 1e-5);
  assertApprox(m.mismatchLossDb, 0.1773, 1e-3);
  assert.equal(m.qualityTier, 'good');
  assert.ok(m.mismatchUncertaintyUpperDb && m.mismatchUncertaintyUpperDb > 0);
});

test('Friis FSPL at 1000 MHz and 1 km is ~92.45 dB', () => {
  const link = calculateRfLink({
    freqMhz: 1000,
    distanceKm: 1,
    txPowerDbm: 30,
    txCableLossDb: 1,
    txGainDbi: 10,
    rxGainDbi: 10,
    rxCableLossDb: 1,
    apertureMeters: 0.6,
  });
  assert.ok(link);
  assertApprox(link.wavelengthM, 0.29979, 1e-4);
  assertApprox(link.fsplDb, 92.448, 0.02);
  assertApprox(link.eirpDbm, 39, 1e-6);
  assertApprox(link.rxPowerDbm, 39 - link.fsplDb + 10 - 1, 1e-4);
});

test('Antenna factor at 100 MHz and 0 dBi is ~10.21 dB/m', () => {
  const af = calculateAntennaField(100, 0, 'gain_dbi', 60, 50);
  assert.ok(af);
  assertApprox(af.antennaFactorDbPerM, 10.21, 0.05);
  assertApprox(af.fieldStrengthDbuvPerM, 60 + af.antennaFactorDbPerM, 1e-6);
});

test('Pulse metrics for 10 V video pulse, 1 us width, 10 us period, 50 Ohm', () => {
  const p = calculatePulseMetrics({
    peakVoltageV: 10,
    pulseWidthUs: 1,
    periodUs: 10,
    impedanceOhm: 50,
    riseTimeNs: 3.5,
    scopeRiseTimeNs: 1.0,
    signalType: 'video',
  });
  assert.ok(p);
  assertApprox(p.dutyCyclePct, 10, 1e-6);
  assertApprox(p.dutyFactorQ, 10, 1e-6);
  assertApprox(p.dutyCycleDb, -10, 1e-6);
  assertApprox(p.avgVoltageV, 1, 1e-6);
  assertApprox(p.rmsVoltageV, Math.sqrt(10), 1e-4);
  assertApprox(p.peakPowerW, 2, 1e-6);
  assertApprox(p.avgPowerW, 0.2, 1e-6);
  assertApprox(p.pulseEnergyJ, 2e-6, 1e-9);
  assertApprox(p.signalBandwidthMhz, 100, 1e-3);
  assertApprox(p.correctedRiseTimeNs ?? 0, Math.sqrt(3.5 * 3.5 - 1), 1e-4);
});

test('RF modulated pulse halves envelope power relative to video pulse', () => {
  const rf = calculatePulseMetrics({
    peakVoltageV: 10,
    pulseWidthUs: 1,
    periodUs: 10,
    impedanceOhm: 50,
    riseTimeNs: 3.5,
    scopeRiseTimeNs: 0,
    signalType: 'rf',
  });
  assert.ok(rf);
  assertApprox(rf.peakPowerW, 1, 1e-6);
  assertApprox(rf.avgPowerW, 0.1, 1e-6);
});

test('RF power level classifier picks nearest benchmark and delta accurately', () => {
  const ref = classifyRfPowerLevel(2);
  assert.equal(ref.nearestBenchmark.dbm, 0);
  assertApprox(ref.deltaFromNearestDb, 2, 1e-6);

  const high = classifyRfPowerLevel(45);
  assert.equal(high.nearestBenchmark.dbm, 43);
  assert.equal(high.tone, 'rose');
});

test('RSS variance shares sum to 100% proportionally to squares', () => {
  const shares = calculateRssVarianceShares([
    { id: 'u1', label: 'u1', valuePct: 3 },
    { id: 'u2', label: 'u2', valuePct: 4 },
  ]);
  assertApprox(shares[0].varianceSharePct, 36, 1e-6);
  assertApprox(shares[1].varianceSharePct, 64, 1e-6);
});

test('Standing wave envelope preserves Vmax/Vmin = VSWR', () => {
  // Gamma = 0.2 -> VSWR = 1.5 -> Vmin/Vmax = 1 / 1.5 = 0.6667
  const pts = sampleStandingWaveEnvelope(0.2, 80);
  const maxV = Math.max(...pts.map((p) => p.voltageNorm));
  const minV = Math.min(...pts.map((p) => p.voltageNorm));
  assertApprox(maxV, 1, 1e-4);
  assertApprox(maxV / minV, 1.5, 1e-3);
});

test('EMC field classifier distinguishes CISPR B and high immunity levels', () => {
  assert.equal(classifyEmcFieldLevel(35).tone, 'emerald');
  assert.equal(classifyEmcFieldLevel(135).tone, 'rose');
});

test('parseLocaleNumber handles commas, dots, spaces, and invalid tokens', () => {
  assertApprox(parseLocaleNumber(' -12,35 '), -12.35, 1e-9);
  assertApprox(parseLocaleNumber('1 250,5'), 1250.5, 1e-9);
  assertApprox(parseLocaleNumber('3.1415'), 3.1415, 1e-9);
  assert.ok(Number.isNaN(parseLocaleNumber('')));
  assert.ok(Number.isNaN(parseLocaleNumber('-')));
  assert.ok(Number.isNaN(parseLocaleNumber('abc')));
});

test('stepNumericString steps cleanly without floating-point drift and respects bounds', () => {
  assert.equal(stepNumericString('0.1', 0.2), '0.3');
  assert.equal(stepNumericString('1,5', -0.05, { min: 1 }), '1.45');
  assert.equal(stepNumericString('1.02', -0.05, { min: 1 }), '1');
  assert.equal(stepNumericString('0.98', 0.05, { max: 0.999 }), '0.999');
  assert.equal(stepNumericString('-0.1', 0.1), '0');
});

test('toggleNumericSign flips sign cleanly on mobile inputs', () => {
  assert.equal(toggleNumericSign('10'), '-10');
  assert.equal(toggleNumericSign('-10'), '10');
  assert.equal(toggleNumericSign('0'), '-');
  assert.equal(toggleNumericSign(''), '-');
  assert.equal(toggleNumericSign('-'), '');
});

test('parseMathTokens converts underscores, exponents, scientific notation, and Unicode scripts cleanly', () => {
  assert.deepEqual(parseMathTokens('u_c, t_r, U_СКЗ, G_диполь'), [
    { type: 'text', content: 'u' },
    { type: 'sub', content: 'c' },
    { type: 'text', content: ', t' },
    { type: 'sub', content: 'r' },
    { type: 'text', content: ', U' },
    { type: 'sub', content: 'СКЗ' },
    { type: 'text', content: ', G' },
    { type: 'sub', content: 'диполь' },
  ]);

  // Combined subscript + superscript (both U²_СКЗ and U_{СКЗ}^2)
  assert.deepEqual(parseMathTokens('P = U_{СКЗ}^2 / Z_0'), [
    { type: 'text', content: 'P = U' },
    { type: 'sub', content: 'СКЗ' },
    { type: 'sup', content: '2' },
    { type: 'text', content: ' / Z' },
    { type: 'sub', content: '0' },
  ]);
  assert.deepEqual(parseMathTokens('U²_СКЗ'), [
    { type: 'text', content: 'U' },
    { type: 'sub', content: 'СКЗ' },
    { type: 'sup', content: '2' },
  ]);

  // Scientific notation 1,000e-6 -> 1,000 × 10^-6
  assert.deepEqual(parseMathTokens('1,000e-6'), [
    { type: 'text', content: '1,000 × 10' },
    { type: 'sup', content: '−6' },
  ]);

  // Complex parenthesized & braced exponents
  assert.deepEqual(parseMathTokens('10^((P(дБм) − 30) / 10)'), [
    { type: 'text', content: '10' },
    { type: 'sup', content: '(P(дБм) − 30) / 10' },
  ]);
  assert.deepEqual(parseMathTokens('1,380 649 × 10^{-23}'), [
    { type: 'text', content: '1,380 649 × 10' },
    { type: 'sup', content: '−23' },
  ]);

  // Unicode superscripts & subscripts normalized
  assert.deepEqual(parseMathTokens('uᵢ² / u_c²'), [
    { type: 'text', content: 'u' },
    { type: 'sub', content: 'i' },
    { type: 'sup', content: '2' },
    { type: 'text', content: ' / u' },
    { type: 'sub', content: 'c' },
    { type: 'sup', content: '2' },
  ]);

  assert.equal(mathToPlainText('U_{СКЗ}^2'), 'U СКЗ^2');
});

test('formatMetrologyNumber and formatMetricWithPrefix never output raw e-/e+ notation', () => {
  const microKw = formatMetrologyNumber(1e-6, 6);
  assert.equal(microKw, '1,000 × 10⁻⁶');
  assert.ok(!/[eE][+-]/.test(microKw));

  const huge = formatMetrologyNumber(2.5e9, 4);
  assert.equal(huge, '2,500 × 10⁹');
  assert.ok(!/[eE][+-]/.test(huge));

  const tinyPrefix = formatMetricWithPrefix(1e-15, 'Вт');
  assert.equal(tinyPrefix.formatted, '1,00 × 10⁻¹⁵');
  assert.equal(tinyPrefix.unit, 'Вт');
});

test('2-port S-parameters compute passive power balance, VSWR, and reciprocity accurately', () => {
  // 6 dB attenuator with -20 dB return loss on both ports
  const att = calculateSParameters({ s11Db: -20, s21Db: -6.0206, s12Db: -6.0206, s22Db: -20 });
  assert.ok(att);
  assertApprox(att.s11Mag, 0.1, 1e-4);
  assertApprox(att.vswrIn, 1.2222, 1e-3);
  assertApprox(att.reflectedPowerPct, 1, 1e-3);
  assertApprox(att.transmittedPowerPct, 25, 0.05);
  assertApprox(att.absorbedPowerPct, 74, 0.05);
  assertApprox(att.reflectedPowerPct + att.transmittedPowerPct + att.absorbedPowerPct, 100, 1e-4);
  assert.equal(att.isReciprocal, true);
  assert.equal(att.isActive, false);

  // Active amplifier: S21 = +15 dB, S12 = -35 dB
  const amp = calculateSParameters({ s11Db: -14, s21Db: 15, s12Db: -35, s22Db: -16 });
  assert.ok(amp);
  assert.equal(amp.isActive, true);
  assert.equal(amp.isReciprocal, false);
  assertApprox(amp.reverseIsolationDb, 35, 1e-6);

  // Rejects positive passive S11
  assert.equal(calculateSParameters({ s11Db: 1, s21Db: -3, s12Db: -3, s22Db: -15 }), null);
});

test('Graphite dust cloud bench computes far-field, Fresnel zone, attenuation, and measure mode ΔS21', () => {
  // 10 GHz (lambda ≈ 0.03 m), D = 12 cm -> R_ff = 2 * 0.12^2 / 0.02998 ≈ 0.9607 m
  const est = calculateGraphiteBench({
    mode: 'estimate',
    freqGhz: 10,
    genPowerDbm: 10,
    txGainDbi: 15,
    rxGainDbi: 15,
    hornApertureCm: 12,
    antennaHeightM: 1.5,
    txCableLossDb: 1.5,
    rxCableLossDb: 1.5,
    hornVswr: 1.3,
    distanceM: 2.0,
    detectorType: 'receiver',
    detectorNoiseFloorDbm: -115,
    detectorMaxInputDbm: 0,
    requiredDynamicMarginDb: 25,
    cloudThicknessM: 0.8,
    cloudWidthM: 1.0,
    dustConcentrationGm3: 20,
    dustRegime: 'coarse_flakes',
    customAlphaDbPerM: 5,
    measuredBaselineDbm: -22,
    measuredCloudDbm: -34,
  });
  assert.ok(est);
  assertApprox(est.wavelengthCm, 2.9979, 1e-3);
  assertApprox(est.farFieldM, 0.9607, 1e-2);
  assert.equal(est.isFarField, true);
  assertApprox(est.fresnelRadiusM, 0.5 * Math.sqrt(est.wavelengthM * 2.0), 1e-4);
  assert.ok(est.cloudAttenuationDb > 0);
  assert.ok(est.penetrationPct > 0 && est.penetrationPct < 100);
  assertApprox(est.penetrationPct + est.blockedPct, 100, 1e-6);
  assert.equal(est.detectorVerdict, 'optimal');

  // Measure mode: P0 = -22 dBm, P1 = -34 dBm, thickness = 0.8 m -> A = 12 dB, alpha = 15 dB/m
  const meas = calculateGraphiteBench({
    mode: 'measure',
    freqGhz: 10,
    genPowerDbm: 10,
    txGainDbi: 15,
    rxGainDbi: 15,
    hornApertureCm: 12,
    antennaHeightM: 1.5,
    txCableLossDb: 1.5,
    rxCableLossDb: 1.5,
    hornVswr: 1.3,
    distanceM: 2.0,
    detectorType: 'power_meter',
    detectorNoiseFloorDbm: -65,
    detectorMaxInputDbm: 20,
    requiredDynamicMarginDb: 25,
    cloudThicknessM: 0.8,
    cloudWidthM: 1.0,
    dustConcentrationGm3: 20,
    dustRegime: 'coarse_flakes',
    customAlphaDbPerM: 5,
    measuredBaselineDbm: -22,
    measuredCloudDbm: -34,
  });
  assert.ok(meas);
  assertApprox(meas.cloudAttenuationDb, 12, 1e-6);
  assertApprox(meas.specificAlphaDbPerM, 15, 1e-6);
  assertApprox(meas.penetrationPct, 6.3096, 1e-2);
});

test('P6-23A horn preset, power unit conversions (W/mW/uW/dBm), and >10 m ground height geometry work accurately', () => {
  // Power conversions for Soviet microwave generators & wattmeters
  assertApprox(benchPowerToDbm(10, 'mw'), 10, 1e-6);
  assertApprox(benchPowerToDbm(1, 'w'), 30, 1e-6);
  assertApprox(benchPowerToDbm(100, 'uw'), -10, 1e-6);
  assertApprox(benchPowerToDbm(-25, 'dbm'), -25, 1e-6);
  assert.ok(Number.isNaN(benchPowerToDbm(0, 'mw')));
  assertApprox(dbmToBenchPower(20, 'mw'), 100, 1e-4);
  assertApprox(dbmToBenchPower(30, 'w'), 1, 1e-6);

  // P6-23A gain rises with frequency across 1–12 GHz
  const g24 = getP623AGainDbi(2.4);
  const g10 = getP623AGainDbi(10);
  assert.ok(g24 > 9 && g24 < 14);
  assert.ok(g10 > g24 && g10 <= 21);

  // 15 m range, h = 1.5 m above ground, P6-23A (D = 42.5 cm) at 10 GHz
  const longRange = calculateGraphiteBench({
    mode: 'estimate',
    freqGhz: 10,
    genPowerDbm: benchPowerToDbm(10, 'mw'),
    txGainDbi: g10,
    rxGainDbi: g10,
    hornApertureCm: HORN_PRESETS.p6_23a.apertureCm,
    antennaHeightM: 1.5,
    txCableLossDb: 1.5,
    rxCableLossDb: 1.5,
    hornVswr: HORN_PRESETS.p6_23a.vswr,
    distanceM: 15,
    detectorType: 'receiver',
    detectorNoiseFloorDbm: -115,
    detectorMaxInputDbm: 0,
    requiredDynamicMarginDb: 30,
    cloudThicknessM: 1.0,
    cloudWidthM: 2.5,
    dustConcentrationGm3: 80,
    dustRegime: 'coarse_flakes',
    customAlphaDbPerM: 15,
    measuredBaselineDbm: -28,
    measuredCloudDbm: -41,
  });
  assert.ok(longRange);
  // Far-field for D = 42.5 cm at 10 GHz is ~12.05 m -> 15 m is safely in far-field
  assertApprox(longRange.farFieldM, 12.05, 0.1);
  assert.equal(longRange.isFarField, true);
  assert.equal(longRange.groundClearanceSafe, true);
  // Grazing angle atan(2*1.5 / 15) = atan(0.2) ≈ 11.31 deg
  assertApprox(longRange.groundGrazingAngleDeg, 11.31, 0.05);
  assert.equal(longRange.groundReflectionInMainLobe, false);
  assert.ok(longRange.recommendedMaxDistM > 50);
});

test('3D horn radiation pattern hits 0 dB on-axis, -3 dB at half beamwidth, and forms lower sidelobes/backlobe', () => {
  const bw = 20; // 20 deg -3 dB beamwidth -> half beamwidth = 10 deg
  assertApprox(evaluateHornPatternField(0, 0, bw), 1.0, 1e-6);
  assertApprox(evaluateHornPatternDb(0, 0, bw), 0.0, 1e-4);

  // At phi = PI/4 (average E/H plane), theta = bw / 2 should be -3.01 dB
  const halfBwRad = ((bw / 2) * Math.PI) / 180;
  const dbAt3dB = evaluateHornPatternDb(halfBwRad, Math.PI / 4, bw);
  assertApprox(dbAt3dB, -3.01, 0.25);

  // Sidelobe region & backlobe must be substantially lower than boresight
  const dbSide = evaluateHornPatternDb((35 * Math.PI) / 180, Math.PI / 4, bw);
  const dbBack = evaluateHornPatternDb(Math.PI, 0, bw);
  assert.ok(dbSide < -10 && dbSide >= -30, `Expected sidelobe < -10 dB, got ${dbSide}`);
  assert.ok(dbBack < -20 && dbBack >= -30, `Expected backlobe < -20 dB, got ${dbBack}`);

  // Normalized radius and heatmap RGB bounds
  assertApprox(patternDbToNormalizedRadius(0, -30), 1.0, 1e-6);
  assertApprox(patternDbToNormalizedRadius(-30, -30), 0.03, 1e-6);
  const [rPeak, gPeak, bPeak] = gainDbToHeatmapRgb(0, -30);
  const [rLow, , bLow] = gainDbToHeatmapRgb(-30, -30);
  assert.ok(rPeak > 0.9 && gPeak < 0.4 && bPeak < 0.4);
  assert.ok(bLow > rLow);
});

test('3D bench layout preserves 1:1 span at 15 m, handles 50 m cleanly, and builds valid camera presets', () => {
  const layout15 = compute3DBenchLayout({
    distanceM: 15,
    antennaHeightM: 1.5,
    farFieldM: 12.05,
    fresnelRadiusM: 0.335,
    cloudThicknessM: 1.0,
    cloudWidthM: 2.5,
  });
  assertApprox(layout15.sceneSpan, 15, 1e-6);
  assertApprox(layout15.txX, -7.5, 1e-6);
  assertApprox(layout15.rxX, 7.5, 1e-6);
  assertApprox(layout15.antennaY, 1.5, 1e-6);
  assert.ok(layout15.patternRadius > 1.5 && layout15.patternRadius <= 5.5);
  assert.ok(layout15.cameraPresets.overview.position.z > 6);
  assert.ok(layout15.cameraPresets.top.position.y > 8);

  const layout50 = compute3DBenchLayout({
    distanceM: 50,
    antennaHeightM: 1.5,
    farFieldM: 12.05,
    fresnelRadiusM: 0.61,
    cloudThicknessM: 2.0,
    cloudWidthM: 4.0,
  });
  assert.ok(layout50.sceneSpan > 24 && layout50.sceneSpan < 50);
  assert.ok(layout50.hardwareScale <= 1.85);
});





