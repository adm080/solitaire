// Other classics: Canfield, La Belle Lucie, Calculation, Addiction (Gaps), Crescent.
import { defineGame, dealRest, MOVE } from '../engine/core.js';
import { shuffle } from '../engine/rng.js';
import { CH, PITCH, colX, rowWidth, fillHeight, bounds, tabPile, stackPile } from '../engine/layout.js';

const TOP = CH / 2;

// ---------------------------------------------------------------- Canfield
export const canfield = defineGame({
  family: 'klondike',
  id: 'canfield',
  name: 'Canfield',
  short: 'Canfield',
  defaults: { draw: 3 },
  difficulty: 4,
  minutes: 7,
  hud: ['moves', 'time', 'score', 'stock', 'reserve'],
  piles() {
    const piles = [{ kind: 'stock' }, { kind: 'waste' }];
    for (let k = 0; k < 4; k++) piles.push({ kind: 'found', base: 'v', wrap: true });
    piles.push({ kind: 'reserve' });
    for (let k = 0; k < 4; k++) piles.push({ kind: 'tab', build: 'alt-down', seq: 'alt-down', wrap: true, empty: 'any' });
    return piles;
  },
  layout(o, aspect) {
    const width = rowWidth(7);
    const h = fillHeight(width, aspect, 6.6, 14);
    const piles = [stackPile(colX(0), TOP, { badge: 'count', label: 'stock' }), { x: colX(1), y: TOP, fan: 'right', fu: 0.27, show: 3, label: 'waste' }];
    for (let k = 0; k < 4; k++) piles.push(stackPile(colX(3 + k), TOP, { label: 'base' }));
    const ty = TOP + CH + 0.3;
    piles.push({ x: colX(0), y: ty, fan: 'down', fu: 0.12, fd: 0.12, label: 'reserve', badge: 'count' });
    for (let k = 0; k < 4; k++) piles.push(tabPile(colX(3 + k), ty, { label: '' }));
    return { piles, bounds: bounds(0, 0, width, h) };
  },
  vars() { return { base: 1 }; },
  deal(st, deck) {
    const r = st.ix.reserve[0];
    for (let k = 0; k < 13; k++) { const c = deck.pop(); st.p[r].push(c); st.up[c] = k === 12 ? 1 : 0; }
    const b = deck.pop(); st.p[st.ix.found[0]].push(b); st.up[b] = 1; st.v.base = st.cards[b].rank;
    for (const t of st.ix.tab) { const c = deck.pop(); st.p[t].push(c); st.up[c] = 1; }
    dealRest(st, deck, st.ix.stock[0], false);
  },
  after(st, ev) {
    const r = st.ix.reserve[0], res = st.p[r];
    for (const t of st.ix.tab) {
      if (!st.p[t].length && res.length) { const c = res.pop(); st.up[c] = 1; st.p[t].push(c); ev.refill = true; }
    }
    if (res.length && !st.up[res[res.length - 1]]) { st.up[res[res.length - 1]] = 1; ev.flips = (ev.flips || 0) + 1; }
  },
  moveScore(st, m) {
    if (m.t === 's') return -5;
    let s = 0;
    const fk = st.specs[m.f].kind, tk = st.specs[m.to].kind;
    if (tk === 'found') s += 90;
    if (fk === 'reserve') s += 60;
    if (fk === 'waste') s += 20;
    if (fk === 'found') s -= 60;
    if (fk === 'tab' && tk === 'tab' && m.i === 0) s += 10;
    if (fk === 'tab' && tk === 'tab' && m.i > 0) s -= 20;
    return s;
  },
  info: {
    tagline: 'A legendary casino game: thirteen-card reserve, foundations that start anywhere.',
    about: 'Canfield was a casino game in the 1890s — players bought a deck for $50 and were paid $5 for each card they got home. The first foundation card is dealt at random, and that rank becomes the base for all four foundations. Thirteen cards wait in the reserve; empty tableau columns are filled from it automatically.',
    rules: ['Foundations start from the rank of the first card dealt and build up by suit, wrapping from King to Ace.', 'Build the tableau down in alternating colours, wrapping from Ace to King.', 'Empty columns are filled from the reserve; when the reserve is empty, any card may fill them.', 'The stock is turned three cards at a time with unlimited passes.'],
    tips: ['Empty the reserve as fast as you can — it is where games are won or lost.', 'Do not build long tableau runs that block foundation plays.'],
  },
});

