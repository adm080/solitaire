// Screen-space effects drawn on two overlay canvases above the cards: the win cascade (bouncing cards
// that leave a trail, as in the classic), confetti or coins, and the sparkle on a foundation.
// The canvases are only allocated while something is playing.
import { TAU } from './math.js';

const CONFETTI = ['#ffd34d', '#ff5d6c', '#5ad1ff', '#7dffb0', '#ffffff', '#c58bff'];
const STEP = 1 / 60;

function starSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const ctx = c.getContext('2d');
  ctx.translate(24, 24);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 22);
  g.addColorStop(0, 'rgba(255, 244, 200, 0.9)'); g.addColorStop(0.35, 'rgba(255, 208, 96, 0.35)'); g.addColorStop(1, 'rgba(255, 190, 60, 0)');
  ctx.fillStyle = g; ctx.fillRect(-24, -24, 48, 48);
  ctx.fillStyle = '#fffbe8';
  ctx.beginPath();
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU, r = k % 2 ? 3.2 : 20; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  ctx.closePath(); ctx.fill();
  return c;
}
function coinSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(24, 20, 2, 32, 32, 30);
  g.addColorStop(0, '#fff3b8'); g.addColorStop(0.45, '#f2c14e'); g.addColorStop(1, '#a8741a');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(32, 32, 30, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(120, 76, 8, 0.75)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(32, 32, 22, 0, TAU); ctx.stroke();
  ctx.fillStyle = 'rgba(120, 76, 8, 0.8)'; ctx.font = 'bold 28px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('★', 32, 34);
  return c;
}

export class Fx {
  constructor(stage, { lowfx = false, zIndex = 9000 } = {}) {
    this.lowfx = lowfx;
    this.W = 10; this.H = 10;
    this.trail = this.layer(stage, zIndex);
    this.top = this.layer(stage, zIndex + 1);
    this.parts = [];
    this.rings = [];
    this.casc = null;
    this.box = null;
    this.acc = 0;
    this.sprites = {};
  }
  layer(stage, z) {
    const el = document.createElement('canvas');
    el.className = 'fx';
    el.style.zIndex = z;
    el.width = el.height = 1;
    el.hidden = true;
    stage.appendChild(el);
    return { el, ctx: null, live: false };
  }
  get active() { return this.parts.length > 0 || this.rings.length > 0 || (!!this.casc && this.casc.running); }
  get scale() { return Math.min(window.devicePixelRatio || 1, this.lowfx ? 1 : 2); }
  resize(W, H) {
    this.W = W; this.H = H;
    for (const l of [this.trail, this.top]) if (l.live) { if (l.el.hidden) this.close(l); else this.open(l, true); }
  }
  /** Make a layer drawable. The bitmap is kept between effects and only hidden, so a sparkle costs no allocation. */
  open(l, force = false) {
    if (l.live && !force) { if (l.el.hidden) l.el.hidden = false; return l.ctx; }
    const s = this.scale;
    l.el.width = Math.max(1, Math.round(this.W * s)); l.el.height = Math.max(1, Math.round(this.H * s));
    l.el.hidden = false;
    l.ctx = l.el.getContext('2d');
    l.ctx.setTransform(s, 0, 0, s, 0, 0);
    l.live = true;
    if (l === this.top) this.box = null;
    return l.ctx;
  }
  close(l) {
    if (!l.live) return;
    l.live = false; l.ctx = null;
    l.el.width = l.el.height = 1;
    l.el.hidden = true;
  }
  sprite(name) { return (this.sprites[name] ||= name === 'coin' ? coinSprite() : starSprite()); }

