// Procedural card artwork drawn with the canvas 2D API: faces with jumbo corner indices,
// classic pip layouts, illustrated double-headed court cards, and themed backs.

export const ART_W = 420, ART_H = 588;
export const RED = '#c8102e', BLACK = '#16181d';
const SERIF = "Georgia, 'Times New Roman', 'Liberation Serif', serif";
const INK = '#2b1d14';

export const BACK_THEMES = {
  royal: { name: 'Royal Blue', base: '#1d3f96', base2: '#0e2260', accent: '#e8c25a', price: 0 },
  crimson: { name: 'Crimson', base: '#a3162c', base2: '#5a0816', accent: '#f0cc72', price: 0 },
  emerald: { name: 'Emerald', base: '#0f6a4c', base2: '#063828', accent: '#e8c868', price: 400 },
  onyx: { name: 'Onyx & Gold', base: '#24242c', base2: '#08080b', accent: '#d9b13c', price: 800 },
  violet: { name: 'Royal Violet', base: '#55309a', base2: '#28124f', accent: '#f0cd6c', price: 600 },
  ocean: { name: 'Ocean', base: '#0e7896', base2: '#06384c', accent: '#f6dc8a', price: 600 },
  rose: { name: 'Rosé', base: '#c04a72', base2: '#73203f', accent: '#ffe2ae', price: 1000 },
  sunset: { name: 'Sunset', base: '#e0662f', base2: '#7c1d3c', accent: '#ffe7a3', price: 1500 },
  midnight: { name: 'Midnight Stars', base: '#141b3d', base2: '#04061a', accent: '#c9d6ff', price: 2500, stars: true },
};

const PALETTES = [
  { robe: '#28479a', robe2: '#15295e', trim: '#e3b23c', tint: '#eef1fa', hair: '#3a2a20' },
  { robe: '#c0263a', robe2: '#7a1023', trim: '#e3b23c', tint: '#fbeef0', hair: '#6a3a22' },
  { robe: '#2d7a48', robe2: '#174a2b', trim: '#e3b23c', tint: '#edf6ef', hair: '#a8823c' },
  { robe: '#e08a1e', robe2: '#a35a08', trim: '#b8232e', tint: '#fdf3e4', hair: '#5a3218' },
];

// ---------------------------------------------------------------- suit shapes (unit box, centred)
export function suitPath(ctx, suit) {
  ctx.beginPath();
  if (suit === 1) { // heart
    ctx.moveTo(0, 0.46);
    ctx.bezierCurveTo(-0.12, 0.34, -0.5, 0.1, -0.5, -0.17);
    ctx.bezierCurveTo(-0.5, -0.38, -0.33, -0.48, -0.19, -0.48);
    ctx.bezierCurveTo(-0.08, -0.48, -0.02, -0.41, 0, -0.32);
    ctx.bezierCurveTo(0.02, -0.41, 0.08, -0.48, 0.19, -0.48);
    ctx.bezierCurveTo(0.33, -0.48, 0.5, -0.38, 0.5, -0.17);
    ctx.bezierCurveTo(0.5, 0.1, 0.12, 0.34, 0, 0.46);
  } else if (suit === 0) { // spade
    ctx.moveTo(0, -0.5);
    ctx.bezierCurveTo(0.12, -0.32, 0.5, -0.12, 0.5, 0.11);
    ctx.bezierCurveTo(0.5, 0.31, 0.32, 0.38, 0.19, 0.34);
    ctx.bezierCurveTo(0.12, 0.32, 0.07, 0.27, 0.05, 0.22);
    ctx.bezierCurveTo(0.07, 0.36, 0.14, 0.44, 0.26, 0.5);
    ctx.lineTo(-0.26, 0.5);
    ctx.bezierCurveTo(-0.14, 0.44, -0.07, 0.36, -0.05, 0.22);
    ctx.bezierCurveTo(-0.07, 0.27, -0.12, 0.32, -0.19, 0.34);
    ctx.bezierCurveTo(-0.32, 0.38, -0.5, 0.31, -0.5, 0.11);
    ctx.bezierCurveTo(-0.5, -0.12, -0.12, -0.32, 0, -0.5);
  } else if (suit === 2) { // club
    const r = 0.215;
    const lobes = [[0, -0.27], [-0.255, 0.05], [0.255, 0.05]];
    for (const [x, y] of lobes) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); }
    ctx.moveTo(-0.1, -0.06); ctx.lineTo(0.1, -0.06); ctx.lineTo(0.12, 0.12); ctx.lineTo(-0.12, 0.12); ctx.closePath();
    ctx.moveTo(0.05, 0.05);
    ctx.bezierCurveTo(0.06, 0.3, 0.12, 0.42, 0.25, 0.5);
    ctx.lineTo(-0.25, 0.5);
    ctx.bezierCurveTo(-0.12, 0.42, -0.06, 0.3, -0.05, 0.05);
  } else { // diamond
    ctx.moveTo(0, -0.5);
    ctx.quadraticCurveTo(0.18, -0.2, 0.38, 0);
    ctx.quadraticCurveTo(0.18, 0.2, 0, 0.5);
    ctx.quadraticCurveTo(-0.18, 0.2, -0.38, 0);
    ctx.quadraticCurveTo(-0.18, -0.2, 0, -0.5);
  }
  ctx.closePath();
}

