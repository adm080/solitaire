// Entry point for every /games/<id>/ page.
import { initShell, fmt } from '../site/shell.js';
import { GameController } from '../ui/game.js';
import { gameStats, onProfile } from '../site/profile.js';
import { drawAllThumbs } from '../site/thumbs.js';

initShell();
const root = document.querySelector('.game-root');
const id = root.dataset.game;
const q = new URLSearchParams(location.search);
window.game = new GameController(root, id, { daily: q.get('daily') || null, deal: q.get('deal') || null });

const fmtTime = (s) => (s === null || s === undefined ? '—' : `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`);
function renderMyStats() {
  const el = document.getElementById('my-stats');
  if (!el) return;
  const s = gameStats(id);
  const rate = s.played ? Math.round((s.won / s.played) * 100) + '%' : '—';
  el.innerHTML = `
    <div><small>Played</small><b>${fmt(s.played)}</b></div><div><small>Won</small><b>${fmt(s.won)}</b></div>
    <div><small>Win rate</small><b>${rate}</b></div><div><small>Streak</small><b>${s.streak}${s.bestStreak ? ` <span class="muted small">best ${s.bestStreak}</span>` : ''}</b></div>
    <div><small>Best time</small><b>${fmtTime(s.bestTime)}</b></div><div><small>Fewest moves</small><b>${s.bestMoves ?? '—'}</b></div>`;
}
renderMyStats();
onProfile(() => renderMyStats());
setInterval(renderMyStats, 5000);
drawAllThumbs();

// ?fps=1 — on-screen performance meter, to check smoothness on your own device
if (q.has('fps')) {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:200;padding:6px 10px;border-radius:10px;background:rgba(0,0,0,.75);color:#9fffbf;font:600 12px/1.4 ui-monospace,monospace;pointer-events:none;white-space:pre';
  document.body.appendChild(el);
  let gpu = 'none (no WebGL)';
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    if (gl) gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown';
  } catch { /* ignore */ }
  const times = [];
  let last = performance.now();
  const tick = (now) => { times.push(now - last); last = now; if (times.length > 120) times.shift(); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  setInterval(() => {
    if (!times.length) return;
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    const sorted = times.slice().sort((a, b) => a - b);
    const p95 = sorted[Math.floor(sorted.length * 0.95)];
    const s = window.game.board?.stats?.() || {};
    el.textContent = `${(1000 / avg).toFixed(0)} fps · p95 ${p95.toFixed(0)} ms · stutters ${times.filter((t) => t > 50).length}\nGPU: ${gpu.slice(0, 60)}${s.software ? ' (software)' : ''}\ncards ${s.cardPx} px wide at ×${s.dpr} (native) · ${s.moving} moving · ${(s.frameMs || 0).toFixed(2)} ms per frame`;
  }, 500);
}
