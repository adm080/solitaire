// Frame-rate benchmark for the card table, on a real GPU, on software rendering and on a simulated
// weak machine (software rendering pinned to two cores).
//
//   python -m http.server 8090          (in the repository root)
//   node tools/perf/bench.mjs [base-url] [filter]
//
// Each scenario reports the frame rate seen by the page (requestAnimationFrame gaps), the 95th-percentile
// and worst gap, how many frames took over 20 and 34 ms, and the script time spent per frame.
import { launch, sleep, PROBE } from './cdp.mjs';
const base = process.argv[2] || 'http://localhost:8090';
const filter = process.argv[3] || '';

const CONFIGS = [
  { name: 'gpu-desktop', gpu: true, w: 1920, h: 1080, dpr: 1 },
  { name: 'gpu-phone', gpu: true, w: 390, h: 844, dpr: 3, mobile: true },
  { name: 'soft-desktop', gpu: false, w: 1920, h: 1080, dpr: 1 },
  { name: 'soft-laptop-cpu4x', gpu: false, w: 1366, h: 768, dpr: 1, cpu: 4 },
  { name: 'soft-phone', gpu: false, w: 390, h: 844, dpr: 3, mobile: true },
  { name: 'weak2core-soft-laptop', gpu: false, w: 1366, h: 768, dpr: 1, affinity: 3 },
  { name: 'weak2core-soft-phone', gpu: false, w: 390, h: 844, dpr: 3, mobile: true, affinity: 3 },
].filter((c) => !filter || c.name.includes(filter));

const pileXY = (i) => `(() => { const b = game.board; const p = b.pileScreen(${i}); const r = b.el.getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; })()`;

async function run(cfg) {
  const page = await launch({ gpu: cfg.gpu, width: cfg.w, height: cfg.h, affinity: cfg.affinity || 0 });
  const out = { config: cfg.name, results: [] };
  try {
    await page.metrics(cfg);
    await page.goto(`${base}/games/klondike/?deal=4242`, 2500);
    await page.eval(PROBE);
    page.pin();
    out.gpu = await page.eval(`(() => { try { const c = document.createElement('canvas'); const gl = c.getContext('webgl2') || c.getContext('webgl'); if (!gl) return 'no webgl'; const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; } catch (e) { return 'err ' + e.message; } })()`);
    out.board = await page.eval(`(() => { const b = window.game && game.board; return b ? { lowfx: !!b.lowfx, pr: b.pr ?? null, w: b.width, h: b.height } : null; })()`);
    if (cfg.cpu) await page.cpu(cfg.cpu);
    const sc = async (name, fn) => { await page.eval('__probe.start()'); await fn(); const r = await page.eval('__probe.stop()'); out.results.push({ name, ...r }); };

    await sc('idle', async () => { await sleep(1000); });
    await sc('deal', async () => { await page.eval(`game.newGame({ kind: 'number', seed: '4242' }), 0`); await sleep(2600); });
    await sleep(600);
    // drag the top card of the last tableau column around
    const tab = await page.eval(`game.st.ix.tab[game.st.ix.tab.length - 1]`);
    const p0 = await page.eval(pileXY(tab));
    await sc('drag', async () => {
      const R = Math.min(cfg.w, cfg.h) * 0.28, cx = cfg.w / 2, cy = cfg.h * 0.55;
      const pt = (k) => { const a = k / 30; const e = Math.min(1, k / 20); return { x: p0.x + (cx + Math.cos(a * 2.1) * R - p0.x) * e, y: p0.y + (cy + Math.sin(a * 3.3) * R * 0.6 - p0.y) * e }; };
      if (cfg.mobile) await page.touch('touchStart', [p0]); else { await page.mouse('mouseMoved', p0.x, p0.y); await page.mouse('mousePressed', p0.x, p0.y); }
      const t0 = Date.now();
      for (let k = 1; Date.now() - t0 < 2500; k++) {
        const q = pt((Date.now() - t0) / 8);
        if (cfg.mobile) await page.touch('touchMove', [q]); else await page.mouse('mouseMoved', q.x, q.y, { buttons: 1 });
        await sleep(4);
      }
      if (cfg.mobile) await page.touch('touchEnd', []); else await page.mouse('mouseReleased', cx, cy);
      await sleep(500);
    });
    const stock = await page.eval(`game.st.ix.stock[0]`);
    const ps = await page.eval(pileXY(stock));
    await sc('stock x12', async () => {
      for (let k = 0; k < 12; k++) { if (cfg.mobile) await page.tap(ps.x, ps.y); else await page.click(ps.x, ps.y); await sleep(170); }
      await sleep(400);
    });
    await sc('camera', async () => {
      for (const v of ['low', 'corner', 'top', 'play']) { await page.eval(`game.setView('${v}'), 0`); await sleep(850); }
    });
    await sc('celebrate', async () => { await page.eval(`game.board.celebrate({}), 0`); await sleep(3500); });
    await page.eval(`game.board.clearCelebration(), game.board.sync(game.st, { instant: true }), 0`);
    if (cfg.cpu) await page.cpu(1);
    await page.goto(`${base}/games/spider/?deal=77`, 2500);
    await page.eval(PROBE);
    if (cfg.cpu) await page.cpu(cfg.cpu);
    await sc('spider deal (104)', async () => { await page.eval(`game.newGame({ kind: 'number', seed: '77' }), 0`); await sleep(3200); });
    out.logs = page.logs.filter((l) => /exception|error/i.test(l)).slice(0, 5);
  } catch (e) { out.error = String(e.message || e); out.logs = page.logs.slice(-8); }
  await page.close();
  return out;
}

for (const cfg of CONFIGS) {
  const r = await run(cfg);
  console.log(`\n== ${r.config} :: ${r.gpu} :: board ${JSON.stringify(r.board)}${r.error ? ' :: ERROR ' + r.error : ''}`);
  for (const s of r.results) console.log(`  ${s.name.padEnd(18)} fps ${String(s.fps).padStart(5)}  p50 ${String(s.p50).padStart(5)}  p95 ${String(s.p95).padStart(6)}  max ${String(s.max).padStart(6)}  >20ms ${String(s.over20).padStart(3)}  >34ms ${String(s.over34).padStart(3)}  js ${s.jsAvg}/${s.jsP95} ms  (${s.frames} frames)`);
  if (r.logs?.length) console.log('  logs:', r.logs);
}
