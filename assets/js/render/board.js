// The 3D card table: renderer, cards, layout → poses, animation, drag & drop, picking, hints, celebration.
import * as THREE from 'three';
import { BACK_THEMES, drawFace, drawBack, ART_W } from './cardart.js';
import { makeFeltTexture, makeRim, slotTexture, glowTexture, shadowTexture, GLOW_PAD, SHADOW_PAD } from './table.js';
import { faceKey } from '../engine/cards.js';

export const CW = 1, CH = 1.4;
// Card proportions, spacing and motion follow the Sonnet 5.5 reference table.
const CT = 0.024, CR = 0.07, STEP = CT + 0.0024;
const DRAG_LIFT = 0.32, MAX_STACK_H = 0.8;
const DEG = Math.PI / 180;
/** Camera presets, as in the reference: elevation above the table and azimuth. */
export const VIEWS = {
  play: { el: 60 * DEG, az: 0, label: 'Play' },
  top: { el: 87 * DEG, az: 0, label: 'Top' },
  low: { el: 36 * DEG, az: 0, label: 'Low' },
  corner: { el: 42 * DEG, az: -34 * DEG, label: 'Corner' },
};
const TAU = Math.PI * 2;

const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const smooth = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------------------------------------------------------------- geometry
function cardGeometry() {
  const W = CW, H = CH, T = CT, R = CR, SEG = 7;
  const ring = [];
  const corners = [[W / 2 - R, -H / 2 + R, -Math.PI / 2], [W / 2 - R, H / 2 - R, 0], [-W / 2 + R, H / 2 - R, Math.PI / 2], [-W / 2 + R, -H / 2 + R, Math.PI]];
  for (const [cx, cz, a0] of corners) for (let k = 0; k <= SEG; k++) {
    const a = a0 + (k / SEG) * (Math.PI / 2);
    ring.push([cx + R * Math.cos(a), cz + R * Math.sin(a), Math.cos(a), Math.sin(a)]);
  }
  const pos = [], nor = [], uv = [], idx = [[], [], []];
  const v = (x, y, z, nx, ny, nz, u, w) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(u, w); return pos.length / 3 - 1; };
  const tri = (g, a, b, c, n) => {
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
    const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az;
    const wx = pos[c * 3] - ax, wy = pos[c * 3 + 1] - ay, wz = pos[c * 3 + 2] - az;
    const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
    if (cx * n[0] + cy * n[1] + cz * n[2] >= 0) idx[g].push(a, b, c); else idx[g].push(a, c, b);
  };
  const N = ring.length;
  const fc = v(0, T / 2, 0, 0, 1, 0, 0.5, 0.5);
  const fr = ring.map(([x, z]) => v(x, T / 2, z, 0, 1, 0, x / W + 0.5, 0.5 - z / H));
  for (let i = 0; i < N; i++) tri(0, fc, fr[i], fr[(i + 1) % N], [0, 1, 0]);
  const bc = v(0, -T / 2, 0, 0, -1, 0, 0.5, 0.5);
  const br = ring.map(([x, z]) => v(x, -T / 2, z, 0, -1, 0, 0.5 - x / W, 0.5 - z / H));
  for (let i = 0; i < N; i++) tri(1, bc, br[i], br[(i + 1) % N], [0, -1, 0]);
  const top = ring.map(([x, z, nx, nz]) => v(x, T / 2, z, nx, 0, nz, 0, 0));
  const bot = ring.map(([x, z, nx, nz]) => v(x, -T / 2, z, nx, 0, nz, 0, 1));
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, n = [ring[i][2] + ring[j][2], 0, ring[i][3] + ring[j][3]];
    tri(2, top[i], bot[i], top[j], n); tri(2, top[j], bot[i], bot[j], n);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const all = [...idx[0], ...idx[1], ...idx[2]];
  g.setIndex(all);
  g.addGroup(0, idx[0].length, 0);
  g.addGroup(idx[0].length, idx[1].length, 1);
  g.addGroup(idx[0].length + idx[1].length, idx[2].length, 2);
  g.computeBoundingSphere();
  g.userData.ringN = N;
  return g;
}

// All card faces, the back design and the edge colour share one texture sheet, so every card is a
// single draw call (52 faces + back + edge in an 8 x 7 grid).
const ATLAS_COLS = 8, ATLAS_ROWS = 7, BACK_SLOT = 52, EDGE_SLOT = 53;