// ---------------------------------------------------------------- La Belle Lucie
export const laBelleLucie = defineGame({
  family: 'freecell',
  id: 'la-belle-lucie',
  name: 'La Belle Lucie',
  short: 'La Belle Lucie',
  autoFlip: false,
  difficulty: 3,
  minutes: 7,
  hud: ['moves', 'time', 'score', 'redeals'],
  vars() { return { redeals: 0 }; },
  piles() {
    const piles = [];
    for (let k = 0; k < 4; k++) piles.push({ kind: 'found' });
    for (let k = 0; k < 18; k++) piles.push({ kind: 'tab', build: 'suit-down', empty: 'none' });
    return piles;
  },
  layout(o, aspect) {
    const fanW = 1 + 2 * 0.3, pitch = fanW + 0.35;
    const width = 6 * pitch - 0.35;
    const h = fillHeight(width, aspect, CH * 4 + 0.3 * 3 + 0.2, 9);
    const piles = [];
    for (let k = 0; k < 4; k++) piles.push(stackPile(width / 2 + (k - 1.5) * PITCH, TOP, { label: 'A' }));
    const rowP = (h - CH - (CH + 0.3)) / 2;
    for (let k = 0; k < 18; k++) {
      const r = Math.floor(k / 6), c = k % 6;
      const x = 0.5 + c * pitch;
      piles.push({ x, y: TOP + CH + 0.3 + r * rowP, fan: 'right', fu: 0.3, fd: 0.3, xMax: x + pitch - 0.85, label: null });
    }
    return { piles, bounds: bounds(0, 0, width, h) };
  },
  deal(st, deck) {
    st.ix.tab.forEach((t, i) => { const n = i < 17 ? 3 : 1; for (let k = 0; k < n; k++) { const c = deck.pop(); st.p[t].push(c); st.up[c] = 1; } });
  },
  canStock() { return false; },
  actions(st) { return st.v.redeals < 2 ? ['redeal'] : []; },
  action(st, name, ev) {
    if (name !== 'redeal' || st.v.redeals >= 2) return false;
    const all = [];
    for (const t of st.ix.tab) all.push(...st.p[t].splice(0));
    shuffle(all, mulberryFrom(st, st.v.redeals));
    let k = 0;
    for (const t of st.ix.tab) { for (let n = 0; n < 3 && k < all.length; n++) st.p[t].push(all[k++]); }
    st.v.redeals++;
    ev.redeal = true;
    return true;
  },
  actionLabel: () => 'Redeal',
  moveScore(st, m) {
    if (m.t === 'a') return -100;
    if (st.specs[m.to].kind === 'found') return 100;
    return 10 + (st.p[m.f].length === 1 ? -5 : 5);
  },
  keyExtra(st) { return st.v.redeals; },
  info: {
    tagline: 'Eighteen fans of three — and two chances to redeal.',
    about: 'La Belle Lucie ("Lovely Lucy") spreads the deck into seventeen fans of three cards and one single card. Only the top card of each fan can be moved, building down in suit. When you are stuck, you may gather the fans, shuffle and redeal — twice.',
    rules: ['Build foundations up by suit from Ace to King.', 'Build fans down in suit; only the top card of a fan can be moved.', 'Empty fans are not refilled.', 'Use Redeal (twice per game) to gather, shuffle and redeal the remaining fans in threes.'],
    tips: ['Look for Kings sitting on top of lower cards of the same suit — those fans are blocked until a redeal.', 'Use every move available before redealing.'],
  },
});