export function drawSuit(ctx, suit, x, y, size, color, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.scale(size, size);
  ctx.fillStyle = color;
  suitPath(ctx, suit);
  ctx.fill('nonzero');
  ctx.restore();
}

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------------------------------------------------------------- face
const PIPS = {
  2: [[0.5, 0], [0.5, 1]],
  3: [[0.5, 0], [0.5, 0.5], [0.5, 1]],
  4: [[0, 0], [1, 0], [0, 1], [1, 1]],
  5: [[0, 0], [1, 0], [0.5, 0.5], [0, 1], [1, 1]],
  6: [[0, 0], [1, 0], [0, 0.5], [1, 0.5], [0, 1], [1, 1]],
  7: [[0, 0], [1, 0], [0.5, 0.25], [0, 0.5], [1, 0.5], [0, 1], [1, 1]],
  8: [[0, 0], [1, 0], [0.5, 0.25], [0, 0.5], [1, 0.5], [0.5, 0.75], [0, 1], [1, 1]],
  9: [[0, 0], [1, 0], [0, 1 / 3], [1, 1 / 3], [0.5, 0.5], [0, 2 / 3], [1, 2 / 3], [0, 1], [1, 1]],
  10: [[0, 0], [1, 0], [0.5, 1 / 6], [0, 1 / 3], [1, 1 / 3], [0, 2 / 3], [1, 2 / 3], [0.5, 5 / 6], [0, 1], [1, 1]],
};
const RANK_TXT = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function paper(ctx, W, H) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#fffdf7');
  g.addColorStop(1, '#f4efe3');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // faint inner border
  rr(ctx, 9, 9, W - 18, H - 18, 22);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(120, 100, 70, 0.16)';
  ctx.stroke();
}

function drawIndex(ctx, rank, suit, color, opts) {
  const big = opts.bigIndex;
  const txt = RANK_TXT[rank];
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const fs = big ? 112 : 96;
  ctx.font = `bold ${fs}px ${SERIF}`;
  ctx.save();
  ctx.translate(big ? 66 : 58, big ? 106 : 96);
  if (txt === '10') ctx.scale(0.78, 1);
  ctx.fillText(txt, 0, 0);
  ctx.restore();
  // suit pip at the top-right so both rank and suit show on a tightly fanned card
  drawSuit(ctx, suit, ART_W - (big ? 66 : 60), big ? 68 : 62, big ? 82 : 66, color);
  if (!big) drawSuit(ctx, suit, 58, 134, 44, color);
}

/**
 * Face for very small cards (phones with seven to ten columns): one oversized corner index, a big
 * suit, and for court cards a single large portrait. Everything that would turn to dust is left out.
 */
