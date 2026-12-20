import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Box, Eye, Compass, RotateCcw, Sun, Sunset, Moon, AlertTriangle } from 'lucide-react';
import {
  createAsphaltTexture,
  createSidewalkTexture,
  createIndianKerbTexture,
  createBuildingFacadeTexture,
  createSignBoardTexture,
  createLaneArrowTexture,
  createCountdownCanvas,
} from './IndianTextures';

const DIRECTIONS = ['North', 'East', 'South', 'West'];

const EMERGENCY_COLORS = {
  fire_truck: { body: 0xdc2626, accent: 0xfef2f2 },
  ambulance: { body: 0xf8fafc, accent: 0xef4444 },
  police: { body: 0x1e3a8a, accent: 0x3b82f6 },
};

const CAR_PALETTE = [0xf8fafc, 0xcbd5e1, 0x2563eb, 0xdc2626, 0x334155, 0x0284c7, 0xd97706];

function createVehicleMesh(type, colorHex) {
  const group = new THREE.Group();
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.18,
    metalness: 0.78,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.9 });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const wheelGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.14, 12);
  wheelGeo.rotateZ(Math.PI / 2);

  if (type === 'auto') {
    // Classic Indian yellow-and-green Auto-rickshaw
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4, metalness: 0.2 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.2 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.75 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.46, 1.48), greenMat);
    base.position.y = 0.38;
    base.castShadow = true;
    group.add(base);

    const mid = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.26, 1.25), yellowMat);
    mid.position.set(0, 0.68, -0.05);
    group.add(mid);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.44, 1.18), canopyMat);
    roof.position.set(0, 1.0, -0.08);
    roof.castShadow = true;
    group.add(roof);

    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.36, 0.08), glassMat);
    frontGlass.position.set(0, 0.9, 0.56);
    frontGlass.rotation.x = -0.18;
    group.add(frontGlass);

    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10), headlightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 0.46, 0.76);
    group.add(lamp);

    [
      [0, 0.16, 0.55],
      [-0.42, 0.16, -0.42],
      [0.42, 0.16, -0.42],
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.scale.set(0.8, 0.85, 0.85);
      w.position.set(wx, wy, wz);
      group.add(w);
    });
    return group;
  }

  if (type === 'bike') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.45 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.42, 1.2), bodyMat);
    frame.position.y = 0.34;
    frame.castShadow = true;
    group.add(frame);

    const rider = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.5, 0.4), glassMat);
    rider.position.set(0, 0.78, -0.05);
    group.add(rider);

    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
    );
    helmet.position.set(0, 1.15, -0.02);
    group.add(helmet);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.06), headlightMat);
    lamp.position.set(0, 0.44, 0.62);
    group.add(lamp);
    return group;
  }

  if (type === 'bus') {
    // Low-floor Indian AC City Bus (Delhi DTC / BMTC / BEST vibe)
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.38, metalness: 0.25 });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.46, 3.85), bodyMat);
    chassis.position.y = 0.92;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    group.add(chassis);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(1.44, 0.18, 3.86),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    stripe.position.set(0, 0.56, 0);
    group.add(stripe);

    const windows = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.5, 3.45), glassMat);
    windows.position.set(0, 1.18, 0.05);
    group.add(windows);

    // Roof AC pod
    const acPod = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.2, 1.6),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 })
    );
    acPod.position.set(0, 1.74, 0.1);
    group.add(acPod);

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), headlightMat);
    const hlR = hlL.clone();
    hlL.position.set(-0.44, 0.46, 1.94);
    hlR.position.set(0.44, 0.46, 1.94);
    group.add(hlL, hlR);

    [
      [-0.7, 0.2, 1.15],
      [0.7, 0.2, 1.15],
      [-0.7, 0.2, -1.15],
      [0.7, 0.2, -1.15],
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.scale.set(1.2, 1.25, 1.25);
      w.position.set(wx, wy, wz);
      group.add(w);
    });
    return group;
  }

  if (type === 'truck') {
    // Classic Indian highway cargo truck
    const cabMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.42, metalness: 0.25 });
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.28, 1.16, 1.18), cabMat);
    cab.position.set(0, 0.78, 1.12);
    cab.castShadow = true;
    group.add(cab);

    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(1.26, 0.24, 0.7),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
    );
    crown.position.set(0, 1.46, 1.0);
    group.add(crown);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.42, 0.12), glassMat);
    windshield.position.set(0, 1.02, 1.68);
    group.add(windshield);

    const cargoMat = new THREE.MeshStandardMaterial({ color: 0xc2935c, roughness: 0.72 });
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.56, 2.48), cargoMat);
    cargo.position.set(0, 1.02, -0.78);
    cargo.castShadow = true;
    group.add(cargo);

    const tarpMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.8 });
    const tarp = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.24, 2.52), tarpMat);
    tarp.position.set(0, 1.82, -0.78);
    group.add(tarp);

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.08), headlightMat);
    const hlR = hlL.clone();
    hlL.position.set(-0.4, 0.45, 1.72);
    hlR.position.set(0.4, 0.45, 1.72);
    group.add(hlL, hlR);
    return group;
  }

  if (type === 'emergency') {
    const emCfg = EMERGENCY_COLORS[colorHex] || EMERGENCY_COLORS.ambulance;
    const emBodyMat = new THREE.MeshStandardMaterial({
      color: emCfg.body,
      roughness: 0.28,
      metalness: 0.35,
    });
    const isFire = colorHex === 'fire_truck';
    const length = isFire ? 3.5 : colorHex === 'ambulance' ? 2.9 : 2.3;
    const height = isFire ? 1.42 : colorHex === 'ambulance' ? 1.32 : 0.8;
    const width = isFire ? 1.36 : 1.18;

    const base = new THREE.Mesh(new THREE.BoxGeometry(width, height, length), emBodyMat);
    base.position.y = height / 2 + 0.18;
    base.castShadow = true;
    group.add(base);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.04, 0.22, length * 0.88),
      new THREE.MeshBasicMaterial({ color: emCfg.accent })
    );
    stripe.position.set(0, height * 0.56 + 0.18, 0);
    group.add(stripe);

    if (isFire) {
      const ladder = new THREE.Mesh(
        new THREE.BoxGeometry(0.44, 0.12, 2.7),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.3 })
      );
      ladder.position.set(0, height + 0.24, -0.1);
      group.add(ladder);
    }

    const beaconRedMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
    const beaconBlueMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
    const barL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.28), beaconRedMat);
    const barR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.28), beaconBlueMat);
    barL.position.set(-0.24, height + 0.3, length * 0.2);
    barR.position.set(0.24, height + 0.3, length * 0.2);
    group.add(barL, barR);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.65, 32),
      new THREE.MeshBasicMaterial({
        color: isFire ? 0xef4444 : colorHex === 'police' ? 0x3b82f6 : 0xf43f5e,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    group.add(ring);

    group.userData = { beaconRedMat, beaconBlueMat, ring };
    return group;
  }

  // Modern Sedan / Hatchback
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.28,
    metalness: 0.52,
  });
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.44, 2.08), bodyMat);
  lower.position.y = 0.38;
  lower.castShadow = true;
  lower.receiveShadow = true;
  group.add(lower);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.4, 1.08), bodyMat);
  cabin.position.set(0, 0.74, -0.06);
  cabin.castShadow = true;
  group.add(cabin);

  const windshields = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.28, 0.94), glassMat);
  windshields.position.set(0, 0.75, -0.06);
  group.add(windshields);

  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.06), headlightMat);
  const hlR = hlL.clone();
  hlL.position.set(-0.35, 0.38, 1.05);
  hlR.position.set(0.35, 0.38, 1.05);
  group.add(hlL, hlR);

  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.06), taillightMat);
  const tlR = tlL.clone();
  tlL.position.set(-0.35, 0.38, -1.05);
  tlR.position.set(0.35, 0.38, -1.05);
  group.add(tlL, tlR);

  [
    [-0.54, 0.18, 0.64],
    [0.54, 0.18, 0.64],
    [-0.54, 0.18, -0.64],
    [0.54, 0.18, -0.64],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, wy, wz);
    group.add(w);
  });

  return group;
}

