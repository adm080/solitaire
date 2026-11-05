// Spider family: Spider (1/2/4 suits), Spiderette, Scorpion, and the Yukon group (Yukon, Russian, Alaska).
import { defineGame, dealRest } from '../engine/core.js';
import { CH, PITCH, colX, rowWidth, fillHeight, bounds, tabPile, stackPile } from '../engine/layout.js';

const TOP = CH / 2;

/** Remove completed King→Ace same-suit runs from the tableau to the next free foundation. */
function removeRuns(st, ev) {
  let removed = 0;
  for (const t of st.ix.tab) {
    const pile = st.p[t];
    if (pile.length < 13) continue;
    const top = pile.length - 13;
    let ok = st.cards[pile[pile.length - 1]].rank === 1;
    for (let k = top; ok && k < pile.length; k++) {
      const c = st.cards[pile[k]];
      if (!st.up[pile[k]] || c.rank !== 13 - (k - top) || c.suit !== st.cards[pile[top]].suit) ok = false;
    }
    if (!ok) continue;
    const f = st.ix.found.find((fx) => !st.p[fx].length);
    if (f === undefined) continue;
    const run = pile.splice(top, 13).reverse(); // King ends up on top of the foundation stack
    st.p[f].push(...run);
    removed++;
  }
  if (removed) ev.removedRuns = (ev.removedRuns || 0) + removed;
  return removed;
}

function scoreSpider(st, m, ev) {
  if (m.t === 'x' || m.t === 's') st.v.score = Math.max(0, st.v.score - 1);
  if (ev.removedRuns) st.v.score += 100 * ev.removedRuns;
}

function spiderLayout(o, aspect, cols, found) {
  const width = rowWidth(cols);
  const h = fillHeight(width, aspect, 7.2, 16);
  const piles = [];
  piles.push(stackPile(colX(cols - 1), TOP, { badge: 'deals', label: 'stock' }));
  for (let k = 0; k < found; k++) piles.push(stackPile(colX(k), TOP, { label: '' }));
  const ty = TOP + CH + 0.3;
  for (let k = 0; k < cols; k++) piles.push(tabPile(colX(k), ty, { label: '' }));
  return { piles, bounds: bounds(0, 0, width, h) };
}

const spiderBase = {
  family: 'spider',
  autoFlip: true,
  foundTakeback: false,
  scoring: 'spider',
  hud: ['moves', 'time', 'score', 'deals', 'runs'],
  vars() { return { score: 500 }; },
  piles(o) {
    const piles = [{ kind: 'stock' }];
    for (let k = 0; k < (o.found || 8); k++) piles.push({ kind: 'found', accept: 'none', locked: true });
    for (let k = 0; k < (o.cols || 10); k++) piles.push({ kind: 'tab', build: 'down', seq: 'suit-down', empty: o.empty ?? 'any' });
    return piles;
  },
  layout(o, aspect) { return spiderLayout(o, aspect, o.cols || 10, o.found || 8); },
  deal(st, deck) {
    const tabs = st.ix.tab;
    const counts = tabs.map((_, i) => (i < 4 ? 6 : 5));
    const max = Math.max(...counts);
    for (let r = 0; r < max; r++) {
      tabs.forEach((t, i) => {
        if (r >= counts[i]) return;
        const c = deck.pop();
        st.p[t].push(c);
        st.up[c] = r === counts[i] - 1 ? 1 : 0;
      });
    }
    dealRest(st, deck, st.ix.stock[0], false);
  },
  canStock(st) {
    if (!st.p[st.ix.stock[0]].length) return false;
    if (st.o.dealOnEmpty) return true;
    return st.ix.tab.every((t) => st.p[t].length > 0);
  },
  stockBlocked(st) {
    if (!st.p[st.ix.stock[0]].length) return 'The stock is empty.';
    if (!st.o.dealOnEmpty && st.ix.tab.some((t) => !st.p[t].length)) return 'Fill every empty column before dealing.';
    return '';
  },
  stock(st, ev) {
    if (!this.canStock(st)) return false;
    const s = st.p[st.ix.stock[0]];
    let n = 0;
    for (const t of st.ix.tab) { if (!s.length) break; const c = s.pop(); st.up[c] = 1; st.p[t].push(c); n++; }
    ev.dealt = n;
    return true;
  },
  after(st, ev) {
    removeRuns(st, ev);
    for (const t of st.ix.tab) {
      const pile = st.p[t];
      if (pile.length && !st.up[pile[pile.length - 1]]) { st.up[pile[pile.length - 1]] = 1; ev.flips = (ev.flips || 0) + 1; }
    }
  },
  score: scoreSpider,
  moveScore(st, m) {
    if (m.t === 's') return -30;
    const src = st.p[m.f], dst = st.p[m.to];
    let s = 0;
    if (m.i > 0 && !st.up[src[m.i - 1]]) s += 60;
    if (m.i === 0) s += dst.length ? 30 : -40;
    if (dst.length) {
      const t = st.cards[dst[dst.length - 1]], c = st.cards[src[m.i]];
      if (t.suit === c.suit) s += 40; // building in suit
      if (m.i > 0 && st.up[src[m.i - 1]]) {
        const u = st.cards[src[m.i - 1]];
        if (u.suit === c.suit && u.rank === c.rank + 1) s -= 50; // breaking a suited run
      }
    } else s -= 15;
    return s + (src.length - m.i);
  },
};

