import { initShell, $, fmt, esc, modal, toast } from '../site/shell.js';
import { allStats, totals, ACHIEVEMENTS, profile, levelInfo, onProfile } from '../site/profile.js';
import { ALL_GAMES } from '../games/index.js';
import { store } from '../site/store.js';

initShell();
const root = document.body.dataset.root;
const fmtTime = (s) => (s === null || s === undefined ? '—' : `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`);
const ICONS = { 'first-win': '🏅', 'win-10': '🎖️', 'win-50': '🦈', 'win-200': '👑', 'streak-3': '🔥', 'streak-10': '⚡', 'explorer-5': '🧭', 'explorer-15': '🍷', 'explorer-30': '🌍', 'daily-1': '📅', 'daily-7': '🗓️', 'bonus-7': '🎁', 'vegas-win': '🎰', 'high-roller': '💎', 'no-undo': '🎯', speedster: '⏱️', 'spider-4': '🕷️', collector: '🛍️' };

function render() {
  const t = totals();
  const P = profile();
  const li = levelInfo();
  $('.stat-tiles').innerHTML = `
    <div class="tile"><small>Games won</small><b>${fmt(t.won)}</b></div>
    <div class="tile"><small>Win rate</small><b>${t.played ? Math.round((t.won / t.played) * 100) : 0}%</b></div>
    <div class="tile"><small>Different games won</small><b>${t.games}/${ALL_GAMES.length}</b></div>
    <div class="tile"><small>Level</small><b>${li.level}</b> <span class="muted small">${fmt(li.into)}/${fmt(li.need)} XP</span></div>`;
  const got = Object.keys(P.achievements).length;
  $('.ach-line').textContent = `${got} of ${ACHIEVEMENTS.length} unlocked`;
  $('.ach-grid').innerHTML = ACHIEVEMENTS.map((a) => `<div class="ach ${P.achievements[a.id] ? 'got' : ''}"><div class="ai">${ICONS[a.id] || '🏆'}</div><div><b>${esc(a.name)}</b><small>${esc(a.desc)} · +${fmt(a.coins)} coins</small></div></div>`).join('');
  const all = allStats();
  const rows = ALL_GAMES.map((g) => ({ g, s: all[g.id] })).filter((x) => x.s && x.s.played).sort((a, b) => b.s.played - a.s.played);
  $('.stats-body').innerHTML = rows.length ? rows.map(({ g, s }) => `<tr><td><a href="${root}games/${g.id}/">${esc(g.short)}</a></td><td>${s.played}</td><td>${s.won}</td><td>${Math.round((s.won / s.played) * 100)}%</td><td>${s.streak}</td><td>${s.bestStreak}</td><td>${fmtTime(s.bestTime)}</td><td>${s.bestMoves ?? '—'}</td></tr>`).join('')
    : `<tr><td colspan="8" class="center muted" style="text-align:center;padding:28px">No games played yet — <a href="${root}games/klondike/">deal a hand of Klondike</a>.</td></tr>`;
}
render();
onProfile(render);
$('.reset-btn').addEventListener('click', () => modal({
  title: 'Reset statistics?',
  body: '<p>This clears your per-game statistics (wins, streaks, best times). Your coins, level and trophies are kept.</p>',
  actions: [{ label: 'Reset stats', cls: 'gold', onClick: () => { store.remove('stats'); render(); toast('Statistics reset.'); } }, { label: 'Cancel' }],
}));
