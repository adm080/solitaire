// Minimal Chrome DevTools Protocol driver for performance checks (no dependencies; Node 22+ has a global
// WebSocket). It starts a private headless Chrome, with or without a GPU, and sends real input events.
// Set CHROME to the browser binary if it is not in the usual place.
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium',
];
const CHROME = process.env.CHROME || CANDIDATES.find((p) => existsSync(p)) || 'chrome';
let seq = 0;

export async function launch({ gpu = true, width = 1280, height = 800, extra = [], affinity = 0 } = {}) {
  const dir = join(tmpdir(), `solitaire-perf-${process.pid}-${++seq}`);
  mkdirSync(dir, { recursive: true });
  const args = [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check',
    `--window-size=${width},${height}`, '--hide-scrollbars', '--mute-audio', '--disable-extensions', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    ...(gpu ? ['--ignore-gpu-blocklist', '--enable-gpu'] : ['--disable-gpu', '--enable-unsafe-swiftshader']),
    ...extra, 'about:blank',
  ];
  const proc = spawn(CHROME, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const to = setTimeout(() => reject(new Error('chrome did not start: ' + buf.slice(-400))), 20000);
    proc.stderr.on('data', (d) => {
      buf += d.toString();
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(to); resolve(m[1]); }
    });
    proc.on('exit', (c) => reject(new Error('chrome exited ' + c + ' ' + buf.slice(-400))));
  });
  // limit every process of this browser to a few cores: simulates a weak CPU, including for software
  // rendering (Windows only; `affinity` is a bit mask, 3 = two cores)
  const pin = () => {
    if (!affinity || process.platform !== 'win32') return;
    const tag = dir.split(/[\\/]/).pop();
    execFileSync('powershell.exe', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*${tag}*' } | ForEach-Object { try { (Get-Process -Id $_.ProcessId).ProcessorAffinity = ${affinity} } catch {} }`], { stdio: 'ignore' });
  };
  pin();
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`)); else p.resolve(msg.result);
    } else if (msg.method) for (const l of listeners) l(msg);
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject, method });
    ws.send(JSON.stringify({ id: mid, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (method, params) => send(method, params, sessionId);
  await S('Page.enable'); await S('Runtime.enable');
  pin();
  const logs = [];
  listeners.push((m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.consoleAPICalled') logs.push(`[${m.params.type}] ` + m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    if (m.method === 'Runtime.exceptionThrown') logs.push('[exception] ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  });
  const page = {
    S, logs,
    async metrics({ w = width, h = height, dpr = 1, mobile = false } = {}) {
      await S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile });
      if (mobile) await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    },
    cpu(rate) { return S('Emulation.setCPUThrottlingRate', { rate }); },
    pin,
    async goto(url, waitMs = 0) {
      const loaded = new Promise((res) => { const l = (m) => { if (m.method === 'Page.loadEventFired' && m.sessionId === sessionId) { listeners.splice(listeners.indexOf(l), 1); res(); } }; listeners.push(l); });
      await S('Page.navigate', { url });
      await loaded;
      if (waitMs) await sleep(waitMs);
    },
    async eval(expression) {
      const r = await S('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      return r.result.value;
    },
    async shot(file, clip) {
      const r = await S('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
      writeFileSync(file, Buffer.from(r.data, 'base64'));
      return file;
    },
    mouse(type, x, y, extra = {}) { return S('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !extra.buttons ? 'none' : 'left', buttons: extra.buttons ?? (type === 'mousePressed' ? 1 : 0), clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'mouse', ...extra }); },
    touch(type, pts) { return S('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i, radiusX: 6, radiusY: 6, force: 1 })) }); },
    async click(x, y) { await page.mouse('mouseMoved', x, y); await page.mouse('mousePressed', x, y); await page.mouse('mouseReleased', x, y); },
    async tap(x, y) { await page.touch('touchStart', [{ x, y }]); await sleep(30); await page.touch('touchEnd', []); },
    async close() {
      try { await send('Browser.close'); } catch { /* ignore */ }
      await sleep(300);
      try { proc.kill(); } catch { /* ignore */ }
      await sleep(200);
      try { rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
    },
  };
  return page;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Script injected into the page: records rAF frame gaps and time spent inside rAF callbacks. */
export const PROBE = `(() => {
  if (window.__probe) return;
  const P = window.__probe = { gaps: [], cost: [], on: false, last: 0, acc: 0 };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => { const s = performance.now(); try { cb(t); } finally { P.acc += performance.now() - s; } });
  const tick = (t) => { if (P.on) { if (P.last) { P.gaps.push(t - P.last); P.cost.push(P.acc); } P.last = t; } P.acc = 0; raf(tick); };
  raf(tick);
  P.start = () => { P.gaps = []; P.cost = []; P.last = 0; P.on = true; };
  P.stop = () => {
    P.on = false;
    const g = P.gaps.slice().sort((a, b) => a - b), n = g.length || 1;
    const sum = g.reduce((a, b) => a + b, 0);
    const c = P.cost.slice().sort((a, b) => a - b);
    return { frames: g.length, fps: +(1000 * g.length / (sum || 1)).toFixed(1), p50: +(g[Math.floor(n * 0.5)] || 0).toFixed(1), p95: +(g[Math.floor(n * 0.95)] || 0).toFixed(1), max: +(g[n - 1] || 0).toFixed(1),
      over20: g.filter((x) => x > 20).length, over34: g.filter((x) => x > 34).length, jsAvg: +(c.reduce((a, b) => a + b, 0) / (c.length || 1)).toFixed(2), jsP95: +(c[Math.floor(c.length * 0.95)] || 0).toFixed(2) };
  };
})()`;