const spiderInfo = (suits) => ({
  tagline: suits === 1 ? 'The relaxing way to play Spider — one suit, two decks, ten columns.' : suits === 2 ? 'Spider with two suits: a real challenge that is still very winnable.' : 'Four-suit Spider — the expert edition. Only the most patient players win.',
  about: `Spider Solitaire is played with two decks across ten columns. Your goal is to assemble complete runs from King down to Ace ${suits === 1 ? '— with one suit, every card is a spade, so any run you build can be moved as a unit' : suits === 2 ? 'in the same suit. With two suits (spades and hearts), you will need to untangle mixed runs' : 'in the same suit. With all four suits in play, you must be careful about mixing suits in your columns'}. Each completed run is removed from the table. Clear all eight runs to win.`,
  rules: [
    'Build down regardless of suit (a 7 can go on any 8).',
    'Only runs of the same suit can be moved together.',
    'A complete run from King to Ace in one suit is removed automatically.',
    'Any card or run can be moved into an empty column.',
    'Tap the stock to deal one card onto every column — all columns must have at least one card.',
  ],
  tips: [
    'Build in suit whenever you have the choice — mixed runs cannot be moved as a unit.',
    'Empty columns are your most powerful tool: use them to sort and re-stack runs.',
    'Expose face-down cards before dealing a new row from the stock.',
    suits > 1 ? 'Undo is free — use it to explore different lines.' : 'With one suit, nearly every deal can be won. Aim for the fewest moves.',
  ],
});

export const spider1 = defineGame({ ...spiderBase, id: 'spider', name: 'Spider Solitaire', short: 'Spider 1 Suit', decks: () => 2, suits: () => [0], difficulty: 2, minutes: 10, info: spiderInfo(1) });
export const spider2 = defineGame({ ...spiderBase, id: 'spider-2-suits', name: 'Spider Solitaire 2 Suits', short: 'Spider 2 Suits', decks: () => 2, suits: () => [0, 1], difficulty: 4, minutes: 14, info: spiderInfo(2) });
export const spider4 = defineGame({ ...spiderBase, id: 'spider-4-suits', name: 'Spider Solitaire 4 Suits', short: 'Spider 4 Suits', decks: () => 2, suits: () => [0, 1, 2, 3], difficulty: 5, minutes: 18, info: spiderInfo(4), winnableCheck: true });