function mulberryFrom(st, n) {
  let a = 0;
  const s = `${st.seed}|redeal|${n}`;
  for (let i = 0; i < s.length; i++) a = (Math.imul(a, 31) + s.charCodeAt(i)) | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- Calculation
export const calculation = defineGame({
  family: 'other',
  id: 'calculation',
  name: 'Calculation',
  autoCollect: false,
  short: 'Calculation',
  autoFlip: false,
  foundTakeback: false,
  symmetricTabs: false,
  solverSafe: false,
  difficulty: 4,
  minutes: 9,
  hud: ['moves', 'time', 'score', 'stock'],
  piles() {
    const piles = [{ kind: 'stock' }, { kind: 'waste' }];
    for (let k = 1; k <= 4; k++) piles.push({ kind: 'found', base: k, step: k, anySuit: true });
    for (let k = 0; k < 4; k++) piles.push({ kind: 'tab', build: 'any', empty: 'any', from: ['waste'] });
    return piles;
  },
  layout(o, aspect) {
    const width = rowWidth(6) + 0.4;
    const h = fillHeight(width, aspect, 6.8, 13);
    const piles = [stackPile(colX(0), TOP, { badge: 'count', label: 'stock' }), stackPile(colX(0), TOP + CH + 0.5, { label: 'next' })];
    for (let k = 0; k < 4; k++) piles.push(stackPile(colX(2 + k, 0.4), TOP, { label: ['A', '2', '3', '4'][k], sub: ['+1', '+2', '+3', '+4'][k] }));
    for (let k = 0; k < 4; k++) piles.push(tabPile(colX(2 + k, 0.4), TOP + CH + 0.5, { label: '' }));
    return { piles, bounds: bounds(0, 0, width, h) };
  },
  deal(st, deck) {
    for (let k = 1; k <= 4; k++) {
      const i = deck.findIndex((c) => st.cards[c].rank === k);
      const c = deck.splice(i, 1)[0];
      st.p[st.ix.found[k - 1]].push(c); st.up[c] = 1;
    }
    dealRest(st, deck, st.ix.stock[0], false);
  },
  canDrag(st, pi, ci) {
    const k = st.specs[pi].kind;
    return (k === 'waste' || k === 'tab') && ci === st.p[pi].length - 1 && st.p[pi].length > 0;
  },
  canStock(st) { return st.p[st.ix.stock[0]].length > 0 && !st.p[st.ix.waste[0]].length; },
  stockBlocked(st) {
    if (!st.p[st.ix.stock[0]].length) return 'The stock is empty.';
    return st.p[st.ix.waste[0]].length ? 'Play the turned card to a foundation or a waste pile first.' : '';
  },
  stock(st, ev) {
    if (!this.canStock(st)) return false;
    const c = st.p[st.ix.stock[0]].pop(); st.up[c] = 1; st.p[st.ix.waste[0]].push(c);
    ev.dealt = 1;
    return true;
  },
  moveScore(st, m) {
    if (m.t === 's') return 5;
    if (st.specs[m.to].kind === 'found') return 100;
    // put the card where its rank is most likely needed soon: on a pile whose top is higher
    const c = st.cards[st.p[m.f][m.i]];
    const dst = st.p[m.to];
    if (!dst.length) return 20;
    const t = st.cards[dst[dst.length - 1]];
    return t.rank > c.rank ? 40 - (t.rank - c.rank) : 10 - (c.rank - t.rank);
  },
  info: {
    tagline: 'Four foundations counting by ones, twos, threes and fours — a thinking person’s game.',
    about: 'Calculation (also called Broken Intervals) starts with an Ace, 2, 3 and 4 on four foundations. The first foundation counts up by one, the second by two (2, 4, 6, 8, 10, Q, A, 3…), the third by three and the fourth by four — suits do not matter. Turn one card at a time and play it to a foundation or one of four waste piles.',
    rules: ['Foundation 1: A, 2, 3 … K. Foundation 2: 2, 4, 6, 8, 10, Q, A, 3, 5, 7, 9, J, K.', 'Foundation 3: 3, 6, 9, Q, 2, 5, 8, J, A, 4, 7, 10, K. Foundation 4: 4, 8, Q, 3, 7, J, 2, 6, 10, A, 5, 9, K.', 'The turned card must go to a foundation or onto any of the four waste piles.', 'Only the top card of a waste pile can be played, and only to a foundation.'],
    tips: ['Keep Kings on one waste pile — they are always played last.', 'Stack waste piles in the reverse of the order you will need them.'],
  },
});

// ---------------------------------------------------------------- Addiction (Gaps / Montana)
export const addiction = defineGame({
  family: 'other',
  id: 'addiction',
  name: 'Addiction Solitaire',
  autoCollect: false,
  short: 'Addiction',
  autoFlip: false,
  leanEmpty: false,
  foundTakeback: false,
  symmetricTabs: false,
  solverSafe: false,
  difficulty: 3,
  minutes: 8,
  hud: ['moves', 'time', 'score', 'shuffles'],
  vars() { return { shuffles: 0 }; },
  piles() {
    const piles = [];
    for (let k = 0; k < 52; k++) piles.push({ kind: 'cell', grid: true });
    piles.push({ kind: 'found', accept: 'none', locked: true });
    return piles;
  },
  layout(o, aspect) {
    const dx = 1.08, dy = CH + 0.14;
    const width = 12 * dx + 1;
    const h = fillHeight(width, aspect, 4 * dy - 0.14, 7);
    const piles = [];
    const rowP = (h - CH) / 3;
    for (let k = 0; k < 52; k++) piles.push({ x: 0.5 + (k % 13) * dx, y: TOP + Math.floor(k / 13) * rowP, fan: 'none', label: k % 13 === 0 ? '2' : '' });
    piles.push({ x: -10, y: -10, fan: 'none', hidden: true });
    return { piles, bounds: bounds(0, 0, width, h) };
  },
  deal(st, deck) {
    const grid = st.ix.cell, aces = st.ix.found[0];
    grid.forEach((g) => { const c = deck.pop(); st.up[c] = 1; if (st.cards[c].rank === 1) st.p[aces].push(c); else st.p[g].push(c); });
  },
  canDrag(st, pi, ci) { return st.specs[pi].kind === 'cell' && ci === 0 && st.p[pi].length === 1; },
  canDrop(st, from, ci, to) {
    if (from === to || st.specs[to].kind !== 'cell' || st.p[to].length) return false;
    const c = st.cards[st.p[from][ci]];
    const col = to % 13;
    if (col === 0) return c.rank === 2;
    const left = st.p[to - 1];
    if (!left.length) return false;
    const l = st.cards[left[0]];
    return l.rank !== 13 && l.suit === c.suit && c.rank === l.rank + 1;
  },
  canStock() { return false; },
  sortedPrefix(st, row) {
    const base = row * 13;
    const first = st.p[base];
    if (!first.length || st.cards[first[0]].rank !== 2) return 0;
    const suit = st.cards[first[0]].suit;
    let n = 1;
    while (n < 12 && st.p[base + n].length && st.cards[st.p[base + n][0]].suit === suit && st.cards[st.p[base + n][0]].rank === n + 2) n++;
    return n;
  },
  isWon(st) { for (let r = 0; r < 4; r++) if (this.sortedPrefix(st, r) !== 12) return false; return true; },
  progress(st) { let n = 0; for (let r = 0; r < 4; r++) n += this.sortedPrefix(st, r); return n / 48; },
  foundCount(st) { let n = 0; for (let r = 0; r < 4; r++) n += this.sortedPrefix(st, r); return n; },
  actions(st) { return st.v.shuffles < 2 ? ['shuffle'] : []; },
  action(st, name, ev) {
    if (name !== 'shuffle' || st.v.shuffles >= 2) return false;
    const loose = [];
    const keep = [];
    for (let r = 0; r < 4; r++) keep.push(this.sortedPrefix(st, r));
    for (let r = 0; r < 4; r++) for (let c = keep[r]; c < 13; c++) loose.push(...st.p[r * 13 + c].splice(0));
    const aces = st.p[st.ix.found[0]].splice(0);
    const pool = loose.concat(aces);
    shuffle(pool, mulberryFrom(st, 100 + st.v.shuffles));
    // one gap after each sorted prefix; the rest is dealt into the remaining slots
    const slots = [];
    for (let r = 0; r < 4; r++) for (let c = keep[r]; c < 13; c++) slots.push(r * 13 + c);
    let k = 0;
    for (const s of slots) { const c = pool[k++]; if (st.cards[c].rank === 1) st.p[st.ix.found[0]].push(c); else st.p[s].push(c); }
    st.v.shuffles++;
    ev.redeal = true;
    return true;
  },
  actionLabel: () => 'Shuffle',
  score(st, m, ev) { if (m.t === MOVE) st.v.score = this.foundCount(st) * 5; },
  moveScore(st, m) {
    if (m.t === 'a') return -100;
    const to = m.to, col = to % 13, row = Math.floor(to / 13);
    // extending a sorted row from the left is best
    if (col === 0 || this.sortedPrefix(st, row) === col) return 80;
    // moving a card out of a sorted prefix is bad
    const fr = Math.floor(m.f / 13), fc = m.f % 13;
    if (fc < this.sortedPrefix(st, fr)) return -80;
    return 10;
  },
  keyExtra(st) { return st.v.shuffles; },
  info: {
    tagline: 'Slide cards into the gaps to arrange each row from 2 to King in one suit.',
    about: 'Addiction Solitaire (also known as Gaps or Montana) deals the whole deck into four rows of thirteen and removes the Aces, leaving four gaps. Fill a gap with the card one rank higher, in the same suit, than the card to its left. A gap in the first column takes any 2. Arrange every row from 2 to King in a single suit to win.',
    rules: ['Move a card into a gap if it is the same suit and one higher than the card to the left of the gap.', 'A gap at the start of a row can be filled with any 2.', 'Nothing can follow a King — a gap after a King is dead.', 'Shuffle (twice per game) gathers all cards not yet in order, shuffles and redeals them, leaving one gap after each ordered row.'],
    tips: ['Start rows with the 2 whose suit already has the most cards in order.', 'Avoid creating gaps after Kings.'],
  },
});

// ---------------------------------------------------------------- Crescent
export const crescent = defineGame({
  family: 'freecell',
  id: 'crescent',
  name: 'Crescent Solitaire',
  short: 'Crescent',
  decks: () => 2,
  autoFlip: false,
  symmetricTabs: false,
  difficulty: 3,
  minutes: 12,
  hud: ['moves', 'time', 'score', 'shuffles'],
  vars() { return { shuffles: 0 }; },
  piles() {
    const piles = [];
    for (let s = 0; s < 4; s++) piles.push({ kind: 'found', dir: 'up', base: 1, suit: s });
    for (let s = 0; s < 4; s++) piles.push({ kind: 'found', dir: 'down', base: 13, suit: s });
    for (let k = 0; k < 16; k++) piles.push({ kind: 'tab', build: 'suit-updown', wrap: true, empty: 'none' });
    return piles;
  },
  layout(o, aspect) {
    const width = rowWidth(8);
    const h = fillHeight(width, aspect, 3 * (CH + 0.5) + 0.6, 10);
    const piles = [];
    const midY = h / 2;
    for (let k = 0; k < 8; k++) piles.push(stackPile(colX(k), midY, { label: k < 4 ? 'A' : 'K' }));
    for (let k = 0; k < 8; k++) piles.push({ x: colX(k), y: TOP, fan: 'down', fu: 0.1, fd: 0.1, yMax: midY - CH - 0.15, label: '' });
    for (let k = 0; k < 8; k++) piles.push({ x: colX(k), y: midY + CH + 0.35, fan: 'down', fu: 0.1, fd: 0.1, label: '' });
    return { piles, bounds: bounds(0, 0, width, h) };
  },
  deal(st, deck) {
    const taken = new Set();
    for (let k = 0; k < 8; k++) {
      const s = st.specs[st.ix.found[k]];
      const i = deck.findIndex((c) => !taken.has(c) && st.cards[c].suit === s.suit && st.cards[c].rank === s.base);
      taken.add(deck[i]);
      st.p[st.ix.found[k]].push(deck[i]); st.up[deck[i]] = 1;
    }
    const rest = deck.filter((c) => !taken.has(c));
    for (let r = 0; r < 6; r++) for (const t of st.ix.tab) { const c = rest.pop(); st.p[t].push(c); st.up[c] = 1; }
  },
  canStock() { return false; },
  actions(st) { return st.v.shuffles < 3 ? ['shuffle'] : []; },
  action(st, name, ev) {
    if (name !== 'shuffle' || st.v.shuffles >= 3) return false;
    for (const t of st.ix.tab) { const p = st.p[t]; if (p.length > 1) p.push(p.shift()); }
    st.v.shuffles++;
    ev.redeal = true;
    return true;
  },
  actionLabel: () => 'Shuffle',
  moveScore(st, m) {
    if (m.t === 'a') return -100;
    if (st.specs[m.to].kind === 'found') return 100;
    return st.p[m.f].length === 1 ? 5 : 15;
  },
  keyExtra(st) { return st.v.shuffles; },
  info: {
    tagline: 'Sixteen piles in a crescent around eight foundations — build up and down.',
    about: 'Crescent is a two-deck game. One Ace and one King of each suit start on the foundations; the Aces build up to King and the Kings build down to Ace. The other 96 cards form sixteen piles of six. Top cards can be built up or down in suit, wrapping between Ace and King. Three times per game you can shuffle every pile by moving its bottom card to the top.',
    rules: ['Ace foundations build up by suit to King; King foundations build down by suit to Ace.', 'Top cards of piles may be moved onto another pile one rank higher or lower in the same suit (Ace and King wrap).', 'Empty piles are not refilled.', 'Shuffle (three times) moves the bottom card of every pile to its top.'],
    tips: ['Use the up and down foundations together — a card can go to either.', 'Shuffle when you are stuck: it brings a brand-new card to the top of every pile.'],
  },
});

export default [canfield, laBelleLucie, calculation, addiction, crescent];
