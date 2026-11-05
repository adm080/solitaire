// Pairing & building-to-waste games: Pyramid, TriPeaks, Golf, Aces Up — plus their Vegas coin tables.
import { defineGame, dealRest, MOVE } from '../engine/core.js';
import { CH, PITCH, colX, rowWidth, fillHeight, bounds, tabPile, stackPile } from '../engine/layout.js';

const TOP = CH / 2;

// ---------------------------------------------------------------- Pyramid
const PYR_DX = 1.12, PYR_DY = 0.62;

const pyramidBase = {
  family: 'pyramid',
  tapSelect: true,
  autoCollect: false,
  autoFlip: false,
  foundTakeback: false,
  winnableCheck: true,
  symmetricTabs: false,
  defaults: { passes: 3, draw: 1 },
  hud: ['moves', 'time', 'score', 'stock', 'passes'],
  piles() {
    const piles = [];
    for (let r = 0; r < 7; r++) for (let k = 0; k <= r; k++) {
      const covers = r < 6 ? [slotIndex(r + 1, k), slotIndex(r + 1, k + 1)] : null;
      piles.push({ kind: 'slot', covers });
    }
    piles.push({ kind: 'stock' }, { kind: 'waste' }, { kind: 'found', accept: 'custom', locked: true });
    return piles;
  },
  layout(o, aspect) {
    const pw = 6 * PYR_DX + 1;
    if (aspect < 1.05) {
      // portrait: stock, waste and discard in a row under the pyramid
      const width = pw;
      const py = 6 * PYR_DY + CH;
      const h = fillHeight(width, aspect, py + CH + 0.6, 12);
      const piles = [];
      const cx = width / 2;
      for (let r = 0; r < 7; r++) for (let k = 0; k <= r; k++) piles.push({ x: cx + (k - r / 2) * PYR_DX, y: TOP + r * PYR_DY, fan: 'none', z: r * 0.03 });
      const by = Math.min(h - CH / 2, py + 0.5 + CH / 2);
      piles.push(stackPile(cx - 2 * PITCH, by, { badge: 'count', label: 'stock' }));
      piles.push(stackPile(cx - PITCH, by, { label: 'waste', badge: 'count' }));
      piles.push(stackPile(cx + 2 * PITCH, by, { label: 'discard', badge: 'count' }));
      return { piles, bounds: bounds(0, 0, width, h) };
    }
    const side = PITCH + 0.5;
    const width = pw + 2 * side;
    const h = fillHeight(width, aspect, 6 * PYR_DY + CH + 0.2, 7.6);
    const piles = [];
    const cx = width / 2;
    for (let r = 0; r < 7; r++) for (let k = 0; k <= r; k++) piles.push({ x: cx + (k - r / 2) * PYR_DX, y: TOP + r * PYR_DY, fan: 'none', z: r * 0.03 });
    piles.push(stackPile(0.5, TOP, { badge: 'count', label: 'stock' }));
    piles.push(stackPile(0.5, TOP + CH + 0.6, { label: 'waste', badge: 'count' }));
    piles.push(stackPile(width - 0.5, TOP, { label: 'discard', badge: 'count' }));
    return { piles, bounds: bounds(0, 0, width, h) };
  },
  deal(st, deck) {
    for (const s of st.ix.slot) { const c = deck.pop(); st.p[s].push(c); st.up[c] = 1; }
    dealRest(st, deck, st.ix.stock[0], false);
  },
  canDrag(st, pi, ci) {
    const k = st.specs[pi].kind;
    if (k === 'slot') return ci === st.p[pi].length - 1 && this.isFree(st, pi);
    if (k === 'waste') return ci === st.p[pi].length - 1;
    return false;
  },
  available(st, pi) {
    const pile = st.p[pi];
    if (!pile.length) return false;
    const k = st.specs[pi].kind;
    return k === 'waste' || (k === 'slot' && this.isFree(st, pi));
  },
  canDrop(st, from, ci, to) {
    if (from === to) return false;
    const c = st.cards[st.p[from][ci]];
    const tk = st.specs[to].kind;
    if (tk === 'found') return c.rank === 13;
    if (!this.available(st, to)) return false;
    // a card cannot pair with the card that covers it, but covered cards are never available anyway
    const t = st.cards[st.p[to][st.p[to].length - 1]];
    return c.rank + t.rank === 13;
  },
  transfer(st, from, ci, to, ev) {
    const discard = st.ix.found[0];
    const a = st.p[from].pop();
    if (st.specs[to].kind === 'found') { st.p[discard].push(a); ev.removed = 1; return [a]; }
    const b = st.p[to].pop();
    st.p[discard].push(b, a);
    ev.removed = 2;
    ev.pair = true;
    ev.toFound = true;
    return [a, b];
  },
  isWon(st) { return st.ix.slot.every((s) => !st.p[s].length); },
  progress(st) { return st.ix.slot.filter((s) => !st.p[s].length).length / 28; },
  score(st, m, ev) {
    if (!ev.removed) return;
    const pyr = (ev.cards || []).length;
    if (st.def.scoring === 'vegas') {
      const pay = (st.o.payout ?? 5) * ev.removed;
      st.v.score += pay; st.v.earned += pay;
      if (this.isWon(st)) { const bonus = (st.o.payout ?? 5) * 10; st.v.score += bonus; st.v.earned += bonus; }
    } else {
      st.v.score += 5 * ev.removed;
      if (this.isWon(st)) st.v.score += 250;
    }
    void pyr;
  },
  moveScore(st, m) {
    if (m.t === 's') return -5;
    let s = 0;
    const fk = st.specs[m.f].kind, tk = st.specs[m.to].kind;
    if (fk === 'slot') s += 30 + (st.specs[m.f].covers ? 0 : 0);
    if (tk === 'slot') s += 30;
    // prefer clearing rows near the top (they unlock most)
    return s + (fk === 'slot' ? 28 - m.f : 0) / 4 + (tk === 'slot' ? 28 - m.to : 0) / 4;
  },
  tapScore(st, f, ci, t, sc) { return st.specs[t].kind === 'found' ? 200 : sc; },
  keyExtra(st) { return st.v.pass; },
};