function createIndianTree() {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 2.2, 8), trunkMat);
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  tree.add(trunk);

  const foliageColors = [0x2e7d32, 0x388e3c, 0x4caf50];
  [
    [0, 2.9, 0, 1.35, 0],
    [0.65, 2.55, 0.45, 0.9, 1],
    [-0.6, 2.6, -0.4, 0.95, 2],
    [0.2, 3.45, -0.25, 0.85, 1],
  ].forEach(([x, y, z, r, ci]) => {
    const crown = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 1),
      new THREE.MeshStandardMaterial({ color: foliageColors[ci], roughness: 0.86 })
    );
    crown.position.set(x, y, z);
    crown.castShadow = true;
    crown.receiveShadow = true;
    tree.add(crown);
  });

  return tree;
}

function createStreetLamp(side = 1) {
  const lamp = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.72, roughness: 0.35 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.2, 8), poleMat);
  pole.position.y = 2.6;
  pole.castShadow = true;
  lamp.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.08), poleMat);
  arm.position.set(0.65 * side, 5.15, 0);
  lamp.add(arm);

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.12, 0.22),
    new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
  );
  head.position.set(1.25 * side, 5.1, 0);
  lamp.add(head);
  return lamp;
}

const CAMERA_PRESETS = {
  iso: { pos: [20, 15.5, 21], target: [0, 1.2, 0] },
  top: { pos: [0, 35, 0.5], target: [0, 0, 0] },
  street: { pos: [11.5, 4.4, 12.5], target: [-1, 2.2, -1] },
};

