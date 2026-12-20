import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

export default function HeroCanvas3D({ darkMode = true }) {
  const mountRef = useRef(null);
  const darkRef = useRef(darkMode);
  darkRef.current = darkMode;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'low-power',
      });
    } catch {
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 680;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 120);
    camera.position.set(0, 7.2, 18.5);
    camera.lookAt(0, -1.2, 0);

    // 3D Floating Traffic Lattice Grid
    const gridGroup = new THREE.Group();
    gridGroup.position.y = -4.2;
    scene.add(gridGroup);

    const gridColorMain = darkRef.current ? 0x4f7cff : 0x3b82f6;
    const gridColorSub = darkRef.current ? 0x1e2b4a : 0xcbd5e1;
    const grid = new THREE.GridHelper(52, 26, gridColorMain, gridColorSub);
    grid.material.transparent = true;
    grid.material.opacity = darkRef.current ? 0.24 : 0.35;
    gridGroup.add(grid);

    // Soft glowing floating nodes (simulating smart city intersections)
    const nodeCount = 38;
    const nodePositions = new Float32Array(nodeCount * 3);
    const nodeColors = new Float32Array(nodeCount * 3);
    const colorPalette = [
      new THREE.Color('#4f7cff'),
      new THREE.Color('#818cf8'),
      new THREE.Color('#fb923c'),
      new THREE.Color('#34d399'),
    ];

    const nodesMeta = [];
    for (let i = 0; i < nodeCount; i++) {
      const x = (Math.random() - 0.5) * 34;
      const y = (Math.random() - 0.2) * 11 - 0.5;
      const z = (Math.random() - 0.5) * 20 - 2;
      nodePositions[i * 3] = x;
      nodePositions[i * 3 + 1] = y;
      nodePositions[i * 3 + 2] = z;

      const c = colorPalette[i % colorPalette.length];
      nodeColors[i * 3] = c.r;
      nodeColors[i * 3 + 1] = c.g;
      nodeColors[i * 3 + 2] = c.b;

      nodesMeta.push({
        baseY: y,
        phase: Math.random() * Math.PI * 2,
        speed: 0.4 + Math.random() * 0.5,
      });
    }

    const nodeGeo = new THREE.BufferGeometry();
    nodeGeo.setAttribute('position', new THREE.BufferAttribute(nodePositions, 3));
    nodeGeo.setAttribute('color', new THREE.BufferAttribute(nodeColors, 3));

    const nodeMat = new THREE.PointsMaterial({
      size: 0.26,
      vertexColors: true,
      transparent: true,
      opacity: darkRef.current ? 0.85 : 0.65,
      blending: darkRef.current ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
    });

    const nodePoints = new THREE.Points(nodeGeo, nodeMat);
    scene.add(nodePoints);

    // Floating wireframe 3D signal beacons (subtle geometric depth accents)
    const prismGroup = new THREE.Group();
    scene.add(prismGroup);

    const createBeacon = (x, y, z, colorHex, scale) => {
      const geo = new THREE.OctahedronGeometry(scale, 0);
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        wireframe: true,
        transparent: true,
        opacity: darkRef.current ? 0.28 : 0.22,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      prismGroup.add(mesh);
      return mesh;
    };

    const beacons = [
      createBeacon(-11.5, 2.2, -5.5, 0x4f7cff, 1.35),
      createBeacon(11.8, 1.6, -6.2, 0xf97316, 1.25),
      createBeacon(-7.8, -1.8, -2.5, 0x34d399, 0.72),
      createBeacon(8.2, -1.4, -3.2, 0x818cf8, 0.78),
    ];

    // Glowing light pulses moving along the perspective grid lanes
    const pulses = [];
    const pulseGeo = new THREE.BoxGeometry(1.8, 0.05, 0.14);
    for (let i = 0; i < 14; i++) {
      const alongX = i % 2 === 0;
      const color = i % 3 === 0 ? 0xfb923c : i % 3 === 1 ? 0x60a5fa : 0x34d399;
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: darkRef.current ? 0.75 : 0.45,
      });
      const mesh = new THREE.Mesh(pulseGeo, mat);
      const laneOffset = ((i % 7) - 3) * 4;
      const posAlong = (Math.random() - 0.5) * 40;
      if (alongX) {
        mesh.position.set(posAlong, -4.16, laneOffset);
      } else {
        mesh.rotation.y = Math.PI / 2;
        mesh.position.set(laneOffset, -4.16, posAlong);
      }
      gridGroup.add(mesh);
      pulses.push({
        mesh,
        alongX,
        speed: (3.2 + Math.random() * 4.2) * (Math.random() > 0.5 ? 1 : -1),
      });
    }

    // Subtle pointer parallax
    let targetMouseX = 0;
    let targetMouseY = 0;
    let currentMouseX = 0;
    let currentMouseY = 0;

    const handlePointerMove = (e) => {
      targetMouseX = (e.clientX / window.innerWidth - 0.5) * 2;
      targetMouseY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || 680;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const clock = new THREE.Clock();
    let rafId = 0;

    const renderFrame = () => {
      const elapsed = clock.getElapsedTime();

      if (!reduceMotion) {
        currentMouseX += (targetMouseX - currentMouseX) * 0.04;
        currentMouseY += (targetMouseY - currentMouseY) * 0.04;

        camera.position.x = currentMouseX * 2.2;
        camera.position.y = 7.2 - currentMouseY * 0.9;
        camera.lookAt(0, -1.2, 0);

        gridGroup.rotation.y = Math.sin(elapsed * 0.08) * 0.06;

        const posAttr = nodeGeo.attributes.position;
        for (let i = 0; i < nodeCount; i++) {
          const m = nodesMeta[i];
          posAttr.setY(i, m.baseY + Math.sin(elapsed * m.speed + m.phase) * 0.35);
        }
        posAttr.needsUpdate = true;

        beacons.forEach((b, idx) => {
          b.rotation.x = elapsed * (0.28 + idx * 0.05);
          b.rotation.y = elapsed * (0.36 + idx * 0.06);
          b.position.y += Math.sin(elapsed * 1.1 + idx * 1.7) * 0.004;
        });

        pulses.forEach((p) => {
          if (p.alongX) {
            p.mesh.position.x += p.speed * 0.016;
            if (p.mesh.position.x > 25) p.mesh.position.x = -25;
            if (p.mesh.position.x < -25) p.mesh.position.x = 25;
          } else {
            p.mesh.position.z += p.speed * 0.016;
            if (p.mesh.position.z > 25) p.mesh.position.z = -25;
            if (p.mesh.position.z < -25) p.mesh.position.z = 25;
          }
        });
      }

      // Sync dark/light palette smoothly
      grid.material.opacity = darkRef.current ? 0.24 : 0.32;
      nodeMat.opacity = darkRef.current ? 0.85 : 0.55;
      nodeMat.blending = darkRef.current ? THREE.AdditiveBlending : THREE.NormalBlending;

      renderer.render(scene, camera);
      if (!reduceMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      nodeGeo.dispose();
      nodeMat.dispose();
      pulseGeo.dispose();
      pulses.forEach((p) => p.mesh.material.dispose());
      beacons.forEach((b) => {
        b.geometry.dispose();
        b.material.dispose();
      });
      grid.geometry.dispose();
      grid.material.dispose();
      renderer.dispose();
    };
  }, [darkMode]);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden opacity-90"
      style={{
        maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.75) 68%, transparent 100%)',
        WebkitMaskImage:
          'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.75) 68%, transparent 100%)',
      }}
    />
  );
}
