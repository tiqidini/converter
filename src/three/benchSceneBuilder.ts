import * as THREE from 'three';
import { DetectorType, GraphiteBenchResult } from '../utils/rfBench';
import { formatMetricWithPrefix, formatMetrologyNumber, formatSignedDb } from '../utils/metrology';
import {
  Bench3DLayout,
  evaluateHornPatternDb,
  gainDbToHeatmapRgb,
  patternDbToNormalizedRadius,
} from '../utils/radiationPattern3d';

export interface BenchSceneParams {
  freqGhz: number;
  genPowerDbm: number;
  genPowerWatts: number;
  distanceM: number;
  antennaHeightM: number;
  hornModelLabel: string;
  txGainDbi: number;
  rxGainDbi: number;
  hornApertureCm: number;
  cloudThicknessM: number;
  cloudWidthM: number;
  detectorType: DetectorType;
  result: GraphiteBenchResult;
  lang: 'uk' | 'ru';
  maxAnisotropy: number;
}

export interface DynamicBenchHandles {
  root: THREE.Group;
  radiationGroup: THREE.Group;
  fresnelGroup: THREE.Group;
  wavesGroup: THREE.Group;
  reflectionGroup: THREE.Group;
  farFieldGroup: THREE.Group;
  labelsGroup: THREE.Group;
  updateAnimation: (elapsedSec: number) => void;
}

/**
 * Recursively disposes geometries, materials, and attached textures inside an Object3D subtree.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
    if (mat) {
      const list = Array.isArray(mat) ? mat : [mat];
      for (const m of list) {
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) std.map.dispose();
        if (std.emissiveMap) std.emissiveMap.dispose();
        if (std.roughnessMap) std.roughnessMap.dispose();
        if (std.alphaMap) std.alphaMap.dispose();
        m.dispose();
      }
    }
  });
}

/**
 * Generates a high-contrast procedural ground range texture (dark tarmac/range floor + metric grid).
 */
export function createRangeGroundTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0e1726';
    ctx.fillRect(0, 0, size, size);

    // Subtle procedural asphalt/soil grain
    for (let i = 0; i < 1600; i++) {
      const a = Math.sin(i * 12.9898) * 43758.5453;
      const b = Math.sin((i + 37) * 78.233) * 19341.123;
      const x = (a - Math.floor(a)) * size;
      const y = (b - Math.floor(b)) * size;
      const shade = i % 2 === 0 ? 'rgba(148,163,184,0.035)' : 'rgba(2,6,23,0.12)';
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, 3, 3);
    }

    // Minor 1m grid (4 subdivisions per tile)
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)';
    ctx.lineWidth = 1;
    const step = size / 4;
    for (let i = 1; i < 4; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // Major 4m tile border grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size - 2, size - 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

/**
 * Generates a crisp floating 3D callout sprite (CanvasTexture) with high-contrast badge styling.
 */
function createCalloutSprite(
  title: string,
  subtitle: string,
  accentHex: string,
  maxAnisotropy: number,
  worldWidth = 2.15
): THREE.Sprite {
  const w = 512;
  const h = 148;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    // Rounded dark glass card (opaque/solid fill — clean legibility over any 3D geometry)
    const r = 20;
    ctx.beginPath();
    ctx.moveTo(r + 6, 8);
    ctx.lineTo(w - r - 6, 8);
    ctx.quadraticCurveTo(w - 6, 8, w - 6, r + 8);
    ctx.lineTo(w - 6, h - r - 8);
    ctx.quadraticCurveTo(w - 6, h - 8, w - r - 6, h - 8);
    ctx.lineTo(r + 6, h - 8);
    ctx.quadraticCurveTo(6, h - 8, 6, h - r - 8);
    ctx.lineTo(6, r + 8);
    ctx.quadraticCurveTo(6, 8, r + 6, 8);
    ctx.closePath();

    ctx.fillStyle = 'rgba(10, 17, 32, 0.92)';
    ctx.fill();
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Accent top bar
    ctx.fillStyle = accentHex;
    ctx.fillRect(28, 22, 10, h - 44);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 32px Inter, system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 54, 54);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(subtitle, 54, 100);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, maxAnisotropy);
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(worldWidth, worldWidth * (h / w), 1);
  return sprite;
}

/**
 * Generates a realistic illuminated front faceplate CanvasTexture for the RF Generator or Receiver/Wattmeter.
 */
function createInstrumentFaceTexture(
  kind: 'generator' | 'detector',
  params: BenchSceneParams
): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Anodized dark slate instrument panel background
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, h);

    // Subtle metallic border bezel
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    // Recessed OLED/VFD screen on left 64%
    ctx.fillStyle = '#07131e';
    ctx.fillRect(22, 24, 316, 156);
    ctx.strokeStyle = kind === 'generator' ? '#38bdf8' : '#34d399';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 24, 316, 156);

    const uk = params.lang === 'uk';
    if (kind === 'generator') {
      const genLin = formatMetricWithPrefix(params.genPowerWatts, 'Вт');
      ctx.fillStyle = '#7dd3fc';
      ctx.font = '700 20px Inter, system-ui, sans-serif';
      ctx.fillText(uk ? 'ГЕНЕРАТОР ВЧ · 50 Ом' : 'ГЕНЕРАТОР ВЧ · 50 Ом', 36, 54);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 34px ui-monospace, monospace';
      ctx.fillText(`${formatMetrologyNumber(params.freqGhz, 2)} ГГц`, 36, 102);

      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 26px ui-monospace, monospace';
      ctx.fillText(`${formatSignedDb(params.genPowerDbm, 1)} дБм`, 36, 142);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 18px ui-monospace, monospace';
      ctx.fillText(`(${genLin.formatted} ${genLin.unit})`, 196, 142);

      // RF ON static indicator block
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(24, 198, 124, 34);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 18px Inter, system-ui, sans-serif';
      ctx.fillText('RF OUTPUT', 36, 221);
    } else {
      const rxLin = formatMetricWithPrefix(params.result.cloudRxWatts, 'Вт');
      const title =
        params.detectorType === 'power_meter'
          ? uk
            ? 'ВАТМЕТР ВЧ · 50 Ом'
            : 'ВАТТМЕТР ВЧ · 50 Ом'
          : uk
            ? 'ПРИЙМАЧ ВЧ · 50 Ом'
            : 'ПРИЁМНИК ВЧ · 50 Ом';

      ctx.fillStyle = '#6ee7b7';
      ctx.font = '700 19px Inter, system-ui, sans-serif';
      ctx.fillText(title, 36, 52);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 30px ui-monospace, monospace';
      ctx.fillText(`P₁: ${formatSignedDb(params.result.cloudRxDbm, 1)} дБм`, 36, 98);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 18px ui-monospace, monospace';
      ctx.fillText(`P₀: ${formatSignedDb(params.result.baselineRxDbm, 1)} дБм`, 36, 130);
      ctx.fillText(`${rxLin.formatted} ${rxLin.unit}`, 36, 158);

      // Signal bar meter
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(24, 198, 312, 24);
      const fillFrac = Math.max(0.08, Math.min(1, (params.result.cloudMarginDb + 5) / 65));
      ctx.fillStyle =
        params.result.detectorVerdict === 'optimal'
          ? '#10b981'
          : params.result.detectorVerdict === 'low_margin'
            ? '#f59e0b'
            : '#f43f5e';
      ctx.fillRect(28, 202, Math.round(304 * fillFrac), 16);
    }

    // Right-side dial markings around rotary knobs
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(424, 88, 42, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 14px ui-monospace, monospace';
    ctx.fillText('ATTEN', 402, 162);
    ctx.fillText('RF PORT', 392, 224);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, params.maxAnisotropy);
  return tex;
}