function drawCompact(ctx, rank, suit, color) {
  const W = ART_W, H = ART_H, txt = RANK_TXT[rank];
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `bold 184px ${SERIF}`;
  ctx.save();
  ctx.translate(24, 160);
  if (txt === '10') ctx.scale(0.66, 1);
  ctx.fillText(txt, 0, 0);
  ctx.restore();
  drawSuit(ctx, suit, W - 94, 96, 128, color);
  if (rank > 10) {
    const s = 1.36;
    ctx.save();
    ctx.translate(W / 2 - 130 * s, H - 34 - 188 * s);
    ctx.scale(s, s);
    courtHalf(ctx, rank, suit, PALETTES[suit], color);
    ctx.restore();
    ctx.fillStyle = color; ctx.fillRect(40, H - 36, W - 80, 5);
  } else drawSuit(ctx, suit, W / 2, H * 0.66, rank === 1 ? 270 : 240, color);
}

export function drawFace(ctx, rank, suit, opts = {}) {
  const W = ART_W, H = ART_H;
  const color = suit === 1 || suit === 3 ? RED : BLACK;
  paper(ctx, W, H);
  if (opts.compact) return drawCompact(ctx, rank, suit, color);
  drawIndex(ctx, rank, suit, color, opts);
  ctx.save();
  ctx.translate(W, H);
  ctx.rotate(Math.PI);
  drawIndex(ctx, rank, suit, color, opts);
  ctx.restore();

  if (opts.bigIndex && rank <= 10) {
    drawSuit(ctx, suit, W / 2, H / 2 + 8, 210, color);
    return;
  }
  if (rank === 1) return drawAce(ctx, suit, color);
  if (rank > 10) return drawCourt(ctx, rank, suit, color);
  const pts = PIPS[rank];
  const x0 = 128, x1 = W - 128, y0 = 160, y1 = H - 160;
  const size = rank <= 3 ? 84 : rank <= 6 ? 74 : 66;
  for (const [px, py] of pts) {
    const x = x0 + (x1 - x0) * px, y = y0 + (y1 - y0) * py;
    drawSuit(ctx, suit, x, y, size, color, py > 0.5 ? Math.PI : 0);
  }
}

function drawAce(ctx, suit, color) {
  const W = ART_W, H = ART_H;
  if (suit === 0) {
    // ornate ace of spades
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.strokeStyle = 'rgba(184, 140, 40, 0.55)';
    ctx.lineWidth = 3;
    for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.arc(0, 4, 128 + k * 12, 0, Math.PI * 2); ctx.stroke(); }
    for (let a = 0; a < 24; a++) {
      const t = (a / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(t) * 140, 4 + Math.sin(t) * 140);
      ctx.lineTo(Math.cos(t) * 152, 4 + Math.sin(t) * 152);
      ctx.stroke();
    }
    ctx.restore();
    drawSuit(ctx, 0, W / 2, H / 2, 200, color);
    drawSuit(ctx, 0, W / 2, H / 2 - 6, 40, '#d6a93a');
    return;
  }
  drawSuit(ctx, suit, W / 2, H / 2, 176, color);
  // soft highlight
  ctx.save();
  ctx.globalAlpha = 0.18;
  drawSuit(ctx, suit, W / 2 - 18, H / 2 - 24, 54, '#ffffff');
  ctx.restore();
}

// ---------------------------------------------------------------- court cards
function ellipse(ctx, x, y, rx, ry, fill, stroke, lw = 2.4) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
}
function shape(ctx, pts, fill, stroke, lw = 2.4) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.stroke(); }
}

