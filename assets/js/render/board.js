// The card table.
//
// Every card is a small bitmap of its own that the browser's compositor places in space: the board
// works out a perspective matrix for each one (true 3D projection, camera views included) and writes it
// as a CSS `matrix3d()`. Nothing is redrawn while cards move — the compositor only re-places finished
// pictures — so motion costs the same on a phone, on an old laptop without a GPU and on a 180 Hz
// desktop, and cards stay sharp at the screen's native resolution. No WebGL is involved.
//
// Rules of feel that the code below follows:
//   * the game state changes instantly; pictures catch up. Input is never blocked by an animation and
//     every card can be grabbed where it is going to be;
//   * a pressed card answers in the same frame (it rises), a dragged card stays glued to the finger at
//     the exact spot it was picked up, and weight shows in what follows: sway, trailing cards, shadow;
//   * moves start fast and settle softly, and sounds fire when the card touches down.
import { BACK_THEMES, drawFace, drawBack, ART_W, ART_H, rr } from './cardart.js';
import { paintTable, shadowSprite, haloSprite, SPRITE } from './table.js';
import { Camera, DEG, TAU, clamp, smooth, hash01, springStep, bezier, easeOutCubic, easeInOutCubic, easeOutBack } from './math.js';
import { Fx } from './fx.js';
import { faceKey } from '../engine/cards.js';

export const CW = 1, CH = 1.4;
// Card proportions, spacing and camera presets follow the reference table.
const CT = 0.024, CR = 0.068, STEP = CT + 0.0024, MAX_STACK_H = 0.8;
const MARGIN = 0.1;                       // clear border around every card bitmap: contact shadow, edge, antialiasing
const DRAG_LIFT = 0.34, PRESS_LIFT = 0.085, HOVER_LIFT = 0.04, SELECT_LIFT = 0.1;
const Z = { pileShadow: 10, rest: 100, shadow: 9000, fly: 10000, drag: 1000000, fx: 2000000 };
const SH_S = 48, SH_B = 0.4, SH_IN = SH_B * SPRITE.edge / SPRITE.slice;       // drop-shadow elements: px per unit, border, inset
const HALO_B = 0.36, HALO_IN = HALO_B * SPRITE.edge / SPRITE.slice;
const HALO = { hint: '#ffcf4a', target: '#ffe9a0', drop: '#7dffb0', select: '#8fd3ff' };

/** Camera presets: elevation above the table and azimuth. */
export const VIEWS = {
  play: { el: 60 * DEG, az: 0, label: 'Play' },
  top: { el: 87 * DEG, az: 0, label: 'Top' },
  low: { el: 36 * DEG, az: 0, label: 'Low' },
  corner: { el: 42 * DEG, az: -34 * DEG, label: 'Corner' },
};

const easeMove = bezier(0.2, 0.75, 0.22, 1);        // quick off the mark, soft on arrival
const easeBack = (t) => easeOutBack(t, 1.15);
const hump = (u) => Math.sin(Math.PI * Math.pow(u, 0.82));

class Card {
  constructor(id) {
    this.id = id;
    this.face = 0;
    const el = this.el = document.createElement('canvas');
    el.className = 'cd';
    el.style.display = 'none';
    this.ctx = el.getContext('2d');
    this.shown = false;
    this.clear();
    // what is currently painted / placed
    this.gen = -1; this.bandGen = -1; this.key = null; this.rimOn = null; this.faceSide = false; this.zi = -1;
    this.s = 1; this.hw = 0; this.hh = 0;
  }
  clear() {
    this.x = 0; this.y = 0; this.z = 0; this.yaw = 0; this.sx = 0;
    this.flip = Math.PI;                    // angle about the card's long axis: 0 face up, π face down
    this.lift = { x: 0, v: 0 }; this.tx = { x: 0, v: 0 }; this.tz = { x: 0, v: 0 };
    this.rest = null; this.zRest = Z.rest; this.rim = false;
    this.fly = null; this.drag = null; this.shadow = null;
    this.hover = false; this.press = false; this.sel = false; this.pulse = false; this.shake = 0;
    this.gone = false;                      // jumped off the table in the win cascade
  }
}

