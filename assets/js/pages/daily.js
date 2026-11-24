import { initShell, $, esc } from '../site/shell.js';
import { dailyHistory, dailyChallengeStreak, onProfile } from '../site/profile.js';
import { GAMES } from '../games/index.js';
import { dailyGame } from '../site/daily.js';
import { dailyKey } from '../engine/rng.js';
import { DAILY_CHALLENGE_BONUS } from '../site/economy.js';

initShell();
const root = document.body.dataset.root;

function render() {
  const today = dailyKey();
  const hist = dailyHistory();
  const g = GAMES[dailyGame(today)];
  $('.today-name').textContent = g.short;
  $('.today-desc').textContent = g.info.tagline;
  $('.today-play').href = `${root}games/${g.id}/?daily=${today}`;
  const done = hist[today];
  $('.today-status').textContent = done ? `✓ Completed today — you earned your ${DAILY_CHALLENGE_BONUS} bonus coins.` : 'Not played yet today.';
  if (done) $('.today-play').textContent = 'Play again';
  const streak = dailyChallengeStreak();
  $('.streak-line').innerHTML = streak ? `🔥 <b>${streak}-day</b> challenge streak` : 'Win today’s deal to start a streak.';

  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth();
  $('.cal-title').textContent = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const first = new Date(y, m, 1);
  const days = new Date(y, m + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  let html = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div class="dow">${d}</div>`).join('');
  for (let k = 0; k < lead; k++) html += '<span class="day blank"></span>';
  for (let d = 1; d <= days; d++) {
    const key = dailyKey(new Date(y, m, d));
    const gid = dailyGame(key);
    const cls = [hist[key] ? 'done' : '', key === today ? 'today' : '', key > today ? 'future' : ''].join(' ');
    if (key > today) html += `<span class="day ${cls}">${d}</span>`;
    else html += `<a class="${cls}" href="${root}games/${gid}/?daily=${key}" title="${esc(GAMES[gid].short)}">${d}</a>`;
  }
  $('.cal').innerHTML = html;
}
render();
onProfile(render);