function slotIndex(r, k) { return (r * (r + 1)) / 2 + k; }

const pyramidInfo = {
  tagline: 'Pair cards that add up to 13 and dismantle the pyramid.',
  about: 'Pyramid lays out 28 cards in a seven-row triangle. Remove pairs of uncovered cards whose ranks add up to 13 — Jacks count 11, Queens 12, and Kings 13 so they are removed on their own. Clear the whole pyramid to win.',
  rules: ['Pairs adding to 13 are removed: A+Q, 2+J, 3+10, 4+9, 5+8, 6+7.', 'Kings are removed by themselves.', 'A card is available when no cards overlap it.', 'Tap the stock to turn a card onto the waste; its top card can be paired too.', 'You can go through the stock three times.'],
  tips: ['Drag one card onto its partner, or tap one card and then the other.', 'Work on the parts of the pyramid that unlock the most cards.', 'Before recycling, check whether a stock card could pair with a waste card.'],
};

export const pyramid = defineGame({ ...pyramidBase, id: 'pyramid', name: 'Pyramid Solitaire', short: 'Pyramid', difficulty: 3, minutes: 5, info: pyramidInfo });
export const vegasPyramid = defineGame({
  ...pyramidBase,
  id: 'vegas-pyramid',
  name: 'Vegas Pyramid',
  short: 'Vegas Pyramid',
  scoring: 'vegas',
  vegas: true,
  defaults: { passes: 3, draw: 1, buyIn: 52, payout: 2 },
  difficulty: 3,
  minutes: 5,
  hud: ['coins', 'time', 'moves', 'stock', 'passes'],
  info: { ...pyramidInfo, tagline: 'Pyramid for coins: every card you remove pays out.', about: 'Vegas Pyramid is played for coins. Buy in for 52 coins, then earn 2 coins for every card you remove (Kings and pairs alike). Clear the pyramid and collect a 20-coin bonus on top. High-roller tables multiply the stakes.' },
});