/** One half of a double-headed court figure; local box 260 x 188, base on y = 188. */
function courtHalf(ctx, rank, suit, pal, color) {
  const cx = 130;
  const GOLD = '#e0b13e', GOLD_D = '#a87a1c', SKIN = '#f3cda8';
  // prop behind the figure
  ctx.save();
  ctx.lineCap = 'round';
  if (rank === 13) { // sceptre
    ctx.lineWidth = 9; ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(212, 190); ctx.lineTo(212, 52); ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = GOLD; ctx.stroke();
    ellipse(ctx, 212, 44, 13, 13, GOLD, INK);
    drawSuit(ctx, suit, 212, 44, 15, color);
  } else if (rank === 12) { // flower
    ctx.lineWidth = 4; ctx.strokeStyle = '#2f6b33'; ctx.beginPath(); ctx.moveTo(204, 190); ctx.quadraticCurveTo(222, 120, 206, 70); ctx.stroke();
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; ellipse(ctx, 206 + Math.cos(a) * 12, 62 + Math.sin(a) * 12, 9, 9, pal.robe, INK, 1.8); }
    ellipse(ctx, 206, 62, 8, 8, GOLD, INK, 1.8);
  } else { // halberd
    ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(48, 190); ctx.lineTo(48, 40); ctx.stroke();
    ctx.lineWidth = 4; ctx.strokeStyle = '#8b5a2b'; ctx.stroke();
    shape(ctx, [[48, 26], [62, 52], [48, 60], [34, 52]], '#c9ced6', INK, 2);
    shape(ctx, [[50, 62], [78, 70], [76, 92], [50, 84]], '#c9ced6', INK, 2);
  }
  ctx.restore();

  // robe / shoulders
  ctx.beginPath();
  ctx.moveTo(14, 190);
  ctx.bezierCurveTo(18, 150, 56, 122, 96, 116);
  ctx.lineTo(164, 116);
  ctx.bezierCurveTo(204, 122, 242, 150, 246, 190);
  ctx.closePath();
  ctx.fillStyle = pal.robe; ctx.fill();
  ctx.lineWidth = 2.6; ctx.strokeStyle = INK; ctx.stroke();
  // robe panel with ornaments
  shape(ctx, [[112, 128], [148, 128], [156, 190], [104, 190]], pal.robe2, INK, 2);
  for (let y = 142; y < 188; y += 20) shape(ctx, [[130, y - 8], [138, y], [130, y + 8], [122, y]], pal.trim, INK, 1.4);
  // trim band
  ctx.beginPath(); ctx.moveTo(40, 176); ctx.bezierCurveTo(70, 150, 90, 140, 108, 134); ctx.lineWidth = 6; ctx.strokeStyle = pal.trim; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(220, 176); ctx.bezierCurveTo(190, 150, 170, 140, 152, 134); ctx.stroke();
  // chest emblem
  ellipse(ctx, 74, 162, 15, 15, '#fbf6ea', INK, 1.8);
  drawSuit(ctx, suit, 74, 162, 18, color);

  // collar
  if (rank === 13) {
    ctx.beginPath(); ctx.moveTo(86, 118); ctx.bezierCurveTo(108, 146, 152, 146, 174, 118); ctx.lineTo(186, 128); ctx.bezierCurveTo(156, 162, 104, 162, 74, 128); ctx.closePath();
    ctx.fillStyle = '#fbf6ea'; ctx.fill(); ctx.lineWidth = 2.2; ctx.strokeStyle = INK; ctx.stroke();
    for (let i = 0; i < 6; i++) { const x = 92 + i * 15.5, y = 134 + Math.sin((i / 5) * Math.PI) * 12; ctx.fillStyle = '#1b1b1b'; ctx.fillRect(x - 1.5, y - 4, 3, 8); }
  } else if (rank === 12) {
    for (let i = 0; i < 9; i++) { const a = Math.PI * (0.15 + (0.7 * i) / 8); ellipse(ctx, cx - Math.cos(a) * 46, 118 + Math.sin(a) * 18, 9, 7, '#fffaf0', INK, 1.6); }
  } else {
    shape(ctx, [[100, 118], [130, 140], [160, 118], [168, 126], [130, 152], [92, 126]], '#fbf6ea', INK, 2);
  }

  // hair behind head
  if (rank === 12) {
    ctx.beginPath(); ctx.moveTo(98, 52); ctx.bezierCurveTo(70, 70, 68, 120, 82, 132); ctx.bezierCurveTo(98, 124, 104, 100, 104, 80); ctx.closePath();
    ctx.fillStyle = pal.hair; ctx.fill(); ctx.lineWidth = 2.2; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(162, 52); ctx.bezierCurveTo(190, 70, 192, 120, 178, 132); ctx.bezierCurveTo(162, 124, 156, 100, 156, 80); ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
  // neck & head
  shape(ctx, [[118, 96], [116, 120], [144, 120], [142, 96]], SKIN, INK, 2);
  ellipse(ctx, cx, 76, 30, 35, SKIN, INK, 2.4);
  ellipse(ctx, cx - 17, 88, 7, 4.5, 'rgba(226, 120, 100, 0.35)');
  ellipse(ctx, cx + 17, 88, 7, 4.5, 'rgba(226, 120, 100, 0.35)');
  // eyes
  for (const s of [-1, 1]) {
    ellipse(ctx, cx + s * 11, 72, 5.5, 3.6, '#fffaf2', INK, 1.4);
    ellipse(ctx, cx + s * 11, 72, 2.4, 2.6, '#2a1d14');
    ctx.beginPath(); ctx.moveTo(cx + s * 4, 63); ctx.quadraticCurveTo(cx + s * 11, 59, cx + s * 18, 64);
    ctx.lineWidth = rank === 12 ? 1.8 : 3; ctx.strokeStyle = rank === 13 ? '#6e6e6e' : INK; ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(cx - 1, 74); ctx.quadraticCurveTo(cx - 6, 86, cx - 2, 89); ctx.quadraticCurveTo(cx + 2, 90, cx + 5, 88);
  ctx.lineWidth = 1.8; ctx.strokeStyle = '#a5643f'; ctx.stroke();
  if (rank === 13) {
    // beard & moustache
    ctx.beginPath(); ctx.moveTo(101, 80); ctx.bezierCurveTo(100, 112, 118, 126, 130, 127); ctx.bezierCurveTo(142, 126, 160, 112, 159, 80);
    ctx.bezierCurveTo(154, 96, 146, 101, 130, 101); ctx.bezierCurveTo(114, 101, 106, 96, 101, 80); ctx.closePath();
    ctx.fillStyle = '#d9d4cc'; ctx.fill(); ctx.lineWidth = 2.2; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, 94); ctx.bezierCurveTo(122, 88, 110, 92, 106, 100); ctx.bezierCurveTo(118, 100, 126, 100, cx, 97);
    ctx.bezierCurveTo(134, 100, 142, 100, 154, 100); ctx.bezierCurveTo(150, 92, 138, 88, cx, 94); ctx.closePath();
    ctx.fillStyle = '#c9c3ba'; ctx.fill(); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(cx - 8, 98); ctx.quadraticCurveTo(cx, 103, cx + 8, 98);
    ctx.lineWidth = 2.6; ctx.strokeStyle = rank === 12 ? '#c0283a' : '#8c4434'; ctx.stroke();
  }
  // headwear
  if (rank === 13) {
    const y = 46, w = 72, x0 = cx - w / 2;
    shape(ctx, [[x0, y + 6], [x0 + 2, y - 22], [x0 + 14, y - 6], [x0 + 24, y - 32], [cx, y - 10], [x0 + 48, y - 32], [x0 + 58, y - 6], [x0 + 70, y - 22], [x0 + w, y + 6]], GOLD, INK, 2.4);
    ctx.fillStyle = GOLD_D; ctx.fillRect(x0 + 2, y - 2, w - 4, 4);
    for (const [jx, jy, c] of [[x0 + 24, y - 30, '#c8102e'], [x0 + 48, y - 30, '#2e6bd1'], [cx, y - 8, '#2e8f4e']]) ellipse(ctx, jx, jy, 4.5, 4.5, c, INK, 1.4);
  } else if (rank === 12) {
    const y = 46;
    ctx.beginPath(); ctx.moveTo(cx - 32, y + 4); ctx.bezierCurveTo(cx - 30, y - 18, cx + 30, y - 18, cx + 32, y + 4); ctx.closePath();
    ctx.fillStyle = pal.hair; ctx.fill(); ctx.lineWidth = 2.2; ctx.strokeStyle = INK; ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const x = cx - 28 + i * 14;
      ctx.beginPath(); ctx.moveTo(x - 7, y - 4); ctx.quadraticCurveTo(x, y - 26, x + 7, y - 4); ctx.closePath();
      ctx.fillStyle = GOLD; ctx.fill(); ctx.lineWidth = 1.8; ctx.strokeStyle = INK; ctx.stroke();
      ellipse(ctx, x, y - 14, 3, 3, i % 2 ? '#c8102e' : '#ffffff', INK, 1);
    }
  } else {
    // cap with feather
    ctx.beginPath(); ctx.moveTo(cx - 36, 52); ctx.bezierCurveTo(cx - 34, 18, cx + 30, 14, cx + 38, 50); ctx.closePath();
    ctx.fillStyle = pal.robe2; ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = pal.trim; ctx.fillRect(cx - 36, 46, 74, 7); ctx.strokeRect(cx - 36, 46, 74, 7);
    ctx.beginPath(); ctx.moveTo(cx + 20, 30); ctx.bezierCurveTo(cx + 60, 6, cx + 78, 26, cx + 70, 40); ctx.bezierCurveTo(cx + 54, 30, cx + 40, 34, cx + 22, 38); ctx.closePath();
    ctx.fillStyle = '#fbf6ea'; ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
    // curly hair
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) ellipse(ctx, cx + s * (30 - k * 2), 62 + k * 9, 6, 6, pal.hair, INK, 1.4);
  }
}