export class Board {
  constructor(container, hooks = {}, opts = {}) {
    this.el = container;
    this.hooks = hooks;
    this.opts = { tilt: true, lowfx: false, bigIndex: false, back: 'royal', felt: 'green', view: 'play', ...opts };
    this.soft = detectSoftwareGL();
    this.lowfx = !!this.opts.lowfx || this.soft;
    this.viewName = VIEWS[this.opts.view] ? this.opts.view : 'play';
    this.viewEl = VIEWS[this.viewName].el; this.viewAz = VIEWS[this.viewName].az;
    this.viewAnim = null;
    this.cam = new Camera();
    this.insets = { top: 0, bottom: 0, left: 0, right: 0 };
    this.cards = [];
    this.active = new Set();
    this.order = [];
    this.stacks = [];
    this.badges = new Map();
    this.halos = [];
    this.shadows = []; this.freeShadows = []; this.pileShadows = [];
    this.arts = new Map(); this.artStyle = '';
    this.gen = 0; this.bandGen = 0; this.stale = false; this.sp = 0; this.ppu = 100; this.band = '';
    this.baked = null; this.bakeKey = ''; this.unsettled = false;
    this.width = 0; this.height = 0; this.dpr = 1;
    this.time = 0; this.raf = 0; this.last = 0; this.flyBase = 0;
    this.press = null; this.dragging = null; this.dropping = null;
    this.hoverId = -1; this.hoverIds = []; this.mouse = null;
    this.selected = []; this.selHalos = [];
    this.hint = null; this.bubble = null;
    this.celebrating = false; this.stacked = false; this.posesReady = false;
    this.perf = { ms: 0, n: 0, avg: 0 };
    this._hp = {}; this._pp = {};

    const stage = this.stage = document.createElement('div');
    stage.className = 'board-stage';
    stage.setAttribute('role', 'img');
    stage.setAttribute('aria-label', 'Card table');
    container.prepend(stage);
    this.table = document.createElement('canvas');
    this.table.className = 'tbl';
    stage.appendChild(this.table);
    this.overlay = document.createElement('div');
    this.overlay.className = 'board-overlay';
    container.appendChild(this.overlay);
    this.fx = new Fx(stage, { lowfx: this.lowfx, zIndex: Z.fx });

    this._frame = (t) => this.frame(t);
    this.bindInput();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.relayoutT); clearTimeout(this.hint?.timer);
    this.ro.disconnect();
    this.stage.remove(); this.overlay.remove();
  }

  // ------------------------------------------------------------ frame loop (asleep unless something moves)
  wake() {
    if (this.raf || this.manual) return;       // `manual`: a test harness steps time itself
    this.last = performance.now();
    this.raf = requestAnimationFrame(this._frame);
  }
  frame(now) {
    this.raf = 0;
    const dt = clamp((now - this.last) / 1000, 0.001, 0.1);
    this.last = now;
    const t0 = performance.now();
    this.step(dt);
    const pf = this.perf;
    pf.ms += performance.now() - t0;
    if (++pf.n >= 30) { pf.avg = pf.ms / pf.n; pf.ms = 0; pf.n = 0; }
    if (this.busy() && !this.manual) this.raf = requestAnimationFrame(this._frame);
  }
  busy() { return this.active.size > 0 || !!this.dragging || !!this.viewAnim || this.stale || this.fx.active; }
  /** Advance every animation by dt seconds. */
  step(dt) {
    this.time += dt;
    if (this.viewAnim) {
      const va = this.viewAnim;
      va.t = Math.min(1, va.t + dt / 0.62);
      const k = smooth(va.t);
      this.viewEl = va.fromEl + (va.toEl - va.fromEl) * k;
      this.viewAz = va.fromAz + (va.toAz - va.fromAz) * k;
      if (va.t >= 1) { this.viewAnim = null; this.viewEl = va.toEl; this.viewAz = va.toAz; }
      // layout, table picture and card bitmaps were prepared for this view when the move began
      this.fitCamera();
      this.placeAll();
    }
    if (this.stale) this.refreshEdges();
    if (this.dragging) this.updateDrag(dt);
    for (const c of this.active) this.advance(c, dt);
    if (this.fx.active) this.fx.update(dt);
  }
  activate(c) { this.active.add(c); this.wake(); }

  // ------------------------------------------------------------ size, camera, layout
  resize() {
    const r = this.el.getBoundingClientRect();
    // an unmeasured container (hidden tab) still gets a sane table; the real size follows
    const W = r.width > 20 ? r.width : this.width || 1024, H = r.height > 20 ? r.height : this.height || 640;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    if (W === this.width && H === this.height && dpr === this.dpr) return;
    const first = !this.width;
    this.width = W; this.height = H; this.dpr = dpr;
    this.cam.setSize(W, H);
    this.fx.resize(W, H);
    if (!this.st) return;
    if (first) { this.layoutBoard(false); return; }
    // keep everything in place right away; the layout itself (wide or narrow) follows once the size settles
    this.unsettled = true;
    this.fitCamera();
    this.placeAll();
    clearTimeout(this.relayoutT);
    this.relayoutT = setTimeout(() => { this.unsettled = false; this.layoutBoard(true); }, 90);
  }

  camAngles() { return this.opts.tilt ? [this.viewEl, this.viewAz] : [Math.PI / 2, 0]; }

  availAspect() {
    const w = Math.max(50, this.width - this.insets.left - this.insets.right);
    const h = Math.max(50, this.height - this.insets.top - this.insets.bottom);
    // perspective foreshortens depth: allow a taller board the lower the camera sits
    const el = this.camAngles()[0];
    return (w / h) * clamp(0.55 + 0.45 * Math.sin(el), 0.75, 1);
  }

  /** Recompute layout (it depends on the viewport's shape), camera, table and card bitmaps. */
  layoutBoard(animate = true) {
    if (!this.st) return;
    this.lay = this.st.def.layout(this.st.o, this.availAspect());
    const b = this.lay.bounds;
    this.cx = (b.x0 + b.x1) / 2; this.cz = (b.y0 + b.y1) / 2;
    this.bw = b.x1 - b.x0; this.bh = b.y1 - b.y0;
    this.fitCamera();
    this.updateScale();
    this.buildTable();
    if (this.stacked) this.stackAll(this.st);
    else if (this.posesReady) this.sync(this.st, { instant: !animate });
    this.placeAll();
  }

  /** Put the camera where the whole board just fits between the HUD and the dock. */
  fitCamera() {
    if (!this.lay) return;
    const cam = this.cam, W = this.width, H = this.height, ins = this.insets;
    const pad = Math.min(W, H) < 500 ? 6 : 14;
    const availW = Math.max(40, W - ins.left - ins.right - pad * 2);
    const availH = Math.max(40, H - ins.top - ins.bottom - pad * 2);
    const [el, az] = this.camAngles();
    cam.el = el; cam.az = az; cam.offX = 0; cam.offY = 0;
    const hx = this.bw / 2 + 0.06, hz = this.bh / 2 + 0.06, p = this._pp;
    const box = (D) => {
      cam.dist = D; cam.update();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let k = 0; k < 8; k++) {
        cam.project(k & 1 ? hx : -hx, k & 2 ? 0.25 : 0, k & 4 ? hz : -hz, p);
        if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
      }
      return { x0, x1, y0, y1 };
    };
    const cardPx = () => { const a = cam.project(-0.5, 0, 0), b = cam.project(0.5, 0, 0); return Math.hypot(b.x - a.x, b.y - a.y); };
    let lo = 1, hi = 300;
    for (let it = 0; it < 40; it++) {
      const mid = (lo + hi) / 2, bb = box(mid);
      if (bb.x1 - bb.x0 <= availW && bb.y1 - bb.y0 <= availH) hi = mid; else lo = mid;
    }
    let D = hi;
    box(D);
    // cap the card size on very large screens
    const px = cardPx(), cap = Math.max(110, Math.min(200, W / 5.2));
    if (px > cap) D *= px / cap;
    const bb = box(D);
    cam.offX = (bb.x0 + bb.x1) / 2 - (ins.left + pad + availW / 2);
    cam.offY = (bb.y0 + bb.y1) / 2 - (ins.top + pad + availH / 2);
    cam.update();
    this.ppu = cardPx();
  }

  setInsets(ins) {
    const changed = ['top', 'bottom', 'left', 'right'].some((k) => (ins[k] ?? this.insets[k]) !== this.insets[k]);
    Object.assign(this.insets, ins);
    if (changed && this.st) this.layoutBoard(true);
  }

  /** Switch camera preset (Play / Top / Low / Corner) with a smooth move. */
  setView(name, animate = true) {
    const v = VIEWS[name];
    if (!v) return;
    this.viewName = name;
    this.opts.view = name;
    if (!animate || !this.st) { this.viewEl = v.el; this.viewAz = v.az; this.viewAnim = null; this.opts.tilt = true; this.layoutBoard(false); return; }
    // coming from the flat (untilted) table: start the move from straight above
    if (!this.opts.tilt) { this.viewEl = Math.PI / 2; this.viewAz = 0; this.opts.tilt = true; }
    const fromEl = this.viewEl, fromAz = this.viewAz;
    // Prepare everything for the new view now (layout, table picture, card bitmaps), so the one heavy
    // frame sits under the click and the camera can then glide there and stop with nothing left to do.
    this.viewAnim = { fromEl, fromAz, toEl: v.el, toAz: v.az, t: 0 };
    this.viewEl = v.el; this.viewAz = v.az;
    this.layoutBoard(true);
    this.viewEl = fromEl; this.viewAz = fromAz;
    this.fitCamera();
    this.placeAll();
    this.wake();
  }

  setTheme({ felt, back, bigIndex, tilt, lowfx } = {}) {
    // "reduce effects" also switches on the paths meant for machines without a GPU
    if (lowfx !== undefined) { this.opts.lowfx = !!lowfx; this.lowfx = !!lowfx || this.soft; this.fx.lowfx = this.lowfx; }
    if (back && back !== this.opts.back) this.opts.back = back;
    if (bigIndex !== undefined) this.opts.bigIndex = !!bigIndex;
    if (tilt !== undefined) this.opts.tilt = !!tilt;
    if (felt && felt !== this.opts.felt) this.opts.felt = felt;
    this.layoutBoard(true);
  }

  // ------------------------------------------------------------ card bitmaps
  /** Pick the bitmap resolution for the current zoom and rebuild what depends on it. */
  updateScale() {
    const n = Math.max(1, this.cards.length);
    // sharp at the nearest row, within a memory budget that also covers two-deck games on 4K screens
    const cap = Math.sqrt(72e6 / (n * 4 * (CW + 2 * MARGIN) * (CH + 2 * MARGIN)));
    const want = clamp(this.ppu * this.dpr * 1.1, 40, Math.min(cap, 640));
    let sp = this.sp;
    if (!sp || Math.abs(want / sp - 1) > 0.07) sp = Math.round(want / 2) * 2;
    const [el, az] = this.camAngles();
    const k = CT / Math.tan(Math.max(el, 0.3)) * sp;      // how far the side of a card shows below its face
    const ex = Math.sin(az) * k, ey = Math.cos(az) * k, len = Math.hypot(ex, ey);
    const band = `${sp}|${Math.round(ex * 2)}|${Math.round(ey * 2)}`;
    // cards under about 46 px wide switch to the compact face, which stays readable on a phone
    const style = `${sp}|${BACK_THEMES[this.opts.back] ? this.opts.back : 'royal'}|${this.opts.bigIndex ? 1 : 0}|${this.ppu < 46 ? 1 : 0}`;
    if (style !== this.artStyle) { this.artStyle = style; this.arts.clear(); this.gen++; }
    const mk = () => { const c = document.createElement('canvas'); c.width = this.bmpW; c.height = this.bmpH; return c; };
    if (sp !== this.sp) {
      this.sp = sp;
      const m = this.mpx = Math.ceil(MARGIN * sp);
      this.artW = sp; this.artH = Math.round(sp * CH);
      this.bmpW = sp + 2 * m; this.bmpH = this.artH + 2 * m;
      // contact shadow: a soft dark rim that grounds a card on whatever lies beneath it
      const ctx = (this.rimBmp = mk()).getContext('2d');
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'; ctx.shadowBlur = 0.085 * sp; ctx.shadowOffsetX = 4000 + 0.012 * sp; ctx.shadowOffsetY = 0.028 * sp;
      rr(ctx, m - 4000, m, sp, this.artH, CR * sp); ctx.fill();
    }
    if (band === this.band) return;
    this.band = band;
    // the card's side: the outline swept towards the camera, so cards look like slabs from every view.
    // It changes with the camera; cards pick the new one up a few per frame (see refreshEdges).
    const m = this.mpx, r = CR * sp;
    this.bandBmp = null;
    if (len >= 0.6) {
      const ctx = (this.bandBmp = mk()).getContext('2d');
      ctx.fillStyle = '#8a816d';
      rr(ctx, m + ex, m + ey, sp, this.artH, r); ctx.fill();
      ctx.fillStyle = '#d6cebb';
      const top = Math.max(0, 1 - 1 / len), steps = Math.ceil(len);
      for (let i = steps; i >= 0; i--) { const t = (i / steps) * top; rr(ctx, m + ex * t, m + ey * t, sp, this.artH, r); ctx.fill(); }
    }
    this.bandGen++;
    this.stale = true;
    this.wake();
  }
  /** Repaint a few cards whose edge is out of date; spread over frames so a camera move never stalls. */
  refreshEdges() {
    let n = 0;
    for (const c of this.cards) {
      if (!c.shown || c.bandGen === this.bandGen) continue;
      if (++n > 8) return;
      this.paint(c);
    }
    this.stale = false;
  }
  /** Artwork for one face (0-51) or the back, at the current resolution; drawn on first use. */
  art(key) {
    let a = this.arts.get(key);
    if (a) return a;
    const w = this.artW, h = this.artH;
    a = document.createElement('canvas'); a.width = w; a.height = h;
    const ctx = a.getContext('2d');
    ctx.save();
    rr(ctx, 0, 0, w, h, CR * w); ctx.clip();
    ctx.scale(w / ART_W, h / ART_H);
    if (key === 'back') drawBack(ctx, BACK_THEMES[this.opts.back] ? this.opts.back : 'royal');
    else drawFace(ctx, (key % 13) + 1, Math.floor(key / 13), { bigIndex: this.opts.bigIndex, compact: this.ppu < 46 });
    ctx.restore();
    // a hairline keeps overlapping cards apart
    rr(ctx, 0.5, 0.5, w - 1, h - 1, CR * w); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(70, 58, 36, 0.4)'; ctx.stroke();
    this.arts.set(key, a);
    return a;
  }
  paint(c) {
    const key = c.faceSide ? c.face : 'back';
    const ctx = c.ctx;
    if (c.gen !== this.gen) {
      c.el.width = this.bmpW; c.el.height = this.bmpH;
      c.el.style.width = `${this.bmpW / this.dpr}px`; c.el.style.height = `${this.bmpH / this.dpr}px`;
      c.s = this.sp / this.dpr; c.hw = this.bmpW / this.dpr / 2; c.hh = this.bmpH / this.dpr / 2;
      c.gen = this.gen;
    } else ctx.clearRect(0, 0, this.bmpW, this.bmpH);
    if (c.rim) ctx.drawImage(this.rimBmp, 0, 0);
    if (this.bandBmp) ctx.drawImage(this.bandBmp, 0, 0);
    ctx.drawImage(this.art(key), this.mpx, this.mpx);
    c.key = key; c.rimOn = c.rim; c.bandGen = this.bandGen;
  }

  /** Write a card's picture and place from its animated state. */
  present(c) {
    if (!c.shown) return;
    const cam = this.cam, e = cam.eye;
    const px = c.x + c.sx, py = c.y + c.lift.x, pz = c.z;
    let Xx, Xy, Xz, Zx, Zy, Zz, Nx, Ny, Nz;
    const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw);
    if (!c.tx.x && !c.tz.x && (c.flip === 0 || c.flip === Math.PI)) {
      const up = c.flip === 0 ? 1 : -1;            // flat on the table: the common case
      Xx = cy * up; Xy = 0; Xz = -sy * up; Zx = sy; Zy = 0; Zz = cy; Nx = 0; Ny = up; Nz = 0;
    } else {
      // local axes turned by: flip about the long axis, yaw, then the sway picked up while moving
      const cf = Math.cos(c.flip), sf = Math.sin(c.flip), ca = Math.cos(c.tz.x), sa = Math.sin(c.tz.x), cb = Math.cos(c.tx.x), sb = Math.sin(c.tx.x);
      const R = (x, y, z) => {
        const a = x * cf - y * sf, b = x * sf + y * cf;
        const d = a * cy + z * sy, f = -a * sy + z * cy;
        const g = d * ca - b * sa, h = d * sa + b * ca;
        return [g, h * cb - f * sb, h * sb + f * cb];
      };
      [Xx, Xy, Xz] = R(1, 0, 0); [Nx, Ny, Nz] = R(0, 1, 0); [Zx, Zy, Zz] = R(0, 0, 1);
    }
    // show whichever side faces the camera, never mirrored
    const face = Nx * (e[0] - px) + Ny * (e[1] - py) + Nz * (e[2] - pz) > 0;
    if (!face) { Xx = -Xx; Xy = -Xy; Xz = -Xz; Nx = -Nx; Ny = -Ny; Nz = -Nz; }
    if (face !== c.faceSide || c.gen !== this.gen || c.rimOn !== c.rim || c.key === null) { c.faceSide = face; this.paint(c); }
    const s = 1 / c.s, hw = c.hw, hh = c.hh, t = CT / 2;
    const Ax = Xx * s, Ay = Xy * s, Az = Xz * s, Bx = Zx * s, By = Zy * s, Bz = Zz * s;
    c.el.style.transform = cam.css(px + Nx * t - Ax * hw - Bx * hh, py + Ny * t - Ay * hw - By * hh, pz + Nz * t - Az * hw - Bz * hh, Ax, Ay, Az, Bx, By, Bz);
    if (c.shadow) this.castShadow(c);
  }
  show(c, on) {
    if (c.gone) on = false;
    if (c.shown === on) return;
    c.shown = on;
    c.el.style.display = on ? 'block' : 'none';
    if (on && c.bandGen !== this.bandGen && c.gen === this.gen) { this.stale = true; this.wake(); }
  }
  setZ(c, z) { if (c.zi !== z) { c.zi = z; c.el.style.zIndex = z; } }

  // ------------------------------------------------------------ shadows & glows (stretchable sprites)
  newShadowEl() {
    const el = document.createElement('div');
    el.className = 'sh';
    el.style.borderWidth = `${SH_B * SH_S}px`;
    el.style.borderImage = `url(${shadowSprite()}) ${SPRITE.slice * 2} fill stretch`;
    this.stage.appendChild(el);
    return { el, w: 0, h: 0, a: -1 };
  }
  getShadow(w, h) {
    let sh = this.freeShadows.pop();
    if (!sh) {
      if (this.shadows.length >= (this.lowfx ? 14 : 44)) return null;
      sh = this.newShadowEl();
      sh.el.style.zIndex = Z.shadow;
      this.shadows.push(sh);
    }
    this.sizeShadow(sh, w, h);
    sh.el.style.display = 'block';
    return sh;
  }
  sizeShadow(sh, w, h) {
    if (sh.w === w && sh.h === h) return;
    sh.w = w; sh.h = h;
    sh.el.style.width = `${(w + 2 * SH_IN) * SH_S}px`; sh.el.style.height = `${(h + 2 * SH_IN) * SH_S}px`;
  }
  dropShadow(sh) { if (!sh) return; sh.el.style.display = 'none'; sh.a = -1; this.freeShadows.push(sh); }
  /** Lay a shadow on the plane at height y, centred on (x, z). */
  placeShadow(sh, x, y, z, grow, alpha) {
    const s = grow / SH_S;
    sh.el.style.transform = this.cam.css(x - (sh.w / 2 + SH_IN) * grow, y, z - (sh.h / 2 + SH_IN) * grow, s, 0, 0, 0, 0, s);
    const a = Math.round(alpha * 50) / 50;
    if (a !== sh.a) { sh.a = a; sh.el.style.opacity = a; }
  }
  /** Drop shadow of a card in the air: it slides out, grows and fades as the card rises. */
  castShadow(c) {
    const f = c.fly, floor = f ? f.floor : 0.004;
    const h = Math.max(0, c.y + c.lift.x - CT / 2 - floor);
    this.placeShadow(c.shadow, c.x + 0.03 + h * 0.22, floor + 0.002, c.z + 0.05 + h * 0.3, 1 + h * 0.3, 0.46 * clamp(h / 0.05, 0, 1) * (1 - 0.4 * clamp(h, 0, 1)));
  }
  syncPileShadows() {
    const want = this.lowfx ? [] : this.stacks;
    while (this.pileShadows.length < want.length) { const sh = this.newShadowEl(); sh.el.style.zIndex = Z.pileShadow; this.sizeShadow(sh, 0.94, 1.34); this.pileShadows.push(sh); }
    this.pileShadows.forEach((sh, k) => {
      const s = want[k];
      sh.el.style.display = s ? 'block' : 'none';
      if (s) this.placeShadow(sh, s.x + 0.04 + s.h * 0.24, s.y + 0.002, s.z + 0.06 + s.h * 0.34, 1 + s.h * 0.18, 0.4);
    });
  }

  /** Glowing outline around a table rectangle; `calc` returns { x0, z0, x1, z1, y } so it survives a relayout. */
  addHalo(color, calc, z, cls = '') {
    const el = document.createElement('div');
    el.className = `halo ${cls}`;
    el.style.borderImage = `url(${haloSprite(color)}) ${SPRITE.slice * 2} stretch`;
    el.style.zIndex = z;
    this.stage.appendChild(el);
    const h = { el, calc };
    this.halos.push(h);
    this.placeHalo(h);
    return h;
  }
  placeHalo(h) {
    const r = h.calc();
    if (!r) { h.el.style.display = 'none'; return; }
    const s = this.ppu, k = 1 / s;
    h.el.style.display = 'block';
    h.el.style.borderWidth = `${HALO_B * s}px`;
    h.el.style.width = `${(r.x1 - r.x0 + 2 * HALO_IN) * s}px`; h.el.style.height = `${(r.z1 - r.z0 + 2 * HALO_IN) * s}px`;
    h.el.style.transform = this.cam.css(r.x0 - HALO_IN, r.y, r.z0 - HALO_IN, k, 0, 0, 0, 0, k);
  }
  removeHalo(h) {
    if (!h) return;
    h.el.remove();
    const k = this.halos.indexOf(h);
    if (k >= 0) this.halos.splice(k, 1);
  }
  /** Rectangle around some cards (their resting places). */
  cardsRect(ids) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, y = 0;
    for (const id of ids) {
      const r = this.cards[id]?.rest;
      if (!r) continue;
      x0 = Math.min(x0, r.x - CW / 2); x1 = Math.max(x1, r.x + CW / 2); z0 = Math.min(z0, r.z - CH / 2); z1 = Math.max(z1, r.z + CH / 2);
      y = Math.max(y, r.y + CT / 2);
    }
    return x1 > x0 ? { x0: x0 - 0.015, z0: z0 - 0.015, x1: x1 + 0.015, z1: z1 + 0.015, y } : null;
  }
  /** Rectangle of a pile's top card, or of its empty slot. */
  pileRect(i) {
    const pile = this.st.p[i];
    if (pile.length) return this.cardsRect([pile[pile.length - 1]]);
    const s = this.lay.piles[i];
    if (!s || s.hidden) return null;
    const x = s.x - this.cx, z = s.y - this.cz;
    return { x0: x - CW / 2 - 0.015, z0: z - CH / 2 - 0.015, x1: x + CW / 2 + 0.015, z1: z + CH / 2 + 0.015, y: (s.z || 0) + 0.004 };
  }
  pileHaloZ(i) { const p = this.st.p[i]; return p.length ? this.cards[p[p.length - 1]].zRest - 1 : Z.rest - 1; }

  // ------------------------------------------------------------ table
  /** Extents of the table plane visible through the camera. */
  visibleRect() {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [sx, sy] of [[0, 0], [this.width, 0], [this.width, this.height], [0, this.height]]) {
      const h = this.cam.hitPlane(sx, sy, 0, this._hp);
      x0 = Math.min(x0, h.x); x1 = Math.max(x1, h.x); z0 = Math.min(z0, h.z); z1 = Math.max(z1, h.z);
    }
    return { x0, x1, z0, z1 };
  }
  buildTable() {
    if (!this.lay) return;
    const mx = 0.75, mz = 0.6;
    let x0 = -this.bw / 2 - mx, x1 = this.bw / 2 + mx, z0 = -this.bh / 2 - mz, z1 = this.bh / 2 + mz;
    // stretch the felt to (almost) fill the screen so tall phones never show a dark void;
    // a sliver of the wooden rail stays visible at the edges
    const vis = this.visibleRect();
    const shrinkX = (vis.x1 - vis.x0) * 0.035, shrinkZ = (vis.z1 - vis.z0) * 0.035;
    // (bounded, so a low camera that sees to the horizon does not ask for an endless felt)
    const lx = Math.max(this.bw * 2, this.bw / 2 + 14), lz = Math.max(this.bh * 2, this.bh / 2 + 14);
    x0 = Math.max(Math.min(x0, vis.x0 + shrinkX), -lx); x1 = Math.min(Math.max(x1, vis.x1 - shrinkX), lx);
    z0 = Math.max(Math.min(z0, vis.z0 + shrinkZ), -lz); z1 = Math.min(Math.max(z1, vis.z1 - shrinkZ), lz);
    const [el, az] = this.camAngles();
    const cot = 1 / Math.tan(Math.max(el, 0.3));
    const u = Math.min(this.ppu * this.dpr, Math.sqrt((this.lowfx ? 2.4e6 : 5e6) / ((x1 - x0 + 2.2) * (z1 - z0 + 2.2))));
    const key = [this.opts.felt, this.watermark, x0, x1, z0, z1, this.bw, this.bh, this.cx, this.cz, el, az, u].map((v) => (typeof v === 'number' ? v.toFixed(2) : v)).join('|');
    if (key !== this.tableKey) {
      this.tableKey = key;
      const slots = [];
      this.lay.piles.forEach((p) => {
        if (p.hidden || p.label === undefined || p.label === null) return;
        slots.push({ x: p.x - this.cx, z: p.y - this.cz, label: p.label, sub: p.sub });
      });
      // the gold inset line frames the playing area, not the whole felt
      const inner = { x0: -this.bw / 2 - 0.42, z0: -this.bh / 2 - 0.36, x1: this.bw / 2 + 0.42, z1: this.bh / 2 + 0.36 };
      this.tableRect = paintTable(this.table, { theme: this.opts.felt, felt: { x0, z0, x1, z1 }, inner, u, watermark: this.watermark, slots, lean: { x: -Math.sin(az) * cot, z: -Math.cos(az) * cot } });
      const t = this.tableRect;
      this.table.style.width = `${t.pxW / this.dpr}px`; this.table.style.height = `${t.pxH / this.dpr}px`;
    }
    this.placeTable();
  }
  placeTable() {
    const t = this.tableRect;
    if (!t) return;
    // without a GPU the table is copied from a pre-warped picture; while the camera or the window is
    // moving, and always with a GPU, the flat picture is placed in perspective like everything else
    const bake = this.lowfx && !this.viewAnim && !this.unsettled;
    if (bake) this.bakeTable();
    else {
      const k = this.dpr / (t.pxW / t.w);        // table units per CSS pixel of the picture
      this.table.style.transform = this.cam.css(t.x0, 0, t.z0, k, 0, 0, 0, 0, k);
    }
    if (this.baked) this.baked.style.display = bake ? 'block' : 'none';
    this.table.style.display = bake ? 'none' : 'block';
  }
  /**
   * Software renderers spend nearly all their time stretching the big table picture: every frame, across
   * whatever part of the page changed. So with no GPU the table is warped once, here, into a canvas that
   * maps 1:1 onto the screen, and from then on it only has to be copied.
   */
  bakeTable() {
    const t = this.tableRect, d = this.dpr, cam = this.cam;
    const key = `${this.tableKey}|${this.width}|${this.height}|${d}|${cam.mx.join()}|${cam.my.join()}|${cam.mw.join()}`;
    if (key === this.bakeKey) return;
    this.bakeKey = key;
    const W = Math.round(this.width * d), H = Math.round(this.height * d);
    let c = this.baked;
    if (!c) { c = this.baked = document.createElement('canvas'); c.className = 'tbl flat'; this.stage.insertBefore(c, this.table); }
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; c.style.width = `${this.width}px`; c.style.height = `${this.height}px`; }
    const ctx = c.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // a fine grid of the table, each cell drawn with the affine map that fits it; cells overlap by a
    // pixel so no seams show, and at this size the difference from true perspective is far below a pixel
    const nx = Math.max(2, Math.ceil(t.w * this.ppu / 30)), nz = Math.max(2, Math.ceil(t.h * this.ppu / 30));
    const sw = t.pxW / nx, sh = t.pxH / nz, row = nx + 1, p = this._pp;
    const X = new Float64Array(row * (nz + 1)), Y = new Float64Array(row * (nz + 1));
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      cam.project(t.x0 + (i / nx) * t.w, 0, t.z0 + (j / nz) * t.h, p);
      X[j * row + i] = p.x * d; Y[j * row + i] = p.y * d;
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * row + i, b = a + 1, e = a + row, f = e + 1;
      if (Math.max(X[a], X[b], X[e], X[f]) < 0 || Math.min(X[a], X[b], X[e], X[f]) > W || Math.max(Y[a], Y[b], Y[e], Y[f]) < 0 || Math.min(Y[a], Y[b], Y[e], Y[f]) > H) continue;
      const m11 = (X[b] - X[a]) / sw, m12 = (Y[b] - Y[a]) / sw, m21 = (X[e] - X[a]) / sh, m22 = (Y[e] - Y[a]) / sh;
      const sx = i * sw, sy = j * sh;
      ctx.setTransform(m11, m12, m21, m22, X[a] - m11 * sx - m21 * sy, Y[a] - m12 * sx - m22 * sy);
      ctx.drawImage(this.table, sx - 1, sy - 1, sw + 2, sh + 2, sx - 1, sy - 1, sw + 2, sh + 2);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  placeAll() {
    for (const c of this.cards) this.present(c);
    this.placeTable();
    this.syncPileShadows();
    for (const h of this.halos) this.placeHalo(h);
    if (this.dragging?.shadow) this.placeDragShadow();
    this.updateOverlay();
  }

  // ------------------------------------------------------------ game setup
  /** Prepare the table for a (new) game state. */
  setGame(st, { watermark = '' } = {}) {
    this.st = st;
    this.watermark = watermark;
    this.clearHint();
    this.clearCelebration();
    this.cancelPress();
    for (const h of this.selHalos) this.removeHalo(h);
    this.selHalos = []; this.selected = [];
    this.setHover(-1);
    const n = st.cards.length;
    while (this.cards.length < n) { const c = new Card(this.cards.length); this.stage.appendChild(c.el); this.cards.push(c); }
    while (this.cards.length > n) this.cards.pop().el.remove();
    this.cards.forEach((c, id) => {
      if (c.shadow) this.dropShadow(c.shadow);
      c.clear();
      c.face = faceKey(st.cards[id]);
      c.key = null;
      this.show(c, false);
    });
    this.active.clear();
    this.order = [];
    this.stacks = [];
    this.posesReady = false; this.stacked = false;
    if (!this.width) this.resize(); else this.layoutBoard(false);
  }

  // ------------------------------------------------------------ poses
  /** Where every card rests for a game state: position, facing, and whether it throws a contact shadow. */
  computePoses(st) {
    const poses = new Array(st.n), lay = this.lay, b = lay.bounds, stacks = [];
    for (let i = 0; i < st.p.length; i++) {
      const spec = lay.piles[i], pile = st.p[i], n = pile.length;
      if (!n) continue;
      const X0 = spec.x - this.cx, Z0 = spec.y - this.cz, base = (spec.z || 0) + 0.002 + CT / 2;
      const fan = spec.fan || 'none';
      let dx = 0, dz = 0;
      const offs = new Array(n).fill(0);
      if (fan !== 'none' && n > 1) {
        // tall (portrait) boards have room to spread columns out, which keeps small cards readable
        const spread = fan === 'down' && !spec.show ? clamp((this.bh / this.bw) * 0.95, 1, 1.5) : 1;
        const fu = (spec.fu ?? 0.40) * spread, fd = (spec.fd ?? 0.17) * Math.min(spread, 1.2);
        const startFan = spec.show ? Math.max(0, n - spec.show) : 0;
        let total = 0;
        for (let j = 1; j < n; j++) {
          if (j <= startFan) continue;
          offs[j] = st.up[pile[j - 1]] ? fu : fd;
          total += offs[j];
        }
        let avail = Infinity;
        if (fan === 'down') avail = (spec.yMax ?? (b.y1 - CH / 2)) - spec.y;
        else if (fan === 'right') avail = (spec.xMax ?? (b.x1 - CW / 2)) - spec.x;
        else if (fan === 'left') avail = spec.x - (spec.xMin ?? (b.x0 + CW / 2));
        else if (fan === 'up') avail = spec.y - (spec.yMin ?? (b.y0 + CH / 2));
        if (total > avail && total > 0) { const f = Math.max(0.15, avail / total); for (let j = 0; j < n; j++) offs[j] *= f; }
        dx = fan === 'right' ? 1 : fan === 'left' ? -1 : 0;
        dz = fan === 'down' ? 1 : fan === 'up' ? -1 : 0;
      }
      const tight = (spec.fu ?? 0.40) < 0.12 && (spec.fd ?? 0.17) < 0.12;
      const stacked = fan === 'none' || !!spec.show || tight;
      // thick cards like the reference; very deep piles (two-deck stocks) are squeezed so they don't tower
      const step = stacked ? Math.min(STEP, MAX_STACK_H / Math.max(1, n)) : STEP;
      let acc = 0;
      for (let j = 0; j < n; j++) {
        acc += offs[j];
        const id = pile[j];
        const jit = fan === 'none' || spec.show ? hash01(id) - 0.5 : 0;
        poses[id] = {
          x: X0 + dx * acc + jit * 0.012, y: base + j * step, z: Z0 + dz * acc + (jit ? (hash01(id + 7) - 0.5) * 0.012 : 0), yaw: jit * 0.035,
          up: !!st.up[id], pile: i, index: j, hidden: !!spec.hidden,
          // in a squared-up stack only the bottom card grounds the pile; a fanned card shades the one below
          rim: !stacked || j === 0 || (!!spec.show && j >= n - spec.show),
        };
      }
      if (stacked && n > 2 && !spec.hidden) stacks.push({ x: X0, y: spec.z || 0, z: Z0, h: n * step });
    }
    this.stacks = stacks;
    return poses;
  }
  /** Paint order for cards at rest: lower first, and of two equally high cards the nearer one last. */
  rankCards(poses) {
    const az = this.camAngles()[1], ca = Math.cos(az), sa = Math.sin(az);
    const ids = [], key = new Float64Array(poses.length);
    for (let id = 0; id < poses.length; id++) { const p = poses[id]; if (!p) continue; key[id] = p.y + 0.02 * (p.z * ca + p.x * sa); ids.push(id); }
    ids.sort((a, b) => key[a] - key[b] || a - b);
    ids.forEach((id, k) => { this.cards[id].zRest = Z.rest + 2 * k; });
    this.order = ids;
  }

  /**
   * Bring the table in line with the game state, animating what changed.
   *   instant  jump there        fast    shorter flights (auto-finish)
   *   delays   Map id → seconds  onLand  called when the first moved card touches down
   */
  sync(st, opts = {}) {
    this.st = st;
    if (!this.lay) return;
    const poses = this.computePoses(st);
    this.posesReady = true; this.stacked = false;
    this.rankCards(poses);
    const dropped = this.dropping, returning = opts.returning || null;
    // lowest index per destination pile among arriving cards, so a run lands one card after another
    const firstMoved = new Map(), moved = new Map();
    for (const c of this.cards) {
      const p = poses[c.id], pr = c.rest;
      if (!p || !pr || pr.pile === p.pile) continue;
      const f = firstMoved.get(p.pile);
      if (f === undefined || p.index < f) firstMoved.set(p.pile, p.index);
      moved.set(p.pile, (moved.get(p.pile) || 0) + 1);
    }
    this.flyBase = (this.flyBase + 256) % 500000;
    let lead = null, leadAt = Infinity;
    for (const c of this.cards) {
      const pose = poses[c.id];
      if (!pose) continue;
      const prev = c.rest;
      c.rest = pose; c.rim = pose.rim;
      if (c.drag) continue;
      if (opts.instant) { this.settle(c); continue; }
      const dx = pose.x - c.x, dz = pose.z - c.z, dist = Math.hypot(dx, dz);
      const same = prev && prev.up === pose.up && Math.abs(prev.yaw - pose.yaw) < 1e-4 && (prev.x - pose.x) ** 2 + (prev.y - pose.y) ** 2 + (prev.z - pose.z) ** 2 < 1e-7;
      if (same && !returning?.has(c.id) && !dropped?.has(c.id)) {
        if (!c.fly) { this.setZ(c, c.zRest); if (c.rimOn !== c.rim) this.present(c); }
        continue;
      }
      // already on its way to the same spot in the game and only the spot moved (a relayout, a fan that
      // tightened): let the flight carry on, it homes in on the new place by itself
      if (c.fly && prev && prev.pile === pose.pile && prev.index === pose.index && prev.up === pose.up && !returning?.has(c.id) && !dropped?.has(c.id)) continue;
      const extra = opts.delays ? opts.delays.get(c.id) || 0 : 0;
      let f;
      if (opts.deal) {
        if (st.specs[pose.pile].kind === 'stock') f = { dur: 0.22, arc: 0, delay: 0, ease: easeOutCubic, slide: true };
        else f = { dur: 0.3, arc: 0.26 + 0.02 * dist, delay: extra, ease: easeMove, kick: 0.5, ord: opts.rank?.get(c.id) || 0 };
      } else if (returning?.has(c.id)) f = { dur: 0.3, arc: 0, delay: 0, ease: easeBack, wob: opts.wobble ? 0.05 : 0, zNow: true };
      else if (dropped?.has(c.id)) { f = { dur: clamp(0.09 + 0.05 * dist, 0.1, 0.2), arc: 0, delay: 0, ease: easeOutCubic, zNow: true, mover: true }; }
      else if (!prev || prev.pile !== pose.pile) {
        const first = firstMoved.get(pose.pile) ?? pose.index, n = moved.get(pose.pile) || 1;
        f = { dur: clamp(0.17 + 0.028 * dist, 0.2, 0.34) * (opts.fast ? 0.78 : 1), arc: clamp(0.16 + 0.05 * dist, 0.2, 0.5), delay: extra + (pose.index - first) * Math.min(0.024, 0.26 / n), ease: easeMove, kick: 1, zNow: true, mover: true };
      } else if (prev.up !== pose.up) f = { dur: 0.3, arc: 0.2, delay: extra + (opts.fast ? 0.03 : 0.1), ease: easeInOutCubic };   // turned over in place
      else f = { dur: 0.2, arc: 0, delay: extra, ease: easeOutCubic, slide: true };                                         // nudged within its pile
      f.floor0 = prev ? prev.y - CT / 2 : 0;
      this.launch(c, f);
      if (f.mover && f.delay + f.dur < leadAt) { leadAt = f.delay + f.dur; lead = f; }
    }
    this.syncPileShadows();
    this.updateOverlay();
    for (const h of this.halos) this.placeHalo(h);
    if (opts.onLand) { if (lead) lead.onLand = opts.onLand; else opts.onLand(); }
    this.refreshHover();
  }

  /** Put a card straight on its resting place. */
  settle(c) {
    const r = c.rest;
    if (c.shadow) { this.dropShadow(c.shadow); c.shadow = null; }
    c.fly = null;
    c.x = r.x; c.y = r.y; c.z = r.z; c.yaw = r.yaw; c.flip = r.up ? 0 : Math.PI; c.sx = 0;
    c.lift.x = c.lift.v = c.tx.x = c.tx.v = c.tz.x = c.tz.v = 0;
    this.setZ(c, c.zRest);
    this.show(c, !r.hidden);
    this.present(c);
    if (c.press || c.sel || c.hover || c.pulse) this.activate(c);
  }

  /** Start a flight towards the card's resting place. */
  launch(c, f) {
    f.t = 0; f.live = false; f.z = Z.fly + this.flyBase + (f.ord ?? c.rest.index);
    c.fly = f;
    this.show(c, true);
    if (f.zNow) this.setZ(c, f.z); else if (f.slide) this.setZ(c, c.zRest);
    this.activate(c);
  }
  takeoff(c, f) {
    const r = c.rest;
    f.live = true;
    f.x0 = c.x; f.z0 = c.z; f.y0 = c.y + c.lift.x; f.yaw0 = c.yaw;
    c.y = f.y0; c.lift.x = 0; c.lift.v = 0;
    const dx = r.x - f.x0, dz = r.z - f.z0, dist = Math.hypot(dx, dz);
    f.ux = dist > 0.01 ? dx / dist : 0; f.uz = dist > 0.01 ? dz / dist : 0; f.dist = dist;
    // turn over through the edge, rolling the way the card travels
    const want = r.up ? 0 : Math.PI;
    let f1 = want + Math.round((c.flip - want) / TAU) * TAU;
    if (Math.abs(Math.abs(c.flip - f1) - Math.PI) < 0.05) f1 = c.flip - (dx >= -0.01 ? 1 : -1) * Math.PI;
    f.f0 = c.flip; f.f1 = f1; f.turn = Math.abs(f1 - f.f0) > 0.01;
    if (f.turn && f.arc < 0.2) f.arc = 0.2;
    f.arc += Math.max(0, r.y - f.y0) * 0.5;       // keep arcs above whatever is underneath the path
    f.floor1 = r.y - CT / 2; f.floor = f.floor0;
    if (!f.slide) {
      this.setZ(c, f.z);
      if (!c.shadow && !(this.lowfx && !f.mover)) { c.shadow = this.getShadow(0.94, 1.34); }
    }
  }
  land(c, f) {
    const r = c.rest;
    c.fly = null;
    c.x = r.x; c.y = r.y; c.z = r.z; c.yaw = r.yaw; c.flip = r.up ? 0 : Math.PI;
    this.setZ(c, c.zRest);
    if (c.shadow) { this.dropShadow(c.shadow); c.shadow = null; }
    if (r.hidden) this.show(c, false);
    // touchdown: the card rocks once along its path as it settles
    if (f.kick && f.dist > 0.3) { const k = f.kick * clamp(f.dist / 3, 0.35, 1); c.tz.v -= f.ux * 1.5 * k; c.tx.v += f.uz * 1.1 * k; }
    if (f.onLand) { const cb = f.onLand; f.onLand = null; cb(); }
  }

  /** Advance one card; drops it from the active set once it is at rest. */
  advance(c, dt) {
    let live = false, moved = false;
    const f = c.fly;
    if (f) {
      live = true;
      f.t += dt;
      if (f.t >= f.delay) {
        if (!f.live) this.takeoff(c, f);
        const u = Math.min(1, (f.t - f.delay) / f.dur), r = c.rest, e = f.ease(u);
        c.x = f.x0 + (r.x - f.x0) * e; c.z = f.z0 + (r.z - f.z0) * e;
        c.y = f.y0 + (r.y - f.y0) * e + f.arc * hump(u);
        c.yaw = f.yaw0 + (r.yaw - f.yaw0) * e;
        if (f.wob) c.x += f.wob * Math.sin(u * 19) * (1 - u) * (1 - u);
        // the card turns over while it travels (not after it has arrived), and is flat again before touchdown
        if (f.turn) c.flip = f.f0 + (f.f1 - f.f0) * smooth((0.55 * e + 0.45 * u - 0.05) / 0.8);
        f.floor = f.floor0 + (f.floor1 - f.floor0) * e;
        moved = true;
        if (u >= 1) this.land(c, f);
      }
    } else if (c.shake > 0) {
      const T = 0.38, t = T - c.shake;
      c.shake = Math.max(0, c.shake - dt);
      c.sx = c.shake > 0 ? Math.sin(t * 54) * 0.06 * Math.exp(-t * 7) : 0;
      live = c.shake > 0; moved = true;
    }
    // height above the resting place: pressed, hovered, selected, hinted or carried
    if (!(f && f.live)) {
      const L = c.lift;
      const target = c.drag ? DRAG_LIFT : f ? L.x : (c.press ? PRESS_LIFT : c.sel ? SELECT_LIFT : c.hover ? HOVER_LIFT : 0) + (c.pulse ? 0.04 + 0.032 * Math.sin(this.time * 6.5) : 0);
      if (L.x !== target || L.v !== 0) {
        springStep(L, target, dt, c.drag ? 30 : 36, c.drag ? 0.8 : 0.62);
        if (Math.abs(L.x - target) < 2e-4 && Math.abs(L.v) < 4e-3) { L.x = target; L.v = 0; } else live = true;
        moved = true;
      }
      if (c.pulse) live = true;
    }
    const g = c.drag, tx = g ? g.tx : 0, tz = g ? g.tz : 0;
    if (c.tx.x !== tx || c.tx.v !== 0) { springStep(c.tx, tx, dt, 15, 0.5); if (Math.abs(c.tx.x - tx) < 2e-4 && Math.abs(c.tx.v) < 4e-3) { c.tx.x = tx; c.tx.v = 0; } else live = true; moved = true; }
    if (c.tz.x !== tz || c.tz.v !== 0) { springStep(c.tz, tz, dt, 15, 0.5); if (Math.abs(c.tz.x - tz) < 2e-4 && Math.abs(c.tz.v) < 4e-3) { c.tz.x = tz; c.tz.v = 0; } else live = true; moved = true; }
    if (g) { live = true; moved = true; }
    if (moved) this.present(c);
    if (!live) this.active.delete(c);
  }

  /** Deal animation: the pack sits squared up where the stock is (or below the board) and flies out in deal order. */
  dealIn(st, fromPile = -1) {
    this.st = st;
    if (!this.lay) return 0;
    const src = fromPile >= 0 ? this.lay.piles[fromPile] : (st.ix.stock.length ? this.lay.piles[st.ix.stock[0]] : { x: this.cx, y: this.lay.bounds.y1 + 0.6 });
    const X0 = src.x - this.cx, Z0 = src.y - this.cz;
    // order: row by row across the piles; the stock stays where it is
    const order = [];
    const maxLen = Math.max(...st.p.map((p) => p.length));
    for (let k = 0; k < maxLen; k++) for (let i = 0; i < st.p.length; i++) {
      if (st.specs[i].kind === 'stock') continue;
      if (st.p[i][k] !== undefined) order.push(st.p[i][k]);
    }
    const step = Math.min(0.042, 1.45 / Math.max(1, order.length));
    const delays = new Map(), rank = new Map();
    order.forEach((id, k) => { delays.set(id, 0.1 + k * step); rank.set(id, k); });
    const n = this.cards.length, sq = Math.min(STEP, MAX_STACK_H / Math.max(1, n));
    for (const c of this.cards) {
      const k = rank.has(c.id) ? rank.get(c.id) : n;
      if (c.shadow) { this.dropShadow(c.shadow); c.shadow = null; }
      c.clear();
      c.x = X0; c.z = Z0; c.y = CT / 2 + 0.002 + Math.max(0, n - 1 - k) * sq;
      c.rim = false;
      this.setZ(c, Z.rest + 2 * (n - k));
      this.show(c, true);
      this.present(c);
    }
    this.sync(st, { delays, deal: true, rank });
    return 0.1 + order.length * step + 0.3;
  }

  /** Square the whole deck up on the stock (Vegas table before the buy-in). */
  stackAll(st) {
    this.st = st;
    if (!this.lay) return;
    const sx = st.ix.stock.length ? st.ix.stock[0] : 0, spec = this.lay.piles[sx];
    const X0 = spec.x - this.cx, Z0 = spec.y - this.cz, n = this.cards.length, sq = Math.min(STEP, MAX_STACK_H / Math.max(1, n));
    this.order = [];
    this.cards.forEach((c, k) => {
      if (c.shadow) this.dropShadow(c.shadow);
      c.clear();
      c.rest = { x: X0 + (hash01(k) - 0.5) * 0.012, y: CT / 2 + 0.002 + k * sq, z: Z0 + (hash01(k + 7) - 0.5) * 0.012, yaw: (hash01(k) - 0.5) * 0.035, up: false, pile: sx, index: k, hidden: false, rim: k === 0 };
      c.rim = k === 0; c.zRest = Z.rest + 2 * k;
      this.order.push(k);
      this.settle(c);
    });
    this.stacks = [{ x: X0, y: 0, z: Z0, h: n * sq }];
    this.syncPileShadows();
    this.active.clear();
    this.posesReady = false; this.stacked = true;
  }

  // ------------------------------------------------------------ overlays: badges, hint bubble
  project(x, y, z) { return this.cam.project(x, y, z, {}); }
  pileAnchor(i, corner = 'center') {
    const spec = this.lay.piles[i], pile = this.st.p[i];
    const top = pile.length ? this.cards[pile[pile.length - 1]]?.rest : null;
    let x, y, z;
    if (top) { x = top.x; y = top.y + CT / 2; z = top.z; } else { x = spec.x - this.cx; y = spec.z || 0; z = spec.y - this.cz; }
    if (corner === 'tr') { x += CW / 2 - 0.06; z -= CH / 2 - 0.06; }
    if (corner === 'top') z -= CH / 2;
    if (corner === 'bottom') z += CH / 2;
    return [x, y, z];
  }
  /** Screen position (CSS px inside the board) of a pile. */
  pileScreen(i, corner = 'center') { const [x, y, z] = this.pileAnchor(i, corner); return this.project(x, y, z); }

  setBadge(pile, text, cls = '') {
    let b = this.badges.get(pile);
    if (text === null || text === undefined || text === '') {
      if (b) { b.el.remove(); this.badges.delete(pile); }
      return;
    }
    if (!b) {
      const el = document.createElement('div');
      el.className = 'pile-badge';
      this.overlay.appendChild(el);
      b = { el, text: null, cls: null };
      this.badges.set(pile, b);
    }
    if (b.text !== text) { b.el.textContent = text; b.text = text; }
    if (b.cls !== cls) { b.el.className = 'pile-badge ' + cls; b.cls = cls; }
    this.placeBadge(pile, b);
  }
  clearBadges() { for (const b of this.badges.values()) b.el.remove(); this.badges.clear(); }
  placeBadge(pile, b) {
    if (!this.st || !this.lay || pile >= this.st.p.length) return;
    const s = this.pileScreen(pile, 'tr');
    b.el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%)`;
  }
  updateOverlay() {
    if (!this.st || !this.lay) return;
    for (const [pile, b] of this.badges) this.placeBadge(pile, b);
    if (this.bubble && this.bubble.pile < this.st.p.length) {
      // above the pile, but never tucked under the HUD: near the top edge it rests on the pile instead
      const s = this.pileScreen(this.bubble.pile, 'top'), y = Math.max(s.y - 8, this.insets.top + 46);
      this.bubble.el.style.transform = `translate(${s.x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }

  // ------------------------------------------------------------ hints & highlights
  clearHint() {
    const h = this.hint;
    if (h) {
      clearTimeout(h.timer);
      for (const x of h.halos) this.removeHalo(x);
      for (const id of h.ids) { const c = this.cards[id]; if (c) { c.pulse = false; this.activate(c); } }
    }
    this.hint = null;
    if (this.bubble) { this.bubble.el.remove(); this.bubble = null; }
  }
  /** Glow around cards (ids) and a target pile; `pile` + `bubble` point at a pile to tap (the stock). */
  showHint({ cards = [], target = -1, pile = -1, bubble = '', duration = 5 } = {}) {
    this.clearHint();
    if (!this.st || !this.posesReady) return;
    const h = this.hint = { halos: [], ids: [], timer: 0 };
    const ids = cards.filter((id) => this.cards[id]?.rest);
    if (ids.length) {
      h.halos.push(this.addHalo(HALO.hint, () => this.cardsRect(ids), this.cards[ids[0]].zRest - 1, 'pulse'));
      h.ids.push(...ids);
    }
    if (target >= 0) h.halos.push(this.addHalo(HALO.target, () => this.pileRect(target), this.pileHaloZ(target), 'pulse late'));
    if (pile >= 0) {
      h.halos.push(this.addHalo(HALO.hint, () => this.pileRect(pile), this.pileHaloZ(pile), 'pulse'));
      const p = this.st.p[pile];
      if (p.length) h.ids.push(p[p.length - 1]);
      if (bubble) {
        const el = document.createElement('div');
        el.className = 'hint-bubble';
        el.innerHTML = bubble;
        this.overlay.appendChild(el);
        this.bubble = { el, pile };
        this.updateOverlay();
      }
    }
    for (const id of h.ids) { this.cards[id].pulse = true; this.activate(this.cards[id]); }
    h.timer = setTimeout(() => this.clearHint(), duration * 1000);
  }
  setSelected(ids) {
    for (const id of this.selected) { const c = this.cards[id]; if (c) { c.sel = false; this.activate(c); } }
    for (const h of this.selHalos) this.removeHalo(h);
    this.selected = ids.filter((id) => this.cards[id]?.rest);
    this.selHalos = this.selected.map((id) => {
      const c = this.cards[id];
      c.sel = true; this.activate(c);
      return this.addHalo(HALO.select, () => this.cardsRect([id]), c.zRest - 1, 'pulse');
    });
  }
  /** "No": a short sideways shake. */
  shake(ids) { for (const id of ids) { const c = this.cards[id]; if (c) { c.shake = 0.38; this.activate(c); } } }
  /** Little gold burst at a pile (a card reaching its foundation). */
  sparkle(pile) {
    if (!this.st || !this.lay || pile < 0 || pile >= this.st.p.length) return;
    const s = this.pileScreen(pile);
    this.fx.sparkle(s.x, s.y, clamp(Math.sin(this.camAngles()[0]), 0.35, 1));
    this.wake();
  }

  // ------------------------------------------------------------ input
  bindInput() {
    const s = this.stage;
    s.addEventListener('pointerdown', (e) => this.onDown(e));
    s.addEventListener('pointermove', (e) => this.onMove(e));
    s.addEventListener('pointerup', (e) => this.onUp(e));
    s.addEventListener('pointercancel', (e) => this.onUp(e, true));
    s.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !this.press) { this.mouse = null; this.setHover(-1); } });
    s.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  local(e) {
    const r = this.stage.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  /**
   * What is under a screen point. Cards are tested where they belong, not where an animation currently
   * shows them, so play never waits for motion. Touches get a second, more generous pass.
   */
  pick(sx, sy, touch = false) {
    if (!this.st || !this.posesReady) return null;
    const cam = this.cam, hp = this._hp, order = this.order;
    for (let pass = 0; pass < (touch ? 2 : 1); pass++) {
      const slop = pass ? 0.13 : 0;
      for (let k = order.length - 1; k >= 0; k--) {
        const r = this.cards[order[k]].rest;
        if (!r || r.hidden) continue;
        cam.hitPlane(sx, sy, r.y + CT / 2, hp);
        if (Math.abs(hp.x - r.x) <= CW / 2 + slop && Math.abs(hp.z - r.z) <= CH / 2 + slop) return { card: order[k], pile: r.pile, index: r.index };
      }
    }
    // empty piles: the slot itself, or generously the nearest one within half a card
    cam.hitPlane(sx, sy, 0, hp);
    let best = -1, bd = 0.75;
    this.lay.piles.forEach((p, i) => {
      if (p.hidden || this.st.p[i].length) return;
      const dx = hp.x - (p.x - this.cx), dz = hp.z - (p.y - this.cz);
      const d = Math.abs(dx) <= CW / 2 + 0.05 && Math.abs(dz) <= CH / 2 + 0.05 ? 0 : Math.hypot(dx, dz);
      if (d < bd) { bd = d; best = i; }
    });
    return best >= 0 ? { pile: best, index: -1 } : null;
  }

  onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.press) return;                                   // a second finger never steals the card
    if (this.celebrating) { this.hooks.celebrationTap?.(); return; }
    const pt = this.local(e), touch = e.pointerType !== 'mouse';
    const hit = this.pick(pt.x, pt.y, touch);
    try { this.stage.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    const p = this.press = { id: e.pointerId, x: pt.x, y: pt.y, cx: pt.x, cy: pt.y, hit, touch, moved: 0, drag: false, ids: [] };
    if (hit && hit.index >= 0) {
      const can = !!this.hooks.canDrag?.(hit.pile, hit.index);
      if (can || this.hooks.isClickable?.(hit.pile, hit.index)) {
        p.drag = can;
        p.ids = can ? this.st.p[hit.pile].slice(hit.index) : [hit.card];
        // remember the exact spot of the card that was touched; it stays under the finger
        const r = this.cards[hit.card].rest, hp = this.cam.hitPlane(pt.x, pt.y, r.y + CT / 2, this._hp);
        p.gx = hp.x - r.x; p.gz = hp.z - r.z;
        // answer the touch in this very frame: the cards rise a little
        for (const id of p.ids) { const c = this.cards[id]; c.press = true; this.activate(c); }
        if (can) this.stage.style.cursor = 'grabbing';
      }
    }
    this.setHover(-1);
    this.hooks.pointerDown?.();
  }
  onMove(e) {
    const p = this.press, pt = this.local(e);
    if (p) {
      if (p.id !== e.pointerId) return;
      p.cx = pt.x; p.cy = pt.y;
      p.moved = Math.max(p.moved, Math.hypot(pt.x - p.x, pt.y - p.y));
      if (!this.dragging && p.drag && p.moved > (p.touch ? 8 : 3)) this.beginDrag();
      if (this.dragging) { this.dragging.sx = pt.x; this.dragging.sy = pt.y; this.wake(); }
      return;
    }
    if (e.pointerType === 'mouse') { this.mouse = pt; this.refreshHover(); }
  }
  onUp(e, cancel = false) {
    const p = this.press;
    if (!p || p.id !== e.pointerId) return;
    this.press = null;
    for (const id of p.ids) { const c = this.cards[id]; if (c) { c.press = false; this.activate(c); } }
    this.stage.style.cursor = '';
    if (this.dragging) { this.endDrag(cancel); }
    else if (!cancel && p.moved <= (p.touch ? 16 : 8)) {
      const hit = p.hit;
      if (!hit) this.hooks.tapEmpty?.();
      else if (hit.index >= 0) this.hooks.tap?.(hit.pile, hit.index);
      else this.hooks.tapPile?.(hit.pile);
    }
    if (e.pointerType === 'mouse') { this.mouse = this.local(e); this.refreshHover(); }
  }
  /** Forget a press in progress (new game, celebration). */
  cancelPress() {
    const p = this.press;
    if (this.dragging) { const d = this.dragging; this.dragging = null; this.endDragVisuals(d); }
    if (p) { for (const id of p.ids) { const c = this.cards[id]; if (c) c.press = false; } this.press = null; }
    this.stage.style.cursor = '';
  }

  refreshHover() {
    const m = this.mouse;
    if (!m || this.press || this.celebrating) return;
    const hit = this.pick(m.x, m.y);
    const can = !!(hit && hit.index >= 0 && this.hooks.canDrag?.(hit.pile, hit.index));
    const clickable = can || !!(hit && this.hooks.isClickable?.(hit.pile, hit.index));
    this.stage.style.cursor = can ? 'grab' : clickable ? 'pointer' : '';
    this.setHover(can ? hit.card : -1);
  }
  setHover(id) {
    if (id === this.hoverId) return;
    for (const h of this.hoverIds) { const c = this.cards[h]; if (c) { c.hover = false; this.activate(c); } }
    this.hoverId = id;
    this.hoverIds = [];
    const r = id >= 0 ? this.cards[id]?.rest : null;
    if (r) {
      // lift the whole run from the hovered card upwards so nothing pokes through it
      this.hoverIds = this.st.p[r.pile].slice(r.index);
      for (const h of this.hoverIds) { const c = this.cards[h]; c.hover = true; this.activate(c); }
    }
  }

  // ------------------------------------------------------------ dragging
  beginDrag() {
    const p = this.press, { pile, index, card } = p.hit;
    // the state may have moved on since the press (auto-collect): only carry what is still there
    if (this.st.p[pile][index] !== card || !this.hooks.canDrag?.(pile, index)) { p.drag = false; return; }
    const ids = this.st.p[pile].slice(index);
    this.clearHint();
    const lead = this.cards[ids[0]], lr = lead.rest;
    const targets = this.hooks.targets?.(pile, index) || [];
    const hp = this.cam.hitPlane(p.cx, p.cy, lr.y + lead.lift.x + CT / 2, this._hp);
    const d = this.dragging = { pile, index, ids, targets, best: -1, sx: p.cx, sy: p.cy, gx: p.gx, gz: p.gz, t: 0, vx: 0, vz: 0, halos: new Map(), shadow: null,
      ox: lead.x - (hp.x - p.gx), oz: lead.z - (hp.z - p.gz) };
    let x0 = 0, x1 = 0, z0 = 0, z1 = 0;
    ids.forEach((id, j) => {
      const c = this.cards[id], r = c.rest;
      if (c.shadow) { this.dropShadow(c.shadow); c.shadow = null; }
      c.fly = null;
      c.y = r.y; c.yaw = r.yaw; c.flip = r.up ? 0 : Math.PI; c.sx = 0; c.shake = 0;
      const dx = r.x - lr.x, dz = r.z - lr.z;
      c.drag = { tx: 0, tz: 0, dx, dz, dy: r.y - lr.y, fx: { x: c.x, v: 0 }, fz: { x: c.z, v: 0 } };
      x0 = Math.min(x0, dx); x1 = Math.max(x1, dx); z0 = Math.min(z0, dz); z1 = Math.max(z1, dz);
      this.setZ(c, Z.drag + j);
      this.show(c, true);
      this.activate(c);
    });
    // one soft shadow for the whole hand of cards
    d.shadow = this.getShadow(0.94 + x1 - x0, 1.34 + z1 - z0);
    d.cx = (x0 + x1) / 2; d.cz = (z0 + z1) / 2;
    if (d.shadow) d.shadow.el.style.zIndex = Z.drag - 1;
    // every legal destination glows while dragging (as in the reference); the one in reach glows brighter
    for (const t of targets) d.halos.set(t, this.addHalo(HALO.drop, () => this.pileRect(t), this.pileHaloZ(t), 'dim'));
    this.hooks.dragStart?.(pile, index);
    this.wake();
  }
  updateDrag(dt) {
    const d = this.dragging, lead = this.cards[d.ids[0]], lr = lead.rest;
    d.t += dt;
    // the grabbed spot of the card follows the pointer exactly; a card caught in mid-flight closes the gap quickly
    const hp = this.cam.hitPlane(d.sx, d.sy, lr.y + lead.lift.x + CT / 2, this._hp);
    const k = Math.exp(-d.t * 26);
    const nx = hp.x - d.gx + d.ox * k, nz = hp.z - d.gz + d.oz * k;
    const a = 1 - Math.exp(-dt * 16);
    d.vx += ((nx - lead.x) / dt - d.vx) * a; d.vz += ((nz - lead.z) / dt - d.vz) * a;
    lead.x = nx; lead.z = nz; lead.y = lr.y;
    // weight: the hand sways against its motion and the rest of a run trails a touch behind
    const tz = clamp(-d.vx * 0.02, -0.3, 0.3), tx = clamp(d.vz * 0.02, -0.24, 0.24);
    for (let j = 0; j < d.ids.length; j++) {
      const c = this.cards[d.ids[j]], g = c.drag;
      g.tx = tx; g.tz = tz;
      if (!j) continue;
      const w = 90 / (1 + 0.1 * j);
      springStep(g.fx, lead.x + g.dx, dt, w, 1); springStep(g.fz, lead.z + g.dz, dt, w, 1);
      c.x = g.fx.x; c.z = g.fz.x; c.y = lr.y + g.dy;
    }
    const best = this.resolveDrop();
    if (best !== d.best) {
      d.halos.get(d.best)?.el.classList.replace('on', 'dim');
      d.halos.get(best)?.el.classList.replace('dim', 'on');
      d.best = best;
    }
    this.placeDragShadow();
  }
  placeDragShadow() {
    const d = this.dragging, lead = this.cards[d.ids[0]];
    if (!d.shadow) return;
    const h = Math.max(0, lead.y + lead.lift.x - CT / 2);
    this.placeShadow(d.shadow, lead.x + d.cx + 0.03 + h * 0.22, 0.006, lead.z + d.cz + 0.05 + h * 0.3, 1 + h * 0.22, 0.44 * clamp(h / 0.05, 0, 1) * (1 - 0.35 * clamp(h, 0, 1)));
  }
  /** Choose the drop pile under the dragged cards: judged where the hand appears to be, as the player sees it. */
  resolveDrop() {
    const d = this.dragging;
    if (!d.targets.length) return -1;
    const lead = this.cards[d.ids[0]];
    const g = this.cam.dropPoint(lead.x, lead.y + lead.lift.x + CT / 2, lead.z, 0.03, this._pp);
    const pp = this.cam.hitPlane(d.sx, d.sy, 0.03, this._hp);
    const ax0 = g.x - CW / 2, ax1 = g.x + CW / 2, az0 = g.z - CH / 2, az1 = g.z + CH / 2;
    let best = -1, bestA = 0;
    for (const t of d.targets) {
      const pile = this.st.p[t];
      let tx, tz;
      const top = pile.length ? this.cards[pile[pile.length - 1]].rest : null;
      if (top) { tx = top.x; tz = top.z; } else { const s = this.lay.piles[t]; tx = s.x - this.cx; tz = s.y - this.cz; }
      const bx0 = tx - CW / 2 - 0.14, bx1 = tx + CW / 2 + 0.14, bz0 = tz - CH / 2 - 0.14, bz1 = tz + CH / 2 + 0.3;
      let a = Math.max(0, Math.min(ax1, bx1) - Math.max(ax0, bx0)) * Math.max(0, Math.min(az1, bz1) - Math.max(az0, bz0));
      if (pp.x > bx0 && pp.x < bx1 && pp.z > bz0 && pp.z < bz1) a += 1.5;
      if (a > bestA) { bestA = a; best = t; }
    }
    return bestA > 0.05 ? best : -1;
  }
  endDragVisuals(d) {
    for (const h of d.halos.values()) this.removeHalo(h);
    if (d.shadow) { d.shadow.el.style.zIndex = Z.shadow; this.dropShadow(d.shadow); d.shadow = null; }
    for (const id of d.ids) { const c = this.cards[id]; if (c) c.drag = null; }
  }
  endDrag(cancel) {
    const d = this.dragging;
    this.dragging = null;
    this.endDragVisuals(d);
    // if the pile changed under the hand (undo on the keyboard), there is nothing to drop
    const intact = this.st.p[d.pile][d.index] === d.ids[0] && this.st.p[d.pile].length - d.index === d.ids.length;
    const target = cancel || !intact ? -1 : d.best;
    this.dropping = new Set(d.ids);
    const ok = target >= 0 && !!this.hooks.drop?.(d.pile, d.index, target);
    this.dropping = null;
    if (!ok) {
      // glide home, with a little wobble that says "not there"
      this.sync(this.st, { returning: new Set(d.ids), wobble: !cancel && target >= 0 });
      if (target < 0 && !cancel) this.hooks.dropMiss?.(d.pile, d.index);
    }
  }

  // ------------------------------------------------------------ celebration
  celebrate({ coins = false } = {}) {
    if (!this.st || !this.lay) return;
    this.cancelPress();
    this.clearHint();
    this.setHover(-1);
    this.celebrating = true;
    // pull cards from the foundations top-down, round-robin; then whatever else is on the table
    const ids = [];
    const piles = this.st.ix.found.length ? this.st.ix.found.map((f) => this.st.p[f].slice()) : [this.st.p.flat()];
    let more = true;
    while (more) { more = false; for (const p of piles) if (p.length) { ids.push(p.pop()); more = true; } }
    const seen = new Set(ids);
    for (const c of this.cards) if (!seen.has(c.id) && c.rest && !c.rest.hidden) ids.push(c.id);
    const gap = clamp(4.2 / Math.max(1, ids.length), 0.035, 0.09);
    const items = [];
    ids.forEach((id, k) => {
      const c = this.cards[id], r = c.rest;
      if (!r || r.hidden) return;
      const s = this.project(r.x, r.y + CT / 2, r.z), e = this.project(r.x + 1, r.y + CT / 2, r.z);
      const w = Math.hypot(e.x - s.x, e.y - s.y);
      const it = { img: null, x: s.x, y: s.y, w, h: w * CH, delay: 0.3 + k * gap, launch: () => { it.img = this.art(c.face); c.gone = true; this.show(c, false); } };
      items.push(it);
    });
    this.fx.cascade(items, this.height - Math.max(0, this.insets.bottom - 10));
    this.fx.confetti({ coins, floor: this.height });
    this.wake();
  }
  clearCelebration() {
    if (!this.celebrating && !this.fx.active) return;
    this.celebrating = false;
    this.fx.clear();
    for (const c of this.cards) { c.gone = false; if (c.rest) { this.show(c, !c.rest.hidden); this.present(c); } }
  }

  /** Numbers for the ?fps=1 meter. */
  stats() {
    return { renderer: 'compositor', software: this.soft, lowfx: this.lowfx, dpr: this.dpr, cardPx: Math.round(this.ppu), bitmapPx: this.sp, cards: this.cards.length, moving: this.active.size, frameMs: this.perf.avg };
  }
}

/** True when the browser has no real GPU behind it (software rasteriser, or no WebGL at all). */
export function detectSoftwareGL() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch {
    return false;
  }
}

/** The table needs no WebGL any more; kept so old callers keep working. */
export function webglAvailable() { return true; }