// ---------------------------------------------------------------- TriPeaks
// rows: 3 peaks (3), 6, 9, 10
const TP = (() => {
  const pos = [];
  for (let p = 0; p < 3; p++) pos.push({ r: 0, x: 1.5 + 3 * p });
  for (let p = 0; p < 3; p++) for (let q = 0; q < 2; q++) pos.push({ r: 1, x: 1 + 3 * p + q });
  for (let j = 0; j < 9; j++) pos.push({ r: 2, x: j + 0.5 });
  for (let j = 0; j < 10; j++) pos.push({ r: 3, x: j });
  const idx = (r, x) => pos.findIndex((p) => p.r === r && Math.abs(p.x - x) < 1e-6);
  const covers = pos.map((p) => (p.r === 3 ? null : [idx(p.r + 1, p.x - 0.5), idx(p.r + 1, p.x + 0.5)].filter((i) => i >= 0)));
  return { pos, covers };
})();

const peaksBase = {
  family: 'peaks',
  autoCollect: false,
  autoFlip: true,
  foundTakeback: false,
  symmetricTabs: false,
  hud: ['moves', 'time', 'score', 'stock', 'streak'],
  piles() {
    const piles = TP.covers.map((c) => ({ kind: 'slot', covers: c }));
    piles.push({ kind: 'stock' }, { kind: 'waste', build: 'updown', wrap: true, from: ['slot'] });
    return piles;
  },
  layout(o, aspect) {
    const dx = 1.08, dy = 0.58;
    const width = 9 * dx + 1;
    const h = fillHeight(width, aspect, 3 * dy + CH + 0.5 + CH + 0.2, 7.2);
    const piles = TP.pos.map((p) => ({ x: 0.5 + p.x * dx, y: TOP + p.r * dy, fan: 'none', z: p.r * 0.03 }));
    const by = Math.max(TOP + 3 * dy + CH + 0.45, h - CH / 2);
    piles.push(stackPile(width / 2 - 1.6, by, { badge: 'count', label: 'stock', fan: 'left', fu: 0.06, fd: 0.06 }));
    piles.push(stackPile(width / 2 + 0.2, by, { label: 'waste', badge: 'count' }));
    return { piles, bounds: bounds(0, 0, width, Math.max(h, by + CH / 2)) };
  },
  deal(st, deck) {
    st.ix.slot.forEach((s, i) => { const c = deck.pop(); st.p[s].push(c); st.up[c] = TP.pos[i].r === 3 ? 1 : 0; });
    const w = deck.pop(); st.p[st.ix.waste[0]].push(w); st.up[w] = 1;
    dealRest(st, deck, st.ix.stock[0], false);
  },
  vars() { return { streak: 0, best: 0 }; },
  canStock(st) { return st.p[st.ix.stock[0]].length > 0; },
  stockBlocked(st) { return st.p[st.ix.stock[0]].length ? '' : 'The stock is empty.'; },
  stock(st, ev) {
    const s = st.p[st.ix.stock[0]];
    if (!s.length) return false;
    const c = s.pop(); st.up[c] = 1; st.p[st.ix.waste[0]].push(c);
    ev.dealt = 1;
    return true;
  },
  isWon(st) { return st.ix.slot.every((s) => !st.p[s].length); },
  progress(st) { return st.ix.slot.filter((s) => !st.p[s].length).length / st.ix.slot.length; },
  score(st, m, ev) {
    const v = st.v;
    if (m.t === 's') { v.streak = 0; if (st.def.scoring !== 'vegas') v.score = Math.max(0, v.score - 5); return; }
    if (m.t !== MOVE) return;
    v.streak++;
    v.best = Math.max(v.best, v.streak);
    let gain = v.streak;
    // peak bonuses
    if (TP.pos[m.f]?.r === 0) {
      const cleared = [0, 1, 2].filter((i) => !st.p[i].length).length;
      gain += cleared === 3 ? 30 : 15;
      ev.peak = true;
    }
    if (st.def.scoring === 'vegas') {
      const mul = st.o.payout ?? 1;
      gain *= mul;
      v.earned += gain;
      v.score += gain;
      if (this.isWon(st)) { const bonus = st.p[st.ix.stock[0]].length * 2 * mul; v.earned += bonus; v.score += bonus; }
    } else {
      v.score += gain;
      if (this.isWon(st)) v.score += st.p[st.ix.stock[0]].length * 5;
    }
  },
  moveScore(st, m) {
    if (m.t === 's') return -10;
    // prefer cards that uncover face-down cards and continue the longest chain
    let s = 20;
    const cov = TP.covers;
    for (let i = 0; i < cov.length; i++) if (cov[i] && cov[i].includes(m.f) && st.p[i].length && !st.up[st.p[i][0]]) s += 10;
    return s;
  },
  tapScore(st, f, ci, t, sc) { return sc; },
};

