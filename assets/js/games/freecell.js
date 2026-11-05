// FreeCell family and other open-tableau builders: FreeCell, Baker's Game, Eight Off, Seahaven Towers,
// Double FreeCell, Forty Thieves, Baker's Dozen, Beleaguered Castle.
import { defineGame, dealRest } from '../engine/core.js';
import { CH, PITCH, colX, rowWidth, fillHeight, bounds, tabPile, stackPile } from '../engine/layout.js';

const TOP = CH / 2;

function rowDeal(st, deck, tabs, counts) {
  const max = Math.max(...counts);
  for (let r = 0; r < max; r++) tabs.forEach((t, i) => { if (r < counts[i] && deck.length) { const c = deck.pop(); st.p[t].push(c); st.up[c] = 1; } });
}

const fcInfoBase = {
  rules: [
    'Build the foundations up by suit from Ace to King.',
    'Build the tableau down in alternating colours.',
    'Any single card can be parked in an empty free cell.',
    'Runs can be moved if there are enough free cells and empty columns to move them one card at a time.',
    'Any card or run may fill an empty column.',
  ],
};

function cellsLayout(aspect, cols, cells, found, { foundSide = false } = {}) {
  const piles = [];
  if (foundSide) {
    const width = rowWidth(cols) + 0.4 + PITCH * Math.ceil(found / 4) - 0.2;
    const h = fillHeight(width, aspect, 7.2, 15);
    for (let k = 0; k < cells; k++) piles.push(stackPile(colX(k), TOP, { label: 'cell', slot: 'cell' }));
    const fx = rowWidth(cols) + 0.4 + 0.5;
    const fh = Math.min(CH + 0.16, (h - CH) / 3);
    for (let k = 0; k < found; k++) piles.push(stackPile(fx + Math.floor(k / 4) * PITCH, TOP + (k % 4) * fh, { label: 'A' }));
    for (let k = 0; k < cols; k++) piles.push(tabPile(colX(k), TOP + CH + 0.3, { label: '' }));
    return { piles, bounds: bounds(0, 0, width, h) };
  }
  const width = rowWidth(Math.max(cols, cells + found));
  const h = fillHeight(width, aspect, 6.6, 15);
  const off = (rowWidth(Math.max(cols, cells + found)) - rowWidth(cols)) / 2;
  for (let k = 0; k < cells; k++) piles.push(stackPile(colX(k), TOP, { label: 'cell', slot: 'cell' }));
  const fStart = Math.max(cols, cells + found) - found;
  for (let k = 0; k < found; k++) piles.push(stackPile(colX(fStart + k), TOP, { label: 'A' }));
  for (let k = 0; k < cols; k++) piles.push(tabPile(colX(k, off), TOP + CH + 0.3, { label: '' }));
  return { piles, bounds: bounds(0, 0, width, h) };
}

const freecellBase = {
  family: 'freecell',
  supermove: true,
  autoFlip: false,
  hud: ['moves', 'time', 'score', 'found'],
  piles(o) {
    const piles = [];
    for (let k = 0; k < o.cells; k++) piles.push({ kind: 'cell' });
    for (let k = 0; k < o.found; k++) piles.push({ kind: 'found', wrap: !!o.wrapFound, full: o.wrapFound ? 26 : 13 });
    for (let k = 0; k < o.cols; k++) piles.push({ kind: 'tab', build: o.build, seq: o.build, empty: o.empty ?? 'any' });
    return piles;
  },
  layout(o, aspect) { return cellsLayout(aspect, o.cols, o.cells, o.found); },
  deal(st, deck) {
    const counts = st.ix.tab.map((_, i) => Math.floor(st.n / st.o.cols) + (i < st.n % st.o.cols ? 1 : 0));
    rowDeal(st, deck, st.ix.tab, counts);
  },
  canStock() { return false; },
  moveScore(st, m) {
    const fs = st.specs[m.f], ts = st.specs[m.to], src = st.p[m.f];
    let s = 0;
    if (ts.kind === 'found') s += 100;
    if (fs.kind === 'cell') s += 40;
    if (ts.kind === 'cell') s -= 20;
    if (fs.kind === 'tab' && m.i === 0) s += st.p[m.to].length ? 30 : -30;
    if (ts.kind === 'tab' && !st.p[m.to].length) s -= 15;
    // reward moves that dig towards low cards
    if (fs.kind === 'tab') {
      let low = 14;
      for (let k = 0; k < m.i; k++) low = Math.min(low, st.cards[src[k]].rank);
      s += (14 - low);
    }
    return s;
  },
};