function drawCourt(ctx, rank, suit, color) {
  const W = ART_W, H = ART_H;
  const pal = PALETTES[suit];
  const px = 92, py = 114, pw = W - 184, ph = H - 228;
  // frame
  rr(ctx, px - 6, py - 6, pw + 12, ph + 12, 12);
  ctx.fillStyle = '#e7c86a'; ctx.fill();
  rr(ctx, px, py, pw, ph, 8);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = pal.tint; ctx.fillRect(px, py, pw, ph);
  // subtle diagonal hatching
  ctx.strokeStyle = 'rgba(0,0,0,0.04)'; ctx.lineWidth = 2;
  for (let k = -ph; k < pw; k += 12) { ctx.beginPath(); ctx.moveTo(px + k, py); ctx.lineTo(px + k + ph, py + ph); ctx.stroke(); }
  const s = Math.min(pw / 260, ph / 2 / 188);
  const ox = (pw - 260 * s) / 2;
  // top half
  ctx.save();
  ctx.translate(px + ox, py + ph / 2 - 188 * s);
  ctx.scale(s, s);
  courtHalf(ctx, rank, suit, pal, color);
  ctx.restore();
  // bottom half (rotated)
  ctx.save();
  ctx.translate(px + pw - ox, py + ph / 2 + 188 * s);
  ctx.rotate(Math.PI);
  ctx.scale(s, s);
  courtHalf(ctx, rank, suit, pal, color);
  ctx.restore();
  ctx.restore();
  // centre divider & border
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px, py + ph / 2); ctx.lineTo(px + pw, py + ph / 2); ctx.stroke();
  rr(ctx, px, py, pw, ph, 8);
  ctx.lineWidth = 3; ctx.strokeStyle = color; ctx.stroke();
  // suit pips in panel corners
  drawSuit(ctx, suit, px + 22, py + 24, 26, color);
  drawSuit(ctx, suit, px + pw - 22, py + ph - 24, 26, color, Math.PI);
}