/**
 * Builds a hollow flared pyramidal horn geometry (4 tapered outer + inner walls)
 * facing +X, with its aperture centered at x = 0 and rear throat at x = -length.
 */
function createHollowPyramidalHornGeometry(
  throatW: number,
  throatH: number,
  mouthW: number,
  mouthH: number,
  length: number,
  wallThickness: number
): THREE.BufferGeometry {
  // Build 4 separate tapered trapezoidal wall slabs around the cavity for true hollow depth
  const positions: number[] = [];
  const indices: number[] = [];

  const pushBoxQuads = (pts: Array<[number, number, number]>) => {
    const base = positions.length / 3;
    for (const p of pts) positions.push(p[0], p[1], p[2]);
    // 8 corners: 0..3 rear (bl, br, tr, tl), 4..7 front (bl, br, tr, tl)
    const faces = [
      [0, 3, 2, 1], // rear
      [4, 5, 6, 7], // front
      [0, 1, 5, 4], // bottom
      [3, 7, 6, 2], // top
      [0, 4, 7, 3], // left
      [1, 2, 6, 5], // right
    ];
    for (const [a, b, c, d] of faces) {
      indices.push(base + a, base + b, base + c, base + a, base + c, base + d);
    }
  };

  const t = wallThickness;
  const rx = -length;
  const fx = 0;
  const rhw = throatW / 2;
  const rhh = throatH / 2;
  const fhw = mouthW / 2;
  const fhh = mouthH / 2;

  // Top wall
  pushBoxQuads([
    [rx, rhh, -rhw - t],
    [rx, rhh, rhw + t],
    [rx, rhh + t, rhw + t],
    [rx, rhh + t, -rhw - t],
    [fx, fhh, -fhw - t],
    [fx, fhh, fhw + t],
    [fx, fhh + t, fhw + t],
    [fx, fhh + t, -fhw - t],
  ]);

  // Bottom wall
  pushBoxQuads([
    [rx, -rhh - t, -rhw - t],
    [rx, -rhh - t, rhw + t],
    [rx, -rhh, rhw + t],
    [rx, -rhh, -rhw - t],
    [fx, -fhh - t, -fhw - t],
    [fx, -fhh - t, fhw + t],
    [fx, -fhh, fhw + t],
    [fx, -fhh, -fhw - t],
  ]);

  // Left wall (-Z)
  pushBoxQuads([
    [rx, -rhh, -rhw - t],
    [rx, -rhh, -rhw],
    [rx, rhh, -rhw],
    [rx, rhh, -rhw - t],
    [fx, -fhh, -fhw - t],
    [fx, -fhh, -fhw],
    [fx, fhh, -fhw],
    [fx, fhh, -fhw - t],
  ]);

  // Right wall (+Z)
  pushBoxQuads([
    [rx, -rhh, rhw],
    [rx, -rhh, rhw + t],
    [rx, rhh, rhw + t],
    [rx, rhh, rhw],
    [fx, -fhh, fhw],
    [fx, -fhh, fhw + t],
    [fx, fhh, fhw + t],
    [fx, fhh, fhw],
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a realistic multi-part Soviet П6-23А double-ridged horn antenna mounted on a heavy field tripod.
 * Bottom of tripod rubber feet sits flush at y = 0; horn aperture center sits at local (0, antennaY, 0), facing +X.
 */
function buildHornTripodAssembly(
  antennaY: number,
  apertureCm: number,
  hardwareScale: number,
  role: 'tx' | 'rx'
): { group: THREE.Group; rearPortLocal: THREE.Vector3 } {
  const group = new THREE.Group();

  // Base physical horn dimensions scaled gently for long-range legibility
  const mouthW = Math.max(0.24, Math.min(0.68, (apertureCm / 100) * hardwareScale));
  const mouthH = mouthW * 0.765; // П6-23А aspect ratio 32.5 / 42.5 cm
  const hornLen = mouthW * 1.28;
  const throatW = mouthW * 0.24;
  const throatH = mouthH * 0.28;
  const wallT = Math.max(0.014, mouthW * 0.036);

  // Materials — varied roughness/metalness so RoomEnvironment PMREM gives crisp highlights
  const oliveEnamelMat = new THREE.MeshStandardMaterial({
    color: role === 'tx' ? 0x4b5c58 : 0x455a56, // authentic Soviet instrument gray-olive
    roughness: 0.52,
    metalness: 0.34,
  });
  const innerAlumMat = new THREE.MeshStandardMaterial({
    color: 0xdbe3ec,
    roughness: 0.24,
    metalness: 0.86,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    roughness: 0.22,
    metalness: 0.92,
  });
  const darkAnodizedMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.65,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.3,
    metalness: 0.85,
  });
  const accentRingMat = new THREE.MeshStandardMaterial({
    color: role === 'tx' ? 0x38bdf8 : 0x34d399,
    emissive: role === 'tx' ? 0x0284c7 : 0x059669,
    emissiveIntensity: 0.55,
    roughness: 0.35,
    metalness: 0.2,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.9,
    metalness: 0.05,
  });

  // Horn sub-group centered at y = antennaY, aperture face at x = 0
  const hornGroup = new THREE.Group();
  hornGroup.position.set(0, antennaY, 0);
  group.add(hornGroup);

  // 1. Hollow flared pyramidal horn body
  const hornGeo = createHollowPyramidalHornGeometry(throatW, throatH, mouthW, mouthH, hornLen, wallT);
  const hornShell = new THREE.Mesh(hornGeo, oliveEnamelMat);
  hornShell.castShadow = true;
  hornShell.receiveShadow = true;
  hornGroup.add(hornShell);

  // 2. Reflective machined inner aperture liner trim (thin inner bevel)
  const linerGeo = createHollowPyramidalHornGeometry(
    throatW * 0.94,
    throatH * 0.94,
    mouthW * 0.98,
    mouthH * 0.98,
    hornLen * 0.96,
    wallT * 0.28
  );
  const linerMesh = new THREE.Mesh(linerGeo, innerAlumMat);
  hornGroup.add(linerMesh);

  // 3. Signature П6-23А internal double-ridge brass/copper broadband fins (top & bottom ridges)
  const ridgeShape = new THREE.Shape();
  ridgeShape.moveTo(-hornLen * 0.96, 0);
  ridgeShape.lineTo(-hornLen * 0.05, 0);
  ridgeShape.quadraticCurveTo(-hornLen * 0.36, mouthH * 0.26, -hornLen * 0.96, mouthH * 0.34);
  ridgeShape.closePath();

  const ridgeGeo = new THREE.ExtrudeGeometry(ridgeShape, {
    depth: Math.max(0.012, mouthW * 0.038),
    bevelEnabled: false,
  });
  ridgeGeo.translate(0, 0, -Math.max(0.012, mouthW * 0.038) / 2);

  const bottomRidge = new THREE.Mesh(ridgeGeo, brassMat);
  bottomRidge.position.set(0, -mouthH * 0.44, 0);
  hornGroup.add(bottomRidge);

  const topRidge = new THREE.Mesh(ridgeGeo, brassMat);
  topRidge.scale.y = -1;
  topRidge.position.set(0, mouthH * 0.44, 0);
  hornGroup.add(topRidge);

  // 4. Front aperture collar flange + subtle role accent stripe + corner bolts
  const flangeDepth = wallT * 1.3;
  const topBar = new THREE.Mesh(
    new THREE.BoxGeometry(flangeDepth, wallT * 1.4, mouthW + wallT * 3.4),
    steelMat
  );
  topBar.position.set(-flangeDepth * 0.4, mouthH / 2 + wallT * 0.9, 0);
  hornGroup.add(topBar);

  const botBar = topBar.clone();
  botBar.position.y = -(mouthH / 2 + wallT * 0.9);
  hornGroup.add(botBar);

  const leftBar = new THREE.Mesh(
    new THREE.BoxGeometry(flangeDepth, mouthH + wallT * 3.4, wallT * 1.4),
    steelMat
  );
  leftBar.position.set(-flangeDepth * 0.4, 0, -(mouthW / 2 + wallT * 0.9));
  hornGroup.add(leftBar);

  const rightBar = leftBar.clone();
  rightBar.position.z = mouthW / 2 + wallT * 0.9;
  hornGroup.add(rightBar);

  // Subtle role identification stripe around rear throat
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(hornLen * 0.09, throatH + wallT * 2.5, throatW + wallT * 2.5),
    accentRingMat
  );
  stripe.position.set(-hornLen * 0.88, 0, 0);
  hornGroup.add(stripe);

  // 5. Rear waveguide excitation chamber + 7/3.04 mm brass coaxial connector
  const wgLen = hornLen * 0.34;
  const wgBlock = new THREE.Mesh(
    new THREE.BoxGeometry(wgLen, throatH + wallT * 2.2, throatW + wallT * 2.2),
    oliveEnamelMat
  );
  wgBlock.position.set(-hornLen - wgLen / 2, 0, 0);
  wgBlock.castShadow = true;
  hornGroup.add(wgBlock);

  const coaxBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(throatH * 0.24, throatH * 0.24, wgLen * 0.55, 16),
    brassMat
  );
  coaxBarrel.rotation.z = Math.PI / 2;
  coaxBarrel.position.set(-hornLen - wgLen - wgLen * 0.22, 0, 0);
  hornGroup.add(coaxBarrel);

  const coaxNut = new THREE.Mesh(
    new THREE.CylinderGeometry(throatH * 0.33, throatH * 0.33, wgLen * 0.2, 6),
    steelMat
  );
  coaxNut.rotation.z = Math.PI / 2;
  coaxNut.position.set(-hornLen - wgLen - wgLen * 0.08, 0, 0);
  hornGroup.add(coaxNut);

  const rearPortLocal = new THREE.Vector3(-hornLen - wgLen - wgLen * 0.48, antennaY, 0);

  // 6. Azimuth/Elevation Yoke Mount gripping the horn CG
  const mountX = -hornLen * 0.62;
  const yokeW = mouthW * 0.64;
  const yokeDrop = mouthH * 0.48 + 0.08;

  const yokeBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.08 * hardwareScale, 0.045 * hardwareScale, yokeW),
    darkAnodizedMat
  );
  yokeBase.position.set(mountX, -yokeDrop, 0);
  hornGroup.add(yokeBase);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.06 * hardwareScale, yokeDrop, 0.032 * hardwareScale),
      darkAnodizedMat
    );
    arm.position.set(mountX, -yokeDrop / 2, side * (yokeW / 2 - 0.015));
    hornGroup.add(arm);

    const knob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032 * hardwareScale, 0.032 * hardwareScale, 0.04 * hardwareScale, 12),
      steelMat
    );
    knob.rotation.x = Math.PI / 2;
    knob.position.set(mountX, -0.02, side * (yokeW / 2 + 0.022));
    hornGroup.add(knob);
  }

  // 7. Heavy-Duty Telescopic Field Tripod grounded cleanly at y = 0
  const mastTopY = antennaY - yokeDrop;
  const hubY = Math.max(0.36, mastTopY * 0.62);
  const mastHeight = Math.max(0.18, mastTopY - hubY + 0.16);

  const centralColumn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028 * hardwareScale, 0.032 * hardwareScale, mastHeight, 14),
    steelMat
  );
  centralColumn.position.set(mountX, hubY + mastHeight / 2 - 0.08, 0);
  centralColumn.castShadow = true;
  group.add(centralColumn);

  const tripodHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075 * hardwareScale, 0.088 * hardwareScale, 0.095 * hardwareScale, 12),
    darkAnodizedMat
  );
  tripodHub.position.set(mountX, hubY, 0);
  group.add(tripodHub);

  // 3 splayed tripod legs extending from hub down to exact y = 0.022 rubber foot
  const footRadius = Math.max(0.38, Math.min(0.85, hubY * 0.56));
  const footPadH = 0.036;
  const legStart = new THREE.Vector3(mountX, hubY - 0.02, 0);
  const upVec = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const fx = mountX + Math.cos(angle) * footRadius;
    const fz = Math.sin(angle) * footRadius;
    const legEnd = new THREE.Vector3(fx, footPadH * 0.5, fz);

    const dir = new THREE.Vector3().subVectors(legEnd, legStart);
    const len = dir.length();
    const legGeo = new THREE.CylinderGeometry(0.02 * hardwareScale, 0.015 * hardwareScale, len, 10);
    const legMesh = new THREE.Mesh(legGeo, darkAnodizedMat);
    legMesh.position.copy(legStart).addScaledVector(dir, 0.5);
    legMesh.quaternion.setFromUnitVectors(upVec, dir.clone().normalize());
    legMesh.castShadow = true;
    group.add(legMesh);

    // Rubber foot sitting flush on ground y = 0
    const foot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038 * hardwareScale, 0.048 * hardwareScale, footPadH, 12),
      rubberMat
    );
    foot.position.set(fx, footPadH / 2, fz);
    group.add(foot);
  }

  return { group, rearPortLocal };
}