const peaksInfo = {
  tagline: 'Clear three peaks by playing cards one higher or one lower than the waste.',
  about: 'TriPeaks deals 28 cards into three overlapping peaks. Move any uncovered card to the waste if it is one rank higher or lower than the waste card — Aces and Kings wrap around. Long chains score big. When you run out of plays, turn a new card from the stock.',
  rules: ['Play an uncovered card to the waste if it is one higher or one lower (any suit).', 'Kings and Aces connect, so a chain can wrap around.', 'Cards turn face up when nothing covers them.', 'Tap the stock to turn a new waste card — this ends your current chain.', 'Clear all three peaks to win.'],
  tips: ['Look ahead: choose the card that keeps the chain going longest.', 'Prioritise cards that uncover face-down cards.', 'Every card in a chain is worth more than the one before.'],
};

export const tripeaks = defineGame({ ...peaksBase, id: 'tripeaks', name: 'TriPeaks Solitaire', short: 'TriPeaks', difficulty: 2, minutes: 4, info: peaksInfo });
export const vegasTripeaks = defineGame({
  ...peaksBase,
  id: 'vegas-tripeaks',
  name: 'Vegas TriPeaks',
  short: 'Vegas TriPeaks',
  scoring: 'vegas',
  vegas: true,
  defaults: { buyIn: 52, payout: 1 },
  difficulty: 2,
  minutes: 4,
  vars() { return { streak: 0, best: 0, score: 0 }; },
  hud: ['coins', 'time', 'streak', 'stock', 'moves'],
  info: { ...peaksInfo, tagline: 'TriPeaks for coins — chains pay more with every card.', about: 'Vegas TriPeaks costs 52 coins per deal. Each card you play pays its position in the current chain — the 1st card pays 1, the 2nd pays 2, the 10th pays 10. Clearing a peak pays a 15-coin bonus (30 for the last one), and leftover stock cards pay 2 each when you clear the board.' },
});

