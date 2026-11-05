import { initShell } from '../site/shell.js';
import { drawAllThumbs } from '../site/thumbs.js';
import { gameStats } from '../site/profile.js';

initShell();
drawAllThumbs();
document.querySelectorAll('.game-card[data-id]').forEach((a) => {
  const s = gameStats(a.dataset.id);
  if (s.won) { const t = document.createElement('span'); t.className = 'gc-won'; t.textContent = `✓ ${s.won} win${s.won > 1 ? 's' : ''}`; a.appendChild(t); }
});