export const freecell = defineGame({
  ...freecellBase,
  id: 'freecell',
  name: 'FreeCell',
  short: 'FreeCell',
  defaults: { cells: 4, found: 4, cols: 8, build: 'alt-down' },
  difficulty: 2,
  minutes: 7,
  info: {
    tagline: 'Every card face up, four free cells, and almost every deal winnable.',
    about: 'FreeCell is the great game of pure skill: all 52 cards are dealt face up into eight columns, and four free cells give you room to manoeuvre. Nearly every deal can be solved — the challenge is finding the way.',
    rules: fcInfoBase.rules,
    tips: ['Free the Aces and Twos first.', 'Keep free cells empty as long as you can — every empty cell doubles the size of run you can move.', 'An empty column is worth more than two free cells.', 'Plan several moves ahead: the whole deal is visible.'],
  },
});

export const bakersGame = defineGame({
  ...freecellBase,
  id: 'bakers-game',
  name: "Baker's Game",
  short: "Baker's Game",
  defaults: { cells: 4, found: 4, cols: 8, build: 'suit-down' },
  difficulty: 4,
  minutes: 9,
  info: {
    tagline: 'The ancestor of FreeCell — build in suit instead of alternating colours.',
    about: "Baker's Game is FreeCell's predecessor. The layout is identical, but the tableau must be built down in suit, which makes it noticeably harder: about three quarters of deals can be won.",
    rules: ['Build the foundations up by suit from Ace to King.', 'Build the tableau down in the same suit.', 'Four free cells hold one card each.', 'Any card or run may fill an empty column.'],
    tips: ['Look for long same-suit sequences you can build on.', 'Do not fill free cells with high cards that have nowhere to go.'],
  },
});

export const eightOff = defineGame({
  ...freecellBase,
  id: 'eight-off',
  name: 'Eight Off',
  short: 'Eight Off',
  defaults: { cells: 8, found: 4, cols: 8, build: 'suit-down', empty: 'king' },
  difficulty: 3,
  minutes: 8,
  layout(o, aspect) { return cellsLayout(aspect, 8, 8, 4, { foundSide: true }); },
  deal(st, deck) {
    rowDeal(st, deck, st.ix.tab, st.ix.tab.map(() => 6));
    for (const c of st.ix.cell.slice(0, 4)) { const card = deck.pop(); st.p[c].push(card); st.up[card] = 1; }
  },
  info: {
    tagline: 'Eight free cells, four of them already filled — build down in suit.',
    about: 'Eight Off deals six cards into each of eight columns and puts the last four cards into four of the eight free cells. Build down in suit and only Kings may fill empty columns.',
    rules: ['Build the foundations up by suit from Ace to King.', 'Build the tableau down in suit.', 'Eight free cells each hold one card.', 'Only Kings (or runs from a King) may fill an empty column.'],
    tips: ['Empty the pre-filled cells as soon as possible.', 'Sequences can be moved if enough cells are free.'],
  },
});

export const seahaven = defineGame({
  ...freecellBase,
  id: 'seahaven-towers',
  name: 'Seahaven Towers',
  short: 'Seahaven',
  defaults: { cells: 4, found: 4, cols: 10, build: 'suit-down', empty: 'king' },
  difficulty: 3,
  minutes: 8,
  layout(o, aspect) { return cellsLayout(aspect, 10, 4, 4); },
  deal(st, deck) {
    rowDeal(st, deck, st.ix.tab, st.ix.tab.map(() => 5));
    for (const c of [st.ix.cell[1], st.ix.cell[2]]) { const card = deck.pop(); st.p[c].push(card); st.up[card] = 1; }
  },
  info: {
    tagline: 'Ten columns, four cells, two of them filled — build down in suit.',
    about: 'Seahaven Towers deals ten columns of five cards with the remaining two cards placed in the free cells. It plays like Baker’s Game: build in suit, and only Kings can fill empty columns. Most deals are winnable.',
    rules: ['Build the foundations up by suit from Ace to King.', 'Build the tableau down in suit.', 'Four free cells hold one card each.', 'Only Kings may fill empty columns.'],
    tips: ['Clear the two starting cells quickly.', 'Get Kings into empty columns to anchor long suited runs.'],
  },
});