// ---------------------------------------------------------------- Golf
const golfBase = {
  family: 'peaks',
  autoCollect: false,
  autoFlip: false,
  foundTakeback: false,
  hud: ['moves', 'time', 'score', 'stock', 'streak'],
  piles(o) {
    const piles = [];
    for (let k = 0; k < 7; k++) piles.push({ kind: 'tab', build: 'none', accept: 'none', empty: 'none' });
    piles.push({ kind: 'stock' }, { kind: 'waste', build: 'updown', wrap: !!o.wrap, from: ['tab'] });
    return piles;
  },
  layout(o, aspect) {
    const width = rowWidth(7);
    const h = fillHeight(width, aspect, 6.4, 8);
    const piles = [];
    const by = h - CH / 2;
    for (let k = 0; k < 7; k++) piles.push(tabPile(colX(k), TOP, { label: '', yMax: by - CH - 0.25, fu: 0.42 }));
    piles.push(stackPile(colX(1.5), by, { badge: 'count', label: 'stock', fan: 'left', fu: 0.05, fd: 0.05 }));
    piles.push({ x: colX(3), y: by, fan: 'right', fu: 0.16, show: 6, label: 'waste' });
    return { piles, bounds: bounds(0, 0, width, h) };
  },
  deal(st, deck) {
    for (let r = 0; r < 5; r++) for (const t of st.ix.tab) { const c = deck.pop(); st.p[t].push(c); st.up[c] = 1; }
    const w = deck.pop(); st.p[st.ix.waste[0]].push(w); st.up[w] = 1;
    dealRest(st, deck, st.ix.stock[0], false);
  },
  vars() { return { streak: 0, best: 0 }; },
  canStock(st) { return st.p[st.ix.stock[0]].length > 0; },
  stockBlocked(st) { return st.p[st.ix.stock[0]].length ? '' : 'The stock is empty.'; },
  stock(st, ev) {
    const s = st.p[st.ix.stock[0]];
    if (!s.length) return false;
    const c = s.pop(); st.up[c] = 1; st.p[st.ix.waste[0]].push(c);
    ev.dealt = 1;
    return true;
  },
  canDrag(st, pi, ci) { return st.specs[pi].kind === 'tab' && ci === st.p[pi].length - 1; },
  isWon(st) { return st.ix.tab.every((t) => !st.p[t].length); },
  progress(st) { let n = 0; for (const t of st.ix.tab) n += st.p[t].length; return 1 - n / 35; },
  score(st, m, ev) {
    const v = st.v;
    if (m.t === 's') { v.streak = 0; return; }
    if (m.t !== MOVE) return;
    v.streak++;
    v.best = Math.max(v.best, v.streak);
    if (st.def.scoring === 'vegas') {
      const pay = (st.o.payout ?? 3);
      let gain = pay;
      if (this.isWon(st)) gain += st.p[st.ix.stock[0]].length * pay * 2;
      v.earned += gain; v.score += gain;
    } else {
      v.score += 1 + (v.streak > 3 ? 1 : 0);
      if (this.isWon(st)) v.score += 10 * st.p[st.ix.stock[0]].length + 20;
    }
  },
  moveScore(st, m) {
    if (m.t === 's') return -10;
    // prefer columns with many cards remaining
    return 10 + st.p[m.f].length;
  },
};

const golfInfo = {
  tagline: 'Play every column card to the waste, one rank up or down at a time.',
  about: 'Golf deals seven columns of five face-up cards. Move the top card of any column to the waste if it is one rank higher or lower than the waste card, regardless of suit. Turn the stock when you get stuck. Clear all 35 tableau cards to win — like golf, fewer cards left is better.',
  rules: ['Move a column’s top card to the waste if it is one higher or lower (any suit).', 'Aces and Kings do not connect.', 'Tap the stock to put a new card on the waste.', 'Clear all seven columns to win.'],
  tips: ['Plan the longest chain you can before tapping the stock.', 'Columns with many cards left need the most attention.'],
};

export const golf = defineGame({ ...golfBase, id: 'golf', name: 'Golf Solitaire', short: 'Golf', difficulty: 3, minutes: 4, info: golfInfo });
export const vegasGolf = defineGame({
  ...golfBase,
  id: 'vegas-golf',
  name: 'Vegas Golf',
  short: 'Vegas Golf',
  scoring: 'vegas',
  vegas: true,
  defaults: { buyIn: 52, payout: 3 },
  difficulty: 3,
  minutes: 4,
  hud: ['coins', 'time', 'streak', 'stock', 'moves'],
  info: { ...golfInfo, tagline: 'Golf for coins — 3 coins for every card, double for unused stock.', about: 'Vegas Golf costs 52 coins per deal and pays 3 coins for every card you clear from the columns. Clear the whole board and every card left in the stock pays double. With 35 cards on the table, a clean round is a big win.' },
});

