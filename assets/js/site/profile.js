// Player profile: coin wallet, daily bonus, refills, XP & levels, per-game stats, achievements, owned items.
import { store } from './store.js';
import { dailyKey } from '../engine/rng.js';
import { START_COINS, REFILL_COINS, REFILL_HOURS, DAILY_BONUS_BASE, DAILY_BONUS_STEP, DAILY_BONUS_MAX_DAYS, LEVEL_REWARD } from './economy.js';

export { START_COINS, REFILL_COINS, REFILL_HOURS };

const listeners = new Set();
const DEFAULT = () => ({
  coins: START_COINS, xp: 0,
  lastDaily: null, dailyStreak: 0, lastRefill: 0,
  owned: { backs: ['royal', 'crimson'], felts: ['green', 'blue'] },
  achievements: {},
  created: Date.now(),
  lifetimeWon: 0, lifetimeSpent: 0,
});

let P = Object.assign(DEFAULT(), store.get('profile', {}));
const save = () => store.set('profile', P);

function emit(evt) { for (const fn of listeners) try { fn(P, evt); } catch (e) { console.error(e); } }
export function onProfile(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// keep tabs in sync
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'sl:profile' && e.newValue) { try { P = Object.assign(DEFAULT(), JSON.parse(e.newValue)); emit({ type: 'sync' }); } catch { /* ignore */ } }
  });
}

export const profile = () => P;
export const coins = () => P.coins;

export function addCoins(n, reason = '') {
  if (!n) return P.coins;
  P.coins = Math.max(0, Math.round(P.coins + n));
  if (n > 0) P.lifetimeWon += n; else P.lifetimeSpent -= n;
  save();
  emit({ type: 'coins', delta: n, reason });
  return P.coins;
}
export function spendCoins(n, reason = '') {
  if (P.coins < n) return false;
  addCoins(-n, reason);
  return true;
}

// ---------------------------------------------------------------- daily bonus
const dayDiff = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
export function dailyBonusAmount(streak = P.dailyStreak) { return DAILY_BONUS_BASE + DAILY_BONUS_STEP * Math.min(DAILY_BONUS_MAX_DAYS, streak); }
export function dailyAvailable() { return P.lastDaily !== dailyKey(); }
export function nextDailyStreak() {
  if (!P.lastDaily) return 0;
  return dayDiff(P.lastDaily, dailyKey()) === 1 ? P.dailyStreak + 1 : 0;
}
export function claimDaily() {
  if (!dailyAvailable()) return 0;
  const streak = nextDailyStreak();
  const amount = dailyBonusAmount(streak);
  P.dailyStreak = streak;
  P.lastDaily = dailyKey();
  save();
  addCoins(amount, 'daily');
  checkAchievements();
  return amount;
}

// ---------------------------------------------------------------- refills
export function refillAvailable(min = 52) {
  return P.coins < min && Date.now() - P.lastRefill > REFILL_HOURS * 3600e3;
}
export function refillWait() { return Math.max(0, P.lastRefill + REFILL_HOURS * 3600e3 - Date.now()); }
export function claimRefill() {
  if (!refillAvailable(Infinity)) return 0;
  const amount = Math.max(0, REFILL_COINS - P.coins);
  P.lastRefill = Date.now();
  save();
  addCoins(amount, 'refill');
  return amount;
}

// ---------------------------------------------------------------- XP & levels
export const xpForLevel = (lv) => Math.round(120 * Math.pow(lv - 1, 1.5));
export function levelInfo(xp = P.xp) {
  let lv = 1;
  while (xp >= xpForLevel(lv + 1)) lv++;
  const a = xpForLevel(lv), b = xpForLevel(lv + 1);
  return { level: lv, into: xp - a, need: b - a, frac: (xp - a) / (b - a) };
}
export function addXP(n) {
  const before = levelInfo().level;
  P.xp += Math.round(n);
  save();
  const after = levelInfo().level;
  const rewards = [];
  for (let lv = before + 1; lv <= after; lv++) { const r = LEVEL_REWARD * lv; addCoins(r, 'level'); rewards.push({ level: lv, coins: r }); }
  emit({ type: 'xp', levelUps: rewards });
  return rewards;
}

/** Vegas table stakes; higher tables unlock with level. */
export const STAKES = [
  { id: 'std', name: 'Standard table', mult: 1, level: 1 },
  { id: 'high', name: 'High roller', mult: 5, level: 3 },
  { id: 'whale', name: 'Diamond room', mult: 10, level: 7 },
];
export const stakeUnlocked = (s) => levelInfo().level >= s.level;

// ---------------------------------------------------------------- owned items
export function owns(kind, id) { return P.owned[kind]?.includes(id); }
export function buy(kind, id, price) {
  if (owns(kind, id)) return true;
  if (!spendCoins(price, 'shop')) return false;
  P.owned[kind] = [...(P.owned[kind] || []), id];
  save();
  emit({ type: 'owned' });
  checkAchievements();
  return true;
}

// ---------------------------------------------------------------- stats
export function allStats() { return store.get('stats', {}); }
export function gameStats(id) {
  return Object.assign({ played: 0, won: 0, streak: 0, bestStreak: 0, bestTime: null, bestMoves: null, bestScore: null, totalTime: 0 }, allStats()[id] || {});
}
function putStats(id, s) { store.update('stats', (all) => ({ ...(all || {}), [id]: s }), {}); }
export function recordStart(id) {
  const s = gameStats(id);
  s.played++;
  s.lastPlayed = Date.now();
  putStats(id, s);
}
export function recordLoss(id) {
  const s = gameStats(id);
  s.streak = 0;
  putStats(id, s);
}
export function recordWin(id, { time, moves, score }) {
  const s = gameStats(id);
  s.won++;
  s.streak++;
  s.bestStreak = Math.max(s.bestStreak, s.streak);
  const best = { time: s.bestTime === null || time < s.bestTime, moves: s.bestMoves === null || moves < s.bestMoves, score: s.bestScore === null || score > s.bestScore };
  if (best.time) s.bestTime = time;
  if (best.moves) s.bestMoves = moves;
  if (best.score) s.bestScore = score;
  s.totalTime += time;
  putStats(id, s);
  return { stats: s, best };
}
export function totals() {
  const all = allStats();
  let played = 0, won = 0, games = 0, bestStreak = 0;
  for (const s of Object.values(all)) { played += s.played || 0; won += s.won || 0; if (s.won) games++; bestStreak = Math.max(bestStreak, s.bestStreak || 0); }
  return { played, won, games, bestStreak };
}