export const doubleFreecell = defineGame({
  ...freecellBase,
  id: 'double-freecell',
  name: 'Double FreeCell',
  short: 'Double FreeCell',
  decks: () => 2,
  defaults: { cells: 6, found: 4, cols: 10, build: 'alt-down', wrapFound: true },
  difficulty: 3,
  minutes: 16,
  layout(o, aspect) { return cellsLayout(aspect, 10, 6, 4); },
  info: {
    tagline: 'FreeCell with two decks, ten columns and six free cells.',
    about: 'Double FreeCell uses two decks. All 104 cards are dealt face up into ten columns, and there are six free cells. Each of the four foundations is built from Ace to King twice over in its suit.',
    rules: ['Each foundation is built up by suit from Ace to King, then Ace to King again.', 'Build the tableau down in alternating colours.', 'Six free cells hold one card each.', 'Any card or run may fill an empty column.'],
    tips: ['With two of every card, look for the copy that is easier to reach.', 'Keep at least two free cells open for big run moves.'],
  },
});

// ---------------------------------------------------------------- Forty Thieves
export const fortyThieves = defineGame({
  family: 'freecell',
  id: 'forty-thieves',
  name: 'Forty Thieves',
  short: 'Forty Thieves',
  decks: () => 2,
  supermove: true,
  autoFlip: false,
  defaults: { draw: 1, passes: 1 },
  difficulty: 5,
  minutes: 14,
  hud: ['moves', 'time', 'score', 'stock'],
  piles() {
    const piles = [{ kind: 'stock' }, { kind: 'waste' }];
    for (let k = 0; k < 8; k++) piles.push({ kind: 'found' });
    for (let k = 0; k < 10; k++) piles.push({ kind: 'tab', build: 'suit-down', seq: 'suit-down', empty: 'any' });
    return piles;
  },
  layout(o, aspect) {
    const width = rowWidth(10);
    const h = fillHeight(width, aspect, 6.8, 15);
    const piles = [stackPile(colX(0), TOP, { badge: 'count', label: 'stock' }), stackPile(colX(1), TOP, { label: 'waste', badge: 'count' })];
    for (let k = 0; k < 8; k++) piles.push(stackPile(colX(2 + k), TOP, { label: 'A' }));
    for (let k = 0; k < 10; k++) piles.push(tabPile(colX(k), TOP + CH + 0.3, { label: '' }));
    return { piles, bounds: bounds(0, 0, width, h) };
  },
  deal(st, deck) {
    rowDeal(st, deck, st.ix.tab, st.ix.tab.map(() => 4));
    dealRest(st, deck, st.ix.stock[0], false);
  },
  info: {
    tagline: 'Two decks, ten columns, one pass through the stock — a legendary challenge.',
    about: 'Forty Thieves (also called Napoleon at St Helena) deals forty cards face up into ten columns. Build down in suit, move cards one at a time (or runs, if you have empty columns), and go through the stock only once. It is one of the hardest classic solitaires — winning feels great.',
    rules: ['Build eight foundations up by suit from Ace to King.', 'Build the tableau down in suit.', 'Move one card at a time; runs may be moved if empty columns allow it.', 'Any card may fill an empty column.', 'The stock is dealt one card at a time, with no redeal.'],
    tips: ['Empty a column early — it is the key to this game.', 'Avoid burying low cards under high ones from the waste.'],
  },
});