  // ------------------------------------------------------------ triggers
  /** Sparkle burst at a screen point; `squash` flattens the ring to match the table's tilt. */
  sparkle(x, y, squash = 0.6) {
    const n = this.lowfx ? 7 : 14;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = 70 + Math.random() * 210;
      this.parts.push({ kind: 'star', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7 - 110, g: 520, drag: 2.4, age: 0, life: 0.42 + Math.random() * 0.3, size: 7 + Math.random() * 11, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 8 });
    }
    this.rings.push({ x, y, age: 0, life: 0.38, r0: 14, r1: 74, squash });
  }
  /** Celebration rain: paper confetti, or gold coins on the Vegas tables. */
  confetti({ coins = false, floor = this.H } = {}) {
    const W = this.W, H = this.H;
    const n = Math.round((this.lowfx ? 70 : 190) * Math.min(1.4, Math.max(0.6, W / 1100)));
    for (let i = 0; i < n; i++) {
      const burst = i < n * 0.55;
      const left = i % 2 === 0;
      const p = { kind: coins ? 'coin' : 'paper', age: -Math.random() * (burst ? 0.25 : 2.6), life: 5 + Math.random() * 2.5, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 9, ph: Math.random() * TAU, flip: 5 + Math.random() * 9, floor: floor - 4 - Math.random() * 10, rest: 0 };
      if (burst) {
        // two cannons in the bottom corners
        const a = (left ? -1 : 1) * (0.25 + Math.random() * 0.75), sp = (0.75 + Math.random() * 0.75) * Math.sqrt(H) * 46;
        p.x = left ? -10 : W + 10; p.y = floor - 30;
        p.vx = -Math.sin(a) * sp * (W / H > 1 ? 1 : 0.6); p.vy = -Math.cos(a) * sp;
      } else {
        p.x = Math.random() * W; p.y = -20 - Math.random() * 60; p.vx = (Math.random() - 0.5) * 80; p.vy = 60 + Math.random() * 120;
      }
      if (coins) { p.size = 15 + Math.random() * 9; p.g = 1500; p.drag = 0.25; }
      else { p.w = 6 + Math.random() * 6; p.h = 9 + Math.random() * 8; p.color = CONFETTI[i % CONFETTI.length]; p.g = 620; p.drag = 1.5; }
      this.parts.push(p);
    }
  }
  /**
   * Win cascade. `items` are { img, x, y, w, h, delay, launch() } in launch order; each card jumps off
   * its pile and bounces away along the bottom edge, stamping a trail behind it.
   */
  cascade(items, floor) {
    this.open(this.trail).clearRect(0, 0, this.W, this.H);
    const W = this.W, H = this.H;
    for (const it of items) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      it.vx = dir * (0.1 + Math.random() * 0.3) * Math.max(W, 520);
      it.vy = -(0.15 + Math.random() * 0.5) * H;
      it.state = 0;
    }
    this.casc = { items, floor, t: 0, g: 2.3 * H, running: true, next: 0 };
  }
  clear() {
    this.parts.length = 0; this.rings.length = 0; this.casc = null; this.box = null;
    this.close(this.trail); this.close(this.top);
  }

  // ------------------------------------------------------------ frame
  update(dt) {
    if (this.casc) this.stepCascade(dt);
    if (this.parts.length || this.rings.length) this.stepParticles(dt);
    // nothing left to draw: take the layer out of the page until the next effect
    if (!this.parts.length && !this.rings.length && this.top.live && !this.top.el.hidden) { this.wipe(); this.top.el.hidden = true; }
    return this.active;
  }
  stepCascade(dt) {
    const c = this.casc;
    if (!c.running) return;
    const ctx = this.open(this.trail);
    // fixed steps: the trail looks the same at any refresh rate
    this.acc = Math.min(this.acc + dt, 0.1);
    while (this.acc >= STEP) {
      this.acc -= STEP;
      c.t += STEP;
      let alive = false;
      for (const it of c.items) {
        if (it.state === 2) continue;
        alive = true;
        if (it.state === 0) { if (c.t < it.delay) continue; it.state = 1; it.launch?.(); }
        it.vy += c.g * STEP;
        it.x += it.vx * STEP; it.y += it.vy * STEP;
        const fl = c.floor - it.h / 2;
        if (it.y > fl) { it.y = fl - (it.y - fl) * 0.7; it.vy = -it.vy * 0.76; if (Math.abs(it.vy) < 40) it.vy = -c.g * 0.16; }
        ctx.drawImage(it.img, it.x - it.w / 2, it.y - it.h / 2, it.w, it.h);
        if (it.x < -it.w || it.x > this.W + it.w) it.state = 2;
      }
      if (!alive) { c.running = false; break; }
    }
  }
  wipe() {
    const b = this.box, ctx = this.top.ctx;
    if (b && ctx) ctx.clearRect(b.x0 - 2, b.y0 - 2, b.x1 - b.x0 + 4, b.y1 - b.y0 + 4);
    this.box = null;
  }
  stepParticles(dt) {
    const ctx = this.open(this.top);
    this.wipe();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const grow = (x, y, r) => { if (x - r < x0) x0 = x - r; if (y - r < y0) y0 = y - r; if (x + r > x1) x1 = x + r; if (y + r > y1) y1 = y + r; };
    const star = this.sprite('star');
    let n = 0;
    for (const p of this.parts) {
      p.age += dt;
      if (p.age < 0) { this.parts[n++] = p; continue; }
      if (p.age >= p.life) continue;
      const fade = Math.min(1, (p.life - p.age) / 0.5);
      if (!p.rest) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vy = p.vy * k + p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.rot += p.vr * dt;
      }
      if (p.kind === 'star') {
        const s = p.size * (0.4 + 0.6 * fade);
        ctx.globalAlpha = fade;
        ctx.setTransform(this.scale, 0, 0, this.scale, p.x * this.scale, p.y * this.scale);
        ctx.rotate(p.rot);
        ctx.drawImage(star, -s, -s, s * 2, s * 2);
        grow(p.x, p.y, s * 1.5);
      } else {
        if (p.kind === 'paper') p.x += Math.sin(p.age * 2.2 + p.ph) * 26 * dt;
        if (!p.rest && p.y > p.floor && p.vy > 0) {
          if (p.kind === 'coin' && p.vy > 160) { p.y = p.floor; p.vy = -p.vy * 0.42; p.vx *= 0.7; }
          else { p.y = p.floor; p.rest = 1; p.life = Math.min(p.life, p.age + 1.6); }
        }
        const sq = p.rest ? 0.35 : Math.cos(p.age * p.flip + p.ph);
        ctx.globalAlpha = fade;
        ctx.setTransform(this.scale, 0, 0, this.scale, p.x * this.scale, p.y * this.scale);
        if (p.kind === 'coin') {
          ctx.scale(Math.max(0.12, Math.abs(sq)), 1);
          ctx.drawImage(this.sprite('coin'), -p.size, -p.size, p.size * 2, p.size * 2);
          grow(p.x, p.y, p.size + 2);
        } else {
          ctx.rotate(p.rest ? p.rot * 0.1 : p.rot);
          ctx.scale(1, Math.max(0.15, Math.abs(sq)));
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          grow(p.x, p.y, p.h);
        }
      }
      this.parts[n++] = p;
    }
    this.parts.length = n;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    n = 0;
    for (const r of this.rings) {
      r.age += dt;
      if (r.age >= r.life) continue;
      const k = r.age / r.life, e = 1 - (1 - k) * (1 - k), rad = r.r0 + (r.r1 - r.r0) * e;
      ctx.globalAlpha = (1 - k) * 0.8;
      ctx.strokeStyle = '#ffe9a6'; ctx.lineWidth = 3.5 * (1 - k) + 0.5;
      ctx.beginPath(); ctx.ellipse(r.x, r.y, rad, rad * r.squash, 0, 0, TAU); ctx.stroke();
      grow(r.x, r.y, rad + 6);
      this.rings[n++] = r;
    }
    this.rings.length = n;
    ctx.globalAlpha = 1;
    this.box = x1 > x0 ? { x0, y0, x1, y1 } : null;
  }
}