// ---------------------------------------------------------------- Aces Up
export const acesUp = defineGame({
  family: 'peaks',
  id: 'aces-up',
  name: 'Aces Up',
  autoCollect: false,
  short: 'Aces Up',
  autoFlip: false,
  foundTakeback: false,
  symmetricTabs: false,
  difficulty: 3,
  minutes: 4,
  hud: ['moves', 'time', 'score', 'stock'],
  piles() {
    const piles = [{ kind: 'stock' }];
    for (let k = 0; k < 4; k++) piles.push({ kind: 'tab', build: 'none', empty: 'any' });
    piles.push({ kind: 'found', accept: 'custom', locked: true });
    return piles;
  },
  layout(o, aspect) {
    const width = rowWidth(6) + 0.4;
    const h = fillHeight(width, aspect, 6.4, 9);
    const piles = [stackPile(colX(0), TOP, { badge: 'count', label: 'stock' })];
    for (let k = 0; k < 4; k++) piles.push(tabPile(colX(1 + k, 0.2), TOP, { label: '', fu: 0.4 }));
    piles.push(stackPile(colX(5, 0.4), TOP, { label: 'discard', badge: 'count' }));
    return { piles, bounds: bounds(0, 0, width, h) };
  },
  deal(st, deck) {
    for (const t of st.ix.tab) { const c = deck.pop(); st.p[t].push(c); st.up[c] = 1; }
    dealRest(st, deck, st.ix.stock[0], false);
  },
  canDrag(st, pi, ci) { return st.specs[pi].kind === 'tab' && ci === st.p[pi].length - 1; },
  canDrop(st, from, ci, to) {
    if (from === to) return false;
    const tk = st.specs[to].kind;
    if (tk === 'tab') return !st.p[to].length;
    if (tk !== 'found') return false;
    const c = st.cards[st.p[from][ci]];
    if (c.rank === 1) return false;
    for (const t of st.ix.tab) {
      if (t === from) continue;
      const pile = st.p[t];
      if (!pile.length) continue;
      const o = st.cards[pile[pile.length - 1]];
      if (o.suit === c.suit && (o.rank === 1 || o.rank > c.rank)) return true;
    }
    return false;
  },
  canStock(st) { return st.p[st.ix.stock[0]].length > 0; },
  stockBlocked(st) { return st.p[st.ix.stock[0]].length ? '' : 'The stock is empty.'; },
  stock(st, ev) {
    const s = st.p[st.ix.stock[0]];
    if (!s.length) return false;
    let n = 0;
    for (const t of st.ix.tab) { if (!s.length) break; const c = s.pop(); st.up[c] = 1; st.p[t].push(c); n++; }
    ev.dealt = n;
    return true;
  },
  isWon(st) { return st.p[st.ix.found[0]].length === 48; },
  progress(st) { return st.p[st.ix.found[0]].length / 48; },
  score(st, m, ev) { if (ev.toFound) st.v.score += 5; },
  moveScore(st, m) {
    if (m.t === 's') return -10;
    if (st.specs[m.to].kind === 'found') return 50;
    // moving an Ace into an empty column is the strongest use of a gap
    const c = st.cards[st.p[m.f][m.i]];
    return (c.rank === 1 ? 30 : 0) + (st.p[m.f].length > 1 ? 10 : -50);
  },
  tapScore(st, f, ci, t, sc) { return st.specs[t].kind === 'found' ? 200 : sc; },
  info: {
    tagline: 'Discard every card except the four Aces.',
    about: 'Aces Up (also called Idiot’s Delight) deals four cards in a row. Whenever two top cards share a suit, discard the lower one — Aces are high. Move any top card into an empty column, and deal four more cards when you are stuck. Win by leaving only the four Aces.',
    rules: ['If two top cards are the same suit, the lower one can be discarded (Aces high).', 'Any top card can be moved into an empty column.', 'Tap the stock to deal one card onto each column.', 'You win when only the four Aces remain.'],
    tips: ['Use empty columns to dig out buried Aces.', 'Do not rush to discard — sometimes keeping a card on top protects a column.'],
  },
});

export default [pyramid, tripeaks, golf, acesUp, vegasPyramid, vegasTripeaks, vegasGolf];
