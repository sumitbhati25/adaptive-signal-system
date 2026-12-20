import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Box, Eye, Compass, RotateCcw, AlertTriangle } from 'lucide-react';

const DIRECTIONS = ['North', 'East', 'South', 'West'];

const EMERGENCY_COLORS = {
  fire_truck: { body: 0xdc2626, accent: 0xfef2f2, label: 'FIRE' },
  ambulance: { body: 0xf8fafc, accent: 0xef4444, label: 'AMB' },
  police: { body: 0x1e293b, accent: 0x3b82f6, label: 'POL' },
};

const CAR_PALETTE = [0x3b82f6, 0x60a5fa, 0x94a3b8, 0xe2e8f0, 0x818cf8, 0x38bdf8, 0xfb923c];

function createVehicleMesh(type, colorHex) {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.35,
    metalness: 0.45,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.15,
    metalness: 0.85,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f19,
    roughness: 0.9,
  });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  if (type === 'bike') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 1.15), bodyMat);
    frame.position.y = 0.34;
    frame.castShadow = true;
    group.add(frame);

    const rider = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.45, 0.45), glassMat);
    rider.position.set(0, 0.72, -0.05);
    group.add(rider);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.08), headlightMat);
    lamp.position.set(0, 0.42, 0.58);
    group.add(lamp);
    return group;
  }

  if (type === 'bus') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.35, 3.65), bodyMat);
    chassis.position.y = 0.85;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    group.add(chassis);

    const windows = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.46, 3.15), glassMat);
    windows.position.set(0, 1.1, 0);
    group.add(windows);

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.08), headlightMat);
    const hlR = hlL.clone();
    hlL.position.set(-0.42, 0.45, 1.84);
    hlR.position.set(0.42, 0.45, 1.84);
    group.add(hlL, hlR);

    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.08), taillightMat);
    const tlR = tlL.clone();
    tlL.position.set(-0.42, 0.45, -1.84);
    tlR.position.set(0.42, 0.45, -1.84);
    group.add(tlL, tlR);
    return group;
  }

  if (type === 'truck') {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.26, 1.08, 1.15), bodyMat);
    cab.position.set(0, 0.72, 1.05);
    cab.castShadow = true;
    group.add(cab);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.42, 0.25), glassMat);
    windshield.position.set(0, 0.94, 1.56);
    group.add(windshield);

    const cargoMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.55,
      metalness: 0.2,
    });
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.48, 2.35), cargoMat);
    cargo.position.set(0, 0.95, -0.78);
    cargo.castShadow = true;
    group.add(cargo);

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.08), headlightMat);
    const hlR = hlL.clone();
    hlL.position.set(-0.4, 0.45, 1.64);
    hlR.position.set(0.4, 0.45, 1.64);
    group.add(hlL, hlR);
    return group;
  }

  if (type === 'emergency') {
    const emCfg = EMERGENCY_COLORS[colorHex] || EMERGENCY_COLORS.ambulance;
    const emBodyMat = new THREE.MeshStandardMaterial({
      color: emCfg.body,
      roughness: 0.28,
      metalness: 0.4,
    });
    const isFire = colorHex === 'fire_truck';
    const length = isFire ? 3.4 : colorHex === 'ambulance' ? 2.85 : 2.3;
    const height = isFire ? 1.38 : colorHex === 'ambulance' ? 1.28 : 0.78;
    const width = isFire ? 1.36 : 1.18;

    const base = new THREE.Mesh(new THREE.BoxGeometry(width, height, length), emBodyMat);
    base.position.y = height / 2 + 0.18;
    base.castShadow = true;
    group.add(base);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.04, 0.22, length * 0.85),
      new THREE.MeshBasicMaterial({ color: emCfg.accent })
    );
    stripe.position.set(0, height * 0.55 + 0.18, 0);
    group.add(stripe);

    // Alternating pulsing lightbar
    const beaconRedMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
    const beaconBlueMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
    const barL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.28), beaconRedMat);
    const barR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.28), beaconBlueMat);
    barL.position.set(-0.24, height + 0.28, length * 0.18);
    barR.position.set(0.24, height + 0.28, length * 0.18);
    group.add(barL, barR);

    // Ground pulse ring
    const ringGeo = new THREE.RingGeometry(1.1, 1.55, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: isFire ? 0xef4444 : colorHex === 'police' ? 0x3b82f6 : 0xf43f5e,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    group.add(ring);

    group.userData = { beaconRedMat, beaconBlueMat, ring };
    return group;
  }

  // Default: sleek sedan car
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.44, 2.05), bodyMat);
  lower.position.y = 0.36;
  lower.castShadow = true;
  lower.receiveShadow = true;
  group.add(lower);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.38, 1.05), glassMat);
  cabin.position.set(0, 0.72, -0.08);
  cabin.castShadow = true;
  group.add(cabin);

  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.06), headlightMat);
  const hlR = hlL.clone();
  hlL.position.set(-0.34, 0.36, 1.03);
  hlR.position.set(0.34, 0.36, 1.03);
  group.add(hlL, hlR);

  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.06), taillightMat);
  const tlR = tlL.clone();
  tlL.position.set(-0.34, 0.36, -1.03);
  tlR.position.set(0.34, 0.36, -1.03);
  group.add(tlL, tlR);

  const wheelGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.12, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  [
    [-0.54, 0.18, 0.62],
    [0.54, 0.18, 0.62],
    [-0.54, 0.18, -0.62],
    [0.54, 0.18, -0.62],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, wy, wz);
    group.add(w);
  });

  return group;
}