// ---------------------------------------------------------------- daily challenges
export function dailyDone(key = dailyKey()) { return store.get('daily', {})[key] || null; }
export function markDaily(gameId, key = dailyKey()) {
  store.update('daily', (d) => ({ ...(d || {}), [key]: { gameId, at: Date.now() } }), {});
  checkAchievements();
}
export function dailyHistory() { return store.get('daily', {}); }
export function dailyChallengeStreak() {
  const d = dailyHistory();
  let n = 0;
  const day = new Date();
  if (!d[dailyKey(day)]) day.setDate(day.getDate() - 1);
  while (d[dailyKey(day)]) { n++; day.setDate(day.getDate() - 1); }
  return n;
}

// ---------------------------------------------------------------- achievements
export const ACHIEVEMENTS = [
  { id: 'first-win', name: 'First Victory', desc: 'Win your first game.', coins: 50, test: (t) => t.won >= 1 },
  { id: 'win-10', name: 'Regular', desc: 'Win 10 games.', coins: 100, test: (t) => t.won >= 10 },
  { id: 'win-50', name: 'Card Shark', desc: 'Win 50 games.', coins: 300, test: (t) => t.won >= 50 },
  { id: 'win-200', name: 'Legend of the Felt', desc: 'Win 200 games.', coins: 1200, test: (t) => t.won >= 200 },
  { id: 'streak-3', name: 'Hot Streak', desc: 'Win 3 games of the same kind in a row.', coins: 60, test: (t) => t.bestStreak >= 3 },
  { id: 'streak-10', name: 'Unstoppable', desc: 'Win 10 in a row.', coins: 400, test: (t) => t.bestStreak >= 10 },
  { id: 'explorer-5', name: 'Explorer', desc: 'Win 5 different games.', coins: 120, test: (t) => t.games >= 5 },
  { id: 'explorer-15', name: 'Connoisseur', desc: 'Win 15 different games.', coins: 500, test: (t) => t.games >= 15 },
  { id: 'explorer-30', name: 'Grand Tour', desc: 'Win 30 different games.', coins: 2000, test: (t) => t.games >= 30 },
  { id: 'daily-1', name: 'Daily Player', desc: 'Complete a daily challenge.', coins: 40, test: (t, x) => x.daily >= 1 },
  { id: 'daily-7', name: 'Week of Wins', desc: 'Complete 7 daily challenges.', coins: 250, test: (t, x) => x.daily >= 7 },
  { id: 'bonus-7', name: 'Loyal Regular', desc: 'Claim the daily bonus 7 days in a row.', coins: 150, test: (t, x) => x.p.dailyStreak >= 6 },
  { id: 'vegas-win', name: 'Beat the House', desc: 'Clear a Vegas table.', coins: 80, test: (t, x) => !!x.flags['vegas-win'] },
  { id: 'high-roller', name: 'High Roller', desc: 'Win at a High roller or Diamond room table.', coins: 400, test: (t, x) => !!x.flags['high-roller'] },
  { id: 'no-undo', name: 'No Regrets', desc: 'Win a game without using Undo.', coins: 80, test: (t, x) => !!x.flags['no-undo'] },
  { id: 'speedster', name: 'Speedster', desc: 'Win Klondike in under 3 minutes.', coins: 120, test: (t, x) => !!x.flags.speedster },
  { id: 'spider-4', name: 'Arachnologist', desc: 'Win Spider with four suits.', coins: 600, test: (t, x) => !!x.flags['spider-4'] },
  { id: 'collector', name: 'Collector', desc: 'Buy something in the shop.', coins: 40, test: (t, x) => (x.p.owned.backs.length + x.p.owned.felts.length) > 4 },
];

export function setFlag(f) {
  P.flags = { ...(P.flags || {}), [f]: true };
  save();
}

/** Award any newly earned achievements. Returns the list of new ones. */
export function checkAchievements() {
  const t = totals();
  const x = { p: P, flags: P.flags || {}, daily: Object.keys(dailyHistory()).length };
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (P.achievements[a.id]) continue;
    if (a.test(t, x)) {
      P.achievements[a.id] = Date.now();
      fresh.push(a);
    }
  }
  if (fresh.length) {
    save();
    for (const a of fresh) addCoins(a.coins, 'achievement');
    emit({ type: 'achievements', fresh });
  }
  return fresh;
}

// ---------------------------------------------------------------- settings
// tapToMove and autoCollect are off by default since v1.2.0: the player places every card themselves.
const DEFAULT_SETTINGS = { sound: true, soundPack: null, autoCollect: false, tapToMove: false, tilt: true, bigIndex: false, lowfx: false, showTimer: true, back: 'royal', felt: 'green', leftHanded: false, view: 'play' };
export function settings() { return { ...DEFAULT_SETTINGS, ...store.get('settings', {}) }; }
export function setSetting(k, v) {
  store.update('settings', (s) => ({ ...(s || {}), [k]: v }), {});
  emit({ type: 'settings', key: k, value: v });
}
