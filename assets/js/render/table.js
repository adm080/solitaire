// Table dressing: baked felt texture, wooden rim, floor, slot decals, glow and soft-shadow sprites.
import * as THREE from 'three';
import { drawSuit } from './cardart.js';

export const FELT_THEMES = {
  green: { name: 'Casino Green', felt: '#1d6a43', dark: '#0b2c1b', line: '#e2bf5a', price: 0 },
  blue: { name: 'Midnight Blue', felt: '#1b4f80', dark: '#0a1f36', line: '#e7c869', price: 0 },
  burgundy: { name: 'Burgundy', felt: '#7a2234', dark: '#2e0a12', line: '#efc96f', price: 500 },
  charcoal: { name: 'Charcoal', felt: '#353c43', dark: '#121518', line: '#d8b75e', price: 500 },
  purple: { name: 'Royal Purple', felt: '#4d2f78', dark: '#1c0f30', line: '#f0cc6c', price: 800 },
  teal: { name: 'Lagoon Teal', felt: '#126a66', dark: '#062b29', line: '#f2d27c', price: 800 },
  sand: { name: 'Desert Sand', felt: '#8a6a3c', dark: '#3a2a14', line: '#fbe3a0', price: 1200 },
  black: { name: 'High Roller Black', felt: '#18191d', dark: '#050506', line: '#d4af37', price: 3000 },
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

let noiseTile = null;
function getNoiseTile() {
  if (noiseTile) return noiseTile;
  const n = 256;
  const c = document.createElement('canvas'); c.width = n; c.height = n;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(n, n);
  let s = 1234567;
  const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < n * n; i++) {
    // felt weave: fine noise plus a faint diagonal twill
    const x = i % n, y = (i / n) | 0;
    const twill = ((x + y) % 4 < 2 ? 6 : -6);
    const v = 128 + (rnd() - 0.5) * 70 + twill;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  noiseTile = c;
  return c;
}

/**
 * Bake the felt for a board. `w`,`h` are felt dimensions in table units, `inner` the playing
 * rectangle (relative to felt top-left) used for the gold inset line.
 */
export function makeFeltTexture(theme, w, h, { watermark = '', maxAniso = 4, inner = null, lowfx = false } = {}) {
  const t = FELT_THEMES[theme] || FELT_THEMES.green;
  const ppu = Math.min(150, (lowfx ? 1024 : 2400) / Math.max(w, h));
  const W = Math.round(w * ppu), H = Math.round(h * ppu);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = t.felt;
  ctx.fillRect(0, 0, W, H);
  // weave
  ctx.globalAlpha = 0.16;
  ctx.globalCompositeOperation = 'overlay';
  const pat = ctx.createPattern(getNoiseTile(), 'repeat');
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  // lamp pool + vignette
  const g = ctx.createRadialGradient(W * 0.5, H * 0.42, Math.min(W, H) * 0.08, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
  g.addColorStop(0, 'rgba(255, 250, 220, 0.16)');
  g.addColorStop(0.55, 'rgba(255, 250, 220, 0.02)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // gold inset line around the playing area
  const ir = inner ? { x: inner.x * ppu, y: inner.y * ppu, w: inner.w * ppu, h: inner.h * ppu } : { x: 0.32 * ppu, y: 0.32 * ppu, w: W - 0.64 * ppu, h: H - 0.64 * ppu };
  const m = ir.x;
  ctx.strokeStyle = t.line;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = Math.max(2, ppu * 0.025);
  rr(ctx, ir.x, ir.y, ir.w, ir.h, ppu * 0.45);
  ctx.stroke();
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = Math.max(1, ppu * 0.01);
  rr(ctx, ir.x + ppu * 0.08, ir.y + ppu * 0.08, ir.w - ppu * 0.16, ir.h - ppu * 0.16, ppu * 0.38);
  ctx.stroke();
  void m;
  // watermark
  if (watermark) {
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = '#000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fs = Math.min(ir.w / (watermark.length * 0.75), ppu * 1.1);
    ctx.font = `bold ${fs}px Georgia, 'Times New Roman', serif`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${fs * 0.18}px`;
    const bottom = ir.y + ir.h;
    ctx.fillText(watermark.toUpperCase(), ir.x + ir.w / 2, bottom - ppu * 1.25);
    const sy = bottom - ppu * 0.45;
    for (let k = 0; k < 4; k++) drawSuit(ctx, k, ir.x + ir.w / 2 + (k - 1.5) * ppu * 0.7, sy, ppu * 0.42, '#000');
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  if (lowfx) { tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; } // cheaper sampling on software renderers
  return tex;
}

let woodTex = null;
function getWoodTexture() {
  if (woodTex) return woodTex;
  const W = 1024, H = 128;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#6b3a1c'); g.addColorStop(0.5, '#4a2410'); g.addColorStop(1, '#2d1408');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  let s = 99;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 90; i++) {
    const y = rnd() * H, a = 0.05 + rnd() * 0.12;
    ctx.strokeStyle = rnd() > 0.5 ? `rgba(255, 200, 140, ${a})` : `rgba(20, 8, 2, ${a * 1.4})`;
    ctx.lineWidth = 0.6 + rnd() * 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= W; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.01 + i) * 3 + (rnd() - 0.5) * 2);
    ctx.stroke();
  }
  woodTex = new THREE.CanvasTexture(c);
  woodTex.colorSpace = THREE.SRGBColorSpace;
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  return woodTex;
}

/** Rounded wooden rail around a felt of size w x h (centred at origin). */
export function makeRim(w, h, rimW = 0.75, rimH = 0.22) {
  const r = 0.55;
  const outer = new THREE.Shape();
  const ow = w / 2 + rimW, oh = h / 2 + rimW, orr = r + rimW;
  outer.moveTo(-ow + orr, -oh);
  outer.lineTo(ow - orr, -oh); outer.quadraticCurveTo(ow, -oh, ow, -oh + orr);
  outer.lineTo(ow, oh - orr); outer.quadraticCurveTo(ow, oh, ow - orr, oh);
  outer.lineTo(-ow + orr, oh); outer.quadraticCurveTo(-ow, oh, -ow, oh - orr);
  outer.lineTo(-ow, -oh + orr); outer.quadraticCurveTo(-ow, -oh, -ow + orr, -oh);
  const hole = new THREE.Path();
  const iw = w / 2, ih = h / 2;
  hole.moveTo(-iw + r, -ih);
  hole.quadraticCurveTo(-iw, -ih, -iw, -ih + r);
  hole.lineTo(-iw, ih - r); hole.quadraticCurveTo(-iw, ih, -iw + r, ih);
  hole.lineTo(iw - r, ih); hole.quadraticCurveTo(iw, ih, iw, ih - r);
  hole.lineTo(iw, -ih + r); hole.quadraticCurveTo(iw, -ih, iw - r, -ih);
  hole.lineTo(-iw + r, -ih);
  outer.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(outer, { depth: rimH, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.1, bevelSegments: 4, curveSegments: 10 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -0.08, 0);
  const tex = getWoodTexture();
  tex.repeat.set(0.25, 0.25);
  const mat = new THREE.MeshLambertMaterial({ map: tex, color: 0xffffff });
  const mesh = new THREE.Mesh(geo, mat);
  return mesh;
}

// ---------------------------------------------------------------- sprites
const cache = new Map();
function cached(key, fn) {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}

export function slotTexture(label = '', sub = '') {
  return cached(`slot|${label}|${sub}`, () => {
    const w = 256, h = Math.round(256 * 1.4);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const m = 8, r = 18;
    rr(ctx, m, m, w - 2 * m, h - 2 * m, r);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(240, 250, 230, 0.42)'; ctx.stroke();
    rr(ctx, m + 9, m + 9, w - 2 * m - 18, h - 2 * m - 18, r - 6);
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(240, 250, 230, 0.16)'; ctx.stroke();
    ctx.fillStyle = 'rgba(240, 250, 230, 0.4)';
    ctx.strokeStyle = 'rgba(240, 250, 230, 0.45)';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const cx = w / 2, cy = h / 2;
    if (label === 'stock') {
      ctx.lineWidth = 12; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy, 52, -Math.PI * 0.1, Math.PI * 1.5); ctx.stroke();
      const a = Math.PI * 1.5, ax = cx + Math.cos(a) * 52, ay = cy + Math.sin(a) * 52;
      ctx.beginPath(); ctx.moveTo(ax - 4, ay - 24); ctx.lineTo(ax + 26, ay); ctx.lineTo(ax - 4, ay + 24); ctx.closePath(); ctx.fill();
    } else if (label === 'waste' || label === 'next') {
      ctx.lineWidth = 2.5; ctx.setLineDash([10, 10]);
      rr(ctx, m + 26, m + 26, w - 2 * m - 52, h - 2 * m - 52, 12); ctx.stroke();
      ctx.setLineDash([]);
    } else if (label === 'cell') {
      ctx.lineWidth = 3;
      ctx.font = "bold 40px Georgia, serif";
      ctx.fillText('FREE', cx, cy - 18);
      ctx.fillText('CELL', cx, cy + 26);
    } else if (label === 'discard' || label === 'reserve' || label === 'base') {
      ctx.font = "bold 34px Georgia, serif";
      ctx.fillText(label.toUpperCase(), cx, cy);
    } else if (label) {
      ctx.font = `bold ${label.length > 1 ? 96 : 130}px Georgia, 'Times New Roman', serif`;
      ctx.fillText(label, cx, cy + 6);
      if (sub) { ctx.font = 'bold 44px Georgia, serif'; ctx.fillText(sub, cx, cy + 100); }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  });
}

export const GLOW_PAD = 0.22;
export function glowTexture() {
  return cached('glow', () => {
    const wU = 1 + GLOW_PAD * 2, hU = 1.4 + GLOW_PAD * 2;
    const w = 256, h = Math.round(256 * hU / wU);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const px = (GLOW_PAD / wU) * w, py = (GLOW_PAD / hU) * h;
    ctx.filter = 'blur(10px)';
    rr(ctx, px - 4, py - 4, w - 2 * px + 8, h - 2 * py + 8, 22);
    ctx.lineWidth = 22; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.filter = 'none';
    rr(ctx, px, py, w - 2 * px, h - 2 * py, 16);
    ctx.lineWidth = 5; ctx.strokeStyle = '#fff'; ctx.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

export const SHADOW_PAD = 0.3;
export function shadowTexture() {
  return cached('shadow', () => {
    const wU = 1 + SHADOW_PAD * 2, hU = 1.4 + SHADOW_PAD * 2;
    const w = 128, h = Math.round(128 * hU / wU);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const px = (SHADOW_PAD / wU) * w, py = (SHADOW_PAD / hU) * h;
    // slightly larger than the card and well blurred, so a soft rim shows around every card
    const grow = px * 0.35;
    ctx.filter = 'blur(9px)';
    ctx.fillStyle = '#000';
    rr(ctx, px - grow, py - grow, w - 2 * px + 2 * grow, h - 2 * py + 2 * grow, 12);
    ctx.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}
