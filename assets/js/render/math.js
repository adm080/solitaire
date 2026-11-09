// Small maths kit for the card table: easing, springs and the camera that turns table positions
// (card units, y up) into screen pixels and CSS matrices.

export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
export const easeOutCubic = (t) => 1 - (1 - t) * (1 - t) * (1 - t);
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutBack = (t, s = 1.3) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * (t - 1) * (t - 1);
export function hash01(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

/** CSS-style cubic-bezier(x1, y1, x2, y2) easing as a function of t in [0, 1]. */
export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let u = t;
    for (let i = 0; i < 6; i++) {
      const x = ((ax * u + bx) * u + cx) * u - t;
      const d = (3 * ax * u + 2 * bx) * u + cx;
      if (Math.abs(x) < 1e-5 || Math.abs(d) < 1e-6) break;
      u -= x / d;
    }
    return ((ay * u + by) * u + cy) * u;
  };
}

/**
 * Advance a damped spring exactly (closed form), so it behaves the same at 30, 60 or 180 Hz and can never
 * explode on a long frame. `s` is { x, v }; omega is the natural frequency (rad/s), zeta the damping ratio.
 */
export function springStep(s, target, dt, omega, zeta) {
  const x0 = s.x - target, v0 = s.v;
  if (zeta < 1) {
    const wd = omega * Math.sqrt(1 - zeta * zeta), e = Math.exp(-zeta * omega * dt);
    const c = Math.cos(wd * dt), sn = Math.sin(wd * dt);
    const B = (v0 + zeta * omega * x0) / wd;
    s.x = target + e * (x0 * c + B * sn);
    s.v = e * ((B * wd - zeta * omega * x0) * c - (x0 * wd + zeta * omega * B) * sn);
  } else {
    const e = Math.exp(-omega * dt), B = v0 + omega * x0;
    s.x = target + (x0 + B * dt) * e;
    s.v = (B - omega * (x0 + B * dt)) * e;
  }
}

/**
 * Perspective camera orbiting the table centre. World: x right, y up, z towards the player.
 * Everything is expressed directly in CSS pixels of the board element, so one 3 x 4 matrix takes a
 * table point to the screen and the same numbers build the `matrix3d()` of every element.
 */
export class Camera {
  constructor() {
    this.fov = 30 * DEG;
    this.el = 60 * DEG; this.az = 0; this.dist = 20;
    this.W = 100; this.H = 100; this.offX = 0; this.offY = 0;
    this.eye = [0, 1, 0];
    this.r = [1, 0, 0]; this.u = [0, 0, -1]; this.b = [0, 1, 0];
    // rows of the screen matrix: X = mx . p + mx[3], Y = my . p + my[3], W = mw . p + mw[3]; pixel = (X / W, Y / W)
    this.mx = [1, 0, 0, 0]; this.my = [0, 0, 1, 0]; this.mw = [0, 0, 0, 1];
    this.F = 100;
  }
  setSize(W, H) { this.W = W; this.H = H; }
  /** Recompute the matrices after el / az / dist / offsets changed. */
  update() {
    const t = Math.max(0.0001, Math.PI / 2 - this.el), a = this.az, D = this.dist;
    const st = Math.sin(t), ct = Math.cos(t), sa = Math.sin(a), ca = Math.cos(a);
    const b = this.b, r = this.r, u = this.u, e = this.eye;
    b[0] = st * sa; b[1] = ct; b[2] = st * ca;            // from the table towards the eye
    r[0] = ca; r[1] = 0; r[2] = -sa;
    u[0] = b[1] * r[2] - b[2] * r[1]; u[1] = b[2] * r[0] - b[0] * r[2]; u[2] = b[0] * r[1] - b[1] * r[0];
    e[0] = b[0] * D; e[1] = b[1] * D; e[2] = b[2] * D;
    const F = this.F = (this.H / 2) / Math.tan(this.fov / 2);
    const cx = this.W / 2 - this.offX, cy = this.H / 2 - this.offY;
    const be = b[0] * e[0] + b[1] * e[1] + b[2] * e[2];
    const re = r[0] * e[0] + r[1] * e[1] + r[2] * e[2];
    const ue = u[0] * e[0] + u[1] * e[1] + u[2] * e[2];
    const mw = this.mw, mx = this.mx, my = this.my;
    mw[0] = -b[0]; mw[1] = -b[1]; mw[2] = -b[2]; mw[3] = be;
    for (let k = 0; k < 3; k++) { mx[k] = F * r[k] + cx * mw[k]; my[k] = -F * u[k] + cy * mw[k]; }
    mx[3] = -F * re + cx * be; my[3] = F * ue + cy * be;
  }
  /** Table point → screen pixel. */
  project(x, y, z, out = {}) {
    const mx = this.mx, my = this.my, mw = this.mw;
    const w = mw[0] * x + mw[1] * y + mw[2] * z + mw[3];
    out.x = (mx[0] * x + mx[1] * y + mx[2] * z + mx[3]) / w;
    out.y = (my[0] * x + my[1] * y + my[2] * z + my[3]) / w;
    out.w = w;
    return out;
  }
  /** Where the sight line through screen pixel (sx, sy) meets the horizontal plane at height y. */
  hitPlane(sx, sy, y, out = {}) {
    const r = this.r, u = this.u, b = this.b, e = this.eye, F = this.F;
    const px = (sx - (this.W / 2 - this.offX)) / F, py = -(sy - (this.H / 2 - this.offY)) / F;
    const dx = r[0] * px + u[0] * py - b[0], dy = r[1] * px + u[1] * py - b[1], dz = r[2] * px + u[2] * py - b[2];
    const t = dy < -1e-6 ? (y - e[1]) / dy : 1e4;
    out.x = e[0] + dx * t; out.z = e[2] + dz * t;
    return out;
  }
  /** Where a point in the air appears to sit on the plane at height y (along the line of sight). */
  dropPoint(x, y0, z, y, out = {}) {
    const e = this.eye, t = (y - e[1]) / (y0 - e[1]);
    out.x = e[0] + (x - e[0]) * t; out.z = e[2] + (z - e[2]) * t;
    return out;
  }
  /**
   * CSS transform that shows an element as a flat quad in space. The element's top-left corner sits at
   * table point T; one CSS pixel to the right moves by A and one pixel down by B (table units).
   * `transform-origin` must be 0 0.
   */
  css(Tx, Ty, Tz, Ax, Ay, Az, Bx, By, Bz) {
    const mx = this.mx, my = this.my, mw = this.mw;
    const w = 1 / (mw[0] * Tx + mw[1] * Ty + mw[2] * Tz + mw[3]);
    return `matrix3d(${(mx[0] * Ax + mx[1] * Ay + mx[2] * Az) * w},${(my[0] * Ax + my[1] * Ay + my[2] * Az) * w},0,${(mw[0] * Ax + mw[1] * Ay + mw[2] * Az) * w},` +
      `${(mx[0] * Bx + mx[1] * By + mx[2] * Bz) * w},${(my[0] * Bx + my[1] * By + my[2] * Bz) * w},0,${(mw[0] * Bx + mw[1] * By + mw[2] * Bz) * w},0,0,1,0,` +
      `${(mx[0] * Tx + mx[1] * Ty + mx[2] * Tz + mx[3]) * w},${(my[0] * Tx + my[1] * Ty + my[2] * Tz + my[3]) * w},0,1)`;
  }
}