const CAMERA_PRESETS = {
  iso: { pos: [19, 17, 19], target: [0, 0, 0] },
  top: { pos: [0, 32, 0.5], target: [0, 0, 0] },
  street: { pos: [12, 4.8, 12], target: [0, 1.4, 0] },
};

export default function Intersection3D({
  lanes,
  statsByDir,
  activePhase,
  signalState,
  cameraFault,
  paused,
  darkMode = true,
}) {
  const containerRef = useRef(null);
  const cameraRef = useRef(null);
  const controlsRef = useRef(null);
  const [webglError, setWebglError] = useState(false);
  const [preset, setPreset] = useState('iso');

  // Keep live props accessible in the animation loop without rebuilding the WebGL scene
  const stateRef = useRef({
    lanes,
    statsByDir,
    activePhase,
    signalState,
    cameraFault,
    paused,
    darkMode,
  });
  stateRef.current = { lanes, statsByDir, activePhase, signalState, cameraFault, paused, darkMode };

  const targetCamRef = useRef(null);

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

    const w = container.clientWidth || 640;
    const h = container.clientHeight || 440;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(stateRef.current.darkMode ? 0x070b15 : 0xe8eff9);
    const fog = new THREE.FogExp2(stateRef.current.darkMode ? 0x070b15 : 0xe8eff9, 0.012);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 160);
    camera.position.set(...CAMERA_PRESETS.iso.pos);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.minDistance = 9;
    controls.maxDistance = 48;
    controls.target.set(0, 0, 0);
    controls.addEventListener('start', () => {
      targetCamRef.current = null;
    });
    controlsRef.current = controls;

    // Lighting
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(16, 26, 14);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 70;
    const sc = 22;
    keyLight.shadow.camera.left = -sc;
    keyLight.shadow.camera.right = sc;
    keyLight.shadow.camera.top = sc;
    keyLight.shadow.camera.bottom = -sc;
    scene.add(keyLight);

    const blueRim = new THREE.DirectionalLight(0x4f7cff, 0.85);
    blueRim.position.set(-20, 12, -16);
    scene.add(blueRim);

    const amberRim = new THREE.DirectionalLight(0xf97316, 0.55);
    amberRim.position.set(18, 8, -18);
    scene.add(amberRim);

    // Base ground
    const groundMat = new THREE.MeshStandardMaterial({
      color: stateRef.current.darkMode ? 0x0c1324 : 0xdbe5f3,
      roughness: 0.92,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Asphalt Roads
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x161c28,
      roughness: 0.72,
      metalness: 0.15,
    });
    const roadWidth = 7.4;
    const roadLength = 60;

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

    // Subtle glowing center intersection box
    const boxEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(roadWidth, 0.02, roadWidth)),
      new THREE.LineBasicMaterial({ color: 0x4f7cff, transparent: true, opacity: 0.4 })
    );
    boxEdge.position.y = 0.04;
    scene.add(boxEdge);

    // Dashed lane dividers + stop bars + zebra crosswalks
    const markingMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.65 });
    const centerLineMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.8 });

    for (let d = 5.4; d <= 26; d += 2.6) {
      const dashN = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1.3), centerLineMat);
      dashN.rotation.x = -Math.PI / 2;
      dashN.position.set(0, 0.04, -d);
      const dashS = dashN.clone();
      dashS.position.set(0, 0.04, d);
      const dashE = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.16), centerLineMat);
      dashE.rotation.x = -Math.PI / 2;
      dashE.position.set(d, 0.04, 0);
      const dashW = dashE.clone();
      dashW.position.set(-d, 0.04, 0);
      scene.add(dashN, dashS, dashE, dashW);
    }

    // Zebra Crosswalks
    for (let i = -2.8; i <= 2.8; i += 0.92) {
      const zN = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 1.25), markingMat);
      zN.rotation.x = -Math.PI / 2;
      zN.position.set(i, 0.042, -4.35);
      const zS = zN.clone();
      zS.position.set(i, 0.042, 4.35);

      const zE = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.45), markingMat);
      zE.rotation.x = -Math.PI / 2;
      zE.position.set(4.35, 0.042, i);
      const zW = zE.clone();
      zW.position.set(-4.35, 0.042, i);
      scene.add(zN, zS, zE, zW);
    }

    // Raised corner sidewalks + futuristic minimalist glass city buildings
    const sidewalkMat = new THREE.MeshStandardMaterial({
      color: stateRef.current.darkMode ? 0x182136 : 0xcbd5e1,
      roughness: 0.85,
    });
    const buildingPalette = [0x111a2e, 0x152038, 0x1c2944, 0x0f172a];
    const windowGlowMatBlue = new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.5 });
    const windowGlowMatAmber = new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.42 });

    const cornerSigns = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];

    const buildingMeshes = [];
    cornerSigns.forEach(([sx, sz], cIdx) => {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(24, 0.24, 24), sidewalkMat);
      pad.position.set(sx * 15.8, 0.12, sz * 15.8);
      pad.receiveShadow = true;
      scene.add(pad);

      // Corner urban blocks
      const layout = [
        [7.2, 7.2, 3.6, 5.2 + cIdx * 0.9, 3.6],
        [11.8, 7.6, 3.8, 8.8 + (cIdx % 2) * 3.1, 3.8],
        [7.6, 12.2, 3.8, 7.2 + ((cIdx + 1) % 2) * 2.6, 3.5],
        [12.5, 12.6, 4.8, 12.5 + cIdx * 1.1, 4.6],
      ];

      layout.forEach(([ox, oz, bw, bh, bd], bIdx) => {
        const bMat = new THREE.MeshStandardMaterial({
          color: stateRef.current.darkMode
            ? buildingPalette[(cIdx + bIdx) % buildingPalette.length]
            : 0x94a3b8,
          roughness: 0.42,
          metalness: 0.5,
        });
        const tower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMat);
        tower.position.set(sx * ox, bh / 2 + 0.24, sz * oz);
        tower.castShadow = true;
        tower.receiveShadow = true;
        scene.add(tower);
        buildingMeshes.push({ tower, bMat });

        // Top neon accent strip
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(bw + 0.08, 0.14, bd + 0.08),
          (cIdx + bIdx) % 2 === 0 ? windowGlowMatBlue : windowGlowMatAmber
        );
        strip.position.set(sx * ox, bh + 0.18, sz * oz);
        scene.add(strip);
      });
    });

    // 4 Real 3D Traffic Signal Gantries & Lights
    const signalPoleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 });
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x0b0f19, metalness: 0.5, roughness: 0.4 });
    const signalLamps = {};

    const poleCoords = {
      North: { x: -4.4, z: -4.4, rotY: Math.PI },
      East: { x: 4.4, z: -4.4, rotY: Math.PI / 2 },
      South: { x: 4.4, z: 4.4, rotY: 0 },
      West: { x: -4.4, z: 4.4, rotY: -Math.PI / 2 },
    };

    DIRECTIONS.forEach((dir) => {
      const cfg = poleCoords[dir];
      const rig = new THREE.Group();
      rig.position.set(cfg.x, 0, cfg.z);
      rig.rotation.y = cfg.rotY;

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 4.6, 10), signalPoleMat);
      pole.position.y = 2.3;
      pole.castShadow = true;
      rig.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 0.16), signalPoleMat);
      arm.position.set(1.1, 4.35, 0);
      rig.add(arm);

      const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.5, 0.45), housingMat);
      box.position.set(2.1, 4.1, 0);
      rig.add(box);

      const redMat = new THREE.MeshStandardMaterial({ color: 0x3b0d0d, emissive: 0xef4444, emissiveIntensity: 0 });
      const yelMat = new THREE.MeshStandardMaterial({ color: 0x3d2e08, emissive: 0xf59e0b, emissiveIntensity: 0 });
      const grnMat = new THREE.MeshStandardMaterial({ color: 0x063726, emissive: 0x10b981, emissiveIntensity: 0 });

      const redLens = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), redMat);
      const yelLens = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), yelMat);
      const grnLens = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), grnMat);

      redLens.position.set(2.1, 4.5, 0.22);
      yelLens.position.set(2.1, 4.1, 0.22);
      grnLens.position.set(2.1, 3.7, 0.22);

      // Duplicate facing opposite angle for visibility from iso camera
      const redBack = redLens.clone();
      const yelBack = yelLens.clone();
      const grnBack = grnLens.clone();
      redBack.position.z = -0.22;
      yelBack.position.z = -0.22;
      grnBack.position.z = -0.22;

      rig.add(redLens, yelLens, grnLens, redBack, yelBack, grnBack);

      // Dynamic ground glow light reflecting signal state
      const glowLight = new THREE.PointLight(0xef4444, 3.2, 9);
      glowLight.position.set(2.1, 3.2, 0.4);
      rig.add(glowLight);

      scene.add(rig);
      signalLamps[dir] = { redMat, yelMat, grnMat, glowLight };
    });

    // Dynamic Vehicle Queues per Direction
    const laneGroups = {
      North: new THREE.Group(),
      East: new THREE.Group(),
      South: new THREE.Group(),
      West: new THREE.Group(),
    };
    DIRECTIONS.forEach((d) => scene.add(laneGroups[d]));

    // Track lane animation offsets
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
        while (grp.children.length) {
          const child = grp.children[0];
          grp.remove(child);
        }

        const l = curLanes?.[dir] || {};
        const queue = [];

        if (l.emergency) {
          queue.push({ type: 'emergency', color: l.emergencyType || 'ambulance' });
        }
        const buses = Math.min(2, l.buses ?? 0);
        const trucks = Math.min(2, l.trucks ?? 0);
        const cars = Math.min(5, Math.ceil((l.cars ?? 0) / 3));
        const bikes = Math.min(3, Math.ceil((l.bikes ?? 0) / 6));

        for (let i = 0; i < buses; i++) queue.push({ type: 'bus', color: 0x3b82f6 });
        for (let i = 0; i < trucks; i++) queue.push({ type: 'truck', color: 0xf97316 });
        for (let i = 0; i < cars; i++)
          queue.push({ type: 'car', color: CAR_PALETTE[(i + dir.length) % CAR_PALETTE.length] });
        for (let i = 0; i < bikes; i++) queue.push({ type: 'bike', color: 0x34d399 });

        const maxVisible = Math.min(queue.length, 7);
        for (let idx = 0; idx < maxVisible; idx++) {
          const spec = queue[idx];
          const mesh = createVehicleMesh(spec.type, spec.color);
          const distFromStop = 6.2 + idx * 3.3;

          if (dir === 'North') {
            mesh.position.set(-1.75, 0, -distFromStop);
            mesh.rotation.y = 0; // moving +Z
          } else if (dir === 'South') {
            mesh.position.set(1.75, 0, distFromStop);
            mesh.rotation.y = Math.PI; // moving -Z
          } else if (dir === 'East') {
            mesh.position.set(distFromStop, 0, -1.75);
            mesh.rotation.y = -Math.PI / 2; // moving -X
          } else {
            mesh.position.set(-distFromStop, 0, 1.75);
            mesh.rotation.y = Math.PI / 2; // moving +X
          }

          mesh.userData = { ...mesh.userData, baseDist: distFromStop, isEmergency: spec.type === 'emergency' };
          grp.add(mesh);
        }
      });
    };

    rebuildVehicles();

    // ResizeObserver for crisp responsive sizing
    const ro = new ResizeObserver(() => {
      if (!container) return;
      const nw = container.clientWidth || 640;
      const nh = container.clientHeight || 440;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    const clock = new THREE.Clock();
    const tmpBgColor = new THREE.Color();
    const tmpGroundColor = new THREE.Color();
    const tmpSidewalkColor = new THREE.Color();
    const tmpBuildingColor = new THREE.Color();
    const darkGroundHex = 0x0c1324;
    const lightGroundHex = 0xdbe5f3;
    const darkSidewalkHex = 0x182136;
    const lightSidewalkHex = 0xcbd5e1;
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const s = stateRef.current;

      // Smooth preset camera transitions
      if (targetCamRef.current) {
        camera.position.lerp(targetCamRef.current.pos, 0.08);
        controls.target.lerp(targetCamRef.current.target, 0.08);
        if (camera.position.distanceTo(targetCamRef.current.pos) < 0.15) {
          targetCamRef.current = null;
        }
      }
      controls.update();

      // Adapt scene background / fog to Dark/Light mode + Camera Fault
      const targetBg =
        s.cameraFault === 'FOG'
          ? s.darkMode
            ? 0x3b475a
            : 0xcbd5e1
          : s.cameraFault === 'GLARE'
            ? s.darkMode
              ? 0x2b2620
              : 0xfef3c7
            : s.darkMode
              ? 0x070b15
              : 0xe8eff9;

      tmpBgColor.setHex(targetBg);
      scene.background.lerp(tmpBgColor, 0.08);
      fog.color.copy(scene.background);
      fog.density += ((s.cameraFault === 'FOG' ? 0.055 : 0.011) - fog.density) * 0.06;
      tmpGroundColor.setHex(s.darkMode ? darkGroundHex : lightGroundHex);
      groundMat.color.lerp(tmpGroundColor, 0.08);
      tmpSidewalkColor.setHex(s.darkMode ? darkSidewalkHex : lightSidewalkHex);
      sidewalkMat.color.lerp(tmpSidewalkColor, 0.08);
      keyLight.intensity += ((s.cameraFault === 'GLARE' ? 3.8 : s.darkMode ? 1.35 : 1.75) - keyLight.intensity) * 0.08;

      buildingMeshes.forEach(({ bMat }, i) => {
        const targetColor = s.darkMode
          ? buildingPalette[i % buildingPalette.length]
          : 0x94a3b8;
        tmpBuildingColor.setHex(targetColor);
        bMat.color.lerp(tmpBuildingColor, 0.08);
      });

      // Update traffic signal lights
      DIRECTIONS.forEach((dir) => {
        const lamp = signalLamps[dir];
        const isActive = s.activePhase === dir;
        const isGreen = isActive && s.signalState === 'GREEN';
        const isYellow = isActive && s.signalState === 'YELLOW';
        const isRed = !isActive || s.signalState === 'RED';

        lamp.redMat.emissiveIntensity = isRed ? 2.6 : 0.06;
        lamp.yelMat.emissiveIntensity = isYellow ? 2.8 : 0.06;
        lamp.grnMat.emissiveIntensity = isGreen ? 2.8 : 0.06;
        lamp.glowLight.color.setHex(isGreen ? 0x10b981 : isYellow ? 0xf59e0b : 0xef4444);
        lamp.glowLight.intensity = isGreen ? 4.8 : isYellow ? 4.2 : 2.6;
      });

      // Rebuild meshes when vehicle counts or emergency toggles change
      rebuildVehicles();

      // Animate vehicles cleanly unless frozen/paused
      const frozen = s.paused || s.cameraFault === 'FROZEN';
      DIRECTIONS.forEach((dir) => {
        const isGo = s.activePhase === dir && s.signalState === 'GREEN';
        if (!frozen) {
          if (isGo) {
            laneProgress[dir] = (laneProgress[dir] + dt * 5.6) % 24;
          } else {
            laneProgress[dir] = Math.max(0, laneProgress[dir] - dt * 10);
          }
        }

        const grp = laneGroups[dir];
        grp.children.forEach((mesh, idx) => {
          const baseDist = mesh.userData.baseDist ?? 6.2 + idx * 3.3;
          let d = baseDist;
          if (isGo) {
            d = baseDist - laneProgress[dir];
            if (d < -14) d += 24 + idx * 1.2;
          }

          if (dir === 'North') mesh.position.z = -d;
          else if (dir === 'South') mesh.position.z = d;
          else if (dir === 'East') mesh.position.x = d;
          else mesh.position.x = -d;

          // Emergency siren pulse
          if (mesh.userData.isEmergency && mesh.userData.beaconRedMat) {
            const flash = Math.sin(elapsed * 14) > 0;
            mesh.userData.beaconRedMat.color.setHex(flash ? 0xff2b2b : 0x450a0a);
            mesh.userData.beaconBlueMat.color.setHex(flash ? 0x1e3a8a : 0x60a5fa);
            const pulseScale = 1 + Math.sin(elapsed * 8) * 0.22;
            mesh.userData.ring.scale.set(pulseScale, pulseScale, 1);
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
      renderer.dispose();
    };
  }, []);

  if (webglError) {
    return (
      <div className="relative h-[440px] rounded-2xl glass-panel flex flex-col items-center justify-center p-6 text-center">
        <Box className="w-10 h-10 text-blue-400 mb-3" />
        <p className="font-semibold text-slate-900 dark:text-white mb-1">
          3D Intersection Preview Unavailable
        </p>
        <p className="text-xs text-slate-600 dark:text-slate-400 max-w-sm">
          WebGL could not initialize in this browser context. All live traffic optimization controls
          and lane metrics remain active.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-[440px] rounded-2xl overflow-hidden border border-slate-900/10 dark:border-white/[0.12] bg-[#070b15] shadow-inner">
      {/* Three.js WebGL Mount */}
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top HUD Bar */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 z-20">
        <div className="glass-pill px-3 py-1.5 rounded-lg font-mono text-[11px] text-slate-800 dark:text-slate-200 flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              cameraFault === 'NORMAL' ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'
            }`}
          />
          <span>CAM-01 · 3D DIGITAL TWIN</span>
        </div>

        {/* Camera Angle Controls */}
        <div className="pointer-events-auto flex items-center gap-1 glass-pill p-1 rounded-lg">
          {[
            { id: 'iso', label: 'Iso', icon: Box },
            { id: 'top', label: 'Top', icon: Compass },
            { id: 'street', label: 'Street', icon: Eye },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => switchPreset(id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-mono text-[10px] font-medium transition-colors cursor-pointer ${
                preset === id
                  ? 'bg-blue-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/10'
              }`}
            >
              <Icon className="w-3 h-3" />
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => switchPreset('iso')}
            aria-label="Reset 3D camera"
            className="p-1 rounded-md text-slate-500 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/10 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Camera Fault Visual Overlay */}
      {cameraFault === 'GLARE' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background:
              'radial-gradient(circle at 75% 22%, rgba(255,250,220,0.65) 0%, rgba(251,146,60,0.28) 28%, transparent 62%)',
          }}
        />
      )}
      {cameraFault === 'FROZEN' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 opacity-30"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, rgba(255,255,255,0.12) 0px, rgba(255,255,255,0.12) 1px, transparent 1px, transparent 4px)',
          }}
        />
      )}

      {cameraFault !== 'NORMAL' && (
        <div className="pointer-events-none absolute inset-x-4 top-14 z-20 flex justify-center">
          <div className="glass-panel-strong border-amber-500/50 bg-slate-950/85 text-amber-300 px-3.5 py-2 rounded-xl font-mono text-[11px] flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              {cameraFault} DETECTED — AUTO 30s FALLBACK PLAN ACTIVE
            </span>
          </div>
        </div>
      )}

      {/* Compact Lane Readout HUD */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-20 grid grid-cols-4 gap-2">
        {DIRECTIONS.map((dir) => {
          const st = statsByDir?.[dir];
          const isGo = activePhase === dir && signalState === 'GREEN';
          const isYel = activePhase === dir && signalState === 'YELLOW';
          return (
            <div
              key={dir}
              className="rounded-lg bg-slate-950/75 backdrop-blur-md border border-white/10 px-2.5 py-1.5 font-mono text-[10px] text-slate-200 flex items-center justify-between gap-1"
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
                <span className="font-semibold text-white truncate">{dir[0]}</span>
              </div>
              <span className="text-slate-300 shrink-0">{st?.totalVehicles ?? 0}v</span>
              <span className="text-blue-300 shrink-0 hidden sm:inline">D:{st?.density ?? 0}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