const LIGHTING_PRESETS = {
  day: { bg: 0x8ec5ea, fog: 0xb7dcf4, fogD: 0.0085, hemiTop: 0xdbeafe, hemiBot: 0x6b7280, hemiI: 1.25, sunC: 0xfff7e6, sunI: 2.0 },
  golden: { bg: 0xf2b580, fog: 0xf0be93, fogD: 0.011, hemiTop: 0xfde68a, hemiBot: 0x4b5563, hemiI: 0.95, sunC: 0xffd08a, sunI: 2.2 },
  night: { bg: 0x0b1222, fog: 0x0e162a, fogD: 0.014, hemiTop: 0x60a5fa, hemiBot: 0x0f172a, hemiI: 0.55, sunC: 0x93c5fd, sunI: 0.7 },
};

export default function Intersection3D({
  lanes,
  statsByDir,
  activePhase,
  signalState,
  remainingSeconds = 30,
  cameraFault,
  paused,
  speed = 1,
  junctionName = 'Connaught Place · Outer Circle',
  roadLabels = { N: 'MG ROAD', E: 'NH-48 · GURUGRAM', S: 'RING ROAD', W: 'METRO STATION' },
}) {
  const containerRef = useRef(null);
  const targetCamRef = useRef(null);
  const [webglError, setWebglError] = useState(false);
  const [preset, setPreset] = useState('iso');
  const [timeOfDay, setTimeOfDay] = useState('day');

  const stateRef = useRef({
    lanes,
    statsByDir,
    activePhase,
    signalState,
    remainingSeconds,
    cameraFault,
    paused,
    speed,
    timeOfDay,
  });
  stateRef.current = {
    lanes,
    statsByDir,
    activePhase,
    signalState,
    remainingSeconds,
    cameraFault,
    paused,
    speed,
    timeOfDay,
  };

  const switchPreset = (key) => {
    setPreset(key);
    const cfg = CAMERA_PRESETS[key];
    if (cfg) {
      targetCamRef.current = {
        pos: new THREE.Vector3(...cfg.pos),
        target: new THREE.Vector3(...cfg.target),
      };
    }
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setWebglError(true);
      return;
    }

    const w = container.clientWidth || 720;
    const h = container.clientHeight || 500;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initL = LIGHTING_PRESETS.day;
    scene.background = new THREE.Color(initL.bg);
    const fog = new THREE.FogExp2(initL.fog, initL.fogD);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 180);
    camera.position.set(...CAMERA_PRESETS.iso.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2.12;
    controls.minDistance = 8.5;
    controls.maxDistance = 52;
    controls.target.set(...CAMERA_PRESETS.iso.target);
    controls.addEventListener('start', () => {
      targetCamRef.current = null;
    });

    // Rich outdoor lighting
    const hemiLight = new THREE.HemisphereLight(initL.hemiTop, initL.hemiBot, initL.hemiI);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(initL.sunC, initL.sunI);
    sunLight.position.set(22, 32, 18);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 88;
    const sc = 28;
    sunLight.shadow.camera.left = -sc;
    sunLight.shadow.camera.right = sc;
    sunLight.shadow.camera.top = sc;
    sunLight.shadow.camera.bottom = -sc;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.65);
    fillLight.position.set(-22, 16, -20);
    scene.add(fillLight);

    // Procedural Textures
    const asphaltTex = createAsphaltTexture();
    const sidewalkTex = createSidewalkTexture();
    const kerbTex = createIndianKerbTexture();
    const arrowTex = createLaneArrowTexture();
    const facadeGlass = createBuildingFacadeTexture('glass');
    const facadeCommercial = createBuildingFacadeTexture('commercial');
    const facadeTerracotta = createBuildingFacadeTexture('terracotta');
    const facadeResidential = createBuildingFacadeTexture('residential');

    const groundMat = new THREE.MeshStandardMaterial({ color: 0x7a8a6f, roughness: 0.96 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Real Asphalt Multi-lane Roads
    const roadWidth = 9.0;
    const roadLength = 76;
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.82,
      metalness: 0.08,
    });

    const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth, roadLength), roadMat);
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.y = 0.02;
    roadNS.receiveShadow = true;
    scene.add(roadNS);

    const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(roadLength, roadWidth), roadMat);
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.position.y = 0.025;
    roadEW.receiveShadow = true;
    scene.add(roadEW);

    // Crisp Central Concrete Medians with Indian Yellow/Black hazard painting
    const medianMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.8 });
    [
      [0, -18, 0.55, 24],
      [0, 18, 0.55, 24],
      [18, 0, 24, 0.55],
      [-18, 0, 24, 0.55],
    ].forEach(([mx, mz, mw, md]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(mw, 0.28, md), medianMat);
      m.position.set(mx, 0.14, mz);
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
    });

    // White Zebra Crossings + Stop Bars + Lane Arrows
    const whitePaint = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.92 });
    for (let i = -3.4; i <= 3.4; i += 0.98) {
      const zN = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 1.5), whitePaint);
      zN.rotation.x = -Math.PI / 2;
      zN.position.set(i, 0.04, -5.4);
      const zS = zN.clone();
      zS.position.set(i, 0.04, 5.4);

      const zE = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.46), whitePaint);
      zE.rotation.x = -Math.PI / 2;
      zE.position.set(5.4, 0.04, i);
      const zW = zE.clone();
      zW.position.set(-5.4, 0.04, i);
      scene.add(zN, zS, zE, zW);
    }

    // Thick Stop Bars
    [
      [-2.1, -6.55, 3.8, 0.28],
      [2.1, 6.55, 3.8, 0.28],
      [6.55, -2.1, 0.28, 3.8],
      [-6.55, 2.1, 0.28, 3.8],
    ].forEach(([x, z, pw, pd]) => {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), whitePaint);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(x, 0.042, z);
      scene.add(bar);
    });

    // Directional Arrows on Asphalt
    const arrowMat = new THREE.MeshBasicMaterial({ map: arrowTex, transparent: true, depthWrite: false });
    [
      [-2.1, -10.5, Math.PI],
      [2.1, 10.5, 0],
      [10.5, -2.1, -Math.PI / 2],
      [-10.5, 2.1, Math.PI / 2],
    ].forEach(([x, z, ry]) => {
      const arr = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.3), arrowMat);
      arr.rotation.x = -Math.PI / 2;
      arr.rotation.z = ry;
      arr.position.set(x, 0.042, z);
      scene.add(arr);
    });

    // Raised Paved Footpaths + Classic Yellow/Black Indian Kerbstone Edges + Real Buildings + Trees + Shops
    const sidewalkMat = new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.9 });
    const kerbEdgeMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.78 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.88 });
    const glassRoofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.5 });
    const waterTankMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45 });

    const facadeMats = {
      glass: new THREE.MeshStandardMaterial({ map: facadeGlass, roughness: 0.24, metalness: 0.45 }),
      commercial: new THREE.MeshStandardMaterial({ map: facadeCommercial, roughness: 0.78 }),
      terracotta: new THREE.MeshStandardMaterial({ map: facadeTerracotta, roughness: 0.82 }),
      residential: new THREE.MeshStandardMaterial({ map: facadeResidential, roughness: 0.84 }),
    };

    const shopSigns = [
      createSignBoardTexture('METRO MART', 'OPEN 24×7', '#0f4c81', '#ffffff'),
      createSignBoardTexture('CITY PHARMACY', 'MEDICAL · 24H', '#0f766e', '#ffffff'),
      createSignBoardTexture('CHAI & CAFE', 'FRESH BREW', '#9a3412', '#fef3c7'),
      createSignBoardTexture('BHARAT BANK', 'ATM · BRANCH', '#1e3a8a', '#fde047'),
    ];

    const cornerSigns = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];

    cornerSigns.forEach(([sx, sz], cIdx) => {
      // Interlocking paver plaza
      const pad = new THREE.Mesh(new THREE.BoxGeometry(28, 0.26, 28), sidewalkMat);
      pad.position.set(sx * 18.6, 0.13, sz * 18.6);
      pad.receiveShadow = true;
      scene.add(pad);

      // Iconic Yellow & Black Kerb Strips facing the roads
      const kerbNS = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 28.1), kerbEdgeMat);
      kerbNS.position.set(sx * 4.66, 0.15, sz * 18.6);
      const kerbEW = new THREE.Mesh(new THREE.BoxGeometry(28.1, 0.3, 0.32), kerbEdgeMat);
      kerbEW.position.set(sx * 18.6, 0.15, sz * 4.66);
      scene.add(kerbNS, kerbEW);

      // Corner avenue trees + street lamps
      const t1 = createIndianTree();
      t1.position.set(sx * 6.2, 0.26, sz * 6.2);
      const t2 = createIndianTree();
      t2.position.set(sx * 6.2, 0.26, sz * 15.2);
      const t3 = createIndianTree();
      t3.position.set(sx * 15.2, 0.26, sz * 6.2);
      scene.add(t1, t2, t3);

      const lamp1 = createStreetLamp(-sx);
      lamp1.position.set(sx * 5.2, 0.26, sz * 10.6);
      scene.add(lamp1);

      // Realistic multi-building architectural cluster on each corner
      const buildings = [
        { ox: 10.2, oz: 10.0, w: 5.4, h: 7.4 + (cIdx % 2) * 2.2, d: 5.2, style: cIdx % 2 === 0 ? 'terracotta' : 'commercial', shop: true },
        { ox: 17.5, oz: 10.2, w: 5.8, h: 12.2 + cIdx * 1.4, d: 5.4, style: cIdx === 1 || cIdx === 2 ? 'glass' : 'residential', tank: cIdx % 2 === 0 },
        { ox: 10.4, oz: 17.6, w: 5.2, h: 9.8 + ((cIdx + 1) % 3) * 1.8, d: 5.8, style: cIdx === 0 || cIdx === 3 ? 'glass' : 'commercial', tank: true },
        { ox: 18.4, oz: 18.6, w: 7.0, h: 15.5 + (cIdx % 2) * 3.5, d: 6.8, style: cIdx % 2 === 0 ? 'glass' : 'residential', penthouse: true },
      ];

      buildings.forEach((b, bIdx) => {
        const fMat = facadeMats[b.style];
        const rMat = b.style === 'glass' ? glassRoofMat : roofMat;
        const mats = [fMat, fMat, rMat, rMat, fMat, fMat];
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mats);
        mesh.position.set(sx * b.ox, b.h / 2 + 0.26, sz * b.oz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);

        // Parapet edge wall
        const parapet = new THREE.Mesh(
          new THREE.BoxGeometry(b.w + 0.16, 0.35, b.d + 0.16),
          b.style === 'glass' ? glassRoofMat : new THREE.MeshStandardMaterial({ color: 0xe2dcd0, roughness: 0.85 })
        );
        parapet.position.set(sx * b.ox, b.h + 0.42, sz * b.oz);
        scene.add(parapet);

        // Iconic Indian rooftop water tank on apartments / commercial buildings
        if (b.tank) {
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.05, 12), waterTankMat);
          tank.position.set(sx * (b.ox + 1.2), b.h + 1.05, sz * (b.oz - 1.0));
          tank.castShadow = true;
          scene.add(tank);
        }

        // Rooftop lift-room penthouse on tallest tower
        if (b.penthouse) {
          const ph = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 2.6), rMat);
          ph.position.set(sx * b.ox, b.h + 1.35, sz * b.oz);
          scene.add(ph);
        }

        // Crisp illuminated storefront signage on corner commercial buildings
        if (b.shop) {
          const sTex = shopSigns[(cIdx + bIdx) % shopSigns.length];
          const signMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(3.8, 0.9),
            new THREE.MeshBasicMaterial({ map: sTex })
          );
          signMesh.position.set(sx * b.ox, 2.35, sz * (b.oz - b.d / 2 - 0.04));
          signMesh.rotation.y = sz < 0 ? 0 : Math.PI;
          scene.add(signMesh);
        }
      });
    });

    // Overhead Indian Green Highway Gantry Signboard (North approach)
    const gantryMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.35 });
    const gL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 6.2, 10), gantryMat);
    gL.position.set(-5.0, 3.1, -13.5);
    const gR = gL.clone();
    gR.position.x = 5.0;
    const gBar = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.24, 0.24), gantryMat);
    gBar.position.set(0, 6.1, -13.5);
    scene.add(gL, gR, gBar);

    const signN = createSignBoardTexture(roadLabels.E || 'NH-48 · GURUGRAM', 'EXIT ↑  ·  CITY CENTRE →');
    const signBoardN = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 1.55),
      new THREE.MeshBasicMaterial({ map: signN, side: THREE.DoubleSide })
    );
    signBoardN.position.set(0, 6.1, -13.34);
    scene.add(signBoardN);

    // 4 Realistic Indian Traffic Signal Gantries with LIVE 3D LED Countdown Timers
    const signalPoleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.68, roughness: 0.35 });
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45 });
    const signalLamps = {};

    const poleCoords = {
      North: { x: -5.1, z: -5.1, rotY: Math.PI },
      East: { x: 5.1, z: -5.1, rotY: Math.PI / 2 },
      South: { x: 5.1, z: 5.1, rotY: 0 },
      West: { x: -5.1, z: 5.1, rotY: -Math.PI / 2 },
    };

    DIRECTIONS.forEach((dir) => {
      const cfg = poleCoords[dir];
      const rig = new THREE.Group();
      rig.position.set(cfg.x, 0, cfg.z);
      rig.rotation.y = cfg.rotY;

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 4.9, 10), signalPoleMat);
      pole.position.y = 2.45;
      pole.castShadow = true;
      rig.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.16, 0.16), signalPoleMat);
      arm.position.set(1.3, 4.65, 0);
      rig.add(arm);

      const box = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.65, 0.48), housingMat);
      box.position.set(2.4, 4.4, 0);
      rig.add(box);

      const redMat = new THREE.MeshStandardMaterial({ color: 0x3b0d0d, emissive: 0xef4444, emissiveIntensity: 0 });
      const yelMat = new THREE.MeshStandardMaterial({ color: 0x3d2e08, emissive: 0xf59e0b, emissiveIntensity: 0 });
      const grnMat = new THREE.MeshStandardMaterial({ color: 0x063726, emissive: 0x10b981, emissiveIntensity: 0 });

      const rL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), redMat);
      const yL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), yelMat);
      const gL2 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), grnMat);
      rL.position.set(2.4, 4.86, 0.24);
      yL.position.set(2.4, 4.4, 0.24);
      gL2.position.set(2.4, 3.94, 0.24);

      const rB = rL.clone();
      const yB = yL.clone();
      const gB = gL2.clone();
      rB.position.z = -0.24;
      yB.position.z = -0.24;
      gB.position.z = -0.24;
      rig.add(rL, yL, gL2, rB, yB, gB);

      // 3D Live Countdown Display Panel beside signal box
      const timerDisp = createCountdownCanvas();
      const timerPanel = new THREE.Mesh(
        new THREE.PlaneGeometry(0.86, 0.86),
        new THREE.MeshBasicMaterial({ map: timerDisp.texture, side: THREE.DoubleSide })
      );
      timerPanel.position.set(1.5, 4.4, 0.14);
      rig.add(timerPanel);

      const glowLight = new THREE.PointLight(0xef4444, 1.8, 10);
      glowLight.position.set(2.4, 3.6, 0.5);
      rig.add(glowLight);

      scene.add(rig);
      signalLamps[dir] = { redMat, yelMat, grnMat, glowLight, timerDisp, lastSec: -1, lastState: '' };
    });

    // Dynamic Indian Vehicle Queues
    const laneGroups = {
      North: new THREE.Group(),
      East: new THREE.Group(),
      South: new THREE.Group(),
      West: new THREE.Group(),
    };
    DIRECTIONS.forEach((d) => scene.add(laneGroups[d]));

    const laneProgress = { North: 0, East: 0, South: 0, West: 0 };
    let lastSignature = '';

    const rebuildVehicles = () => {
      const { lanes: curLanes } = stateRef.current;
      const sig = DIRECTIONS.map((d) => {
        const l = curLanes?.[d] || {};
        return `${l.cars ?? 0}-${l.bikes ?? 0}-${l.buses ?? 0}-${l.trucks ?? 0}-${l.emergency ? l.emergencyType || 'ambulance' : '0'}`;
      }).join('|');

      if (sig === lastSignature) return;
      lastSignature = sig;

      DIRECTIONS.forEach((dir) => {
        const grp = laneGroups[dir];
        while (grp.children.length) grp.remove(grp.children[0]);

        const l = curLanes?.[dir] || {};
        const queue = [];
        if (l.emergency) queue.push({ type: 'emergency', color: l.emergencyType || 'ambulance' });
        const buses = Math.min(2, l.buses ?? 0);
        const trucks = Math.min(2, l.trucks ?? 0);
        const cars = Math.min(4, Math.ceil((l.cars ?? 0) / 3));
        const autos = Math.min(2, Math.max(0, Math.floor((l.bikes ?? 0) / 5)));
        const bikes = Math.min(2, Math.ceil((l.bikes ?? 0) / 8));

        for (let i = 0; i < buses; i++) queue.push({ type: 'bus', color: i % 2 === 0 ? 0x1d4ed8 : 0xdc2626 });
        for (let i = 0; i < trucks; i++) queue.push({ type: 'truck', color: 0xea580c });
        for (let i = 0; i < autos; i++) queue.push({ type: 'auto', color: 0xfacc15 });
        for (let i = 0; i < cars; i++)
          queue.push({ type: 'car', color: CAR_PALETTE[(i + dir.length) % CAR_PALETTE.length] });
        for (let i = 0; i < bikes; i++) queue.push({ type: 'bike', color: 0x10b981 });

        const maxVisible = Math.min(queue.length, 8);
        for (let idx = 0; idx < maxVisible; idx++) {
          const spec = queue[idx];
          const mesh = createVehicleMesh(spec.type, spec.color);
          const distFromStop = 7.9 + idx * 3.45;
          const innerLane = idx % 2 === 0 ? 1.45 : 3.05;

          if (dir === 'North') {
            mesh.position.set(-innerLane, 0, -distFromStop);
            mesh.rotation.y = 0;
          } else if (dir === 'South') {
            mesh.position.set(innerLane, 0, distFromStop);
            mesh.rotation.y = Math.PI;
          } else if (dir === 'East') {
            mesh.position.set(distFromStop, 0, -innerLane);
            mesh.rotation.y = -Math.PI / 2;
          } else {
            mesh.position.set(-distFromStop, 0, innerLane);
            mesh.rotation.y = Math.PI / 2;
          }

          mesh.userData = { ...mesh.userData, baseDist: distFromStop, isEmergency: spec.type === 'emergency' };
          grp.add(mesh);
        }
      });
    };

    rebuildVehicles();

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const nw = container.clientWidth || 720;
      const nh = container.clientHeight || 500;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    const clock = new THREE.Clock();
    const tmpBg = new THREE.Color();
    const tmpSunC = new THREE.Color();
    const tmpHemiT = new THREE.Color();
    const tmpHemiB = new THREE.Color();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const s = stateRef.current;

      if (targetCamRef.current) {
        camera.position.lerp(targetCamRef.current.pos, 0.08);
        controls.target.lerp(targetCamRef.current.target, 0.08);
        if (camera.position.distanceTo(targetCamRef.current.pos) < 0.18) targetCamRef.current = null;
      }
      controls.update();

      const lp = LIGHTING_PRESETS[s.timeOfDay] || LIGHTING_PRESETS.day;
      const bgTarget = s.cameraFault === 'FOG' ? 0xcfd8e3 : s.cameraFault === 'GLARE' ? 0xfef3c7 : lp.bg;
      const fogTarget = s.cameraFault === 'FOG' ? 0xcfd8e3 : s.cameraFault === 'GLARE' ? 0xfef3c7 : lp.fog;
      const fogDensityTarget = s.cameraFault === 'FOG' ? 0.048 : lp.fogD;

      tmpBg.setHex(bgTarget);
      scene.background.lerp(tmpBg, 0.06);
      tmpBg.setHex(fogTarget);
      fog.color.lerp(tmpBg, 0.06);
      fog.density += (fogDensityTarget - fog.density) * 0.06;

      tmpHemiT.setHex(lp.hemiTop);
      tmpHemiB.setHex(lp.hemiBot);
      hemiLight.color.lerp(tmpHemiT, 0.06);
      hemiLight.groundColor.lerp(tmpHemiB, 0.06);
      hemiLight.intensity += (lp.hemiI - hemiLight.intensity) * 0.06;

      tmpSunC.setHex(lp.sunC);
      sunLight.color.lerp(tmpSunC, 0.06);
      sunLight.intensity += ((s.cameraFault === 'GLARE' ? 3.5 : lp.sunI) - sunLight.intensity) * 0.06;

      DIRECTIONS.forEach((dir) => {
        const lamp = signalLamps[dir];
        const isActive = s.activePhase === dir;
        const isGreen = isActive && s.signalState === 'GREEN';
        const isYellow = isActive && s.signalState === 'YELLOW';
        const isRed = !isActive || s.signalState === 'RED';

        lamp.redMat.emissiveIntensity = isRed ? 2.8 : 0.05;
        lamp.yelMat.emissiveIntensity = isYellow ? 2.9 : 0.05;
        lamp.grnMat.emissiveIntensity = isGreen ? 2.9 : 0.05;
        lamp.glowLight.color.setHex(isGreen ? 0x10b981 : isYellow ? 0xf59e0b : 0xef4444);
        lamp.glowLight.intensity = s.timeOfDay === 'night' ? (isGreen ? 6 : 3.5) : 1.8;

        const sec = isActive ? Math.max(0, Math.round(s.remainingSeconds)) : 0;
        const labelState = isGreen ? 'G' : isYellow ? 'Y' : 'R';
        if (lamp.lastSec !== sec || lamp.lastState !== labelState) {
          lamp.lastSec = sec;
          lamp.lastState = labelState;
          lamp.timerDisp.update(
            isActive ? sec : Math.max(1, Math.round(s.statsByDir?.[dir]?.green ?? 30)),
            isGreen ? '#34d399' : isYellow ? '#fbbf24' : '#f87171'
          );
        }
      });

      rebuildVehicles();

      const frozen = s.paused || s.cameraFault === 'FROZEN';
      const moveFactor = Math.max(0.5, s.speed || 1);
      DIRECTIONS.forEach((dir) => {
        const isGo = s.activePhase === dir && s.signalState === 'GREEN';
        if (!frozen) {
          if (isGo) laneProgress[dir] = (laneProgress[dir] + dt * 6.2 * moveFactor) % 28;
          else laneProgress[dir] = Math.max(0, laneProgress[dir] - dt * 11);
        }

        const grp = laneGroups[dir];
        grp.children.forEach((mesh, idx) => {
          const baseDist = mesh.userData.baseDist ?? 7.9 + idx * 3.45;
          let d = baseDist;
          if (isGo) {
            d = baseDist - laneProgress[dir];
            if (d < -16) d += 28 + idx * 1.1;
          }

          if (dir === 'North') mesh.position.z = -d;
          else if (dir === 'South') mesh.position.z = d;
          else if (dir === 'East') mesh.position.x = d;
          else mesh.position.x = -d;

          if (mesh.userData.isEmergency && mesh.userData.beaconRedMat) {
            const flash = Math.sin(elapsed * 14) > 0;
            mesh.userData.beaconRedMat.color.setHex(flash ? 0xff2b2b : 0x450a0a);
            mesh.userData.beaconBlueMat.color.setHex(flash ? 0x1e3a8a : 0x60a5fa);
            const pulse = 1 + Math.sin(elapsed * 8) * 0.22;
            mesh.userData.ring.scale.set(pulse, pulse, 1);
          }
        });
      });

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      asphaltTex.dispose();
      sidewalkTex.dispose();
      kerbTex.dispose();
      arrowTex.dispose();
      facadeGlass.dispose();
      facadeCommercial.dispose();
      facadeTerracotta.dispose();
      facadeResidential.dispose();
      shopSigns.forEach((t) => t.dispose());
      signN.dispose();
      DIRECTIONS.forEach((d) => signalLamps[d]?.timerDisp.texture.dispose());
      renderer.dispose();
    };
  }, [roadLabels.E]);

  if (webglError) {
    return (
      <div className="relative h-[500px] rounded-2xl glass-panel flex flex-col items-center justify-center p-6 text-center">
        <Box className="w-10 h-10 text-emerald-400 mb-3" />
        <p className="font-semibold text-white mb-1">3D Digital Twin Unavailable</p>
        <p className="text-xs text-slate-400 max-w-sm">
          WebGL could not initialize in this browser. Switch to the 2D Radar view to monitor live
          lanes and controls.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-[490px] sm:h-[520px] rounded-2xl overflow-hidden border border-white/10 shadow-2xl bg-[#8ec5ea]">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top HUD Bar */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 z-20">
        <div className="rounded-xl bg-slate-950/75 backdrop-blur-md border border-white/15 px-3 py-1.5 font-mono text-[11px] text-slate-100 flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              cameraFault === 'NORMAL' ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'
            }`}
          />
          <span className="truncate max-w-[200px] sm:max-w-none">{junctionName}</span>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          {/* Time-of-day lighting switcher */}
          <div className="flex items-center gap-0.5 rounded-xl bg-slate-950/75 backdrop-blur-md border border-white/15 p-1">
            {[
              { id: 'day', icon: Sun, title: 'Daylight' },
              { id: 'golden', icon: Sunset, title: 'Golden Hour' },
              { id: 'night', icon: Moon, title: 'Night' },
            ].map(({ id, icon: Icon, title }) => (
              <button
                key={id}
                type="button"
                title={title}
                aria-label={title}
                onClick={() => setTimeOfDay(id)}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  timeOfDay === id
                    ? 'bg-emerald-400 text-slate-950'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            ))}
          </div>

          {/* Camera Angles */}
          <div className="flex items-center gap-0.5 rounded-xl bg-slate-950/75 backdrop-blur-md border border-white/15 p-1">
            {[
              { id: 'iso', label: 'Iso', icon: Box },
              { id: 'top', label: 'Top', icon: Compass },
              { id: 'street', label: 'Street', icon: Eye },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => switchPreset(id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono text-[10px] font-semibold transition-colors cursor-pointer ${
                  preset === id
                    ? 'bg-white text-slate-950'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                <Icon className="w-3 h-3" />
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => switchPreset('iso')}
              aria-label="Reset camera view"
              className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Glare / Freeze overlays */}
      {cameraFault === 'GLARE' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background:
              'radial-gradient(circle at 75% 22%, rgba(255,252,225,0.72) 0%, rgba(251,146,60,0.28) 32%, transparent 64%)',
          }}
        />
      )}
      {cameraFault === 'FROZEN' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 opacity-30"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, rgba(255,255,255,0.2) 0px, rgba(255,255,255,0.2) 1px, transparent 1px, transparent 4px)',
          }}
        />
      )}

      {cameraFault !== 'NORMAL' && (
        <div className="pointer-events-none absolute inset-x-4 top-14 z-20 flex justify-center">
          <div className="rounded-xl bg-slate-950/90 border border-amber-400/60 text-amber-300 px-3.5 py-2 font-mono text-[11px] flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{cameraFault} DETECTED — FAILSAFE 30s TIMING ACTIVE</span>
          </div>
        </div>
      )}

      {/* Compact Bottom Lane HUD */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-20 grid grid-cols-2 sm:grid-cols-4 gap-2">
        {DIRECTIONS.map((dir) => {
          const st = statsByDir?.[dir];
          const isGo = activePhase === dir && signalState === 'GREEN';
          const isYel = activePhase === dir && signalState === 'YELLOW';
          return (
            <div
              key={dir}
              className="rounded-xl bg-slate-950/80 backdrop-blur-md border border-white/15 px-3 py-1.5 font-mono text-[10px] text-slate-200 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isGo
                      ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                      : isYel
                        ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                        : 'bg-red-500'
                  }`}
                />
                <span className="font-semibold text-white">{dir}</span>
              </div>
              <span className="text-slate-300">{st?.totalVehicles ?? 0}v</span>
              <span className="text-emerald-300 font-semibold">{st?.green ?? 30}s</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
