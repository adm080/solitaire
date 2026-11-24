import { initShell, $, $$, fmt, openDailyBonus, offerRefill, refillText, toast } from '../site/shell.js';
import { profile, onProfile, dailyAvailable, dailyBonusAmount, nextDailyStreak, levelInfo, STAKES, stakeUnlocked, refillAvailable, REFILL_COINS } from '../site/profile.js';
import { GAMES } from '../games/index.js';
import { store } from '../site/store.js';

initShell();
const root = document.body.dataset.root;

function render() {
  const P = profile();
  $$('.bank-num').forEach((el) => { el.textContent = fmt(P.coins); });
  const li = levelInfo();
  const lv = $('.lvl-line');
  if (lv) lv.textContent = `Level ${li.level} · ${fmt(li.into)}/${fmt(li.need)} XP to level ${li.level + 1}`;
  const cb = $('.claim-btn');
  if (cb) {
    const avail = dailyAvailable();
    cb.textContent = avail ? `Collect ${fmt(dailyBonusAmount(nextDailyStreak()))} bonus coins` : 'Bonus collected today';
    cb.classList.toggle('gold', avail);
  }
  const rb = $('.refill-btn');
  if (rb) {
    const can = refillAvailable(52);
    rb.disabled = !can;
    rb.textContent = can ? `Top up to ${fmt(REFILL_COINS)} coins` : P.coins >= 52 ? 'You have enough to play' : `Next refill in ${refillText()}`;
    rb.classList.toggle('gold', can);
  }
  for (const card of $$('.table-card')) {
    const id = card.dataset.game, g = GAMES[id];
    const cur = store.get('stake:' + id, 'std');
    card.querySelector('.stakes').innerHTML = STAKES.map((s) => {
      const ok = stakeUnlocked(s);
      const bi = g.defaults.buyIn * s.mult, po = g.defaults.payout * s.mult;
      const afford = P.coins >= bi;
      return `<div class="stake-row ${ok ? '' : 'locked'}"><div><b>${s.name} <span class="muted">${s.mult}×</span></b><small>${ok ? `Buy in ${fmt(bi)} · pays ${fmt(po)} per card` : `Unlocks at level ${s.level}`}</small></div>
        <button class="btn ${ok && afford ? 'gold' : ''}" data-stake="${s.id}" data-game="${id}" ${ok ? '' : 'disabled'}>${ok ? (afford ? (cur === s.id ? 'Play ▸' : 'Sit down') : 'Need coins') : '🔒'}</button></div>`;
    }).join('');
  }
}
render();
onProfile(render);
$('.claim-btn')?.addEventListener('click', openDailyBonus);
$('.refill-btn')?.addEventListener('click', () => { if (!offerRefill(52)) toast('You still have enough coins to buy in.'); });
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-stake]');
  if (!b) return;
  const g = GAMES[b.dataset.game];
  const s = STAKES.find((x) => x.id === b.dataset.stake);
  if (profile().coins < g.defaults.buyIn * s.mult) {
    if (!offerRefill(g.defaults.buyIn * s.mult)) toast(dailyAvailable() ? 'Collect your daily bonus to top up your bankroll.' : `Not enough coins for this table yet. Win regular games to earn more.`, { kind: 'warn' });
    return;
  }
  store.set('stake:' + b.dataset.game, b.dataset.stake);
  // a saved game at a different stake would be resumed; start fresh at the chosen table
  const saved = store.get('cur:' + b.dataset.game);
  if (saved && (saved.opts?.stake || 1) !== s.mult) store.remove('cur:' + b.dataset.game);
  location.href = `${root}games/${b.dataset.game}/`;
});
