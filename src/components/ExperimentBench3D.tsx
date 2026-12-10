import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Eye,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { DetectorType, GraphiteBenchResult } from '../utils/rfBench';
import { formatMetrologyNumber } from '../utils/metrology';
import { CameraPresetKey, compute3DBenchLayout } from '../utils/radiationPattern3d';
import {
  buildDynamicBenchScene,
  createRangeGroundTexture,
  disposeObject3D,
  DynamicBenchHandles,
} from '../three/benchSceneBuilder';
import { useLang } from '../context/I18nContext';

export interface ExperimentBench3DProps {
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
}

interface LayerVisibility {
  radiation: boolean;
  fresnel: boolean;
  waves: boolean;
  reflection: boolean;
  farField: boolean;
  labels: boolean;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererName = debugExt
      ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '')
      : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|Software|Mesa OffScreen/i.test(rendererName);
  } catch {
    return true;
  }
}

export const ExperimentBench3D: React.FC<ExperimentBench3DProps> = (props) => {
  const { lang, tr } = useLang();
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [activePreset, setActivePreset] = useState<CameraPresetKey>('overview');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [dockExpanded, setDockExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true
  );
  const [webglError, setWebglError] = useState<boolean>(false);
  const [layers, setLayers] = useState<LayerVisibility>({
    radiation: true,
    fresnel: true,
    waves: true,
    reflection: true,
    farField: true,
    labels: true,
  });

  // Compute adaptive layout & camera presets cleanly
  const layout = useMemo(
    () =>
      compute3DBenchLayout({
        distanceM: props.distanceM,
        antennaHeightM: props.antennaHeightM,
        farFieldM: props.result.farFieldM,
        fresnelRadiusM: props.result.fresnelRadiusM,
        cloudThicknessM: props.cloudThicknessM,
        cloudWidthM: props.cloudWidthM,
      }),
    [
      props.distanceM,
      props.antennaHeightM,
      props.result.farFieldM,
      props.result.fresnelRadiusM,
      props.cloudThicknessM,
      props.cloudWidthM,
    ]
  );

  // Refs bridging React state into the single imperative WebGL engine without re-mounting canvas
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const handlesRef = useRef<DynamicBenchHandles | null>(null);
  const maxAnisotropyRef = useRef<number>(4);

  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;

  const layersRef = useRef<LayerVisibility>(layers);
  layersRef.current = layers;

  // Camera transition targets (pre-allocated once — zero per-frame allocations)
  const desiredCamPosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const desiredTargetRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const isTransitioningRef = useRef<boolean>(false);

  // Apply Esc key to leave fullscreen cleanly
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  // Mount WebGLRenderer, Scene, Lights, RoomEnvironment, Ground, OrbitControls ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    maxAnisotropyRef.current = maxAniso;
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);
    scene.fog = new THREE.FogExp2(0x0b1220, 0.0105);
    sceneRef.current = scene;

    // Studio PBR environment reflections (works identically on GPU & Software WebGL)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Balanced outdoor/studio 3-point lighting
    const hemiLight = new THREE.HemisphereLight(0xbfe0ff, 0x1e293b, 0.85);
    hemiLight.position.set(0, 35, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e6, 2.05);
    keyLight.position.set(14, 24, 18);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 70;
    keyLight.shadow.camera.left = -22;
    keyLight.shadow.camera.right = 22;
    keyLight.shadow.camera.top = 22;
    keyLight.shadow.camera.bottom = -22;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.9);
    rimLight.position.set(-18, 12, -14);
    scene.add(rimLight);

    // Extended procedural metric range ground plane (fades seamlessly into FogExp2)
    const groundTex = createRangeGroundTexture(maxAniso);
    const groundGeo = new THREE.PlaneGeometry(140, 140);
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.88,
      metalness: 0.08,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = 0;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    // Camera & OrbitControls
    const initW = Math.max(1, container.clientWidth);
    const initH = Math.max(1, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(44, initW / initH, 0.15, 220);
    const initPreset = layout.cameraPresets.overview;
    camera.position.set(initPreset.position.x, initPreset.position.y, initPreset.position.z);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(initPreset.target.x, initPreset.target.y, initPreset.target.z);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.488;
    controls.minDistance = 1.6;
    controls.maxDistance = 78;
    controls.update();
    controlsRef.current = controls;

    // Cancel camera preset transition immediately when user grabs the viewport
    const onControlStart = () => {
      isTransitioningRef.current = false;
    };
    controls.addEventListener('start', onControlStart);

    // Responsive ResizeObserver handles both window resizes & fullscreen toggle
    const updateSize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    updateSize();
    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);

    // Software-WebGL-safe frame pacing using gl.fenceSync (never starves main thread)
    let disposed = false;
    let rafId = 0;
    let timeoutId = 0;
    let elapsedSimSec = 0.65;
    let lastNow = performance.now();

    const glCtx = renderer.getContext() as WebGL2RenderingContext;
    const afterDraw = (next: () => void) => {
      if (disposed) return;
      if (!isSoftwareGl) {
        rafId = window.requestAnimationFrame(next);
        return;
      }
      if (typeof glCtx.fenceSync === 'function') {
        const sync = glCtx.fenceSync(glCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          glCtx.flush();
          const poll = () => {
            if (disposed) {
              glCtx.deleteSync(sync);
              return;
            }
            const status = glCtx.clientWaitSync(sync, 0, 0);
            if (status === glCtx.TIMEOUT_EXPIRED) {
              timeoutId = window.setTimeout(poll, 12);
            } else {
              glCtx.deleteSync(sync);
              timeoutId = window.setTimeout(next, 80);
            }
          };
          poll();
          return;
        }
      }
      timeoutId = window.setTimeout(next, 90);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      if (isPlayingRef.current) {
        elapsedSimSec += dt;
        handlesRef.current?.updateAnimation(elapsedSimSec);
      }

      if (isTransitioningRef.current) {
        const dampRate = 6.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPosRef.current.x, dampRate, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPosRef.current.y, dampRate, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPosRef.current.z, dampRate, dt);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTargetRef.current.x, dampRate, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTargetRef.current.y, dampRate, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTargetRef.current.z, dampRate, dt);

        if (
          camera.position.distanceToSquared(desiredCamPosRef.current) < 0.002 &&
          controls.target.distanceToSquared(desiredTargetRef.current) < 0.002
        ) {
          camera.position.copy(desiredCamPosRef.current);
          controls.target.copy(desiredTargetRef.current);
          isTransitioningRef.current = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);
      afterDraw(tick);
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timeoutId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      if (handlesRef.current) {
        scene.remove(handlesRef.current.root);
        disposeObject3D(handlesRef.current.root);
        handlesRef.current = null;
      }
      groundGeo.dispose();
      groundMat.dispose();
      groundTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
      rendererRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
    };
    // Mount WebGL lifecycle strictly once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild dynamic RF bench geometry whenever physical experiment inputs or language change
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (handlesRef.current) {
      scene.remove(handlesRef.current.root);
      disposeObject3D(handlesRef.current.root);
      handlesRef.current = null;
    }

    const nextHandles = buildDynamicBenchScene(layout, {
      freqGhz: props.freqGhz,
      genPowerDbm: props.genPowerDbm,
      genPowerWatts: props.genPowerWatts,
      distanceM: props.distanceM,
      antennaHeightM: props.antennaHeightM,
      hornModelLabel: props.hornModelLabel,
      txGainDbi: props.txGainDbi,
      rxGainDbi: props.rxGainDbi,
      hornApertureCm: props.hornApertureCm,
      cloudThicknessM: props.cloudThicknessM,
      cloudWidthM: props.cloudWidthM,
      detectorType: props.detectorType,
      result: props.result,
      lang,
      maxAnisotropy: maxAnisotropyRef.current,
    });

    // Apply current layer visibility flags immediately
    const lv = layersRef.current;
    nextHandles.radiationGroup.visible = lv.radiation;
    nextHandles.fresnelGroup.visible = lv.fresnel;
    nextHandles.wavesGroup.visible = lv.waves;
    nextHandles.reflectionGroup.visible = lv.reflection;
    nextHandles.farFieldGroup.visible = lv.farField;
    nextHandles.labelsGroup.visible = lv.labels;

    scene.add(nextHandles.root);
    handlesRef.current = nextHandles;
  }, [
    layout,
    props.freqGhz,
    props.genPowerDbm,
    props.genPowerWatts,
    props.distanceM,
    props.antennaHeightM,
    props.hornModelLabel,
    props.txGainDbi,
    props.rxGainDbi,
    props.hornApertureCm,
    props.cloudThicknessM,
    props.cloudWidthM,
    props.detectorType,
    props.result,
    lang,
  ]);

  // Sync layer toggles immediately without rebuilding scene geometry
  useEffect(() => {
    const h = handlesRef.current;
    if (!h) return;
    h.radiationGroup.visible = layers.radiation;
    h.fresnelGroup.visible = layers.fresnel;
    h.wavesGroup.visible = layers.waves;
    h.reflectionGroup.visible = layers.reflection;
    h.farFieldGroup.visible = layers.farField;
    h.labelsGroup.visible = layers.labels;
  }, [layers]);

  // Smoothly fly camera to chosen preset
  const flyToPreset = (key: CameraPresetKey) => {
    setActivePreset(key);
    const cfg = layout.cameraPresets[key];
    desiredCamPosRef.current.set(cfg.position.x, cfg.position.y, cfg.position.z);
    desiredTargetRef.current.set(cfg.target.x, cfg.target.y, cfg.target.z);
    isTransitioningRef.current = true;
  };

  const toggleLayer = (key: keyof LayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const cameraButtons: Array<{ key: CameraPresetKey; label: string }> = [
    { key: 'overview', label: tr('Огляд', 'Обзор') },
    { key: 'side', label: tr('Збоку', 'Сбоку') },
    { key: 'top', label: tr('Зверху', 'Сверху') },
    { key: 'tx_horn', label: tr('Рупор TX', 'Рупор TX') },
    { key: 'cloud', label: tr('Хмара', 'Облако') },
  ];

  const layerButtons: Array<{ key: keyof LayerVisibility; label: string; dotClass: string }> = [
    { key: 'radiation', label: tr('ДН 3D', 'ДН 3D'), dotClass: 'bg-amber-400' },
    { key: 'fresnel', label: tr('Френель', 'Френель'), dotClass: 'bg-sky-400' },
    { key: 'waves', label: tr('Хвилі', 'Волны'), dotClass: 'bg-emerald-400' },
    { key: 'reflection', label: tr('Відбиття', 'Отражение'), dotClass: 'bg-orange-400' },
    { key: 'farField', label: tr('Межа Rдз', 'Граница Rдз'), dotClass: 'bg-teal-400' },
    { key: 'labels', label: tr('Підписи', 'Подписи'), dotClass: 'bg-slate-300' },
  ];

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-[#0b1220] flex flex-col'
          : 'relative rounded-xl border border-slate-200/90 dark:border-slate-800 bg-[#0b1220] overflow-hidden'
      }
    >
      {/* Main 3D Viewport Container */}
      <div
        className={
          isFullscreen
            ? 'relative flex-1 w-full min-h-0'
            : 'relative w-full h-[380px] sm:h-[460px]'
        }
      >
        {/* Isolated WebGL Canvas Mount — Zero React Children Inside */}
        <div
          ref={mountRef}
          className="w-full h-full cursor-grab active:cursor-grabbing"
          aria-label={tr(
            'Інтерактивна 3D-візуалізація ВЧ-стенду з діаграмами направленності рупорних антен та графітовою хмарою',
            'Интерактивная 3D-визуализация ВЧ-стенда с диаграммами направленности рупорных антенн и графитовым облаком'
          )}
        />

        {webglError && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-slate-300 bg-[#0b1220]">
            {tr(
              'WebGL недоступний у цьому браузері — перемкніться на 2D-схему вище.',
              'WebGL недоступен в этом браузере — переключитесь на 2D-схему выше.'
            )}
          </div>
        )}

        {/* Top-Left Minimal Telemetry & Radiation Pattern Color Scale (No backdrop-blur over WebGL) */}
        <div className="pointer-events-none absolute top-3 left-3 max-w-[calc(100%-8.25rem)] space-y-1.5">
          <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg bg-[#0a1222]/90 border border-slate-700/80 px-2.5 py-1.5 text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-100">
            <span className="font-sans font-semibold text-sky-300">
              {props.hornModelLabel}
            </span>
            <span className="text-slate-500">·</span>
            <span>{formatMetrologyNumber(props.freqGhz, 1)} ГГц</span>
            <span className="text-slate-500">·</span>
            <span>R={formatMetrologyNumber(props.distanceM, 1)}м</span>
            <span className="hidden sm:inline text-slate-500">·</span>
            <span className="hidden sm:inline">h={formatMetrologyNumber(props.antennaHeightM, 2)}м</span>
            <span className="text-slate-500">·</span>
            <span className="text-amber-300">
              θ₃дБ={formatMetrologyNumber(props.result.beamwidthDeg, 1)}°
            </span>
          </div>

          {layers.radiation && (
            <div className="inline-flex items-center gap-1.5 sm:gap-2 rounded-lg bg-[#0a1222]/90 border border-slate-700/80 px-2 sm:px-2.5 py-1 text-[10px] font-mono text-slate-300">
              <span className="font-sans font-semibold text-slate-200">
                {tr('ДН:', 'ДН:')}
              </span>
              <span>−30</span>
              <span
                className="inline-block w-16 sm:w-28 h-2 rounded-sm"
                style={{
                  background:
                    'linear-gradient(90deg, #2e3690 0%, #0fa5e9 35%, #14c785 65%, #fcb814 87%, #fa4238 100%)',
                }}
                aria-hidden="true"
              />
              <span className="text-rose-300 font-semibold">0 дБ</span>
              <span className="hidden sm:inline text-amber-300">
                ({tr('жовт. −3 дБ', 'жёлт. −3 дБ')})
              </span>
            </div>
          )}
        </div>

        {/* Top-Right Compact Viewport Actions */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => flyToPreset('overview')}
            title={tr('Скинути камеру', 'Сбросить камеру')}
            aria-label={tr('Скинути камеру', 'Сбросить камеру')}
            className="p-2 rounded-lg bg-[#0a1222]/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setIsPlaying((prev) => !prev)}
            title={isPlaying ? tr('Пауза хвиль', 'Пауза волн') : tr('Запустити хвилі', 'Запустить волны')}
            aria-label={isPlaying ? tr('Пауза хвиль', 'Пауза волн') : tr('Запустити хвилі', 'Запустить волны')}
            className="p-2 rounded-lg bg-[#0a1222]/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            title={isFullscreen ? tr('Згорнути 3D', 'Свернуть 3D') : tr('3D на весь екран', '3D на весь экран')}
            aria-label={isFullscreen ? tr('Згорнути 3D', 'Свернуть 3D') : tr('3D на весь екран', '3D на весь экран')}
            className="p-2 rounded-lg bg-[#0a1222]/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Single Collapsible Ergonomic Bottom Control Dock (Solid dark surface — zero backdrop-blur) */}
        <div className="absolute bottom-3 left-3 right-3 flex flex-col items-center pointer-events-none">
          <div className="pointer-events-auto w-full max-w-2xl rounded-xl bg-[#0a1222]/92 border border-slate-700/85 shadow-lg overflow-hidden">
            {/* Compact Header Bar */}
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-800/90">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <Camera className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                {cameraButtons.map((btn) => (
                  <button
                    key={btn.key}
                    type="button"
                    onClick={() => flyToPreset(btn.key)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      activePreset === btn.key
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setDockExpanded((prev) => !prev)}
                aria-expanded={dockExpanded}
                title={dockExpanded ? tr('Сховати шари', 'Скрыть слои') : tr('Показати шари', 'Показать слои')}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white rounded-md hover:bg-slate-800 shrink-0 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span className="hidden sm:inline">{tr('Шари', 'Слои')}</span>
                {dockExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>

            {/* Collapsible Layer Toggles Row */}
            {dockExpanded && (
              <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {layerButtons.map((item) => {
                    const active = layers[item.key];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleLayer(item.key)}
                        className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-800/95 border-slate-600 text-slate-100'
                            : 'bg-transparent border-slate-800 text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${active ? item.dotClass : 'bg-slate-600'}`}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="hidden md:inline text-[10px] text-slate-400">
                  {tr('Обертання: ЛКМ · Зум: колесо', 'Вращение: ЛКМ · Зум: колесо')}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