const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);
function restQuat(up, yaw, out) {
  out.setFromAxisAngle(_v.set(0, 1, 0), yaw);
  if (!up) out.multiply(FLIP);
  return out;
}
function hash01(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

// ---------------------------------------------------------------- card view
class CardView {
  constructor(id, mesh, shadow) {
    this.id = id;
    this.mesh = mesh;
    this.shadow = shadow;
    this.pos = new THREE.Vector3(0, -5, 0);
    this.quat = new THREE.Quaternion();
    this.rest = null;     // { pos, quat, up, pile, index }
    this.tween = null;
    this.drag = null;
    this.phys = null;
    this.hover = 0; this.hoverT = 0; this.pulse = 0;
    this.lift = 0; this.liftT = 0;
    this.shake = 0;
    this.tiltX = 0; this.tiltZ = 0;
    this.layer = 0;       // 0 = main scene, 1 = overlay
    this.hidden = false;
  }
}

// ---------------------------------------------------------------- board
export class Board {
  constructor(container, hooks = {}, opts = {}) {
    this.el = container;
    this.hooks = hooks;
    this.opts = { tilt: true, lowfx: false, bigIndex: false, back: 'royal', felt: 'green', view: 'play', ...opts };
    const v0 = VIEWS[this.opts.view] || VIEWS.play;
    this.viewName = VIEWS[this.opts.view] ? this.opts.view : 'play';
    this.viewEl = v0.el; this.viewAz = v0.az;
    this.viewAnim = null;
    this.insets = { top: 0, bottom: 0, left: 0, right: 0 };
    this.cards = [];
    this.slots = [];
    this.glows = [];
    this.stamps = [];
    this.confetti = null;
    this.badges = new Map();
    this.dirty = true;
    this.time = 0;

    const canvas = document.createElement('canvas');
    canvas.className = 'board-canvas';
    canvas.setAttribute('aria-label', 'Card table');
    canvas.tabIndex = 0;
    container.appendChild(canvas);
    this.canvas = canvas;
    this.overlay = document.createElement('div');
    this.overlay.className = 'board-overlay';
    container.appendChild(this.overlay);

    this.lowfx = this.opts.lowfx || detectSoftwareGL();
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.lowfx, powerPreference: 'high-performance', preserveDrawingBuffer: this.lowfx });
    // Software renderers: redraw only a scissored rectangle around what changed (like the reference).
    this.partial = this.lowfx;
    this.needFull = true;
    this.pendingRects = [];
    // dynamic resolution: start at a sensible pixel ratio and adapt to the measured frame time
    this.prMax = this.lowfx ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.prMin = 0.5;
    this.pr = this.lowfx ? clamp(Math.sqrt(900000 / Math.max(1, window.innerWidth * window.innerHeight)), 0.5, 1) : this.prMax;
    this.perf = { acc: 0, n: 0, lastAdj: 0, lastRender: 0 };
    renderer.setPixelRatio(this.pr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.autoClear = false;
    renderer.setClearColor(0x030705, 1);
    this.renderer = renderer;
    // anisotropic filtering multiplies texture samples per pixel — skip it where rendering is done in software
    this.maxAniso = this.lowfx ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

    this.scene = new THREE.Scene();
    this.top = new THREE.Scene();
    for (const s of [this.scene, this.top]) {
      s.add(new THREE.HemisphereLight(0xfff6ea, 0x6b7a66, 1.35));
      const key = new THREE.DirectionalLight(0xfff1de, 2.25);
      key.position.set(-6.5, 15, 8.5);
      s.add(key);
      const fill = new THREE.DirectionalLight(0xcfe0ff, 0.45);
      fill.position.set(7, 9, -6);
      s.add(fill);
    }
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400);

    // shared resources
    this.geo = cardGeometry();
    this.cardGeos = new Map();
    this.buildAtlas();
    this.cardMat = new THREE.MeshLambertMaterial({ map: this.atlasTex });
    this.shadowGeo = new THREE.PlaneGeometry(CW + SHADOW_PAD * 2, CH + SHADOW_PAD * 2).rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.MeshBasicMaterial({ map: shadowTexture(), color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false });
    this.shadowMatTop = new THREE.MeshBasicMaterial({ map: shadowTexture(), color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false, depthTest: false });
    this.glowGeo = new THREE.PlaneGeometry(CW + GLOW_PAD * 2, CH + GLOW_PAD * 2).rotateX(-Math.PI / 2);
    this.slotGeo = new THREE.PlaneGeometry(CW + 0.04, CH + 0.04).rotateX(-Math.PI / 2);

    this.feltMesh = null; this.rimMesh = null;
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x07100c }));
    this.floor.position.y = -0.4;
    // the clear colour already paints the background; the floor plane only adds overdraw
    if (!this.lowfx) this.scene.add(this.floor);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.press = null;
    this.dragging = null;
    this.hoverId = -1;
    this.hint = null;
    this.selected = new Set();
    this.dropGlowPile = -1;

    this.bindInput();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    this.last = performance.now();
    const loop = (t) => { this.raf = requestAnimationFrame(loop); this.frame(t); };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.renderer.dispose();
  }

  // ------------------------------------------------------------ textures & theme
  buildAtlas() {
    const maxTex = this.renderer.capabilities.maxTextureSize || 4096;
    const want = this.lowfx ? 256 : (window.innerWidth > 1500 ? 448 : 384);
    const cw = Math.floor(Math.min(want, maxTex / ATLAS_COLS, maxTex / ATLAS_ROWS / 1.4));
    const ch = Math.round(cw * 1.4);
    const c = document.createElement('canvas');
    c.width = cw * ATLAS_COLS; c.height = ch * ATLAS_ROWS;
    this.atlasCanvas = c; this.atlasCW = cw; this.atlasCH = ch;
    for (let k = 0; k < 52; k++) this.drawAtlasSlot(k);
    this.drawAtlasSlot(BACK_SLOT);
    this.drawAtlasSlot(EDGE_SLOT);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = this.maxAniso;
    this.atlasTex = t;
  }
  drawAtlasSlot(k) {
    const ctx = this.atlasCanvas.getContext('2d');
    const cw = this.atlasCW, ch = this.atlasCH;
    const x = (k % ATLAS_COLS) * cw, y = Math.floor(k / ATLAS_COLS) * ch;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, cw, ch); ctx.clip();
    if (k === EDGE_SLOT) { ctx.fillStyle = '#f1ece0'; ctx.fillRect(x, y, cw, ch); ctx.restore(); return; }
    ctx.translate(x, y);
    ctx.scale(cw / ART_W, cw / ART_W);
    if (k === BACK_SLOT) drawBack(ctx, BACK_THEMES[this.opts.back] ? this.opts.back : 'royal');
    else drawFace(ctx, (k % 13) + 1, Math.floor(k / 13), { bigIndex: this.opts.bigIndex });
    ctx.restore();
  }
  /** Card geometry whose UVs point at one face of the atlas (shared by identical cards). */
  cardGeo(card) {
    const fk = faceKey(card);
    let g = this.cardGeos.get(fk);
    if (g) return g;
    g = this.geo.clone();
    g.clearGroups();
    const uv = g.attributes.uv, base = this.geo.attributes.uv, N = this.geo.userData.ringN;
    const pu = 1.5 / this.atlasCW, pv = 1.5 / this.atlasCH;
    const slot = (k, u, v) => {
      const col = k % ATLAS_COLS, row = Math.floor(k / ATLAS_COLS);
      return [(col + pu + u * (1 - 2 * pu)) / ATLAS_COLS, 1 - (row + pv + (1 - v) * (1 - 2 * pv)) / ATLAS_ROWS];
    };
    for (let i = 0; i < uv.count; i++) {
      const out = i <= N ? slot(fk, base.getX(i), base.getY(i)) : i <= 2 * N + 1 ? slot(BACK_SLOT, base.getX(i), base.getY(i)) : slot(EDGE_SLOT, 0.5, 0.5);
      uv.setXY(i, out[0], out[1]);
    }
    uv.needsUpdate = true;
    this.cardGeos.set(fk, g);
    return g;
  }
  setTheme({ felt, back, bigIndex, tilt } = {}) {
    this.needFull = true;
    if (back && back !== this.opts.back) {
      this.opts.back = back;
      this.drawAtlasSlot(BACK_SLOT);
      this.atlasTex.needsUpdate = true;
    }
    if (bigIndex !== undefined && bigIndex !== this.opts.bigIndex) {
      this.opts.bigIndex = bigIndex;
      for (let k = 0; k < 52; k++) this.drawAtlasSlot(k);
      this.atlasTex.needsUpdate = true;
    }
    if (tilt !== undefined) this.opts.tilt = tilt;
    if (felt && felt !== this.opts.felt) { this.opts.felt = felt; this.tableKey = null; }
    this.layoutBoard(true);
    this.dirty = true;
  }

  // ------------------------------------------------------------ game setup
  /** Prepare meshes for a (new) game state. */
  setGame(st, { watermark = '' } = {}) {
    this.needFull = true;
    this.st = st;
    this.watermark = watermark;
    this.tableKey = null;
    this.clearHint();
    this.clearCelebration();
    this.selected.clear();
    for (const cv of this.cards) { cv.mesh.parent?.remove(cv.mesh); cv.shadow.parent?.remove(cv.shadow); cv.mesh.material.dispose(); }
    this.cards = st.cards.map((card, id) => {
      const mesh = new THREE.Mesh(this.cardGeo(card), this.cardMat.clone());
      mesh.userData.card = id;
      const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
      shadow.renderOrder = -1;
      this.scene.add(mesh); this.scene.add(shadow);
      return new CardView(id, mesh, shadow);
    });
    this.layoutBoard(false);
  }

  /** Recompute layout (depends on viewport aspect), table, slots and camera. */
  layoutBoard(animate = true) {
    if (!this.st) return;
    const aspect = this.availAspect();
    this.lay = this.st.def.layout(this.st.o, aspect);
    const b = this.lay.bounds;
    this.cx = (b.x0 + b.x1) / 2; this.cz = (b.y0 + b.y1) / 2;
    this.bw = b.x1 - b.x0; this.bh = b.y1 - b.y0;
    this.fitCamera();
    this.buildTable();
    this.buildSlots();
    if (this.posesReady) this.sync(this.st, { fast: true, instant: !animate });
    this.dirty = true;
  }

  availAspect() {
    const w = Math.max(50, this.width - this.insets.left - this.insets.right);
    const h = Math.max(50, this.height - this.insets.top - this.insets.bottom);
    // perspective tilt foreshortens depth: allow a slightly taller board
    // perspective foreshortens depth: allow a taller board the lower the camera sits
    const el = this.opts.tilt ? this.viewEl : Math.PI / 2;
    return (w / h) * clamp(0.55 + 0.45 * Math.sin(el), 0.75, 1);
  }

  /** Extents of the table plane (y = 0) visible through the camera. */
  visibleRect() {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [nx, ny] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.raycaster.setFromCamera(_v2.set(nx, ny, 0), this.camera);
      const hit = this.raycaster.ray.intersectPlane(plane, _v);
      if (!hit) return null;
      x0 = Math.min(x0, hit.x); x1 = Math.max(x1, hit.x); z0 = Math.min(z0, hit.z); z1 = Math.max(z1, hit.z);
    }
    return { x0, x1, z0, z1 };
  }

  buildTable() {
    if (!this.lay) return;
    const mx = 0.75, mz = 0.6;
    let x0 = -this.bw / 2 - mx, x1 = this.bw / 2 + mx, z0 = -this.bh / 2 - mz, z1 = this.bh / 2 + mz;
    // stretch the felt to (almost) fill the screen so tall phones never show a dark void;
    // a sliver of the wooden rail stays visible at the edges
    const vis = this.camera && this.width ? this.visibleRect() : null;
    if (vis) {
      const shrinkX = (vis.x1 - vis.x0) * 0.035, shrinkZ = (vis.z1 - vis.z0) * 0.035;
      x0 = Math.max(Math.min(x0, vis.x0 + shrinkX), -this.bw * 2); x1 = Math.min(Math.max(x1, vis.x1 - shrinkX), this.bw * 2);
      z0 = Math.max(Math.min(z0, vis.z0 + shrinkZ), -this.bh * 2); z1 = Math.min(Math.max(z1, vis.z1 - shrinkZ), this.bh * 2);
    }
    const fw = x1 - x0, fh = z1 - z0, fcx = (x0 + x1) / 2, fcz = (z0 + z1) / 2;
    const key = [this.opts.felt, this.watermark, fw.toFixed(2), fh.toFixed(2), fcx.toFixed(2), fcz.toFixed(2), this.bw, this.bh].join('|');
    if (key === this.tableKey) return;
    this.tableKey = key;
    if (this.feltMesh) { this.scene.remove(this.feltMesh); this.feltMesh.geometry.dispose(); this.feltMesh.material.map.dispose(); this.feltMesh.material.dispose(); }
    if (this.rimMesh) { this.scene.remove(this.rimMesh); this.rimMesh.geometry.dispose(); }
    // the gold inset line frames the playing area, not the whole felt
    const inner = { x: -this.bw / 2 - 0.42 - x0, y: -this.bh / 2 - 0.36 - z0, w: this.bw + 0.84, h: this.bh + 0.72 };
    const tex = makeFeltTexture(this.opts.felt, fw, fh, { watermark: this.watermark, maxAniso: this.maxAniso, inner, lowfx: this.lowfx });
    const shape = new THREE.Shape();
    const r = 0.55, w2 = fw / 2, h2 = fh / 2;
    shape.moveTo(-w2 + r, -h2); shape.lineTo(w2 - r, -h2); shape.quadraticCurveTo(w2, -h2, w2, -h2 + r);
    shape.lineTo(w2, h2 - r); shape.quadraticCurveTo(w2, h2, w2 - r, h2); shape.lineTo(-w2 + r, h2);
    shape.quadraticCurveTo(-w2, h2, -w2, h2 - r); shape.lineTo(-w2, -h2 + r); shape.quadraticCurveTo(-w2, -h2, -w2 + r, -h2);
    const g = new THREE.ShapeGeometry(shape, 12);
    // map uv to [0,1] and lay flat (shape y → world -z)
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { uv.setXY(i, p.getX(i) / fw + 0.5, p.getY(i) / fh + 0.5); }
    g.rotateX(-Math.PI / 2);
    // lighting is baked into the felt texture (lamp pool + vignette), so it needs no per-pixel shading
    // Raw pass-through shader: the texture already holds final display colours (lamp pool, vignette),
    // so skip colour decoding, tone mapping and lighting — the felt covers most of the screen.
    tex.colorSpace = THREE.NoColorSpace;
    const feltMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { vec3 c = texture2D(map, vUv).rgb; gl_FragColor = vec4(min(vec3(1.0), 1.5 * pow(c, vec3(1.8))), 1.0); }',
    });
    feltMat.map = tex;
    this.feltMesh = new THREE.Mesh(g, feltMat);
    this.feltMesh.position.set(fcx, 0, fcz);
    this.feltMesh.userData.felt = true;
    this.scene.add(this.feltMesh);
    this.rimMesh = makeRim(fw, fh);
    this.rimMesh.position.set(fcx, 0, fcz);
    this.scene.add(this.rimMesh);
    this.feltW = fw; this.feltH = fh;
  }

  buildSlots() {
    this.needFull = true;
    for (const s of this.slots) if (s) this.scene.remove(s);
    this.slots = this.lay.piles.map((p, i) => {
      if (p.hidden || p.label === undefined || p.label === null) return null;
      const mat = new THREE.MeshBasicMaterial({ map: slotTexture(p.label, p.sub), transparent: true, depthWrite: false, opacity: 0.9 });
      const m = new THREE.Mesh(this.slotGeo, mat);
      m.position.set(p.x - this.cx, 0.002 + (p.z || 0), p.y - this.cz);
      m.userData.pile = i;
      m.renderOrder = -2;
      this.scene.add(m);
      return m;
    });
  }

  // ------------------------------------------------------------ poses
  computePoses(st) {
    const poses = new Array(st.n);
    const lay = this.lay, b = lay.bounds;
    for (let i = 0; i < st.p.length; i++) {
      const spec = lay.piles[i], pile = st.p[i], n = pile.length;
      const X0 = spec.x - this.cx, Z0 = spec.y - this.cz, base = (spec.z || 0) + 0.003 + CT / 2;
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
          if (j <= startFan) { offs[j] = 0; continue; }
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
        const jit = fan === 'none' || spec.show ? (hash01(id) - 0.5) : 0;
        const pos = new THREE.Vector3(X0 + dx * acc + jit * 0.012, base + j * step, Z0 + dz * acc + (jit ? (hash01(id + 7) - 0.5) * 0.012 : 0));
        const up = !!st.up[id];
        const quat = restQuat(up, jit * 0.035, new THREE.Quaternion());
        // in a squared-up stack only the bottom card's shadow is visible; drawing them all turns it black
        // on slow (software-rendered) devices only the bottom card of each pile casts a soft shadow,
        // which removes most of the transparent overdraw
        const shadow = this.lowfx ? j === 0 : (!stacked || j === 0 || (!!spec.show && j >= n - spec.show));
        poses[id] = { pos, quat, up, pile: i, index: j, hidden: !!spec.hidden, shadow };
      }
    }
    return poses;
  }

  /** Bring the table in line with the game state, animating what changed. */
  sync(st, opts = {}) {
    this.st = st;
    const poses = this.computePoses(st);
    this.poses = poses;
    this.posesReady = true;
    this.where = poses.map((p) => [p.pile, p.index]);
    // lowest index per destination pile among arriving cards, so a run lands one card after another
    const firstMoved = new Map();
    for (const cv of this.cards) {
      const pr = cv.rest, p = poses[cv.id];
      if (!p || !pr || pr.pile === p.pile) continue;
      const f = firstMoved.get(p.pile);
      if (f === undefined || p.index < f) firstMoved.set(p.pile, p.index);
    }
    const dropped = this.justDropped || null;
    this.justDropped = null;
    for (const cv of this.cards) {
      const pose = poses[cv.id];
      if (!pose) continue;
      if (cv.drag) continue;
      if (cv.phys) { cv.phys = null; }
      const prev = cv.rest;
      const changed = !prev || prev.up !== pose.up || prev.pos.distanceToSquared(pose.pos) > 1e-7 || prev.quat.angleTo(pose.quat) > 1e-4 || !!opts.returning?.has(cv.id);
      cv.rest = pose;
      cv.hidden = pose.hidden;
      if (opts.instant) {
        this.needFull = true;
        cv.tween = null;
        cv.pos.copy(pose.pos); cv.quat.copy(pose.quat);
        this.setLayer(cv, 0);
        continue;
      }
      if (!changed) continue;
      const extra = opts.delays ? opts.delays.get(cv.id) || 0 : 0;
      const moved = !prev || prev.pile !== pose.pile;
      const flipping = prev && prev.up !== pose.up;
      let prm;
      if (opts.deal) prm = { dur: 0.56, arc: 0.8, delay: extra, ease: easeInOut };
      else if (opts.returning?.has(cv.id)) prm = { dur: 0.36, arc: 0.12, delay: opts.returning.get(cv.id) * 0.02, ease: easeInOut, wobble: opts.wobble ? 0.09 : 0 };
      else if (dropped?.has(cv.id)) prm = { dur: 0.28, arc: 0.06, delay: 0, ease: easeOut };
      else if (moved) prm = { dur: opts.fast ? 0.3 : 0.5, arc: 0.45, delay: extra + (pose.index - (firstMoved.get(pose.pile) ?? pose.index)) * 0.05, ease: easeInOut };
      else if (flipping) prm = { dur: 0.5, arc: 0.8, delay: opts.fast ? 0.05 : 0.18, ease: easeInOut };
      else prm = { dur: 0.3, arc: 0, delay: extra, ease: easeOut };
      this.startTween(cv, pose, prm);
    }
    this.dirty = true;
  }

  startTween(cv, pose, prm) {
    const from = cv.pos.clone(), fromQ = cv.quat.clone();
    let qm = null, arc = prm.arc;
    if (fromQ.angleTo(pose.quat) > 1.2) {
      // flip through the card's edge, towards the direction of travel (as in the reference)
      const dir = pose.pos.x >= from.x ? 1 : -1;
      qm = fromQ.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), dir * Math.PI / 2));
      arc = Math.max(arc, 0.55);
    }
    // keep arcs above whatever is underneath the path
    arc += Math.max(0, pose.pos.y - from.y) * 0.5;
    cv.tween = { from, fromQ, qm, t: 0, dur: prm.dur, delay: prm.delay || 0, arc, ease: prm.ease || easeInOut, wobble: prm.wobble || 0 };
    this.setLayer(cv, 1);
  }

  setLayer(cv, layer) {
    if (cv.layer === layer) return;
    cv.layer = layer;
    const scene = layer ? this.top : this.scene;
    scene.add(cv.mesh);
    scene.add(cv.shadow);
    cv.shadow.material = layer ? this.shadowMatTop : this.shadowMat;
    cv.shadow.renderOrder = layer ? 0 : -1;
  }

  /** Deal animation: everything starts in a pile at `fromPile` (or the stock) and flies out in deal order. */
  dealIn(st, fromPile = -1) {
    const poses = this.computePoses(st);
    const src = fromPile >= 0 ? this.lay.piles[fromPile] : (st.ix.stock.length ? this.lay.piles[st.ix.stock[0]] : { x: this.cx, y: this.lay.bounds.y1 + 0.6 });
    const X0 = src.x - this.cx, Z0 = src.y - this.cz;
    // order: row by row across tableau-like piles; stock/waste instantly
    const order = [];
    const maxLen = Math.max(...st.p.map((p) => p.length));
    for (let k = 0; k < maxLen; k++) for (let i = 0; i < st.p.length; i++) {
      const kind = st.specs[i].kind;
      if (kind === 'stock') continue;
      if (st.p[i][k] !== undefined) order.push(st.p[i][k]);
    }
    const step = Math.min(0.068, 2.2 / Math.max(1, order.length));
    const delays = new Map();
    order.forEach((id, k) => delays.set(id, 0.12 + k * step));
    // place all cards face-down at the source
    this.cards.forEach((cv, k) => {
      cv.tween = null; cv.drag = null; cv.phys = null;
      cv.pos.set(X0, 0.01 + CT / 2 + (st.n - k) * STEP * 0.6, Z0);
      restQuat(false, 0, cv.quat);
      cv.rest = null;
    });
    this.sync(st, { delays, deal: true });
    for (const cv of this.cards) if (cv.tween && poses[cv.id] && st.specs[poses[cv.id].pile].kind === 'stock') { cv.tween.dur = 0.3; cv.tween.delay = 0; cv.tween.arc = 0.1; }
    return 0.12 + order.length * step + 0.56;
  }

  // ------------------------------------------------------------ camera
  resize() {
    const r = this.el.getBoundingClientRect();
    this.width = Math.max(10, r.width); this.height = Math.max(10, r.height);
    this.renderer.setSize(this.width, this.height, false);
    this.needFull = true;
    this.camera.aspect = this.width / this.height;
    if (this.st) {
      clearTimeout(this.relayoutT);
      // a resize can change the layout (wide vs narrow); recompute after the size settles
      this.relayoutT = setTimeout(() => this.layoutBoard(true), 60);
    }
    this.fitCamera();
    this.dirty = true;
  }

  /** Screen rectangle (CSS px) covering a box of half-size rx, rz around (x, z) between heights y0 and y1. */
  screenBox(x, z, rx, rz, y0, y1, out) {
    for (const yy of [y0, y1]) for (const dx of [-rx, rx]) for (const dz of [-rz, rz]) {
      _v2.set(x + dx, yy, z + dz).project(this.camera);
      const sx = (_v2.x * 0.5 + 0.5) * this.width, sy = (-_v2.y * 0.5 + 0.5) * this.height;
      if (sx < out.x0) out.x0 = sx; if (sx > out.x1) out.x1 = sx;
      if (sy < out.y0) out.y0 = sy; if (sy > out.y1) out.y1 = sy;
    }
    return out;
  }
  cardRect(cv) {
    const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    this.screenBox(cv.pos.x, cv.pos.z, 0.95, 0.95, cv.pos.y - 0.1, cv.pos.y + 0.2, r);
    const sh = cv.shadow;
    if (sh.visible) this.screenBox(sh.position.x, sh.position.z, 0.85 * sh.scale.x + 0.05, 1.05 * sh.scale.z + 0.05, sh.position.y - 0.01, sh.position.y + 0.01, r);
    return r;
  }
  meshRect(m, rx = 0.78, rz = 0.98) {
    const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    return this.screenBox(m.position.x, m.position.z, rx, rz, m.position.y - 0.05, m.position.y + 0.05, r);
  }

  /** Switch camera preset (Play / Top / Low / Corner) with a smooth move. */
  setView(name, animate = true) {
    const v = VIEWS[name];
    if (!v) return;
    this.viewName = name;
    this.opts.view = name;
    if (!animate) { this.viewEl = v.el; this.viewAz = v.az; this.viewAnim = null; this.layoutBoard(false); return; }
    this.viewAnim = { fromEl: this.viewEl, fromAz: this.viewAz, toEl: v.el, toAz: v.az, t: 0 };
    this.dirty = true;
  }

  /** Lower the resolution when frames are slow, raise it again when there is headroom. */
  adaptResolution(now) {
    const pf = this.perf;
    const gap = now - pf.lastRender;
    pf.lastRender = now;
    if (gap > 250) { pf.acc = 0; pf.n = 0; return; } // idle period, not a slow frame
    pf.acc += gap; pf.n++;
    if (pf.n < 12) return;
    const avg = pf.acc / pf.n;
    pf.acc = 0; pf.n = 0;
    if (now - pf.lastAdj < 1200) return;
    let pr = this.pr;
    if (avg > 40 && pr > this.prMin + 0.01) pr = Math.max(this.prMin, pr * (avg > 80 ? 0.78 : 0.88));
    else if (avg < 20 && pr < this.prMax - 0.01) pr = Math.min(this.prMax, pr * 1.1);
    if (pr === this.pr) return;
    this.pr = pr;
    pf.lastAdj = now;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(this.width, this.height, false);
    this.needFull = true;
  }

  setInsets(ins) {
    const changed = ['top', 'bottom', 'left', 'right'].some((k) => (ins[k] ?? this.insets[k]) !== this.insets[k]);
    Object.assign(this.insets, ins);
    if (changed && this.st) this.layoutBoard(true);
  }

  fitCamera() {
    this.needFull = true;
    if (!this.lay) return;
    const cam = this.camera;
    const W = this.width, H = this.height, ins = this.insets;
    const pad = Math.min(W, H) < 500 ? 6 : 14;
    const availW = Math.max(40, W - ins.left - ins.right - pad * 2);
    const availH = Math.max(40, H - ins.top - ins.bottom - pad * 2);
    const tilt = this.opts.tilt ? Math.max(0.0001, Math.PI / 2 - this.viewEl) : 0.0001;
    const az = this.opts.tilt ? this.viewAz : 0;
    this.tiltAngle = tilt;
    cam.fov = 30;
    cam.aspect = W / H;
    cam.clearViewOffset();
    const hx = this.bw / 2 + 0.06, hz = this.bh / 2 + 0.06;
    const pts = [];
    for (const x of [-hx, hx]) for (const z of [-hz, hz]) for (const y of [0, 0.25]) pts.push(new THREE.Vector3(x, y, z));
    const place = (D) => {
      cam.position.set(D * Math.sin(tilt) * Math.sin(az), D * Math.cos(tilt), D * Math.sin(tilt) * Math.cos(az));
      cam.up.set(0, 1, 0);
      cam.lookAt(0, 0, 0);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld(true);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of pts) {
        _v.copy(p).project(cam);
        const sx = (_v.x * 0.5 + 0.5) * W, sy = (-_v.y * 0.5 + 0.5) * H;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      return { x0, x1, y0, y1 };
    };
    let lo = 1, hi = 300;
    for (let it = 0; it < 40; it++) {
      const mid = (lo + hi) / 2;
      const bb = place(mid);
      if (bb.x1 - bb.x0 <= availW && bb.y1 - bb.y0 <= availH) hi = mid; else lo = mid;
    }
    let D = hi;
    // cap the card size on very large screens
    const cardPx = (() => { place(D); const a = new THREE.Vector3(-0.5, 0, 0).project(cam), b = new THREE.Vector3(0.5, 0, 0).project(cam); return Math.abs(b.x - a.x) * 0.5 * W; })();
    const cap = Math.max(110, Math.min(200, W / 5.2));
    if (cardPx > cap) D *= cardPx / cap;
    const bb = place(D);
    const cxPx = (bb.x0 + bb.x1) / 2, cyPx = (bb.y0 + bb.y1) / 2;
    const wantX = ins.left + pad + availW / 2, wantY = ins.top + pad + availH / 2;
    cam.setViewOffset(W, H, cxPx - wantX, cyPx - wantY, W, H);
    cam.updateProjectionMatrix();
    this.dirty = true;
  }

  // ------------------------------------------------------------ helpers for overlays
  worldToScreen(v) {
    _v2.copy(v).project(this.camera);
    return { x: (_v2.x * 0.5 + 0.5) * this.width, y: (-_v2.y * 0.5 + 0.5) * this.height };
  }
  pileAnchor(i, corner = 'center') {
    const spec = this.lay.piles[i];
    const pile = this.st.p[i];
    let p;
    if (pile.length && this.poses?.[pile[pile.length - 1]]) p = this.poses[pile[pile.length - 1]].pos.clone();
    else p = new THREE.Vector3(spec.x - this.cx, (spec.z || 0), spec.y - this.cz);
    if (corner === 'tr') { p.x += CW / 2 - 0.06; p.z -= CH / 2 - 0.06; }
    if (corner === 'top') { p.z -= CH / 2; }
    if (corner === 'bottom') { p.z += CH / 2; }
    return p;
  }
  pileScreen(i, corner = 'center') { return this.worldToScreen(this.pileAnchor(i, corner)); }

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
    this.dirty = true;
  }
  clearBadges() { for (const b of this.badges.values()) b.el.remove(); this.badges.clear(); }

  updateBadges() {
    if (!this.st || !this.lay) return;
    for (const [pile, b] of this.badges) {
      if (pile >= this.st.p.length) continue;
      const cornerPos = this.pileAnchor(pile, 'tr');
      const s = this.worldToScreen(cornerPos);
      b.el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%)`;
    }
    if (this.bubble) {
      const s = this.worldToScreen(this.pileAnchor(this.bubble.pile, 'top'));
      this.bubble.el.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y - 8).toFixed(1)}px) translate(-50%, -100%)`;
    }
  }

  // ------------------------------------------------------------ hints & highlights
  glowMesh(color) {
    const mat = new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 });
    const m = new THREE.Mesh(this.glowGeo, mat);
    m.renderOrder = 5;
    return m;
  }
  clearHint() {
    this.needFull = true;
    if (this.hint) {
      for (const g of this.hint.glows) { g.parent?.remove(g); g.material.dispose(); }
      if (this.hint.line) { this.hint.line.parent?.remove(this.hint.line); this.hint.line.geometry.dispose(); }
      for (const id of this.hint.lift || []) { const cv = this.cards[id]; if (cv) cv.pulse = 0; }
    }
    this.hint = null;
    if (this.bubble) { this.bubble.el.remove(); this.bubble = null; }
    this.dirty = true;
  }
  /** Highlight cards (ids) and a target pile, with an animated arc between them. */
  showHint({ cards = [], target = -1, pile = -1, bubble = '', color = 0xffc93c, duration = 5 } = {}) {
    this.clearHint();
    const glows = [];
    const follow = [];
    cards = cards.slice();
    for (const id of cards) this.cards[id].pulse = 1;
    let targetPos = null;
    if (target >= 0) {
      const g = this.glowMesh(0xffe08a);
      const p = this.st.p[target];
      if (p.length) follow.push({ g, id: p[p.length - 1] });
      else { const s = this.lay.piles[target]; g.position.set(s.x - this.cx, 0.004 + (s.z || 0), s.y - this.cz); }
      this.top.add(g); glows.push(g);
      targetPos = this.pileAnchor(target);
    }
    if (pile >= 0) {
      const g = this.glowMesh(0xffe08a);
      const p = this.st.p[pile];
      if (p.length) { follow.push({ g, id: p[p.length - 1] }); this.cards[p[p.length - 1]].pulse = 1; cards.push(p[p.length - 1]); }
      else { const s = this.lay.piles[pile]; g.position.set(s.x - this.cx, 0.004 + (s.z || 0), s.y - this.cz); }
      this.top.add(g); glows.push(g);
    }
    let line = null;
    void color; void targetPos;
    if (false) {
      const a = this.cards[cards[0]].rest.pos.clone(), b = targetPos.clone();
      a.y += 0.1; b.y += 0.1;
      const mid = a.clone().lerp(b, 0.5); mid.y += 0.6 + a.distanceTo(b) * 0.15;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(40));
      const mat = new THREE.LineDashedMaterial({ color: 0xffe08a, dashSize: 0.12, gapSize: 0.09, transparent: true, opacity: 0.95, depthTest: false });
      line = new THREE.Line(geo, mat);
      line.computeLineDistances();
      line.renderOrder = 20;
      this.top.add(line);
    }
    if (bubble && pile >= 0) {
      const el = document.createElement('div');
      el.className = 'hint-bubble';
      el.innerHTML = bubble;
      this.overlay.appendChild(el);
      this.bubble = { el, pile };
    }
    this.hint = { glows, follow, line, t: 0, duration, lift: cards };
    this.dirty = true;
  }
  setSelected(ids) {
    this.needFull = true;
    for (const id of this.selected) if (this.cards[id]) this.cards[id].liftT = 0;
    this.selected = new Set(ids);
    if (this.selGlows) for (const g of this.selGlows) { g.parent?.remove(g); g.material.dispose(); }
    this.selGlows = [];
    for (const id of ids) {
      const cv = this.cards[id];
      if (!cv) continue;
      cv.liftT = 0.1;
      const g = this.glowMesh(0x8fd3ff);
      g.userData.follow = id;
      this.top.add(g);
      this.selGlows.push(g);
    }
    this.dirty = true;
  }
  shake(ids) { for (const id of ids) if (this.cards[id]) this.cards[id].shake = 0.4; this.dirty = true; }

  setDropGlow(pile) {
    if (pile === this.dropGlowPile) return;
    this.dropGlowPile = pile;
    if (!this.dropGlow) { this.dropGlow = this.glowMesh(0x7dffb0); this.top.add(this.dropGlow); }
    this.dropGlow.visible = pile >= 0;
    this.dirty = true;
  }

  /** Little gold sparkle burst at a pile (foundation splash). */
  sparkle(pile, color = 0xffd36b) {
    if (this.lowfx) return;
    const p = this.pileAnchor(pile);
    const n = 26;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) {
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y + 0.05; pos[i * 3 + 2] = p.z;
      const a = Math.random() * TAU, s = 1.2 + Math.random() * 2.2;
      vel.push(Math.cos(a) * s, 1.5 + Math.random() * 2.5, Math.sin(a) * s);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color, size: 0.07, transparent: true, depthTest: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, mat);
    pts.renderOrder = 30;
    this.top.add(pts);
    (this.sparkles ||= []).push({ pts, vel, t: 0 });
    this.dirty = true;
  }

  // ------------------------------------------------------------ input
  bindInput() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.onDown(e));
    window.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('pointercancel', (e) => this.onUp(e, true));
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerleave', () => { if (!this.press) this.setHover(-1); });
  }
  ndc(e) {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    return this.pointer;
  }
  pick(e) {
    if (!this.st) return null;
    this.raycaster.setFromCamera(this.ndc(e), this.camera);
    const meshes = [];
    for (const cv of this.cards) if (!cv.hidden && !cv.phys) meshes.push(cv.mesh);
    const hits = this.raycaster.intersectObjects(meshes, false);
    let best = null;
    for (const h of hits) {
      const id = h.object.userData.card;
      const w = this.where[id];
      if (!w) continue;
      // prefer the card that is visually on top (highest y at the hit point ≈ first hit)
      best = { card: id, pile: w[0], index: w[1] };
      break;
    }
    if (best) return best;
    const sh = this.raycaster.intersectObjects(this.slots.filter(Boolean), false);
    if (sh.length) return { pile: sh[0].object.userData.pile, index: -1 };
    // generous fallback: nearest pile slot within half a card
    const hit = this.planePoint(0);
    if (hit) {
      let bestD = 0.75, bp = -1;
      this.lay.piles.forEach((p, i) => {
        if (p.hidden) return;
        const d = Math.hypot(hit.x - (p.x - this.cx), hit.z - (p.y - this.cz));
        if (d < bestD && !this.st.p[i].length) { bestD = d; bp = i; }
      });
      if (bp >= 0) return { pile: bp, index: -1 };
    }
    return null;
  }
  planePoint(y) {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
    const out = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(plane, out);
  }
  onDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (this.celebrating) { this.hooks.celebrationTap?.(); return; }
    const hit = this.pick(e);
    this.canvas.setPointerCapture?.(e.pointerId);
    this.press = { x: e.clientX, y: e.clientY, t: performance.now(), hit, id: e.pointerId, touch: e.pointerType !== 'mouse' };
    if (hit && hit.index >= 0 && this.hooks.canDrag?.(hit.pile, hit.index)) this.press.drag = true;
    this.hooks.pointerDown?.();
  }
  onMove(e) {
    if (this.press && this.press.id === e.pointerId) {
      const d = Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y);
      if (!this.dragging && this.press.drag && d > (this.press.touch ? 7 : 4)) this.beginDrag(e);
      if (this.dragging) this.ndc(e);
      return;
    }
    if (e.pointerType === 'mouse' && e.target === this.canvas) {
      const hit = this.pick(e);
      const can = hit && hit.index >= 0 && this.hooks.canDrag?.(hit.pile, hit.index);
      const clickable = hit && (can || this.hooks.isClickable?.(hit.pile, hit.index));
      this.canvas.style.cursor = can ? 'grab' : clickable ? 'pointer' : 'default';
      this.setHover(can ? hit.card : -1);
    }
  }
  setHover(id) {
    if (id === this.hoverId) return;
    for (const h of this.hoverIds || []) if (this.cards[h]) this.cards[h].hoverT = 0;
    this.hoverId = id;
    this.hoverIds = [];
    if (id >= 0 && this.cards[id] && this.where?.[id]) {
      // lift the whole run from the hovered card upwards so nothing pokes through it
      const [pile, index] = this.where[id];
      this.hoverIds = this.st.p[pile].slice(index);
      for (const h of this.hoverIds) this.cards[h].hoverT = 1;
    }
    this.dirty = true;
  }

  /** Square the whole deck up on the stock (Vegas table before the buy-in). */
  stackAll(st) {
    const sx = st.ix.stock.length ? st.ix.stock[0] : 0;
    const spec = this.lay.piles[sx];
    const X0 = spec.x - this.cx, Z0 = spec.y - this.cz;
    this.where = [];
    this.cards.forEach((cv, k) => {
      cv.tween = null; cv.drag = null; cv.phys = null;
      cv.pos.set(X0 + (hash01(k) - 0.5) * 0.012, 0.003 + CT / 2 + k * STEP, Z0 + (hash01(k + 7) - 0.5) * 0.012);
      restQuat(false, (hash01(k) - 0.5) * 0.035, cv.quat);
      cv.rest = { pos: cv.pos.clone(), quat: cv.quat.clone(), up: false, pile: sx, index: k, shadow: k === 0 };
      cv.hidden = false;
      this.setLayer(cv, 0);
    });
    this.posesReady = false;
    this.dirty = true;
  }
  beginDrag(e) {
    const { pile, index } = this.press.hit;
    const ids = this.st.p[pile].slice(index);
    this.clearHint();
    this.setHover(-1);
    this.canvas.style.cursor = 'grabbing';
    this.ndc(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const first = this.cards[ids[0]];
    const grab = this.planePoint(first.pos.y) || first.pos.clone();
    const targets = this.hooks.targets?.(pile, index) || [];
    this.dragging = { pile, index, ids, targets, grab: new THREE.Vector3(first.pos.x - grab.x, 0, first.pos.z - grab.z), best: -1 };
    ids.forEach((id, j) => {
      const cv = this.cards[id];
      const prev = j ? this.cards[ids[j - 1]] : null;
      cv.tween = null;
      cv.drag = j === 0
        ? { k: 21, lead: null }
        : { k: 27, lead: prev, dx: cv.rest && prev.rest ? cv.rest.pos.x - prev.rest.pos.x : 0, dz: cv.rest && prev.rest ? cv.rest.pos.z - prev.rest.pos.z : 0 };
      this.setLayer(cv, 1);
    });
    this.needFull = true;
    // every legal destination glows green while dragging (as in the reference)
    this.dragGlows = targets.map((t) => { const g = this.glowMesh(0x8cffb4); g.userData.pile = t; this.top.add(g); return g; });
    this.hooks.dragStart?.(pile, index);
    this.dirty = true;
  }
  onUp(e, cancel = false) {
    if (!this.press || this.press.id !== e.pointerId) return;
    const press = this.press;
    this.press = null;
    if (this.dragging) {
      const dr = this.dragging;
      this.dragging = null;
      this.setDropGlow(-1);
      this.canvas.style.cursor = 'default';
      for (const id of dr.ids) this.cards[id].drag = null;
      for (const g of this.dragGlows || []) { g.parent?.remove(g); g.material.dispose(); }
      this.dragGlows = null;
      this.needFull = true;
      const target = cancel ? -1 : dr.best;
      this.justDropped = new Set(dr.ids);
      const ok = target >= 0 && this.hooks.drop?.(dr.pile, dr.index, target);
      if (!ok) {
        // slide back, with a little wobble
        this.justDropped = null;
        const returning = new Map(dr.ids.map((id, i) => [id, i]));
        this.sync(this.st, { returning, wobble: !cancel });
        if (target < 0 && !cancel) this.hooks.dropMiss?.(dr.pile, dr.index);
      }
      return;
    }
    if (cancel) return;
    const dt = performance.now() - press.t;
    const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
    if (moved > 12 || dt > 900) return;
    const hit = press.hit;
    if (!hit) { this.hooks.tapEmpty?.(); return; }
    if (hit.index >= 0) this.hooks.tap?.(hit.pile, hit.index);
    else this.hooks.tapPile?.(hit.pile);
  }

  /** Choose the drop pile under the dragged cards. */
  resolveDrop() {
    const dr = this.dragging;
    if (!dr) return -1;
    const first = this.cards[dr.ids[0]];
    const ax0 = first.pos.x - CW / 2, ax1 = first.pos.x + CW / 2, az0 = first.pos.z - CH / 2, az1 = first.pos.z + CH / 2;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const pp = this.planePoint(0.05);
    let best = -1, bestA = 0;
    for (const t of dr.targets) {
      const pile = this.st.p[t];
      let tx, tz;
      if (pile.length) { const p = this.poses[pile[pile.length - 1]].pos; tx = p.x; tz = p.z; }
      else { const s = this.lay.piles[t]; tx = s.x - this.cx; tz = s.y - this.cz; }
      const bx0 = tx - CW / 2 - 0.08, bx1 = tx + CW / 2 + 0.08, bz0 = tz - CH / 2 - 0.08, bz1 = tz + CH / 2 + 0.25;
      let a = Math.max(0, Math.min(ax1, bx1) - Math.max(ax0, bx0)) * Math.max(0, Math.min(az1, bz1) - Math.max(az0, bz0));
      if (pp && pp.x > bx0 && pp.x < bx1 && pp.z > bz0 && pp.z < bz1) a += 1.5;
      if (a > bestA) { bestA = a; best = t; }
    }
    return bestA > 0.05 ? best : -1;
  }

  // ------------------------------------------------------------ celebration
  celebrate({ coins = false } = {}) {
    this.needFull = true;
    if (!this.st) return;
    this.celebrating = true;
    const ids = [];
    // pull cards from foundations top-down, round-robin
    const piles = this.st.ix.found.length ? this.st.ix.found.map((f) => this.st.p[f].slice()) : [this.st.p.flat()];
    let more = true;
    while (more) { more = false; for (const p of piles) if (p.length) { ids.push(p.pop()); more = true; } }
    const all = new Set(ids);
    for (const cv of this.cards) if (!all.has(cv.id) && !cv.hidden) ids.push(cv.id);
    ids.forEach((id, k) => {
      const cv = this.cards[id];
      cv.tween = null; cv.drag = null;
      const side = hash01(id * 3) > 0.5 ? 1 : -1;
      cv.phys = {
        delay: k * 0.07, vx: side * (1.6 + hash01(id) * 2.6), vy: 2.5 + hash01(id + 1) * 3, vz: 0.6 + hash01(id + 2) * 2.4,
        wx: (hash01(id + 3) - 0.5) * 8, wz: (hash01(id + 4) - 0.5) * 8, stampT: 0, active: true, t: 0,
      };
      this.setLayer(cv, 1);
    });
    this.startConfetti(coins);
    this.dirty = true;
  }
  clearCelebration() {
    this.needFull = true;
    this.celebrating = false;
    for (const s of this.stamps) { s.parent?.remove(s); }
    this.stamps = [];
    if (this.confetti) { this.confetti.mesh.parent?.remove(this.confetti.mesh); this.confetti.mesh.geometry.dispose(); this.confetti = null; }
    for (const cv of this.cards) cv.phys = null;
  }
  startConfetti(coins) {
    const n = this.lowfx ? 90 : 260;
    const geo = coins ? new THREE.CylinderGeometry(0.11, 0.11, 0.02, 18) : new THREE.PlaneGeometry(0.09, 0.14);
    const mat = coins ? new THREE.MeshStandardMaterial({ color: 0xf2c14e, metalness: 0.8, roughness: 0.25, emissive: 0x4a3200 }) : new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    const parts = [];
    const colors = [0xffd34d, 0xff5d6c, 0x5ad1ff, 0x7dffb0, 0xffffff, 0xc58bff];
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      parts.push({ x: (Math.random() - 0.5) * this.bw * 1.2, y: 6 + Math.random() * 8, z: (Math.random() - 0.5) * this.bh * 1.1, vy: -(1 + Math.random() * 1.5), rx: Math.random() * TAU, ry: Math.random() * TAU, sx: (Math.random() - 0.5) * 6, sy: (Math.random() - 0.5) * 6, ph: Math.random() * TAU });
      if (!coins) mesh.setColorAt(i, c.set(colors[i % colors.length]));
    }
    mesh.frustumCulled = false;
    mesh.renderOrder = 40;
    this.top.add(mesh);
    this.confetti = { mesh, parts, t: 0 };
  }

  // ------------------------------------------------------------ frame
  frame(now = performance.now()) {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.time += dt;
    let active = this.dirty;
    const rects = this.partial ? this.pendingRects.splice(0) : [];
    this.dirty = false;
    const m4 = new THREE.Matrix4();

    if (this.viewAnim) {
      const va = this.viewAnim;
      va.t = Math.min(1, va.t + dt / 0.7);
      const k = smooth(va.t);
      this.viewEl = va.fromEl + (va.toEl - va.fromEl) * k;
      this.viewAz = va.fromAz + (va.toAz - va.fromAz) * k;
      this.fitCamera();
      active = true;
      if (va.t >= 1) { this.viewAnim = null; this.layoutBoard(true); }
    }
    if (this.dragging) {
      active = true;
      const dr = this.dragging;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const lead = this.cards[dr.ids[0]];
      const liftY = (lead.rest ? lead.rest.pos.y : 0) + DRAG_LIFT + 0.1;
      const pp = this.planePoint(liftY) || new THREE.Vector3();
      dr.ids.forEach((id) => {
        const cv = this.cards[id], d = cv.drag;
        const k = 1 - Math.exp(-dt * d.k);
        const px = cv.pos.x, pz = cv.pos.z;
        let tx, ty, tz;
        if (!d.lead) { tx = pp.x + dr.grab.x; ty = liftY; tz = pp.z + dr.grab.z; }
        else { tx = d.lead.pos.x + d.dx; ty = d.lead.pos.y + STEP + 0.003; tz = d.lead.pos.z + d.dz; }
        cv.pos.x += (tx - cv.pos.x) * k; cv.pos.y += (ty - cv.pos.y) * k; cv.pos.z += (tz - cv.pos.z) * k;
        const vx = (cv.pos.x - px) / Math.max(dt, 1e-3), vz = (cv.pos.z - pz) / Math.max(dt, 1e-3);
        cv.tiltZ += (-vx * 0.012 - cv.tiltZ) * Math.min(1, dt * 10);
        cv.tiltX += (vz * 0.012 - cv.tiltX) * Math.min(1, dt * 10);
        cv.tiltZ = clamp(cv.tiltZ, -0.35, 0.35); cv.tiltX = clamp(cv.tiltX, -0.35, 0.35);
        const restUp = cv.rest ? cv.rest.up : true;
        restQuat(restUp, 0, cv.quat);
        _e.set(cv.tiltX, 0, cv.tiltZ, 'XYZ');
        cv.quat.premultiply(_q.setFromEuler(_e));
      });
      const best = this.resolveDrop();
      dr.best = best;
      for (const g of this.dragGlows || []) {
        const t = g.userData.pile, pile = this.st.p[t];
        if (pile.length) { const p = this.poses[pile[pile.length - 1]].pos; g.position.set(p.x, p.y + CT / 2 + 0.006, p.z); }
        else { const sp = this.lay.piles[t]; g.position.set(sp.x - this.cx, 0.006 + (sp.z || 0), sp.y - this.cz); }
        g.material.opacity = (t === best ? 1 : 0.5) * (0.6 + 0.4 * Math.sin(this.time * 6));
        if (this.partial) rects.push(this.meshRect(g));
      }
    }

    for (const cv of this.cards) {
      let moving = false;
      if (cv.tween) {
        const tw = cv.tween;
        tw.t += dt;
        moving = true;
        if (tw.t >= tw.delay) {
          const raw = Math.min(1, (tw.t - tw.delay) / tw.dur);
          const e = tw.ease(raw);
          const r = cv.rest;
          cv.pos.lerpVectors(tw.from, r.pos, e);
          cv.pos.y += tw.arc * Math.sin(Math.PI * raw);
          if (tw.wobble) cv.pos.x += tw.wobble * Math.sin(raw * 22) * (1 - raw) * (1 - raw);
          const rr = smooth((raw - 0.05) / 0.9);
          if (tw.qm) {
            if (rr < 0.5) cv.quat.slerpQuaternions(tw.fromQ, tw.qm, rr * 2);
            else cv.quat.slerpQuaternions(tw.qm, r.quat, rr * 2 - 1);
          } else cv.quat.slerpQuaternions(tw.fromQ, r.quat, rr);
          if (raw >= 1) {
            cv.tween = null;
            cv.pos.copy(r.pos); cv.quat.copy(r.quat);
            this.setLayer(cv, 0);
            this.hooks.landed?.(cv.id);
          }
        }
      } else if (cv.phys) {
        const ph = cv.phys;
        ph.t += dt;
        moving = true;
        if (ph.t > ph.delay) {
          ph.vy -= 9.8 * dt;
          cv.pos.x += ph.vx * dt; cv.pos.y += ph.vy * dt; cv.pos.z += ph.vz * dt;
          if (cv.pos.y < CT / 2 + 0.01 && ph.vy < 0) { cv.pos.y = CT / 2 + 0.01; ph.vy = -ph.vy * 0.62; ph.wx *= 0.7; ph.wz *= 0.7; }
          _e.set(ph.wx * dt, 0, ph.wz * dt);
          cv.quat.multiply(_q.setFromEuler(_e));
          ph.stampT += dt;
          if (!this.lowfx && ph.stampT > 0.045 && this.stamps.length < 700 && Math.abs(cv.pos.x) < this.bw) {
            ph.stampT = 0;
            const s = new THREE.Mesh(cv.mesh.geometry, cv.mesh.material);
            s.position.copy(cv.pos); s.quaternion.copy(cv.quat);
            this.scene.add(s);
            this.stamps.push(s);
          }
        }
      } else if (!cv.drag && cv.rest) {
        // ease hover / lift / shake
        cv.hover += (cv.hoverT - cv.hover) * Math.min(1, dt * 16);
        if (Math.abs(cv.hoverT - cv.hover) < 0.02) cv.hover = cv.hoverT;
        cv.lift += (cv.liftT - cv.lift) * (1 - Math.exp(-dt * 12));
        let extra = cv.hover * 0.06 + cv.lift;
        let er = 0.05 * cv.hover, eg = 0.05 * cv.hover, eb = 0.035 * cv.hover;
        if (cv.pulse > 0) {
          const ps = 0.5 + 0.5 * Math.sin(this.time * 7);
          extra += 0.05 * ps * cv.pulse;
          er += 0.42 * ps * cv.pulse; eg += 0.32 * ps * cv.pulse; eb += 0.04 * ps * cv.pulse;
          moving = true;
        }
        const em = cv.mesh.material.emissive;
        if (em.r !== er || em.g !== eg || em.b !== eb) { em.setRGB(er, eg, eb); moving = true; }
        const sh = cv.shake > 0 ? Math.sin(cv.shake * 60) * 0.05 * (cv.shake / 0.4) : 0;
        if (cv.shake > 0) cv.shake = Math.max(0, cv.shake - dt);
        const ty = cv.rest.pos.y + extra;
        if (Math.abs(cv.pos.y - ty) > 1e-5 || sh || Math.abs(cv.pos.x - cv.rest.pos.x) > 1e-5) {
          cv.pos.set(cv.rest.pos.x + sh, ty, cv.rest.pos.z);
          cv.quat.copy(cv.rest.quat);
          moving = true;
          this.setLayer(cv, extra > 0.02 ? 1 : 0);
        }
      }
      if (cv.drag) moving = true;
      if (moving && cv.lastRect && this.partial) rects.push(cv.lastRect);
      if (moving || active) {
        active = active || moving;
        cv.mesh.position.copy(cv.pos);
        cv.mesh.quaternion.copy(cv.quat);
        cv.mesh.visible = !cv.hidden || !!cv.tween;
        // shadow
        const lifted = cv.layer === 1;
        const h = lifted ? Math.max(0, cv.pos.y - (cv.rest ? cv.rest.pos.y : 0)) : 0;
        const sh = cv.shadow;
        const waiting = cv.tween && cv.tween.t < cv.tween.delay;
        sh.visible = cv.mesh.visible && !waiting && !cv.phys && (lifted || !cv.rest || cv.rest.shadow !== false);
        if (lifted) {
          sh.position.set(cv.pos.x + 0.04 + h * 0.18, Math.max(0.003, (cv.rest?.pos.y || 0) - CT), cv.pos.z + 0.06 + h * 0.22);
          const s = 1 + h * 0.12;
          sh.scale.set(s, 1, s);
          sh.material.opacity = clamp(0.36 - h * 0.12, 0.12, 0.36);
        } else {
          sh.position.set(cv.pos.x + 0.03, cv.pos.y - CT / 2 - 0.0015, cv.pos.z + 0.05);
          sh.scale.set(1, 1, 1);
        }
        _e.setFromQuaternion(cv.quat, 'YXZ');
        sh.rotation.set(0, _e.y, 0);
        if (this.partial) { cv.lastRect = this.cardRect(cv); if (moving) rects.push(cv.lastRect); }
      }
    }

    // hint glows follow their cards and pulse
    if (this.hint) {
      active = true;
      const h = this.hint;
      h.t += dt;
      const pulse = 0.55 + 0.45 * Math.sin(this.time * 6);
      for (const f of h.follow) {
        const cv = this.cards[f.id];
        f.g.position.set(cv.pos.x, cv.pos.y - CT, cv.pos.z);
        _e.setFromQuaternion(cv.quat, 'YXZ');
        f.g.rotation.set(0, _e.y, 0);
      }
      for (const g of h.glows) { g.material.opacity = pulse; if (this.partial) rects.push(this.meshRect(g)); }
      if (h.line) h.line.material.dashOffset = (h.line.material.dashOffset || 0) - dt * 0.6;
      if (h.line) h.line.material.opacity = 0.6 + 0.4 * pulse;
      if (h.t > h.duration) this.clearHint();
    }
    if (this.selGlows?.length) {
      active = true;
      for (const g of this.selGlows) {
        const cv = this.cards[g.userData.follow];
        g.position.set(cv.pos.x, cv.pos.y - CT, cv.pos.z);
        g.material.opacity = 0.7 + 0.3 * Math.sin(this.time * 5);
        if (this.partial) rects.push(this.meshRect(g));
      }
    }
    if (this.sparkles?.length) {
      active = true;
      this.sparkles = this.sparkles.filter((s) => {
        s.t += dt;
        const a = s.pts.geometry.attributes.position;
        for (let i = 0; i < a.count; i++) {
          s.vel[i * 3 + 1] -= 6 * dt;
          a.array[i * 3] += s.vel[i * 3] * dt; a.array[i * 3 + 1] += s.vel[i * 3 + 1] * dt; a.array[i * 3 + 2] += s.vel[i * 3 + 2] * dt;
        }
        a.needsUpdate = true;
        s.pts.material.opacity = Math.max(0, 1 - s.t / 0.7);
        if (this.partial) {
          s.rect ||= this.screenBox(a.array[0], a.array[2], 2.2, 2.2, 0, 3, { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
          rects.push(s.rect);
        }
        if (s.t > 0.7) {
          if (s.rect) this.pendingRects.push(s.rect); s.pts.parent?.remove(s.pts); s.pts.geometry.dispose(); s.pts.material.dispose(); return false; }
        return true;
      });
    }
    if (this.confetti || this.celebrating) this.needFull = true;
    if (this.confetti) {
      active = true;
      const cf = this.confetti;
      cf.t += dt;
      const o = new THREE.Object3D();
      cf.parts.forEach((p, i) => {
        p.y += p.vy * dt; p.x += Math.sin(cf.t * 2 + p.ph) * dt * 0.6;
        p.rx += p.sx * dt; p.ry += p.sy * dt;
        if (p.y < 0.05) { p.y = 0.05; p.vy = 0; p.sx = p.sy = 0; }
        o.position.set(p.x, p.y, p.z); o.rotation.set(p.rx, p.ry, 0); o.updateMatrix();
        cf.mesh.setMatrixAt(i, o.matrix);
      });
      cf.mesh.instanceMatrix.needsUpdate = true;
    }

    if (active) {
      this.adaptResolution(now);
      this.updateBadges();
      const r = this.renderer;
      let box = null;
      if (this.partial && !this.needFull) {
        for (const q of rects) {
          if (!box) box = { x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1 };
          else { box.x0 = Math.min(box.x0, q.x0); box.y0 = Math.min(box.y0, q.y0); box.x1 = Math.max(box.x1, q.x1); box.y1 = Math.max(box.y1, q.y1); }
        }
        if (box) {
          box.x0 = Math.max(0, Math.floor(box.x0) - 3); box.y0 = Math.max(0, Math.floor(box.y0) - 3);
          box.x1 = Math.min(this.width, Math.ceil(box.x1) + 3); box.y1 = Math.min(this.height, Math.ceil(box.y1) + 3);
          if (box.x1 <= box.x0 || box.y1 <= box.y0) box = 'none';
          else if ((box.x1 - box.x0) * (box.y1 - box.y0) > this.width * this.height * 0.6) box = null;
        } else box = 'none';
      }
      if (box === 'none') { /* nothing on the table changed */ }
      else if (box) {
        r.setScissorTest(true);
        r.setScissor(box.x0, this.height - box.y1, box.x1 - box.x0, box.y1 - box.y0);
        r.clear();
        r.render(this.scene, this.camera);
        r.clearDepth();
        r.render(this.top, this.camera);
        r.setScissorTest(false);
      } else {
        r.clear();
        r.render(this.scene, this.camera);
        r.clearDepth();
        r.render(this.top, this.camera);
        this.needFull = false;
      }
    }
    void m4;
  }
}

export function detectSoftwareGL() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software/i.test(name);
  } catch {
    return false;
  }
}

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}