/**
 * Builds a field equipment table + RF Generator (TX) or Receiver/Wattmeter (RX)
 * + hanging curved coaxial cable to the horn's rear port.
 */
function buildInstrumentStation(
  kind: 'generator' | 'detector',
  tablePos: THREE.Vector3,
  hornRearPortWorld: THREE.Vector3,
  hardwareScale: number,
  params: BenchSceneParams
): THREE.Group {
  const group = new THREE.Group();
  const s = Math.max(0.95, Math.min(1.45, hardwareScale * 0.92));

  const tableH = 0.78;
  const tableW = 0.78 * s;
  const tableD = 0.58 * s;

  const legMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7 });
  const topMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.15 });
  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x2a3648, roughness: 0.44, metalness: 0.58 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.85 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.22, metalness: 0.92 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75, metalness: 0.12 });

  // Table sub-group placed at tablePos (y = 0)
  const standGroup = new THREE.Group();
  standGroup.position.set(tablePos.x, 0, tablePos.z);
  // Angle slightly toward the center/viewer for a natural field bench pose
  standGroup.rotation.y = kind === 'generator' ? 0.35 : -0.35;
  group.add(standGroup);

  // 1. Tabletop
  const tabletop = new THREE.Mesh(new THREE.BoxGeometry(tableW, 0.045, tableD), topMat);
  tabletop.position.y = tableH;
  tabletop.castShadow = true;
  tabletop.receiveShadow = true;
  standGroup.add(tabletop);

  // 2. Four table legs flush at y = 0
  const legGeo = new THREE.CylinderGeometry(0.02, 0.02, tableH, 10);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.set(sx * (tableW * 0.42), tableH / 2, sz * (tableD * 0.4));
      leg.castShadow = true;
      standGroup.add(leg);
    }
  }

  // 3. Instrument Chassis sitting on table
  const boxW = 0.58 * s;
  const boxH = 0.29 * s;
  const boxD = 0.44 * s;
  const chassisY = tableH + 0.022 + boxH / 2 + 0.018;

  const faceTex = createInstrumentFaceTexture(kind, params);
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.35,
    metalness: 0.15,
    emissive: kind === 'generator' ? 0x075985 : 0x065f46,
    emissiveIntensity: 0.22,
  });

  // BoxGeometry face order: [+x, -x, +y, -y, +z (front), -z]
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(boxW, boxH, boxD), [
    chassisMat,
    chassisMat,
    chassisMat,
    chassisMat,
    faceMat,
    chassisMat,
  ]);
  chassis.position.y = chassisY;
  chassis.castShadow = true;
  standGroup.add(chassis);

  // 4. Top carry handle
  const handleBar = new THREE.Mesh(
    new THREE.BoxGeometry(boxW * 0.42, 0.02 * s, 0.026 * s),
    trimMat
  );
  handleBar.position.set(0, chassisY + boxH / 2 + 0.045 * s, 0);
  standGroup.add(handleBar);

  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.024 * s, 0.045 * s, 0.024 * s),
      trimMat
    );
    post.position.set(side * boxW * 0.2, chassisY + boxH / 2 + 0.022 * s, 0);
    standGroup.add(post);
  }

  // 5. Front rotary tuning dial & RF output port
  const mainDial = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044 * s, 0.048 * s, 0.036 * s, 18),
    trimMat
  );
  mainDial.rotation.x = Math.PI / 2;
  mainDial.position.set(boxW * 0.32, chassisY + boxH * 0.12, boxD / 2 + 0.016 * s);
  standGroup.add(mainDial);

  const rfPort = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018 * s, 0.018 * s, 0.034 * s, 12),
    brassMat
  );
  rfPort.rotation.x = Math.PI / 2;
  rfPort.position.set(boxW * 0.32, chassisY - boxH * 0.24, boxD / 2 + 0.016 * s);
  standGroup.add(rfPort);

  // 6. Curved Coaxial Cable (CatmullRomCurve3 -> TubeGeometry) from RF port to horn rear port
  standGroup.updateMatrixWorld(true);
  const portWorld = new THREE.Vector3(
    boxW * 0.32,
    chassisY - boxH * 0.24,
    boxD / 2 + 0.025 * s
  ).applyMatrix4(standGroup.matrixWorld);

  const mid1 = new THREE.Vector3().lerpVectors(portWorld, hornRearPortWorld, 0.32);
  mid1.y = Math.max(0.18, Math.min(portWorld.y, hornRearPortWorld.y) - 0.32);
  mid1.z += 0.14;

  const mid2 = new THREE.Vector3().lerpVectors(portWorld, hornRearPortWorld, 0.72);
  mid2.y = Math.max(0.24, hornRearPortWorld.y - 0.22);

  const curve = new THREE.CatmullRomCurve3([portWorld, mid1, mid2, hornRearPortWorld]);
  const cableMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.016, 8, false), cableMat);
  cableMesh.castShadow = true;
  group.add(cableMesh);

  return group;
}

