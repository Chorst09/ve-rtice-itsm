import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Camera,
  DoorOpen,
  Eye,
  EyeOff,
  RotateCw,
  Server,
  ShieldAlert,
} from 'lucide-react';
import type { Asset, DatacenterRack } from '../../types/itsm';
import { ASSET_STATUS_LABELS, ASSET_TYPE_LABELS } from '../../utils/itil';

interface PositionedRack {
  rack: DatacenterRack;
  x: number;
  z: number;
  rotY: number;
}

type CameraPresetId = 'tour360' | 'coldAisle' | 'overview' | string;

interface Datacenter360SceneProps {
  racks: DatacenterRack[];
  assets: Asset[];
  clientNamesById?: Record<string, string>;
  selectedAssetId: string;
  impactedAssetIds: Set<string>;
  simulateOutage: boolean;
  onSelectAsset: (assetId: string) => void;
  onToggleSimulateOutage: () => void;
}

const RACK_HEIGHT_M = 2.08;
const RACK_WIDTH_M = 0.64;
const RACK_DEPTH_M = 1.04;
const PLINTH_H = 0.08;
const U_HEIGHT_M = 0.0445;

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
      : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
  } catch {
    return true;
  }
}

function createRaisedFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0d1a30';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle metallic floor tile sheen
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, 'rgba(30, 58, 102, 0.25)');
  grad.addColorStop(1, 'rgba(7, 17, 36, 0.35)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // 2x2 tile seams
  ctx.strokeStyle = '#1e3a5f';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 252);
  ctx.strokeRect(258, 2, 252, 252);
  ctx.strokeRect(2, 258, 252, 252);
  ctx.strokeRect(258, 258, 252, 252);

  // Perforated cooling holes on diagonal tiles
  ctx.fillStyle = '#050b16';
  for (let tx = 0; tx < 2; tx++) {
    for (let ty = 0; ty < 2; ty++) {
      if ((tx + ty) % 2 === 0) {
        const ox = tx * 256 + 34;
        const oy = ty * 256 + 34;
        for (let r = 0; r < 10; r++) {
          for (let c = 0; c < 10; c++) {
            ctx.fillRect(ox + c * 19, oy + r * 19, 8, 8);
          }
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 8);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createRackLabelTexture(
  title: string,
  subtitle: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#061126';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 8);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
  ctx.fillText(title, 20, 46);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 18px ui-monospace, monospace';
  ctx.fillText(subtitle, 20, 76);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDeviceFaceplateTexture(
  asset: Asset,
  statusColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = (asset.uHeight ?? 2) >= 4 ? 256 : 128;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;

  // Anodized dark brushed bezel base
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#1e293b');
  bg.addColorStop(0.5, '#0f172a');
  bg.addColorStop(1, '#09111f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, h);

  // Outer frame highlight
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 508, h - 4);

  if (asset.type === 'switch' || asset.type === 'network') {
    // High-density 24/48 RJ45 + SFP+ port grid
    ctx.fillStyle = '#020617';
    ctx.fillRect(58, 16, 310, h - 32);
    const cols = 16;
    const rows = 2;
    const pw = 15;
    const ph = Math.floor((h - 46) / 2);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = 66 + c * 18.8;
        const py = 22 + r * (ph + 6);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(px, py, pw, ph);
        ctx.fillStyle = (c + r) % 5 === 0 ? '#38bdf8' : '#10b981';
        ctx.fillRect(px + 2, py + 2, 4, 4);
      }
    }
    // 4x 100G QSFP+ fiber uplinks on right
    ctx.fillStyle = '#020617';
    ctx.fillRect(380, 16, 114, h - 32);
    for (let q = 0; q < 4; q++) {
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(390 + q * 24, h * 0.34, 18, h * 0.32);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(393 + q * 24, h * 0.24, 6, 6);
    }
  } else if (asset.type === 'firewall') {
    // Enterprise NGFW front bezel with LCD OLED display + HA LEDs + SFP cages
    ctx.fillStyle = '#0b1930';
    ctx.fillRect(22, 16, 130, h - 32);
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 16, 130, h - 32);
    ctx.fillStyle = '#22d3ee';
    ctx.font = 'bold 16px ui-monospace, monospace';
    ctx.fillText('NGFW ACTIVE', 32, 42);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px ui-monospace, monospace';
    ctx.fillText(`CPU ${asset.cpuPct ?? 35}% · HA`, 32, 68);
    ctx.fillStyle = statusColor;
    ctx.fillRect(32, 82, 92, 6);

    // 12x 10G SFP+ security zones
    for (let c = 0; c < 10; c++) {
      const px = 172 + c * 28;
      ctx.fillStyle = '#020617';
      ctx.fillRect(px, 24, 22, 34);
      ctx.fillStyle = c < 7 ? '#22d3ee' : '#f59e0b';
      ctx.fillRect(px + 4, 28, 6, 5);
      ctx.fillStyle = '#020617';
      ctx.fillRect(px, 68, 22, 34);
    }
  } else if (asset.type === 'storage') {
    // High-density 4U 24-bay All-Flash NVMe / SAS disk array
    const cols = 6;
    const rows = 4;
    const bw = 68;
    const bh = 44;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bx = 42 + c * 74;
        const by = 22 + r * 54;
        ctx.fillStyle = '#162238';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, bw, bh);
        // Drive release latch
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(bx + 6, by + 12, 10, 20);
        // Drive activity LED
        ctx.fillStyle = (c + r) % 4 === 0 ? '#22d3ee' : '#10b981';
        ctx.fillRect(bx + bw - 12, by + 8, 6, 6);
      }
    }
  } else {
    // Compute Server / Hypervisor / DB Host (8-10 hot-swap bays + telemetry badge)
    for (let c = 0; c < 8; c++) {
      const bx = 34 + c * 46;
      ctx.fillStyle = '#172338';
      ctx.fillRect(bx, 20, 40, h - 40);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, 20, 40, h - 40);
      // Airflow vents
      ctx.fillStyle = '#050b16';
      for (let v = 0; v < 4; v++) {
        ctx.fillRect(bx + 6, 30 + v * 14, 22, 6);
      }
      ctx.fillStyle = '#10b981';
      ctx.fillRect(bx + 30, 28, 5, 5);
    }
    // Right-hand telemetry OLED panel
    ctx.fillStyle = '#050f20';
    ctx.fillRect(412, 20, 84, h - 40);
    ctx.fillStyle = statusColor;
    ctx.fillRect(420, 30, 68, 8);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 14px ui-monospace, monospace';
    ctx.fillText(asset.tag.slice(0, 10), 418, 66);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '12px ui-monospace, monospace';
    ctx.fillText(`${asset.tempC ?? 40}°C`, 420, 90);
  }

  // Left rack ear + status bar
  ctx.fillStyle = '#475569';
  ctx.fillRect(4, 6, 14, h - 12);
  ctx.fillRect(494, 6, 14, h - 12);
  ctx.fillStyle = statusColor;
  ctx.fillRect(7, 16, 8, h - 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function Datacenter360Scene({
  racks,
  assets,
  clientNamesById = {},
  selectedAssetId,
  impactedAssetIds,
  simulateOutage,
  onSelectAsset,
  onToggleSimulateOutage,
}: Datacenter360SceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [preset, setPreset] = useState<CameraPresetId>('coldAisle');
  const [doorsOpen, setDoorsOpen] = useState<boolean>(true);
  const [autoTour, setAutoTour] = useState<boolean>(false);
  const [controlsOpen, setControlsOpen] = useState<boolean>(true);
  const [hoveredAssetId, setHoveredAssetId] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const positionedRacks = useMemo<PositionedRack[]>(() => {
    if (racks.length === 0) return [];
    const spacingX = racks.length >= 5 ? 1.35 : 1.65;
    const totalSpan = (racks.length - 1) * spacingX;
    return racks.map((rack, idx) => ({
      rack,
      x: -totalSpan / 2 + idx * spacingX,
      z: -0.45,
      rotY: 0,
    }));
  }, [racks]);

  const selectedRef = useRef(selectedAssetId);
  const onSelectRef = useRef(onSelectAsset);
  const doorsOpenRef = useRef(doorsOpen);
  const autoTourRef = useRef(autoTour);
  const presetRef = useRef<CameraPresetId>(preset);
  const cameraGoalRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
    active: boolean;
  }>({
    pos: new THREE.Vector3(0.1, 1.85, 3.85),
    target: new THREE.Vector3(0, 1.05, -0.45),
    active: false,
  });

  selectedRef.current = selectedAssetId;
  onSelectRef.current = onSelectAsset;
  doorsOpenRef.current = doorsOpen;
  autoTourRef.current = autoTour;
  presetRef.current = preset;

  const rackAssets = useMemo(
    () =>
      assets.filter(
        (a) => a.rackId && typeof a.uPosition === 'number' && (a.uHeight ?? 1) > 0
      ),
    [assets]
  );

  const hoveredAsset = useMemo(
    () => rackAssets.find((a) => a.id === hoveredAssetId) ?? null,
    [rackAssets, hoveredAssetId]
  );

  // Trigger smooth camera focus when preset changes
  const applyCameraPreset = (nextPreset: CameraPresetId) => {
    setPreset(nextPreset);
    if (nextPreset === 'tour360') {
      setAutoTour(true);
      cameraGoalRef.current = {
        pos: new THREE.Vector3(3.6, 2.05, 3.4),
        target: new THREE.Vector3(0, 1.05, -0.45),
        active: true,
      };
      return;
    }

    setAutoTour(false);
    if (nextPreset === 'coldAisle') {
      const zDist = positionedRacks.length >= 4 ? 4.15 : 3.45;
      cameraGoalRef.current = {
        pos: new THREE.Vector3(0, 1.78, zDist),
        target: new THREE.Vector3(0, 1.05, -0.45),
        active: true,
      };
    } else if (nextPreset === 'overview') {
      cameraGoalRef.current = {
        pos: new THREE.Vector3(3.9, 2.9, 3.65),
        target: new THREE.Vector3(0, 0.9, -0.45),
        active: true,
      };
    } else {
      const found = positionedRacks.find((pr) => pr.rack.id === nextPreset);
      if (found) {
        setDoorsOpen(true);
        cameraGoalRef.current = {
          pos: new THREE.Vector3(found.x, 1.38, found.z + 1.95),
          target: new THREE.Vector3(found.x, 1.12, found.z),
          active: true,
        };
      }
    }
  };

  // Keyboard shortcut: 'H' toggles bottom dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setControlsOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Build & run Three.js Datacenter 360° Scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const disposables: {
      geometries: THREE.BufferGeometry[];
      materials: THREE.Material[];
      textures: THREE.Texture[];
    } = { geometries: [], materials: [], textures: [] };

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposables.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposables.materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      disposables.textures.push(t);
      return t;
    };

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('Não foi possível inicializar o motor 3D WebGL neste navegador.');
      return;
    }

    const initW = Math.max(container.clientWidth, 320);
    const initH = Math.max(container.clientHeight, 320);
    const maxDpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(maxDpr);
    renderer.setSize(initW, initH);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#040c1e');
    scene.fog = new THREE.FogExp2('#040c1e', 0.042);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;

    const camera = new THREE.PerspectiveCamera(50, initW / initH, 0.1, 45);
    camera.position.copy(cameraGoalRef.current.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(cameraGoalRef.current.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 0.75;
    controls.maxDistance = 5.4;
    controls.maxPolarAngle = Math.PI * 0.492;
    controls.minPolarAngle = Math.PI * 0.12;
    controls.update();

    controls.addEventListener('start', () => {
      cameraGoalRef.current.active = false;
      if (autoTourRef.current) {
        setAutoTour(false);
      }
    });

    // 3-point + Datacenter cold aisle atmospheric lighting
    const hemiLight = new THREE.HemisphereLight('#bae6fd', '#081226', 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#f8fafc', 1.9);
    keyLight.position.set(2.5, 4.2, 3.8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 14;
      keyLight.shadow.camera.left = -4.5;
      keyLight.shadow.camera.right = 4.5;
      keyLight.shadow.camera.top = 4.5;
      keyLight.shadow.camera.bottom = -4.5;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#38bdf8', 0.9);
    fillLight.position.set(-4, 2.6, -2.5);
    scene.add(fillLight);

    const coldAisleLight = new THREE.PointLight('#22d3ee', 2.2, 8, 1.5);
    coldAisleLight.position.set(0, 2.75, 1.15);
    scene.add(coldAisleLight);

    // -------------------------------------------------------------
    // 1. 360° Datacenter Room Architecture (Floor, Walls, Ceiling)
    // -------------------------------------------------------------
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const floorTex = trackTex(createRaisedFloorTexture(maxAniso));
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.52,
        metalness: 0.28,
      })
    );
    const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(11.5, 9.6)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    // Cold aisle glowing floor guide strips
    const floorStripMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0ea5e9',
        emissive: '#06b6d4',
        emissiveIntensity: 1.35,
        roughness: 0.3,
      })
    );
    for (const zStrip of [0.42, 1.45]) {
      const strip = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(6.4, 0.008, 0.035)),
        floorStripMat
      );
      strip.position.set(0, 0.004, zStrip);
      scene.add(strip);
    }

    // Perimeter Architectural Containment Walls (Full 360° room)
    const wallMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0a162d',
        roughness: 0.72,
        metalness: 0.25,
      })
    );
    const wallTrimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#163159',
        roughness: 0.45,
        metalness: 0.6,
      })
    );
    const wallConfigs = [
      { pos: [0, 1.9, -4.6] as const, size: [11.5, 3.8, 0.16] as const },
      { pos: [0, 1.9, 4.6] as const, size: [11.5, 3.8, 0.16] as const },
      { pos: [-5.65, 1.9, 0] as const, size: [0.16, 3.8, 9.4] as const },
      { pos: [5.65, 1.9, 0] as const, size: [0.16, 3.8, 9.4] as const },
    ];
    wallConfigs.forEach((w) => {
      const wall = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(w.size[0], w.size[1], w.size[2])),
        wallMat
      );
      wall.position.set(w.pos[0], w.pos[1], w.pos[2]);
      scene.add(wall);
    });

    // Perimeter blue accent dado rail around all 4 walls
    const dadoHeights = [0.22, 2.88];
    dadoHeights.forEach((dy) => {
      const nTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.3, 0.05, 0.04)), floorStripMat);
      nTrim.position.set(0, dy, -4.5);
      scene.add(nTrim);
      const sTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.3, 0.05, 0.04)), floorStripMat);
      sTrim.position.set(0, dy, 4.5);
      scene.add(sTrim);
      const wTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.05, 9.1)), floorStripMat);
      wTrim.position.set(-5.55, dy, 0);
      scene.add(wTrim);
      const eTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.05, 9.1)), floorStripMat);
      eTrim.position.set(5.55, dy, 0);
      scene.add(eTrim);
    });

    // Ceiling structure + LED light troffers
    const ceilingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#060e20',
        roughness: 0.85,
        metalness: 0.2,
      })
    );
    const ceiling = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(11.5, 9.6)), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 3.78;
    scene.add(ceiling);

    const ledTrofferMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        emissive: '#7dd3fc',
        emissiveIntensity: 1.9,
        roughness: 0.2,
      })
    );
    for (const lx of [-2.4, 0, 2.4]) {
      for (const lz of [-2.1, 1.35]) {
        const troffer = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(1.15, 0.04, 0.28)),
          ledTrofferMat
        );
        troffer.position.set(lx, 3.74, lz);
        scene.add(troffer);
      }
    }

    // Overhead Fiber & Copper Cable Ladder Trays spanning across racks
    const fiberTrayMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#eab308',
        roughness: 0.38,
        metalness: 0.45,
      })
    );
    const dataTrayMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        roughness: 0.35,
        metalness: 0.5,
      })
    );
    const bridgeSpan = Math.max(5.6, positionedRacks.length * 1.75 + 1.2);
    const fiberBridge = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bridgeSpan, 0.06, 0.24)),
      fiberTrayMat
    );
    fiberBridge.position.set(0, 2.38, -0.32);
    scene.add(fiberBridge);

    const dataBridge = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bridgeSpan, 0.06, 0.24)),
      dataTrayMat
    );
    dataBridge.position.set(0, 2.38, -0.68);
    scene.add(dataBridge);

    // Overhead curved fiber trunks dropping into each rack
    positionedRacks.forEach(({ x, z }) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x, 2.38, -0.32),
        new THREE.Vector3(x, 2.26, z + 0.07),
        new THREE.Vector3(x, 2.08, z),
      ]);
      const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 12, 0.028, 8, false));
      const tube = new THREE.Mesh(tubeGeo, fiberTrayMat);
      scene.add(tube);
    });

    // -------------------------------------------------------------
    // 2. CRAC Precision Cooling Units & Main UPS/PDU (Left/Right/Back)
    // -------------------------------------------------------------
    const cracBodyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#16243d',
        roughness: 0.42,
        metalness: 0.65,
      })
    );
    const cracGrilleMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#091120',
        roughness: 0.6,
        metalness: 0.4,
      })
    );
    const buildCoolingUnit = (xPos: number, zPos: number, rotY: number) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 2.25, 0.78)), cracBodyMat);
      body.position.y = 1.125;
      g.add(body);
      const ventTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.8, 0.04)), cracGrilleMat);
      ventTop.position.set(0, 1.55, 0.39);
      g.add(ventTop);
      const ventBot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.65, 0.04)), cracGrilleMat);
      ventBot.position.set(0, 0.55, 0.39);
      g.add(ventBot);
      const statusBar = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.88, 0.045, 0.05)),
        floorStripMat
      );
      statusBar.position.set(0, 2.12, 0.39);
      g.add(statusBar);
      g.position.set(xPos, 0, zPos);
      g.rotation.y = rotY;
      scene.add(g);
    };
    buildCoolingUnit(-4.65, -0.5, Math.PI / 2);
    buildCoolingUnit(4.65, -0.5, -Math.PI / 2);

    // Rear NOC Wall Display Console & Power Busway Panel
    const upsCabinet = new THREE.Group();
    const upsBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 2.1, 0.85)), wallTrimMat);
    upsBody.position.y = 1.05;
    upsCabinet.add(upsBody);
    const upsScreenMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        emissive: '#0ea5e9',
        emissiveIntensity: 0.9,
      })
    );
    const upsScreen = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.3, 0.03)), upsScreenMat);
    upsScreen.position.set(0, 1.55, 0.43);
    upsCabinet.add(upsScreen);
    upsCabinet.position.set(-2.6, 0, -3.9);
    scene.add(upsCabinet);

    // -------------------------------------------------------------
    // 3. 42U Rack Cabinets & Hardware Chassis (3-12 part assemblies)
    // -------------------------------------------------------------
    const rackMetalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#111d34',
        roughness: 0.36,
        metalness: 0.78,
      })
    );
    const rackRailMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#64748b',
        roughness: 0.32,
        metalness: 0.85,
      })
    );
    const glassDoorMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#0f2544',
        transparent: true,
        opacity: 0.32,
        roughness: 0.14,
        metalness: 0.15,
        reflectivity: 0.9,
      })
    );
    const chassisMetalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.38,
        metalness: 0.72,
      })
    );

    const doorPivots: THREE.Group[] = [];
    const clickableMeshes: THREE.Mesh[] = [];
    const assetVisuals = new Map<
      string,
      {
        beaconMat: THREE.MeshStandardMaterial;
        selectionFrame: THREE.LineSegments;
        group: THREE.Group;
      }
    >();

    positionedRacks.forEach(({ rack: rackDef, x: rx, z: rz }) => {
      const rackGroup = new THREE.Group();
      rackGroup.position.set(rx, 0, rz);

      // Part 1: Plinth & 4 leveling feet
      const plinth = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(RACK_WIDTH_M, PLINTH_H, RACK_DEPTH_M)),
        rackMetalMat
      );
      plinth.position.y = PLINTH_H / 2;
      plinth.castShadow = !isSoftwareGl;
      plinth.receiveShadow = !isSoftwareGl;
      rackGroup.add(plinth);

      // Part 2: Top canopy + overhead accent header plate
      const canopy = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(RACK_WIDTH_M, 0.08, RACK_DEPTH_M)),
        rackMetalMat
      );
      canopy.position.y = RACK_HEIGHT_M - 0.04;
      canopy.castShadow = !isSoftwareGl;
      rackGroup.add(canopy);

      const clientLabel = rackDef.clientId
        ? clientNamesById[rackDef.clientId] || rackDef.name
        : 'Infraestrutura MSP';
      const headerLabelTex = trackTex(
        createRackLabelTexture(rackDef.code, clientLabel.slice(0, 28), rackDef.accentHex)
      );
      const headerLabelMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: headerLabelTex,
          roughness: 0.35,
          metalness: 0.2,
        })
      );
      const headerPlate = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(RACK_WIDTH_M - 0.04, 0.1, 0.025)),
        headerLabelMat
      );
      headerPlate.position.set(0, RACK_HEIGHT_M + 0.055, RACK_DEPTH_M / 2 - 0.02);
      rackGroup.add(headerPlate);

      // Part 3: 4 structural posts + 2 recessed inner vertical U-rails
      const postPositions = [
        [-RACK_WIDTH_M / 2 + 0.025, -RACK_DEPTH_M / 2 + 0.025],
        [RACK_WIDTH_M / 2 - 0.025, -RACK_DEPTH_M / 2 + 0.025],
        [-RACK_WIDTH_M / 2 + 0.025, RACK_DEPTH_M / 2 - 0.025],
        [RACK_WIDTH_M / 2 - 0.025, RACK_DEPTH_M / 2 - 0.025],
      ];
      postPositions.forEach(([px, pz]) => {
        const post = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.046, RACK_HEIGHT_M - PLINTH_H, 0.046)),
          rackMetalMat
        );
        post.position.set(px, PLINTH_H + (RACK_HEIGHT_M - PLINTH_H) / 2, pz);
        rackGroup.add(post);
      });

      for (const railX of [-0.258, 0.258]) {
        const rail = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.022, RACK_HEIGHT_M - 0.18, 0.022)),
          rackRailMat
        );
        rail.position.set(railX, PLINTH_H + (RACK_HEIGHT_M - 0.18) / 2, RACK_DEPTH_M / 2 - 0.09);
        rackGroup.add(rail);
      }

      // Part 4: Side panels & Rear PDU dual-feed power strips
      for (const sideX of [-RACK_WIDTH_M / 2 + 0.01, RACK_WIDTH_M / 2 - 0.01]) {
        const sidePanel = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.016, RACK_HEIGHT_M - 0.16, RACK_DEPTH_M - 0.08)),
          rackMetalMat
        );
        sidePanel.position.set(sideX, RACK_HEIGHT_M / 2, 0);
        sidePanel.castShadow = !isSoftwareGl;
        rackGroup.add(sidePanel);
      }

      // Rear ventilated door + Red/Blue PDU busbars (visible during 360° orbit behind racks)
      const rearPanel = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(RACK_WIDTH_M - 0.06, RACK_HEIGHT_M - 0.16, 0.02)),
        cracGrilleMat
      );
      rearPanel.position.set(0, RACK_HEIGHT_M / 2, -RACK_DEPTH_M / 2 + 0.02);
      rackGroup.add(rearPanel);

      const pduMatA = trackMat(
        new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#ef4444', emissiveIntensity: 0.45 })
      );
      const pduMatB = trackMat(
        new THREE.MeshStandardMaterial({ color: '#0284c7', emissive: '#38bdf8', emissiveIntensity: 0.45 })
      );
      const pduA = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.035, 1.7, 0.03)), pduMatA);
      pduA.position.set(-0.22, 1.04, -RACK_DEPTH_M / 2 + 0.07);
      rackGroup.add(pduA);
      const pduB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.035, 1.7, 0.03)), pduMatB);
      pduB.position.set(0.22, 1.04, -RACK_DEPTH_M / 2 + 0.07);
      rackGroup.add(pduB);

      // Part 5: Pivoting Front Smoked-Glass Door (hinged on left post)
      const doorPivot = new THREE.Group();
      doorPivot.position.set(-RACK_WIDTH_M / 2 + 0.02, PLINTH_H + 0.02, RACK_DEPTH_M / 2 - 0.01);

      const doorGlass = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(RACK_WIDTH_M - 0.06, RACK_HEIGHT_M - 0.18, 0.012)),
        glassDoorMat
      );
      doorGlass.position.set((RACK_WIDTH_M - 0.04) / 2, (RACK_HEIGHT_M - 0.18) / 2, 0);
      doorPivot.add(doorGlass);

      const doorHandle = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.022, 0.16, 0.028)),
        rackRailMat
      );
      doorHandle.position.set(RACK_WIDTH_M - 0.07, (RACK_HEIGHT_M - 0.18) / 2, 0.015);
      doorPivot.add(doorHandle);

      rackGroup.add(doorPivot);
      doorPivots.push(doorPivot);

      // Part 6: Mounted Equipment Chassis mapped from CMDB `rackAssets`
      const devicesInRack = rackAssets.filter((a) => a.rackId === rackDef.id);
      devicesInRack.forEach((asset) => {
        const uPos = asset.uPosition ?? 1;
        const uHeight = asset.uHeight ?? 2;
        const hMeters = Math.max(0.042, uHeight * U_HEIGHT_M - 0.004);
        const centerY = PLINTH_H + 0.04 + (uPos - 1 + uHeight / 2) * U_HEIGHT_M;

        const isImpacted =
          asset.status === 'incident' ||
          asset.id === selectedRef.current ||
          (simulateOutage && impactedAssetIds.has(asset.id));

        const statusHex =
          asset.status === 'incident' || (simulateOutage && impactedAssetIds.has(asset.id))
            ? '#ef4444'
            : asset.status === 'maintenance'
              ? '#f59e0b'
              : '#10b981';

        const deviceGroup = new THREE.Group();
        deviceGroup.position.set(0, centerY, -0.02);

        // Deep Chassis Body
        const bodyGeo = trackGeo(new THREE.BoxGeometry(0.49, hMeters, 0.82));
        const bodyMesh = new THREE.Mesh(bodyGeo, chassisMetalMat);
        bodyMesh.userData.assetId = asset.id;
        clickableMeshes.push(bodyMesh);
        deviceGroup.add(bodyMesh);

        // Procedural Front Faceplate Texture
        const faceTex = trackTex(createDeviceFaceplateTexture(asset, statusHex, maxAniso));
        const faceMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: faceTex,
            roughness: 0.34,
            metalness: 0.62,
          })
        );
        const faceMesh = new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(0.495, hMeters)),
          faceMat
        );
        faceMesh.position.set(0, 0, 0.415);
        faceMesh.userData.assetId = asset.id;
        clickableMeshes.push(faceMesh);
        deviceGroup.add(faceMesh);

        // Rack-mount brushed handles on both ears
        for (const earX of [-0.254, 0.254]) {
          const handle = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(0.014, hMeters * 0.68, 0.032)),
            rackRailMat
          );
          handle.position.set(earX, 0, 0.422);
          handle.userData.assetId = asset.id;
          clickableMeshes.push(handle);
          deviceGroup.add(handle);
        }

        // Emissive status beacon LED bar
        const beaconMat = trackMat(
          new THREE.MeshStandardMaterial({
            color: statusHex,
            emissive: statusHex,
            emissiveIntensity: isImpacted ? 2.4 : 1.4,
            roughness: 0.2,
          })
        );
        const beacon = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.012, hMeters * 0.72, 0.016)),
          beaconMat
        );
        beacon.position.set(-0.236, 0, 0.422);
        deviceGroup.add(beacon);

        // Crisp 3D selection highlight wireframe
        const edgesGeo = trackGeo(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(0.515, hMeters + 0.01, 0.86))
        );
        const edgeMat = trackMat(
          new THREE.LineBasicMaterial({
            color: '#22d3ee',
            transparent: true,
            opacity: asset.id === selectedRef.current ? 0.95 : 0,
          })
        );
        const selectionFrame = new THREE.LineSegments(edgesGeo, edgeMat);
        deviceGroup.add(selectionFrame);

        rackGroup.add(deviceGroup);
        assetVisuals.set(asset.id, {
          beaconMat,
          selectionFrame,
          group: deviceGroup,
        });
      });

      scene.add(rackGroup);
    });

    // -------------------------------------------------------------
    // 4. Raycasting (Hover Cursor + Click to Inspect Asset)
    // -------------------------------------------------------------
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const updatePointerNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointerNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      const hitId = hits[0]?.object?.userData?.assetId as string | undefined;
      renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
      setHoveredAssetId((prev) => (prev === (hitId ?? null) ? prev : (hitId ?? null)));
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 6) return; // Ignore orbit drag releases
      updatePointerNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      const hitId = hits[0]?.object?.userData?.assetId as string | undefined;
      if (hitId) {
        onSelectRef.current(hitId);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // -------------------------------------------------------------
    // 5. ResizeObserver + WebGL Context Loss Handling + Render Loop
    // -------------------------------------------------------------
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 200);
      const h = Math.max(entry.contentRect.height, 200);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('Contexto WebGL pausado temporariamente. Recarregue se persistir.');
    };
    const onContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    let rafId = 0;
    let alive = true;
    let prevTs = performance.now();
    let tourAngle = Math.atan2(camera.position.x, camera.position.z);

    const tick = (nowTs: number) => {
      if (!alive) return;
      const dt = Math.min((nowTs - prevTs) / 1000, 0.08);
      prevTs = nowTs;

      // Animate Rack Front Doors (open = -105° around Y hinge)
      const targetDoorRot = doorsOpenRef.current ? -Math.PI * 0.58 : 0;
      const doorAlpha = 1 - Math.exp(-8 * dt);
      doorPivots.forEach((pivot) => {
        pivot.rotation.y += (targetDoorRot - pivot.rotation.y) * doorAlpha;
      });

      // Highlight selected asset frame
      assetVisuals.forEach((vis, id) => {
        const lineMat = vis.selectionFrame.material as THREE.LineBasicMaterial;
        const isSel = id === selectedRef.current;
        lineMat.opacity = isSel ? 0.95 : 0;
      });

      // Smooth 360° orbital tour or preset camera fly-to
      if (autoTourRef.current) {
        tourAngle += dt * 0.24;
        const radius = 3.55;
        camera.position.set(
          Math.sin(tourAngle) * radius,
          1.78 + Math.sin(tourAngle * 2) * 0.16,
          Math.cos(tourAngle) * radius - 0.35
        );
        controls.target.set(0, 1.02, -0.35);
      } else if (cameraGoalRef.current.active) {
        const camAlpha = 1 - Math.exp(-6.5 * dt);
        camera.position.lerp(cameraGoalRef.current.pos, camAlpha);
        controls.target.lerp(cameraGoalRef.current.target, camAlpha);
        if (
          camera.position.distanceTo(cameraGoalRef.current.pos) < 0.02 &&
          controls.target.distanceTo(cameraGoalRef.current.target) < 0.02
        ) {
          cameraGoalRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        window.setTimeout(() => {
          if (alive) rafId = window.requestAnimationFrame(tick);
        }, 40);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      alive = false;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      envTarget.dispose();
      pmrem.dispose();
      roomEnv.dispose();
      disposables.geometries.forEach((g) => g.dispose());
      disposables.materials.forEach((m) => m.dispose());
      disposables.textures.forEach((t) => t.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [positionedRacks, rackAssets, clientNamesById, simulateOutage, impactedAssetIds]);

  const cameraButtons: Array<{ id: CameraPresetId; label: string }> = [
    { id: 'coldAisle', label: 'Corredor Frio' },
    { id: 'tour360', label: 'Tour 360°' },
    { id: 'overview', label: 'Vista Geral Sala' },
    ...positionedRacks.slice(0, 5).map(({ rack }) => ({
      id: rack.id,
      label: rack.code,
    })),
  ];

  return (
    <div className="relative w-full h-[540px] sm:h-[600px] rounded-2xl overflow-hidden border border-cyan-500/30 bg-[#040c1e] shadow-xl select-none">
      {/* WebGL Canvas Mount */}
      <div ref={mountRef} className="w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/95 p-6 text-center">
          <div className="max-w-sm space-y-2">
            <Server className="w-8 h-8 text-cyan-400 mx-auto" />
            <p className="text-sm font-semibold text-white">{webglError}</p>
            <p className="text-xs text-slate-400">
              Utilize a aba Racks & Servidores 2D para gerenciar todos os slots 42U.
            </p>
          </div>
        </div>
      )}

      {/* Slim Top-Left Room Identification Badge (No backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute top-3.5 left-3.5 flex flex-col gap-1.5">
        <div className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-[#061229]/95 px-3 py-1.5 text-xs shadow-lg">
          <Camera className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="font-semibold text-white">
            Sala Cofre Datacenter 360° · Tier III
          </span>
          <span className="text-slate-400 hidden sm:inline">
            · Arraste 360° · Scroll para zoom · Clique no equipamento
          </span>
        </div>

        {hoveredAsset && (
          <div className="inline-flex items-center gap-2.5 rounded-lg border border-sky-400/50 bg-[#071530]/95 px-3 py-1.5 text-xs text-slate-100 shadow-lg">
            <span className="font-mono font-bold text-cyan-300">
              {hoveredAsset.tag}
            </span>
            <span className="font-medium truncate max-w-[220px]">
              {hoveredAsset.name}
            </span>
            <span className="text-slate-400">
              {hoveredAsset.rackId} · U{hoveredAsset.uPosition} ({ASSET_TYPE_LABELS[hoveredAsset.type]})
            </span>
            <span
              className={`font-semibold ${
                hoveredAsset.status === 'incident'
                  ? 'text-red-400'
                  : hoveredAsset.status === 'maintenance'
                    ? 'text-amber-400'
                    : 'text-emerald-400'
              }`}
            >
              {ASSET_STATUS_LABELS[hoveredAsset.status]}
            </span>
          </div>
        )}
      </div>

      {/* Top-Right Compact Collapse Toggle ('H') */}
      <button
        type="button"
        onClick={() => setControlsOpen((v) => !v)}
        className="absolute top-3.5 right-3.5 inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#061229]/95 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-cyan-400/60 hover:text-cyan-300"
        title="Mostrar ou ocultar controles (Atalho: H)"
      >
        {controlsOpen ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
        {controlsOpen ? 'Ocultar Barra (H)' : 'Controles 3D (H)'}
      </button>

      {/* Collapsible Bottom Control Dock (Zero side-panel occlusion, zero backdrop-blur) */}
      {controlsOpen && (
        <div className="absolute bottom-3.5 left-3.5 right-3.5 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-cyan-500/35 bg-[#061229]/95 px-3 py-2.5 shadow-2xl">
          <div className="flex flex-wrap items-center gap-1.5">
            {cameraButtons.map((btn) => {
              const active =
                btn.id === 'tour360'
                  ? autoTour
                  : !autoTour && preset === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => applyCameraPreset(btn.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-cyan-500 text-slate-950 shadow-sm'
                      : 'bg-[#0b1f42] text-slate-200 border border-slate-700/80 hover:border-cyan-400/60 hover:text-cyan-200'
                  }`}
                >
                  {btn.id === 'tour360' && <RotateCw className="w-3 h-3" />}
                  {btn.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDoorsOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                doorsOpen
                  ? 'border-cyan-400/60 bg-cyan-950/80 text-cyan-300'
                  : 'border-slate-700 bg-[#0b1f42] text-slate-300 hover:border-slate-500'
              }`}
            >
              <DoorOpen className="w-3.5 h-3.5" />
              {doorsOpen ? 'Portas Abertas' : 'Fechar Portas'}
            </button>

            <button
              type="button"
              onClick={onToggleSimulateOutage}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                simulateOutage
                  ? 'border-red-500/70 bg-red-950/90 text-red-300'
                  : 'border-slate-700 bg-[#0b1f42] text-slate-300 hover:border-red-400/60'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              {simulateOutage ? 'Simulação de Queda Ativa' : 'Simular Queda'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
