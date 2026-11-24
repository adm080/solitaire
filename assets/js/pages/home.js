import { initShell, $, fmt, openDailyBonus, esc } from '../site/shell.js';
import { drawAllThumbs } from '../site/thumbs.js';
import { profile, onProfile, dailyAvailable, dailyBonusAmount, nextDailyStreak, dailyDone, gameStats } from '../site/profile.js';
import { renderCardCanvas } from '../render/cardart.js';
import { GAMES } from '../games/index.js';
import { store } from '../site/store.js';
import { dailyGame } from '../site/daily.js';
import { DAILY_CHALLENGE_BONUS } from '../site/economy.js';

initShell();
drawAllThumbs();
const root = document.body.dataset.root;

// hero card fan
const fan = $('.fan');
if (fan) {
  const cards = [[1, 0], [13, 1], [12, 2], [11, 3], [10, 1]];
  const els = cards.map(([r, s], k) => {
    const c = renderCardCanvas('face', r, s, 300);
    fan.appendChild(c);
    return c;
  });
  const back = renderCardCanvas('back', profile().owned.backs.includes(profileBack()) ? profileBack() : 'royal', 0, 300);
  fan.insertBefore(back, fan.firstChild);
  els.unshift(back);
  const layout = (spread) => els.forEach((c, k) => {
    const n = els.length, t = k - (n - 1) / 2;
    c.style.transform = `translateX(calc(-50% + ${t * 34 * spread}px)) rotate(${t * 9 * spread}deg) translateY(${Math.abs(t) * 6 * spread}px)`;
  });
  layout(0.2);
  requestAnimationFrame(() => setTimeout(() => layout(1), 120));
  fan.addEventListener('pointerenter', () => layout(1.25));
  fan.addEventListener('pointerleave', () => layout(1));
}
function profileBack() { try { return JSON.parse(localStorage.getItem('sl:settings') || '{}').back || 'royal'; } catch { return 'royal'; } }

// bankroll + daily bonus
function renderBank() {
  const P = profile();
  document.querySelectorAll('.bank-num').forEach((el) => { el.textContent = fmt(P.coins); });
  const b = $('.claim-btn');
  if (b) {
    const avail = dailyAvailable();
    b.textContent = avail ? `Collect ${fmt(dailyBonusAmount(nextDailyStreak()))} bonus coins` : 'Bonus collected — see you tomorrow';
    b.classList.toggle('gold', avail);
  }
}
renderBank();
onProfile(renderBank);
$('.claim-btn')?.addEventListener('click', openDailyBonus);

// daily challenge
const dg = GAMES[dailyGame()];
const dn = $('.daily-name');
if (dn && dg) {
  dn.textContent = dg.short;
  $('.daily-desc').textContent = dailyDone() ? 'Completed today — come back tomorrow for a new deal.' : `${dg.info.tagline} Win it for ${DAILY_CHALLENGE_BONUS} bonus coins.`;
  $('.daily-play').href = `${root}games/${dg.id}/?daily=1`;
  if (dailyDone()) $('.daily-play').textContent = 'Play again';
}

// continue playing
const saved = Object.keys(GAMES).map((id) => ({ id, s: store.get('cur:' + id) })).filter((x) => x.s && x.s.started && !x.s.won).sort((a, b) => (b.s.at || 0) - (a.s.at || 0)).slice(0, 6);
if (saved.length) {
  const sec = $('.continue-sec');
  sec.hidden = false;
  const row = $('.continue-row');
  row.innerHTML = saved.map(({ id, s }) => {
    const g = GAMES[id];
    const mins = Math.floor((s.elapsed || 0) / 60);
    return `<a class="game-card" href="${root}games/${id}/"><canvas class="thumb" data-thumb="${id}" width="320" height="200"></canvas><span class="gc-tag">Saved</span><div class="gc-body"><h3>${esc(g.short)}</h3><div class="gc-meta"><span>${s.snap?.v?.moves ?? 0} moves</span><span>${mins} min played</span></div></div></a>`;
  }).join('');
  drawAllThumbs(row);
}

// mark games already won
document.querySelectorAll('.game-card[data-id]').forEach((a) => {
  const s = gameStats(a.dataset.id);
  if (s.won) { const t = document.createElement('span'); t.className = 'gc-won'; t.textContent = `✓ ${s.won} win${s.won > 1 ? 's' : ''}`; a.appendChild(t); }
});