/**
 * Builds a high-detail 3D Horn Antenna Radiation Pattern (Диаграмма направленности / ДН):
 * - Smooth vertex-colored 3D spherical lobe surface (main lobe + sidelobes + backlobe)
 * - Polar meridian & elevation contour lattice (LineSegments)
 * - Highlighted golden -3 dB beamwidth contour ring
 *
 * Boresight points along local +X.
 */
function buildRadiationPatternMesh(
  beamwidthDeg: number,
  maxRadius: number,
  isTx: boolean
): THREE.Group {
  const group = new THREE.Group();
  const minDb = -30;
  const clampedBw = Math.max(4, Math.min(160, beamwidthDeg));
  const halfBwRad = ((clampedBw / 2) * Math.PI) / 180;

  // Non-uniform adaptive polar grid: concentrates dense vertices inside the main lobe & first 3 sidelobes
  // so narrow X-band horn patterns (e.g. П6-23А at 10 GHz, θ_3dB = 4.6°) render with smooth crimson tips & crisp petals!
  const fineLimit = Math.min(Math.PI * 0.48, Math.max(halfBwRad * 5.2, 0.35));
  const fineSteps = 34;
  const coarseSteps = 24;
  const thetaValues: number[] = [];
  for (let i = 0; i <= fineSteps; i++) {
    thetaValues.push((i / fineSteps) * fineLimit);
  }
  for (let i = 1; i <= coarseSteps; i++) {
    thetaValues.push(fineLimit + (i / coarseSteps) * (Math.PI - fineLimit));
  }

  const thetaSegs = thetaValues.length - 1;
  const phiSegs = 44; // 0 .. 2*PI

  const vertCount = (thetaSegs + 1) * (phiSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const indices: number[] = [];
  const tmpColor = new THREE.Color();

  for (let i = 0; i <= thetaSegs; i++) {
    const theta = thetaValues[i];
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);

    for (let j = 0; j <= phiSegs; j++) {
      const phi = (j / phiSegs) * Math.PI * 2;
      const relDb = evaluateHornPatternDb(theta, phi, clampedBw, minDb);
      const r = maxRadius * patternDbToNormalizedRadius(relDb, minDb);

      // Boresight = +X, transverse plane = Y/Z
      const x = r * cosT;
      const y = r * sinT * Math.sin(phi);
      const z = r * sinT * Math.cos(phi);

      const idx = i * (phiSegs + 1) + j;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;

      // Convert sRGB scientific heatmap stops to linear space so Three.js tone mapping keeps crimson/gold/emerald rich!
      const [sr, sg, sb] = gainDbToHeatmapRgb(relDb, minDb);
      tmpColor.setRGB(sr, sg, sb, THREE.SRGBColorSpace);
      colors[idx * 3] = tmpColor.r;
      colors[idx * 3 + 1] = tmpColor.g;
      colors[idx * 3 + 2] = tmpColor.b;
    }
  }

  for (let i = 0; i < thetaSegs; i++) {
    for (let j = 0; j < phiSegs; j++) {
      const a = i * (phiSegs + 1) + j;
      const b = (i + 1) * (phiSegs + 1) + j;
      const c = (i + 1) * (phiSegs + 1) + (j + 1);
      const d = i * (phiSegs + 1) + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const surfaceGeo = new THREE.BufferGeometry();
  surfaceGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  surfaceGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  surfaceGeo.setIndex(indices);
  surfaceGeo.computeVertexNormals();

  // Low envMapIntensity prevents white studio reflection from washing out the dB heatmap colors
  const surfaceMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    opacity: isTx ? 0.62 : 0.48,
    roughness: 0.72,
    metalness: 0.02,
    envMapIntensity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
  surfaceMesh.renderOrder = 3;
  group.add(surfaceMesh);

  // Polar CAD contour lattice: 8 meridian slices + key elevation rings
  const wirePoints: number[] = [];
  const meridianCount = 8;
  for (let m = 0; m < meridianCount; m++) {
    const phi = (m / meridianCount) * Math.PI * 2;
    for (let i = 0; i < thetaSegs; i++) {
      const t0 = thetaValues[i];
      const t1 = thetaValues[i + 1];
      const r0 = maxRadius * patternDbToNormalizedRadius(evaluateHornPatternDb(t0, phi, clampedBw, minDb), minDb);
      const r1 = maxRadius * patternDbToNormalizedRadius(evaluateHornPatternDb(t1, phi, clampedBw, minDb), minDb);
      wirePoints.push(
        r0 * Math.cos(t0),
        r0 * Math.sin(t0) * Math.sin(phi),
        r0 * Math.sin(t0) * Math.cos(phi),
        r1 * Math.cos(t1),
        r1 * Math.sin(t1) * Math.sin(phi),
        r1 * Math.sin(t1) * Math.cos(phi)
      );
    }
  }

  const ringAnglesRad = [
    halfBwRad * 0.45,
    halfBwRad * 1.65,
    halfBwRad * 3.1,
    Math.min(Math.PI * 0.45, halfBwRad * 4.8),
  ];
  for (const theta of ringAnglesRad) {
    for (let j = 0; j < phiSegs; j++) {
      const p0 = (j / phiSegs) * Math.PI * 2;
      const p1 = ((j + 1) / phiSegs) * Math.PI * 2;
      const r0 = maxRadius * patternDbToNormalizedRadius(evaluateHornPatternDb(theta, p0, clampedBw, minDb), minDb);
      const r1 = maxRadius * patternDbToNormalizedRadius(evaluateHornPatternDb(theta, p1, clampedBw, minDb), minDb);
      wirePoints.push(
        r0 * Math.cos(theta),
        r0 * Math.sin(theta) * Math.sin(p0),
        r0 * Math.sin(theta) * Math.cos(p0),
        r1 * Math.cos(theta),
        r1 * Math.sin(theta) * Math.sin(p1),
        r1 * Math.sin(theta) * Math.cos(p1)
      );
    }
  }

  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePoints, 3));
  const wireMat = new THREE.LineBasicMaterial({
    color: 0xf1f5f9,
    transparent: true,
    opacity: isTx ? 0.26 : 0.18,
    depthWrite: false,
  });
  const wireMesh = new THREE.LineSegments(wireGeo, wireMat);
  wireMesh.renderOrder = 4;
  group.add(wireMesh);

  // Highlighted golden -3 dB beamwidth contour ring (theta = beamwidthDeg / 2)
  const ring3dBPoints: THREE.Vector3[] = [];
  for (let j = 0; j <= phiSegs; j++) {
    const phi = (j / phiSegs) * Math.PI * 2;
    const relDb = evaluateHornPatternDb(halfBwRad, phi, clampedBw, minDb);
    const r = maxRadius * patternDbToNormalizedRadius(relDb, minDb) * 1.012;
    ring3dBPoints.push(
      new THREE.Vector3(
        r * Math.cos(halfBwRad),
        r * Math.sin(halfBwRad) * Math.sin(phi),
        r * Math.sin(halfBwRad) * Math.cos(phi)
      )
    );
  }
  const ring3dBGeo = new THREE.BufferGeometry().setFromPoints(ring3dBPoints);
  const ring3dBMat = new THREE.LineBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: isTx ? 0.96 : 0.78,
    depthWrite: false,
  });
  const ring3dB = new THREE.Line(ring3dBGeo, ring3dBMat);
  ring3dB.renderOrder = 5;
  group.add(ring3dB);

  return group;
}

