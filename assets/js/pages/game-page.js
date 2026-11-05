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