export const spiderette = defineGame({
  ...spiderBase,
  id: 'spiderette',
  name: 'Spiderette',
  short: 'Spiderette',
  decks: () => 1,
  defaults: { cols: 7, found: 4 },
  difficulty: 4,
  minutes: 8,
  layout(o, aspect) { return spiderLayout(o, aspect, 7, 4); },
  deal(st, deck) {
    const tabs = st.ix.tab;
    for (let r = 0; r < 7; r++) for (let c = r; c < 7; c++) { const card = deck.pop(); st.p[tabs[c]].push(card); st.up[card] = r === c ? 1 : 0; }
    dealRest(st, deck, st.ix.stock[0], false);
  },
  info: {
    tagline: 'One-deck Spider dealt like Klondike.',
    about: 'Spiderette brings Spider rules to a single deck. Seven columns are dealt in the Klondike staircase, and each tap of the stock deals one card onto every column. Assemble four King-to-Ace runs in suit to win.',
    rules: ['Build down regardless of suit; only same-suit runs move together.', 'Complete King-to-Ace runs in one suit are removed.', 'Any card may fill an empty column.', 'The stock deals one card onto each column.'],
    tips: ['Free the face-down cards in the long columns on the right first.', 'Keep runs in suit whenever possible.'],
  },
});

export const scorpion = defineGame({
  ...spiderBase,
  id: 'scorpion',
  name: 'Scorpion',
  short: 'Scorpion',
  decks: () => 1,
  scoring: 'standard',
  defaults: { cols: 7, found: 4, empty: 'king', dealOnEmpty: true },
  difficulty: 4,
  minutes: 9,
  hud: ['moves', 'time', 'score', 'deals', 'runs'],
  vars() { return {}; },
  score(st, m, ev) { if (ev.removedRuns) st.v.score += 100 * ev.removedRuns; if (ev.flips) st.v.score += 5 * ev.flips; },
  piles(o) {
    const piles = [{ kind: 'stock' }];
    for (let k = 0; k < 4; k++) piles.push({ kind: 'found', accept: 'none', locked: true });
    for (let k = 0; k < 7; k++) piles.push({ kind: 'tab', build: 'suit-down', seq: 'any', empty: 'king' });
    return piles;
  },
  layout(o, aspect) { return spiderLayout(o, aspect, 7, 4); },
  deal(st, deck) {
    const tabs = st.ix.tab;
    for (let r = 0; r < 7; r++) tabs.forEach((t, i) => { const c = deck.pop(); st.p[t].push(c); st.up[c] = i < 4 && r < 3 ? 0 : 1; });
    dealRest(st, deck, st.ix.stock[0], false);
  },
  stock(st, ev) {
    const s = st.p[st.ix.stock[0]];
    if (!s.length) return false;
    let n = 0;
    for (const t of st.ix.tab.slice(0, 3)) { if (!s.length) break; const c = s.pop(); st.up[c] = 1; st.p[t].push(c); n++; }
    ev.dealt = n;
    return true;
  },
  canStock(st) { return st.p[st.ix.stock[0]].length > 0; },
  stockBlocked(st) { return st.p[st.ix.stock[0]].length ? '' : 'The stock has already been dealt.'; },
  info: {
    tagline: 'Like Yukon in suit — move any face-up card with everything on top of it.',
    about: 'Scorpion deals 49 cards into seven columns, with three cards face down in each of the first four. You may move any face-up card along with all the cards on top of it, as long as it lands on the next-higher card of the same suit. The last three cards are dealt onto the first three columns when you tap the stock.',
    rules: ['Build down in suit (e.g. 6♣ on 7♣).', 'Any face-up card can be moved together with the cards above it.', 'Only a King may fill an empty column.', 'Tap the stock once to deal the final three cards.', 'Complete King-to-Ace runs are removed; clear all four to win.'],
    tips: ['Uncover the face-down cards in the first four columns early.', 'Deal the stock once you have exposed what you can — those three cards can unblock columns.'],
  },
});

// ---------------------------------------------------------------- Yukon group
function yukonLayout(o, aspect) {
  const wide = aspect > 1.15;
  const piles = [];
  if (wide) {
    const width = rowWidth(7) + 0.4 + 1;
    const h = fillHeight(width, aspect, 6.6, 13);
    const fx = rowWidth(7) + 0.4 + 0.5;
    const fh = Math.min(CH + 0.16, (h - CH) / 3);
    for (let k = 0; k < 4; k++) piles.push(stackPile(fx, TOP + k * fh, { label: 'A' }));
    for (let k = 0; k < 7; k++) piles.push(tabPile(colX(k), TOP, { label: 'K' }));
    return { piles, bounds: bounds(0, 0, width, h) };
  }
  const width = rowWidth(7);
  const h = fillHeight(width, aspect, 8, 15);
  for (let k = 0; k < 4; k++) piles.push(stackPile(colX(3 + k), TOP, { label: 'A' }));
  for (let k = 0; k < 7; k++) piles.push(tabPile(colX(k), TOP + CH + 0.3, { label: 'K' }));
  return { piles, bounds: bounds(0, 0, width, h) };
}