/**
 * Builds the entire dynamic RF experiment bench scene (antennas, instruments, radiation patterns,
 * volumetric graphite cloud with instanced metallic flakes, Fresnel zone, wavefronts, ground reflection).
 */
export function buildDynamicBenchScene(
  layout: Bench3DLayout,
  params: BenchSceneParams
): DynamicBenchHandles {
  const root = new THREE.Group();
  const radiationGroup = new THREE.Group();
  const fresnelGroup = new THREE.Group();
  const wavesGroup = new THREE.Group();
  const reflectionGroup = new THREE.Group();
  const farFieldGroup = new THREE.Group();
  const labelsGroup = new THREE.Group();

  root.add(radiationGroup, fresnelGroup, wavesGroup, reflectionGroup, farFieldGroup, labelsGroup);

  const uk = params.lang === 'uk';
  const dbUnit = uk ? 'дБі' : 'дБи';

  // 1. TX & RX П6-23А Horn Assemblies on Tripods
  const txStation = buildHornTripodAssembly(
    layout.antennaY,
    params.hornApertureCm,
    layout.hardwareScale,
    'tx'
  );
  txStation.group.position.set(layout.txX, 0, 0);
  root.add(txStation.group);

  const rxStation = buildHornTripodAssembly(
    layout.antennaY,
    params.hornApertureCm,
    layout.hardwareScale,
    'rx'
  );
  rxStation.group.position.set(layout.rxX, 0, 0);
  rxStation.group.rotation.y = Math.PI; // Faces -X toward TX
  root.add(rxStation.group);

  txStation.group.updateMatrixWorld(true);
  rxStation.group.updateMatrixWorld(true);

  const txRearPortWorld = txStation.rearPortLocal.clone().applyMatrix4(txStation.group.matrixWorld);
  const rxRearPortWorld = rxStation.rearPortLocal.clone().applyMatrix4(rxStation.group.matrixWorld);

  // 2. RF Generator (TX side) & Measuring Receiver / Wattmeter (RX side) + Coax Cables
  const offsetBehind = 1.45 * Math.max(1, layout.hardwareScale * 0.9);
  const offsetSide = 0.88 * Math.max(1, layout.hardwareScale * 0.85);

  const genStation = buildInstrumentStation(
    'generator',
    new THREE.Vector3(layout.txX - offsetBehind, 0, offsetSide),
    txRearPortWorld,
    layout.hardwareScale,
    params
  );
  root.add(genStation);

  const detStation = buildInstrumentStation(
    'detector',
    new THREE.Vector3(layout.rxX + offsetBehind, 0, offsetSide),
    rxRearPortWorld,
    layout.hardwareScale,
    params
  );
  root.add(detStation);

  // 3. 3D Radiation Patterns (TX + RX)
  const txPattern = buildRadiationPatternMesh(params.result.beamwidthDeg, layout.patternRadius, true);
  txPattern.position.set(layout.txX, layout.antennaY, 0);
  radiationGroup.add(txPattern);

  const rxPattern = buildRadiationPatternMesh(
    params.result.beamwidthDeg,
    layout.patternRadius * 0.86,
    false
  );
  rxPattern.position.set(layout.rxX, layout.antennaY, 0);
  rxPattern.rotation.y = Math.PI;
  radiationGroup.add(rxPattern);

  // 4. Direct Boresight Optical Axis Line (TX -> RX)
  const axisGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(layout.txX, layout.antennaY, 0),
    new THREE.Vector3(layout.rxX, layout.antennaY, 0),
  ]);
  const axisLine = new THREE.Line(
    axisGeo,
    new THREE.LineDashedMaterial({
      color: 0x94a3b8,
      dashSize: 0.28,
      gapSize: 0.18,
      transparent: true,
      opacity: 0.55,
    })
  );
  axisLine.computeLineDistances();
  root.add(axisLine);

  // 5. Metric Ground Baseline Ruler Strip (TX -> RX along ground z = 0)
  const rulerLineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(layout.txX, 0.018, 0),
    new THREE.Vector3(layout.rxX, 0.018, 0),
  ]);
  root.add(
    new THREE.Line(
      rulerLineGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
    )
  );

  // Distance tick pegs on the ground every 25% of span
  const tickMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 });
  const tickGeo = new THREE.BoxGeometry(0.03, 0.02, 0.42);
  for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
    const peg = new THREE.Mesh(tickGeo, tickMat);
    peg.position.set(layout.txX + frac * layout.sceneSpan, 0.012, 0);
    root.add(peg);
  }

  // 6. Volumetric Conductive Graphite Dust Cloud + Instanced Metallic Graphite Flakes
  const cloudGroup = new THREE.Group();
  cloudGroup.position.set(0, layout.antennaY, 0);
  root.add(cloudGroup);

  const attenNorm = Math.max(0.08, Math.min(1, params.result.cloudAttenuationDb / 24));
  const rxC = layout.cloudVisualThickness * 0.54;
  const ryC = layout.cloudVisualHeight * 0.52;
  const rzC = layout.cloudVisualWidth * 0.54;

  // 3 nested translucent volumetric smoke shells
  const shellConfigs = [
    { scale: [1.08, 1.06, 1.08], opacity: 0.14 + attenNorm * 0.22, color: 0x334155 },
    { scale: [0.84, 0.88, 0.86], opacity: 0.22 + attenNorm * 0.28, color: 0x1e293b },
    { scale: [0.58, 0.65, 0.62], opacity: 0.28 + attenNorm * 0.34, color: 0x0f172a },
  ];

  const cloudShells: THREE.Mesh[] = [];
  for (const cfg of shellConfigs) {
    const geo = new THREE.IcosahedronGeometry(1, 3);
    // Deterministic gentle organic plume bump deformation
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const bump = 1 + 0.12 * Math.sin(vx * 4.2 + vy * 3.1) * Math.cos(vz * 3.7);
      pos.setXYZ(i, vx * rxC * cfg.scale[0] * bump, vy * ryC * cfg.scale[1] * bump, vz * rzC * cfg.scale[2] * bump);
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: cfg.color,
      roughness: 0.92,
      metalness: 0.15,
      transparent: true,
      opacity: cfg.opacity,
      depthWrite: false,
    });
    const shell = new THREE.Mesh(geo, mat);
    shell.renderOrder = 2;
    cloudGroup.add(shell);
    cloudShells.push(shell);
  }

  // InstancedMesh of 320 metallic conductive graphite micro-flakes
  const flakeCount = 320;
  const flakeGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.008, 6);
  const flakeMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.28,
    metalness: 0.88,
  });
  const flakeMesh = new THREE.InstancedMesh(flakeGeo, flakeMat, flakeCount);
  flakeMesh.frustumCulled = false;

  interface FlakeSeed {
    bx: number;
    by: number;
    bz: number;
    rx: number;
    ry: number;
    rz: number;
    speed: number;
    phase: number;
    scale: number;
  }
  const flakeSeeds: FlakeSeed[] = [];
  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  for (let i = 0; i < flakeCount; i++) {
    // Deterministic pseudo-random spherical distribution inside cloud ellipsoid
    const h1 = Math.sin(i * 12.9898 + 1.1) * 43758.5453;
    const h2 = Math.sin(i * 78.233 + 2.7) * 28461.1234;
    const h3 = Math.sin(i * 39.425 + 5.3) * 19283.7465;
    const u = h1 - Math.floor(h1);
    const v = h2 - Math.floor(h2);
    const w = h3 - Math.floor(h3);

    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const rad = Math.cbrt(w) * 0.96;

    const bx = rad * Math.sin(phi) * Math.cos(theta) * rxC * 1.05;
    const by = rad * Math.cos(phi) * ryC * 1.05;
    const bz = rad * Math.sin(phi) * Math.sin(theta) * rzC * 1.05;
    const scale = (0.55 + (i % 5) * 0.24) * (0.75 + attenNorm * 0.5);

    flakeSeeds.push({
      bx,
      by,
      bz,
      rx: u * Math.PI,
      ry: v * Math.PI,
      rz: w * Math.PI,
      speed: 0.45 + (i % 7) * 0.12,
      phase: i * 0.37,
      scale,
    });

    dummy.position.set(bx, by, bz);
    dummy.rotation.set(u * Math.PI, v * Math.PI, w * Math.PI);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    flakeMesh.setMatrixAt(i, dummy.matrix);

    const shade = 0.22 + (i % 6) * 0.08;
    colorTmp.setRGB(shade, shade * 1.04, shade * 1.12);
    flakeMesh.setColorAt(i, colorTmp);
  }
  flakeMesh.instanceMatrix.needsUpdate = true;
  if (flakeMesh.instanceColor) flakeMesh.instanceColor.needsUpdate = true;
  cloudGroup.add(flakeMesh);

  // Ground footprint rectangle beneath graphite cloud (d × W)
  const fpW = layout.cloudVisualThickness;
  const fpZ = layout.cloudVisualWidth;
  const fpGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-fpW / 2, 0.022, -fpZ / 2),
    new THREE.Vector3(fpW / 2, 0.022, -fpZ / 2),
    new THREE.Vector3(fpW / 2, 0.022, fpZ / 2),
    new THREE.Vector3(-fpW / 2, 0.022, fpZ / 2),
    new THREE.Vector3(-fpW / 2, 0.022, -fpZ / 2),
  ]);
  root.add(
    new THREE.Line(
      fpGeo,
      new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.55 })
    )
  );

  // 7. 1st Fresnel Zone Translucent Ellipsoid & Equatorial Ring (r₁)
  const fHalfX = layout.sceneSpan / 2;
  const fRad = layout.fresnelVisualRadius;
  const fresnelGeo = new THREE.SphereGeometry(1, 36, 20);
  fresnelGeo.scale(fHalfX, fRad, fRad);
  const fresnelMesh = new THREE.Mesh(
    fresnelGeo,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.085,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  fresnelMesh.position.set(0, layout.antennaY, 0);
  fresnelMesh.renderOrder = 1;
  fresnelGroup.add(fresnelMesh);

  // 4 longitudinal Fresnel meridian outline curves + center r₁ ring
  const fLineMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  for (let m = 0; m < 4; m++) {
    const phi = (m * Math.PI) / 4;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 40; s++) {
      const a = (s / 40) * Math.PI * 2;
      pts.push(
        new THREE.Vector3(
          Math.cos(a) * fHalfX,
          layout.antennaY + Math.sin(a) * fRad * Math.cos(phi),
          Math.sin(a) * fRad * Math.sin(phi)
        )
      );
    }
    fresnelGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), fLineMat));
  }
  const fRingPts: THREE.Vector3[] = [];
  for (let s = 0; s <= 40; s++) {
    const a = (s / 40) * Math.PI * 2;
    fRingPts.push(new THREE.Vector3(0, layout.antennaY + Math.cos(a) * fRad, Math.sin(a) * fRad));
  }
  fresnelGroup.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(fRingPts),
      new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.78 })
    )
  );

  // 8. Two-Ray Ground Reflection Path (TX -> Ground midpoint -> RX)
  const reflColor = params.result.groundReflectionInMainLobe ? 0xf59e0b : 0x64748b;
  const reflLineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(layout.txX, layout.antennaY, 0),
    new THREE.Vector3(0, 0.025, 0),
    new THREE.Vector3(layout.rxX, layout.antennaY, 0),
  ]);
  const reflLine = new THREE.Line(
    reflLineGeo,
    new THREE.LineDashedMaterial({
      color: reflColor,
      dashSize: 0.32,
      gapSize: 0.2,
      transparent: true,
      opacity: params.result.groundReflectionInMainLobe ? 0.92 : 0.6,
    })
  );
  reflLine.computeLineDistances();
  reflectionGroup.add(reflLine);

  const bounceRing = new THREE.Mesh(
    new THREE.RingGeometry(0.16, 0.26, 28),
    new THREE.MeshBasicMaterial({
      color: reflColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: params.result.groundReflectionInMainLobe ? 0.9 : 0.55,
    })
  );
  bounceRing.rotation.x = -Math.PI / 2;
  bounceRing.position.set(0, 0.026, 0);
  reflectionGroup.add(bounceRing);

  // 9. Far-Field Fraunhofer Boundary Gate (R_дз = 2D²/λ)
  const ffColor = params.result.isFarField ? 0x10b981 : 0xf59e0b;
  const gateH = layout.antennaY + Math.max(1.1, layout.fresnelVisualRadius + 0.55);
  const gateW = Math.max(1.8, layout.fresnelVisualRadius * 2.1);
  const gatePts = [
    new THREE.Vector3(layout.farFieldVisualX, 0.02, -gateW / 2),
    new THREE.Vector3(layout.farFieldVisualX, gateH, -gateW / 2),
    new THREE.Vector3(layout.farFieldVisualX, gateH, gateW / 2),
    new THREE.Vector3(layout.farFieldVisualX, 0.02, gateW / 2),
  ];
  const gateLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(gatePts),
    new THREE.LineDashedMaterial({
      color: ffColor,
      dashSize: 0.22,
      gapSize: 0.14,
      transparent: true,
      opacity: 0.82,
    })
  );
  gateLine.computeLineDistances();
  farFieldGroup.add(gateLine);

  const ffStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(0.08, gateW),
    new THREE.MeshBasicMaterial({
      color: ffColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.48,
    })
  );
  ffStrip.rotation.x = -Math.PI / 2;
  ffStrip.position.set(layout.farFieldVisualX, 0.02, 0);
  farFieldGroup.add(ffStrip);

  // 10. Animated Propagating RF Wavefront Rings (Incident TX->Cloud + Transmitted Cloud->RX + Backscatter)
  interface WaveItem {
    mesh: THREE.Mesh;
    material: THREE.MeshBasicMaterial;
    phaseOffset: number;
    kind: 'incident' | 'transmitted' | 'scattered';
  }
  const waveItems: WaveItem[] = [];
  const waveRingGeo = new THREE.TorusGeometry(1, 0.028, 10, 36);
  waveRingGeo.rotateY(Math.PI / 2); // Ring plane perpendicular to X propagation axis

  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(waveRingGeo, mat);
    mesh.position.y = layout.antennaY;
    mesh.renderOrder = 4;
    wavesGroup.add(mesh);
    waveItems.push({ mesh, material: mat, phaseOffset: i / 4, kind: 'incident' });
  }

  const txStrength = Math.max(0.16, Math.min(1, Math.pow(params.result.penetrationPct / 100, 0.35)));
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.72 * txStrength,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(waveRingGeo, mat);
    mesh.position.y = layout.antennaY;
    mesh.renderOrder = 4;
    wavesGroup.add(mesh);
    waveItems.push({ mesh, material: mat, phaseOffset: i / 4, kind: 'transmitted' });
  }

  if (params.result.cloudAttenuationDb > 0.4) {
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfb7185,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(waveRingGeo, mat);
      mesh.position.y = layout.antennaY;
      mesh.renderOrder = 4;
      wavesGroup.add(mesh);
      waveItems.push({ mesh, material: mat, phaseOffset: i / 2, kind: 'scattered' });
    }
  }

  // 11. Floating 3D Engineering Callout Badges (toggleable via Labels layer)
  const labelScale = Math.max(1.75, Math.min(2.75, layout.sceneSpan * 0.145));
  const txSprite = createCalloutSprite(
    `TX · ${params.hornModelLabel}`,
    `G = ${formatMetrologyNumber(params.txGainDbi, 1)} ${dbUnit} · θ = ${formatMetrologyNumber(params.result.beamwidthDeg, 1)}°`,
    '#38bdf8',
    params.maxAnisotropy,
    labelScale
  );
  txSprite.position.set(layout.txX + 0.35, layout.antennaY + 0.74 * layout.hardwareScale + 0.35, 0);
  labelsGroup.add(txSprite);

  const rxSprite = createCalloutSprite(
    `RX · ${params.hornModelLabel}`,
    `P₁ = ${formatSignedDb(params.result.cloudRxDbm, 1)} дБм · SNR ${formatSignedDb(params.result.cloudMarginDb, 0)} дБ`,
    '#34d399',
    params.maxAnisotropy,
    labelScale
  );
  rxSprite.position.set(layout.rxX - 0.35, layout.antennaY + 0.74 * layout.hardwareScale + 0.35, 0);
  labelsGroup.add(rxSprite);

  const cloudSprite = createCalloutSprite(
    uk ? 'Хмара графіту' : 'Облако графита',
    `A: −${formatMetrologyNumber(params.result.cloudAttenuationDb, 1)} дБ · T = ${formatMetrologyNumber(params.result.penetrationPct, 1)}%`,
    '#fbbf24',
    params.maxAnisotropy,
    labelScale * 0.96
  );
  cloudSprite.position.set(0, layout.antennaY + ryC + 0.58, 0);
  labelsGroup.add(cloudSprite);

  // Animation update closure — ZERO per-frame heap allocations!
  const cloudStartX = -rxC * 0.85;
  const cloudEndX = rxC * 0.85;
  const inStartX = layout.txX + 0.25;
  const inSpan = Math.max(0.5, cloudStartX - inStartX);
  const outStartX = cloudEndX;
  const outSpan = Math.max(0.5, layout.rxX - 0.25 - outStartX);
  const beamSpreadMax = Math.max(0.35, Math.min(layout.antennaY * 0.85, layout.fresnelVisualRadius * 1.15));

  const updateAnimation = (elapsedSec: number) => {
    // Advance propagating RF wavefront rings
    for (let i = 0; i < waveItems.length; i++) {
      const item = waveItems[i];
      if (item.kind === 'incident') {
        const u = (elapsedSec * 0.42 + item.phaseOffset) % 1;
        item.mesh.position.x = inStartX + u * inSpan;
        const r = 0.22 + u * beamSpreadMax;
        item.mesh.scale.set(1, r, r);
        const fade = Math.sin(u * Math.PI);
        item.material.opacity = 0.14 + fade * 0.68;
      } else if (item.kind === 'transmitted') {
        const u = (elapsedSec * 0.42 + item.phaseOffset) % 1;
        item.mesh.position.x = outStartX + u * outSpan;
        const r = 0.28 + (1 - u * 0.35) * beamSpreadMax;
        item.mesh.scale.set(1, r, r);
        const fade = Math.sin(u * Math.PI);
        item.material.opacity = (0.1 + fade * 0.62) * txStrength;
      } else {
        // Scattered wave bouncing gently backward from cloud front face
        const u = (elapsedSec * 0.28 + item.phaseOffset) % 1;
        item.mesh.position.x = cloudStartX - u * Math.min(2.2, inSpan * 0.48);
        const r = 0.35 + u * 0.55;
        item.mesh.scale.set(1, r, r);
        item.material.opacity = (1 - u) * 0.45 * attenNorm;
      }
    }

    // Gentle turbulent drift of graphite plume shells & metallic micro-flakes
    for (let i = 0; i < cloudShells.length; i++) {
      const s = cloudShells[i];
      s.rotation.y = elapsedSec * (0.06 + i * 0.035) * (i % 2 === 0 ? 1 : -1);
      s.rotation.z = Math.sin(elapsedSec * 0.35 + i) * 0.05;
    }

    for (let i = 0; i < flakeCount; i++) {
      const seed = flakeSeeds[i];
      const t = elapsedSec * seed.speed + seed.phase;
      dummy.position.set(
        seed.bx + Math.sin(t * 0.8) * 0.08,
        seed.by + Math.cos(t * 0.65) * 0.1,
        seed.bz + Math.sin(t * 0.55 + 1.2) * 0.1
      );
      dummy.rotation.set(seed.rx + t * 0.7, seed.ry + t * 0.9, seed.rz + t * 0.5);
      dummy.scale.setScalar(seed.scale);
      dummy.updateMatrix();
      flakeMesh.setMatrixAt(i, dummy.matrix);
    }
    flakeMesh.instanceMatrix.needsUpdate = true;
  };

  // Run one initial frame pose so static/paused captures immediately look alive
  updateAnimation(0.65);

  return {
    root,
    radiationGroup,
    fresnelGroup,
    wavesGroup,
    reflectionGroup,
    farFieldGroup,
    labelsGroup,
    updateAnimation,
  };
}
