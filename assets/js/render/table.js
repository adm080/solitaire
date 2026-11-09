// Table dressing, painted with the 2D canvas API: felt, wooden rail and pile outlines in one flat
// picture of the table top, plus the soft-shadow and glow sprites the board stretches around cards.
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

export const FELT_R = 0.55, RAIL_W = 0.75, RAIL_H = 0.2;

function rrSub(ctx, x, y, w, h, r) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); rrSub(ctx, x, y, w, h, r); }

/** The felt as it looks under the lamp: deeper and more saturated than the flat swatch colour. */
function lit(hex) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(255 * Math.min(1, 1.45 * Math.pow(v / 255, 1.7)));
  return `rgb(${f((n >> 16) & 255)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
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
    const twill = ((x + y) % 4 < 2 ? 7 : -7);
    const v = 128 + (rnd() - 0.5) * 84 + twill;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  noiseTile = c;
  return c;
}

let woodTile = null;
function getWoodTile() {
  if (woodTile) return woodTile;
  const W = 512, H = 96;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6a3b1c'; ctx.fillRect(0, 0, W, H);
  let s = 99;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const y = rnd() * H, a = 0.05 + rnd() * 0.13, ph = rnd() * 6;
    ctx.strokeStyle = rnd() > 0.5 ? `rgba(255, 196, 132, ${a})` : `rgba(24, 9, 2, ${a * 1.5})`;
    ctx.lineWidth = 0.6 + rnd() * 2.2;
    ctx.beginPath();
    // whole sine periods so the tile repeats without a seam
    for (let x = 0; x <= W; x += 16) { const yy = y + Math.sin((x / W) * Math.PI * 2 * (1 + (i % 3)) + ph) * 2.5; if (x) ctx.lineTo(x, yy); else ctx.moveTo(x, yy); }
    ctx.stroke();
  }
  woodTile = c;
  return c;
}

/** Outline and label of an empty pile, drawn in table units around (x, z). */
function drawSlot(ctx, x, z, label, sub) {
  const w = 256, h = 358, S = 1.04 / w;
  ctx.save();
  ctx.translate(x - (w * S) / 2, z - (h * S) / 2);
  ctx.scale(S, S);
  ctx.globalAlpha = 0.9;
  const m = 8, r = 18;
  rr(ctx, m, m, w - 2 * m, h - 2 * m, r);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(240, 250, 230, 0.4)'; ctx.stroke();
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
    ctx.font = 'bold 40px Georgia, serif';
    ctx.fillText('FREE', cx, cy - 18);
    ctx.fillText('CELL', cx, cy + 26);
  } else if (label === 'discard' || label === 'reserve' || label === 'base') {
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText(label.toUpperCase(), cx, cy);
  } else if (label) {
    ctx.font = `bold ${label.length > 1 ? 96 : 130}px Georgia, 'Times New Roman', serif`;
    ctx.fillText(label, cx, cy + 6);
    if (sub) { ctx.font = 'bold 44px Georgia, serif'; ctx.fillText(sub, cx, cy + 100); }
  }
  ctx.restore();
}

/**
 * Paint the whole table top into `canvas` and return the table rectangle it covers.
 *   felt   { x0, z0, x1, z1 }  felt rectangle in table units
 *   inner  { x0, z0, x1, z1 }  playing area, framed by the gold line
 *   u      canvas pixels per table unit
 *   slots  [{ x, z, label, sub }]
 *   lean   { x, z } how far (table units) something one unit above the felt appears shifted, as seen
 *          by the camera; used to give the rail a visible inner wall
 */
export function paintTable(canvas, { theme, felt, inner, u, watermark = '', slots = [], lean = { x: 0, z: 0 } }) {
  const t = FELT_THEMES[theme] || FELT_THEMES.green;
  const f = felt, fw = f.x1 - f.x0, fh = f.z1 - f.z0;
  const lx = lean.x * RAIL_H, lz = lean.z * RAIL_H;
  const pad = RAIL_W + Math.max(Math.abs(lx), Math.abs(lz)) + 0.12;
  const ox = f.x0 - pad, oz = f.z0 - pad, wU = fw + 2 * pad, hU = fh + 2 * pad;
  const W = Math.max(8, Math.round(wU * u)), H = Math.max(8, Math.round(hU * u));
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const world = () => ctx.setTransform(u, 0, 0, u, -ox * u, -oz * u);
  const pixels = () => ctx.setTransform(1, 0, 0, 1, 0, 0);

  // ---- felt
  world();
  ctx.save();
  rr(ctx, f.x0, f.z0, fw, fh, FELT_R); ctx.clip();
  ctx.fillStyle = lit(t.felt); ctx.fillRect(f.x0, f.z0, fw, fh);
  pixels();
  ctx.globalAlpha = 0.2; ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = ctx.createPattern(getNoiseTile(), 'repeat'); ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  world();
  // lamp pool over the playing area, falling off to a dark vignette at the rail
  const icx = (inner.x0 + inner.x1) / 2, icz = inner.z0 + (inner.z1 - inner.z0) * 0.42;
  const g = ctx.createRadialGradient(icx, icz, Math.min(fw, fh) * 0.08, (f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2, Math.max(fw, fh) * 0.72);
  g.addColorStop(0, 'rgba(255, 250, 215, 0.2)');
  g.addColorStop(0.5, 'rgba(255, 250, 215, 0.03)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
  ctx.fillStyle = g; ctx.fillRect(f.x0, f.z0, fw, fh);
  // shade thrown onto the felt by the rail
  ctx.strokeStyle = '#000';
  for (let k = 1; k <= 6; k++) { ctx.globalAlpha = 0.085; ctx.lineWidth = 0.11 * k; rr(ctx, f.x0, f.z0, fw, fh, FELT_R); ctx.stroke(); }
  ctx.globalAlpha = 1;
  // gold inset line around the playing area
  const iw = inner.x1 - inner.x0, ih = inner.z1 - inner.z0;
  ctx.strokeStyle = t.line;
  ctx.globalAlpha = 0.5; ctx.lineWidth = Math.max(2 / u, 0.025);
  rr(ctx, inner.x0, inner.z0, iw, ih, 0.45); ctx.stroke();
  ctx.globalAlpha = 0.22; ctx.lineWidth = Math.max(1 / u, 0.01);
  rr(ctx, inner.x0 + 0.08, inner.z0 + 0.08, iw - 0.16, ih - 0.16, 0.38); ctx.stroke();
  // watermark
  if (watermark) {
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = '#000';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const fs = Math.min(iw / (watermark.length * 0.75), 1.1);
    ctx.save();
    ctx.translate(icx, inner.z1 - 1.25); ctx.scale(fs / 100, fs / 100);
    ctx.font = "bold 100px Georgia, 'Times New Roman', serif";
    if ('letterSpacing' in ctx) ctx.letterSpacing = '18px';
    ctx.fillText(watermark.toUpperCase(), 0, 0);
    ctx.restore();
    for (let k = 0; k < 4; k++) drawSuit(ctx, k, icx + (k - 1.5) * 0.7, inner.z1 - 0.45, 0.42, '#000');
  }
  ctx.globalAlpha = 1;
  for (const s of slots) drawSlot(ctx, s.x, s.z, s.label, s.sub);
  ctx.restore();

  // ---- rail: a dark footprint (the walls) with the wooden top shifted the way the camera sees it
  const ring = (dx, dz) => {
    ctx.beginPath();
    rrSub(ctx, f.x0 - RAIL_W + dx, f.z0 - RAIL_W + dz, fw + 2 * RAIL_W, fh + 2 * RAIL_W, FELT_R + RAIL_W);
    rrSub(ctx, f.x0 + dx, f.z0 + dz, fw, fh, FELT_R);
  };
  world();
  ring(0, 0); ctx.fillStyle = '#1c0d05'; ctx.fill('evenodd');
  if (lx || lz) { ring(lx / 2, lz / 2); ctx.fillStyle = '#241106'; ctx.fill('evenodd'); }
  ctx.save();
  ring(lx, lz); ctx.clip('evenodd');
  const X0 = f.x0 - RAIL_W + lx, Z0 = f.z0 - RAIL_W + lz, X1 = f.x1 + RAIL_W + lx, Z1 = f.z1 + RAIL_W + lz;
  const x0 = f.x0 + lx, z0 = f.z0 + lz, x1 = f.x1 + lx, z1 = f.z1 + lz;
  const wood = ctx.createPattern(getWoodTile(), 'repeat');
  const side = (pts, vertical) => {
    ctx.save();
    ctx.beginPath(); pts.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z))); ctx.closePath(); ctx.clip();
    // grain runs along each side and meets in mitred corners; 96 texture pixels span the rail width
    const k = RAIL_W / 96;
    if (vertical) ctx.transform(0, k, k, 0, 0, 0); else ctx.transform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = wood; ctx.fillRect(-4000, -4000, 8000, 8000);
    ctx.restore();
  };
  side([[X0, Z0], [X1, Z0], [x1, z0], [x0, z0]], false);
  side([[X0, Z1], [X1, Z1], [x1, z1], [x0, z1]], false);
  side([[X0, Z0], [x0, z0], [x0, z1], [X0, Z1]], true);
  side([[X1, Z0], [x1, z0], [x1, z1], [X1, Z1]], true);
  // rounded profile: bright along the middle, darker towards both edges
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fff'; ctx.globalAlpha = 0.07; ctx.lineWidth = RAIL_W * 0.45;
  rr(ctx, x0 - RAIL_W / 2, z0 - RAIL_W / 2, fw + RAIL_W, fh + RAIL_W, FELT_R + RAIL_W / 2); ctx.stroke();
  ctx.strokeStyle = '#000'; ctx.globalAlpha = 0.3; ctx.lineWidth = RAIL_W * 0.3;
  rr(ctx, X0, Z0, fw + 2 * RAIL_W, fh + 2 * RAIL_W, FELT_R + RAIL_W); ctx.stroke();
  ctx.globalAlpha = 0.22; ctx.lineWidth = RAIL_W * 0.22;
  rr(ctx, x0, z0, fw, fh, FELT_R); ctx.stroke();
  // polished inner lip
  ctx.strokeStyle = '#ffd9a0'; ctx.globalAlpha = 0.5; ctx.lineWidth = Math.max(1.5 / u, 0.028);
  rr(ctx, x0 - 0.03, z0 - 0.03, fw + 0.06, fh + 0.06, FELT_R + 0.03); ctx.stroke();
  ctx.restore();
  pixels();
  return { x0: ox, z0: oz, w: wU, h: hU, pxW: W, pxH: H };
}

// ---------------------------------------------------------------- stretchable sprites (9-slice border images)
const cache = new Map();
/** Geometry shared by both sprites: a 96 px tile whose rounded outline sits 24 px in; sliced at 44 px. */
export const SPRITE = { size: 96, edge: 24, slice: 44 };

/** Soft black blob for drop shadows. */
export function shadowSprite() {
  if (cache.has('shadow')) return cache.get('shadow');
  const S = SPRITE.size * 2, c = document.createElement('canvas'); c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  ctx.scale(2, 2);
  // draw the shape off-canvas and keep only its blurred shadow
  ctx.shadowColor = 'rgba(0, 0, 0, 1)'; ctx.shadowBlur = 34; ctx.shadowOffsetX = 2000;
  rr(ctx, SPRITE.edge - 1000, SPRITE.edge, SPRITE.size - 2 * SPRITE.edge, SPRITE.size - 2 * SPRITE.edge, 8);
  ctx.fill();
  const url = c.toDataURL('image/png');
  cache.set('shadow', url);
  return url;
}

/** Glowing outline for hints, selections and drop targets. */
export function haloSprite(color) {
  const key = 'halo' + color;
  if (cache.has(key)) return cache.get(key);
  const S = SPRITE.size * 2, c = document.createElement('canvas'); c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  ctx.scale(2, 2);
  const e = SPRITE.edge, w = SPRITE.size - 2 * e;
  ctx.shadowColor = color; ctx.shadowOffsetX = 2000;
  ctx.strokeStyle = '#000';
  for (const [blur, lw] of [[28, 12], [14, 8]]) { ctx.shadowBlur = blur; ctx.lineWidth = lw; rr(ctx, e - 1000 - 2, e - 2, w + 4, w + 4, 9); ctx.stroke(); }
  ctx.shadowColor = 'transparent'; ctx.shadowOffsetX = 0;
  ctx.strokeStyle = color; ctx.lineWidth = 3.4; ctx.globalAlpha = 0.95;
  rr(ctx, e - 1.2, e - 1.2, w + 2.4, w + 2.4, 8); ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.7;
  rr(ctx, e - 1.2, e - 1.2, w + 2.4, w + 2.4, 8); ctx.stroke();
  const url = c.toDataURL('image/png');
  cache.set(key, url);
  return url;
}