const yukonBase = {
  family: 'yukon',
  hud: ['moves', 'time', 'score', 'found'],
  piles(o) {
    const piles = [];
    for (let k = 0; k < 4; k++) piles.push({ kind: 'found' });
    for (let k = 0; k < 7; k++) piles.push({ kind: 'tab', build: o.build, seq: 'any', empty: 'king', wrap: false });
    return piles;
  },
  layout: yukonLayout,
  deal(st, deck) {
    const tabs = st.ix.tab;
    // staircase of face-down cards, then five face-up cards on columns 2-7
    for (let r = 0; r < 6; r++) for (let c = r + 1; c < 7; c++) { const card = deck.pop(); st.p[tabs[c]].push(card); st.up[card] = 0; }
    { const card = deck.pop(); st.p[tabs[0]].push(card); st.up[card] = 1; }
    for (let r = 0; r < 5; r++) for (let c = 1; c < 7; c++) { const card = deck.pop(); st.p[tabs[c]].push(card); st.up[card] = 1; }
  },
  canStock() { return false; },
};

export const yukon = defineGame({
  ...yukonBase,
  id: 'yukon',
  name: 'Yukon Solitaire',
  short: 'Yukon',
  defaults: { build: 'alt-down' },
  difficulty: 3,
  minutes: 9,
  info: {
    tagline: 'No stock, no waste — move any face-up card, even if the cards above it are out of order.',
    about: 'Yukon looks like Klondike, but every card is dealt to the tableau and there is no stock. The big twist: you may move any face-up card together with all the cards on top of it, whether or not they are in sequence. That freedom makes Yukon a game of deep planning.',
    rules: ['Build foundations up by suit from Ace to King.', 'Build the tableau down in alternating colours.', 'Any face-up card can be moved along with every card on top of it.', 'Only a King (with anything on it) can fill an empty column.'],
    tips: ['Target the columns with the most face-down cards.', 'Moving a big group to uncover a single card is often worth it.', 'Empty columns are rare — put the most cluttered King there.'],
  },
});

export const russian = defineGame({
  ...yukonBase,
  id: 'russian',
  name: 'Russian Solitaire',
  short: 'Russian',
  defaults: { build: 'suit-down' },
  difficulty: 5,
  minutes: 12,
  info: {
    tagline: 'Yukon built in suit — one of the toughest classic solitaires.',
    about: 'Russian Solitaire uses Yukon’s deal and its "move any face-up card" rule, but cards must be built down in the same suit. Only a small share of deals can be won, so every move counts.',
    rules: ['Build foundations up by suit from Ace to King.', 'Build the tableau down in the same suit.', 'Move any face-up card together with the cards above it.', 'Only Kings may fill empty columns.'],
    tips: ['Get the Aces out early — they are often buried.', 'Use Undo freely and check whether a deal is still winnable from the menu.'],
  },
});

export const alaska = defineGame({
  ...yukonBase,
  id: 'alaska',
  name: 'Alaska Solitaire',
  short: 'Alaska',
  defaults: { build: 'suit-updown' },
  difficulty: 4,
  minutes: 10,
  info: {
    tagline: 'Russian Solitaire, but you may build up or down in suit.',
    about: 'Alaska relaxes Russian Solitaire by letting you build the tableau either up or down in the same suit. The extra flexibility turns a brutal game into a satisfying puzzle.',
    rules: ['Build foundations up by suit from Ace to King.', 'Build the tableau up or down in the same suit.', 'Move any face-up card together with the cards above it.', 'Only Kings may fill empty columns.'],
    tips: ['Building up as well as down lets you park cards temporarily — use it to dig out low cards.'],
  },
});

export default [spider1, spider2, spider4, spiderette, scorpion, yukon, russian, alaska];