// ---------------------------------------------------------------- back
export function drawBack(ctx, themeId = 'royal') {
  const W = ART_W, H = ART_H;
  const t = BACK_THEMES[themeId] || BACK_THEMES.royal;
  ctx.fillStyle = '#fbf8f0';
  ctx.fillRect(0, 0, W, H);
  const m = 18;
  rr(ctx, m, m, W - 2 * m, H - 2 * m, 18);
  const g = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, H * 0.7);
  g.addColorStop(0, t.base);
  g.addColorStop(1, t.base2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  rr(ctx, m, m, W - 2 * m, H - 2 * m, 18);
  ctx.clip();
  if (t.stars) {
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 160; i++) { ctx.globalAlpha = 0.25 + rnd() * 0.7; ellipse(ctx, rnd() * W, rnd() * H, 0.8 + rnd() * 1.8, 0.8 + rnd() * 1.8, '#ffffff'); }
    ctx.globalAlpha = 1;
  } else {
    // lattice
    ctx.strokeStyle = hexA(t.accent, 0.22);
    ctx.lineWidth = 1.6;
    const step = 26;
    for (let k = -H; k < W + H; k += step) {
      ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + H, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(k, H); ctx.lineTo(k + H, 0); ctx.stroke();
    }
    ctx.fillStyle = hexA(t.accent, 0.35);
    for (let y = m; y < H; y += step) for (let x = m + ((y / step) % 2 ? step / 2 : 0); x < W; x += step) { ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
  // frames
  ctx.strokeStyle = t.accent; ctx.lineWidth = 4;
  rr(ctx, m + 12, m + 12, W - 2 * m - 24, H - 2 * m - 24, 12); ctx.stroke();
  ctx.lineWidth = 1.5;
  rr(ctx, m + 20, m + 20, W - 2 * m - 40, H - 2 * m - 40, 8); ctx.stroke();
  // medallion
  const cx = W / 2, cy = H / 2;
  ctx.save();
  ctx.translate(cx, cy);
  const mg = ctx.createRadialGradient(0, -20, 10, 0, 0, 96);
  mg.addColorStop(0, t.base); mg.addColorStop(1, t.base2);
  ctx.beginPath(); ctx.arc(0, 0, 92, 0, Math.PI * 2); ctx.fillStyle = mg; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = t.accent; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 80, 0, Math.PI * 2); ctx.lineWidth = 1.5; ctx.stroke();
  for (let a = 0; a < 32; a++) {
    const r0 = a % 2 ? 54 : 46, ang = (a / 32) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(Math.cos(ang) * 30, Math.sin(ang) * 30); ctx.lineTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
    ctx.lineWidth = 2; ctx.strokeStyle = hexA(t.accent, 0.8); ctx.stroke();
  }
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * Math.PI * 2 - Math.PI / 2;
    drawSuit(ctx, k, Math.cos(ang) * 66, Math.sin(ang) * 66, 22, t.accent, ang + Math.PI / 2);
  }
  ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fillStyle = t.accent; ctx.fill();
  drawSuit(ctx, 0, 0, 1, 28, t.base2);
  ctx.restore();
  // corner flourishes
  for (const [x, y, r] of [[m + 34, m + 34, 0], [W - m - 34, m + 34, Math.PI / 2], [W - m - 34, H - m - 34, Math.PI], [m + 34, H - m - 34, -Math.PI / 2]]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(r);
    ctx.strokeStyle = t.accent; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(14, 14, 14, Math.PI, Math.PI * 1.5); ctx.stroke();
    drawSuit(ctx, 3, 10, 10, 12, t.accent, -Math.PI / 4);
    ctx.restore();
  }
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Render a card to a fresh canvas at the requested pixel width. */
export function renderCardCanvas(kind, a, b, width = ART_W, opts = {}) {
  const c = typeof OffscreenCanvas !== 'undefined' && opts.offscreen ? new OffscreenCanvas(width, Math.round(width * 1.4)) : document.createElement('canvas');
  c.width = width; c.height = Math.round(width * 1.4);
  const ctx = c.getContext('2d');
  ctx.scale(width / ART_W, width / ART_W);
  if (kind === 'back') drawBack(ctx, a);
  else drawFace(ctx, a, b, opts);
  return c;
}
