import * as THREE from 'three';

/**
 * Procedural high-clarity CanvasTextures for a realistic Indian urban chowk (intersection).
 * Zero external image fetches needed — instant load, crisp architectural detail.
 */

export function createAsphaltTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#363b45';
  ctx.fillRect(0, 0, size, size);

  // Subtle asphalt stone aggregate grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 42 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Slight weathered tire tracks
  ctx.fillStyle = 'rgba(20, 23, 28, 0.22)';
  ctx.fillRect(size * 0.18, 0, size * 0.15, size);
  ctx.fillRect(size * 0.67, 0, size * 0.15, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSidewalkTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Indian interlocking paver blocks (warm sandstone & muted grey)
  ctx.fillStyle = '#c4bfb5';
  ctx.fillRect(0, 0, size, size);

  const tile = 32;
  for (let y = 0; y < size; y += tile) {
    for (let x = 0; x < size; x += tile) {
      const shade = (x / tile + y / tile) % 2 === 0 ? '#d2ccc2' : '#bbb4a8';
      ctx.fillStyle = shade;
      ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 7);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Iconic Indian yellow & black striped concrete kerbstone texture
 */
export function createIndianKerbTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');

  const stripeW = 32;
  for (let x = 0; x < 128; x += stripeW) {
    ctx.fillStyle = (x / stripeW) % 2 === 0 ? '#f4b41a' : '#1f242c';
    ctx.fillRect(x, 0, stripeW, 32);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(0, 26, 128, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Realistic multi-story Indian architectural building facade textures
 * variant: 'glass' | 'residential' | 'commercial' | 'terracotta'
 */
export function createBuildingFacadeTexture(variant = 'residential') {
  const w = 256;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (variant === 'glass') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#6290bc');
    grad.addColorStop(0.5, '#3f6892');
    grad.addColorStop(1, '#263e59');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.moveTo(0, 40);
    ctx.lineTo(w, 160);
    ctx.lineTo(w, 230);
    ctx.lineTo(0, 110);
    ctx.closePath();
    ctx.fill();

    const cols = 6;
    const rows = 12;
    const cw = w / cols;
    const rh = h / rows;

    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = '#243447';
      ctx.fillRect(0, r * rh, w, 6);
      for (let c = 0; c < cols; c++) {
        const lit = (r * 7 + c * 3) % 5 === 0;
        ctx.fillStyle = lit ? 'rgba(254, 240, 180, 0.48)' : 'rgba(18, 34, 52, 0.34)';
        ctx.fillRect(c * cw + 3, r * rh + 8, cw - 6, rh - 11);
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(c * cw + 3, r * rh + 8, cw - 6, rh - 11);
      }
    }
  } else if (variant === 'terracotta' || variant === 'commercial') {
    const base = variant === 'terracotta' ? '#d4906e' : '#dbd0bd';
    const trim = variant === 'terracotta' ? '#9e5d41' : '#a89a84';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = `rgba(0,0,0,${(Math.random() * 0.04).toFixed(3)})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 3, 2);
    }

    const cols = 4;
    const rows = 6;
    const rh = (h - 68) / rows;
    const cw = w / cols;

    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = '#f2ece0';
      ctx.fillRect(0, r * rh + rh - 10, w, 8);
      ctx.fillStyle = trim;
      ctx.fillRect(0, r * rh + rh - 2, w, 3);

      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = 'rgba(40, 32, 24, 0.32)';
        ctx.fillRect(c * cw + 10, r * rh + 12, cw - 20, rh - 24);
        const lit = (r * 5 + c * 2) % 3 === 0;
        ctx.fillStyle = lit ? '#fce29f' : '#314458';
        ctx.fillRect(c * cw + 14, r * rh + 16, cw - 28, rh - 30);
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(c * cw + cw / 2 - 1, r * rh + 16, 2, rh - 30);
        ctx.fillStyle = '#2d3748';
        ctx.fillRect(c * cw + 8, r * rh + rh - 20, cw - 16, 2);
        for (let b = 0; b < 5; b++) {
          ctx.fillRect(c * cw + 10 + b * ((cw - 20) / 4), r * rh + rh - 20, 1.5, 10);
        }
      }
    }

    // Ground floor retail bays + striped awning
    ctx.fillStyle = '#24262e';
    ctx.fillRect(0, h - 68, w, 68);
    ctx.fillStyle = '#ffe6a8';
    ctx.fillRect(10, h - 42, w / 2 - 16, 36);
    ctx.fillRect(w / 2 + 6, h - 42, w / 2 - 16, 36);
    const awningColor = variant === 'terracotta' ? '#15803d' : '#1d4ed8';
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = (x / 16) % 2 === 0 ? awningColor : '#f8fafc';
      ctx.fillRect(x, h - 56, 16, 14);
    }
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, h - 68, w, 12);
  } else {
    // Warm cream/white Indian residential apartment block
    ctx.fillStyle = '#e8e2d7';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#c89b6b';
    ctx.fillRect(w * 0.42, 0, w * 0.16, h);

    const cols = 4;
    const rows = 8;
    const cw = w / cols;
    const rh = h / rows;

    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = '#cfc6b8';
      ctx.fillRect(0, r * rh, w, 4);
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = '#475569';
        ctx.fillRect(c * cw + 12, r * rh + 11, cw - 24, rh - 20);
        const lit = (r + c * 2) % 4 === 0;
        ctx.fillStyle = lit ? '#fde68a' : '#263a4f';
        ctx.fillRect(c * cw + 15, r * rh + 14, cw - 30, rh - 26);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        ctx.strokeRect(c * cw + 15, r * rh + 14, cw - 30, rh - 26);
        if ((r + c) % 3 === 0) {
          ctx.fillStyle = '#d1d5db';
          ctx.fillRect(c * cw + 16, r * rh + rh - 10, 12, 6);
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Crisp Indian green overhead highway signboard or shopfront fascia
 */
export function createSignBoardTexture(title, subtitle = '', bg = '#0f6d3f', textColor = '#ffffff') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 108);

  ctx.fillStyle = textColor;
  ctx.font = 'bold 44px "Space Grotesk", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, subtitle ? 48 : 64);

  if (subtitle) {
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 26px "JetBrains Mono", Arial, sans-serif';
    ctx.fillText(subtitle, 256, 92);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Painted directional arrow decal on asphalt
 */
export function createLaneArrowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, 128, 256);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
  ctx.fillRect(52, 82, 24, 150);
  ctx.beginPath();
  ctx.moveTo(64, 18);
  ctx.lineTo(18, 92);
  ctx.lineTo(110, 92);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Dynamic LED countdown timer texture for Indian traffic signal poles
 */
export function createCountdownCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const update = (seconds, color = '#34d399') => {
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 120, 120);
    ctx.fillStyle = color;
    ctx.font = 'bold 72px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.max(0, Math.round(seconds))).padStart(2, '0'), 64, 68);
    tex.needsUpdate = true;
  };

  update(30, '#34d399');
  return { texture: tex, update };
}
