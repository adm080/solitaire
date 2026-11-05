// Procedural thumbnails: a miniature of a real deal drawn with each game's own layout.
import { GAMES } from '../games/index.js';
import { createGame } from '../engine/core.js';
import { RANK_LABELS, SUIT_SYMBOLS } from '../engine/cards.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawThumb(canvas, id) {
  const def = GAMES[id];
  if (!def) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = canvas.clientWidth || 320, cssH = canvas.clientHeight || 200;
  canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
  const W = canvas.width, H = canvas.height;
  const ctx = canvas.getContext('2d');
  const st = createGame(def, {}, 'preview-' + id);
  const lay = def.layout(st.o, (W / H) * 0.98);
  const b = lay.bounds;
  const pad = 0.35;
  const s = Math.min(W / (b.x1 - b.x0 + pad * 2), H / (b.y1 - b.y0 + pad * 2));
  const ox = (W - (b.x1 - b.x0) * s) / 2 - b.x0 * s, oy = (H - (b.y1 - b.y0) * s) / 2 - b.y0 * s;
  // felt
  const g = ctx.createRadialGradient(W / 2, H * 0.4, 10, W / 2, H / 2, Math.max(W, H) * 0.75);
  const felt = def.vegas ? ['#2a7a4e', '#0b2a19'] : ['#227449', '#0a2817'];
  g.addColorStop(0, felt[0]); g.addColorStop(1, felt[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(233, 191, 74, 0.35)'; ctx.lineWidth = Math.max(1, s * 0.03);
  rr(ctx, s * 0.12, s * 0.12, W - s * 0.24, H - s * 0.24, s * 0.25); ctx.stroke();
  const cw = s, ch = s * 1.4, r = s * 0.08;
  const card = (cx, cy, c, up) => {
    const x = ox + cx * s - cw / 2, y = oy + cy * s - ch / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = s * 0.08; ctx.shadowOffsetY = s * 0.03;
    rr(ctx, x, y, cw, ch, r);
    ctx.fillStyle = up ? '#fbf8ef' : '#1f3f94';
    ctx.fill();
    ctx.restore();
    if (up) {
      const card = st.cards[c];
      ctx.fillStyle = card.red ? '#c8102e' : '#16181d';
      ctx.font = `bold ${Math.round(s * 0.3)}px Georgia, serif`;
      ctx.textBaseline = 'top';
      ctx.fillText(RANK_LABELS[card.rank], x + s * 0.07, y + s * 0.05);
      ctx.font = `${Math.round(s * 0.28)}px Georgia, serif`;
      ctx.textAlign = 'right';
      ctx.fillText(SUIT_SYMBOLS[card.suit], x + cw - s * 0.06, y + s * 0.06);
      ctx.textAlign = 'left';
      if (s > 26) { ctx.font = `${Math.round(s * 0.5)}px Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(SUIT_SYMBOLS[card.suit], x + cw / 2, y + ch * 0.58); ctx.textAlign = 'left'; }
    } else {
      ctx.strokeStyle = 'rgba(233, 191, 74, 0.8)'; ctx.lineWidth = Math.max(1, s * 0.035);
      rr(ctx, x + s * 0.09, y + s * 0.09, cw - s * 0.18, ch - s * 0.18, r * 0.6); ctx.stroke();
    }
  };
  lay.piles.forEach((p, i) => {
    if (p.hidden) return;
    const pile = st.p[i];
    if (!pile.length) {
      if (p.label === null || p.label === undefined) return;
      ctx.strokeStyle = 'rgba(240, 250, 230, 0.35)'; ctx.lineWidth = Math.max(1, s * 0.03);
      rr(ctx, ox + p.x * s - cw / 2, oy + p.y * s - ch / 2, cw, ch, r); ctx.stroke();
      return;
    }
    const fan = p.fan || 'none';
    const offs = [0];
    let total = 0;
    for (let j = 1; j < pile.length; j++) {
      const o = p.show && j <= pile.length - p.show ? 0 : fan === 'none' ? 0 : st.up[pile[j - 1]] ? (p.fu ?? 0.34) : (p.fd ?? 0.16);
      offs.push(o); total += o;
    }
    let avail = Infinity;
    if (fan === 'down') avail = (p.yMax ?? b.y1 - 0.7) - p.y;
    if (fan === 'right') avail = (p.xMax ?? b.x1 - 0.5) - p.x;
    if (fan === 'left') avail = p.x - (p.xMin ?? b.x0 + 0.5);
    const f = total > avail ? Math.max(0.15, avail / total) : 1;
    let acc = 0;
    const start = fan === 'none' ? Math.max(0, pile.length - 3) : 0;
    for (let j = 0; j < pile.length; j++) {
      acc += offs[j] * f;
      if (j < start) continue;
      const dx = fan === 'right' ? acc : fan === 'left' ? -acc : 0, dy = fan === 'down' ? acc : 0;
      card(p.x + dx + (fan === 'none' ? (j - start) * 0.015 : 0), p.y + dy - (fan === 'none' ? (j - start) * 0.015 : 0), pile[j], !!st.up[pile[j]]);
    }
  });
}

export function drawAllThumbs(root = document) {
  const list = Array.from(root.querySelectorAll('canvas[data-thumb]'));
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); drawThumb(e.target, e.target.dataset.thumb); }
  }, { rootMargin: '200px' }) : null;
  for (const c of list) { if (io) io.observe(c); else drawThumb(c, c.dataset.thumb); }
}