// ---------------------------------------------------------------- Baker's Dozen
export const bakersDozen = defineGame({
  family: 'freecell',
  id: 'bakers-dozen',
  name: "Baker's Dozen",
  short: "Baker's Dozen",
  autoFlip: false,
  difficulty: 2,
  minutes: 7,
  hud: ['moves', 'time', 'score', 'found'],
  piles() {
    const piles = [];
    for (let k = 0; k < 4; k++) piles.push({ kind: 'found' });
    for (let k = 0; k < 13; k++) piles.push({ kind: 'tab', build: 'down', empty: 'none' });
    return piles;
  },
  layout(o, aspect) {
    const width = rowWidth(7);
    const h = fillHeight(width, aspect, 8.6, 14);
    const piles = [];
    for (let k = 0; k < 4; k++) piles.push(stackPile(colX(1.5 + k), TOP, { label: 'A' }));
    const y1 = TOP + CH + 0.3;
    const rowH = (h - y1 + CH / 2) / 2;
    for (let k = 0; k < 7; k++) piles.push(tabPile(colX(k), y1, { label: '', yMax: y1 + rowH - CH - 0.1 }));
    for (let k = 0; k < 6; k++) piles.push(tabPile(colX(k + 0.5), y1 + rowH, { label: '' }));
    return { piles, bounds: bounds(0, 0, width, h) };
  },
  deal(st, deck) {
    rowDeal(st, deck, st.ix.tab, st.ix.tab.map(() => 4));
    // Kings go to the bottom of their columns
    for (const t of st.ix.tab) {
      const pile = st.p[t];
      const kings = pile.filter((c) => st.cards[c].rank === 13), rest = pile.filter((c) => st.cards[c].rank !== 13);
      st.p[t] = kings.concat(rest);
    }
  },
  canStock() { return false; },
  info: {
    tagline: 'Thirteen columns of four, all face up — Kings start at the bottom.',
    about: "Baker's Dozen deals thirteen piles of four cards face up; any Kings are moved to the bottom of their piles. Build down regardless of suit, one card at a time. Empty piles can never be refilled, so plan your digging carefully.",
    rules: ['Build foundations up by suit from Ace to King.', 'Build the tableau down regardless of suit.', 'Move only one card at a time.', 'Empty piles cannot be filled.'],
    tips: ['Find where each Ace is buried and plan a route to it.', 'Do not cover low cards with higher ones.'],
  },
});

// ---------------------------------------------------------------- Beleaguered Castle
export const beleagueredCastle = defineGame({
  family: 'freecell',
  id: 'beleaguered-castle',
  name: 'Beleaguered Castle',
  short: 'Beleaguered Castle',
  autoFlip: false,
  difficulty: 3,
  minutes: 8,
  hud: ['moves', 'time', 'score', 'found'],
  piles() {
    const piles = [];
    for (let k = 0; k < 4; k++) piles.push({ kind: 'found' });
    for (let k = 0; k < 8; k++) piles.push({ kind: 'tab', build: 'down', empty: 'any' });
    return piles;
  },
  layout(o, aspect) {
    const wing = 4.4;
    const width = wing * 2 + 1 + 0.8;
    const h = Math.max(4 * (CH + 0.22) - 0.22, fillHeight(width, aspect, 6.2, 8));
    const rowP = (h - CH) / 3;
    const piles = [];
    const cx = width / 2;
    for (let k = 0; k < 4; k++) piles.push(stackPile(cx, TOP + k * rowP, { label: 'A' }));
    for (let k = 0; k < 4; k++) piles.push({ x: cx - 0.5 - 0.4 - 0.5, y: TOP + k * rowP, fan: 'left', fu: 0.36, fd: 0.36, xMin: 0.5, label: '' });
    for (let k = 0; k < 4; k++) piles.push({ x: cx + 0.5 + 0.4 + 0.5, y: TOP + k * rowP, fan: 'right', fu: 0.36, fd: 0.36, xMax: width - 0.5, label: '' });
    return { piles, bounds: bounds(0, 0, width, h) };
  },
  deal(st, deck) {
    // Aces start on the foundations
    const aces = deck.filter((c) => st.cards[c].rank === 1);
    const rest = deck.filter((c) => st.cards[c].rank !== 1);
    aces.sort((a, b) => st.cards[a].suit - st.cards[b].suit).forEach((c, i) => { st.p[st.ix.found[i]].push(c); st.up[c] = 1; });
    rowDeal(st, rest, st.ix.tab, st.ix.tab.map(() => 6));
  },
  canStock() { return false; },
  info: {
    tagline: 'Aces on the foundations, eight rows of cards on either side — pure strategy.',
    about: 'Beleaguered Castle begins with the four Aces already on the foundations and the rest of the deck dealt face up in eight rows, four on each side. Build down regardless of suit, one card at a time. Any card can fill an empty row.',
    rules: ['Build foundations up by suit from Ace to King.', 'Build rows down regardless of suit.', 'Move one card at a time; only the outermost card of a row is available.', 'Any card may be moved into an empty row.'],
    tips: ['Emptying a row is the key — focus on the shortest rows first.', 'Avoid putting a card on a lower card of the suit you need next.'],
  },
});

export default [freecell, bakersGame, eightOff, seahaven, doubleFreecell, fortyThieves, bakersDozen, beleagueredCastle];
