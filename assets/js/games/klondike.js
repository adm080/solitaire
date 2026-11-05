// Klondike family: Klondike (turn 1 / turn 3), Vegas Klondike, Double Klondike, Thoughtful, Easthaven, Whitehead.
import { defineGame, dealTo, dealRest } from '../engine/core.js';
import { CH, PITCH, colX, rowWidth, fillHeight, bounds, tabPile, stackPile } from '../engine/layout.js';

const TOP = CH / 2;

/** Klondike-style board: stock/waste/foundations + a row of tableau columns. */
export function klondikeLayout(o, aspect, { cols = 7, found = 4, hasWaste = true } = {}) {
  const draw = o.draw || 1;
  const wide = aspect > 1.32;
  const piles = [];
  if (wide) {
    // stock & waste in a left column, tableau in the middle, foundations in a right column (two columns if 8)
    const fcols = found > 4 ? 2 : 1;
    const left = 0.5, tab0 = left + PITCH + 0.35;
    const tabEnd = tab0 + rowWidth(cols);
    const f0 = tabEnd + 0.35;
    const width = f0 + fcols * PITCH - 0.2;
    const minH = Math.max(found / fcols, 3) * (CH + 0.16) + 0.1;
    const h = fillHeight(width, aspect, Math.max(5.2, minH), 9.5);
    piles.push(stackPile(left, TOP, { badge: 'count', label: 'stock' }));
    if (hasWaste) piles.push(draw > 1 ? { x: left, y: TOP + CH + 0.55, fan: 'down', fu: 0.3, show: draw, label: 'waste' } : stackPile(left, TOP + CH + 0.55, { label: 'waste', badge: 'count' }));
    const fh = Math.min(CH + 0.16, (h - CH) / Math.max(1, found / fcols - 1));
    for (let k = 0; k < found; k++) {
      const c = Math.floor(k / (found / fcols)), r = k % (found / fcols);
      piles.push(stackPile(f0 + c * PITCH + 0.5, TOP + r * fh, { label: 'A' }));
    }
    for (let k = 0; k < cols; k++) piles.push(tabPile(colX(k, tab0), TOP, { label: o.emptyLabel ?? 'K' }));
    return { piles, bounds: bounds(0, 0, width, h) };
  }
  const width = rowWidth(cols);
  const h = fillHeight(width, aspect, 6.6, 14);
  piles.push(stackPile(colX(0), TOP, { badge: 'count', label: 'stock' }));
  if (hasWaste) piles.push(draw > 1 ? { x: colX(1), y: TOP, fan: 'right', fu: 0.27, show: draw, label: 'waste' } : stackPile(colX(1), TOP, { label: 'waste' }));
  for (let k = 0; k < found; k++) piles.push(stackPile(colX(cols - found + k), TOP, { label: 'A' }));
  const ty = TOP + CH + 0.3;
  for (let k = 0; k < cols; k++) piles.push(tabPile(colX(k), ty, { label: o.emptyLabel ?? 'K' }));
  return { piles, bounds: bounds(0, 0, width, h) };
}

function klondikePiles(o, cols = 7, found = 4) {
  const piles = [{ kind: 'stock' }, { kind: 'waste' }];
  for (let k = 0; k < found; k++) piles.push({ kind: 'found' });
  for (let k = 0; k < cols; k++) piles.push({ kind: 'tab', build: o.build || 'alt-down', seq: o.seq || o.build || 'alt-down', empty: o.empty ?? 'king' });
  return piles;
}

/** Row-by-row triangular deal, the way a person deals Klondike. */
function triangleDeal(st, deck, tabs, allUp = false) {
  const n = tabs.length;
  for (let r = 0; r < n; r++) {
    for (let c = r; c < n; c++) {
      const card = deck.pop();
      st.p[tabs[c]].push(card);
      st.up[card] = allUp || r === c ? 1 : 0;
    }
  }
}

const klondikeBase = {
  family: 'klondike',
  piles(o) { return klondikePiles(o); },
  layout(o, aspect) { return klondikeLayout(o, aspect); },
  deal(st, deck) {
    triangleDeal(st, deck, st.ix.tab, !!st.o.open);
    dealRest(st, deck, st.ix.stock[0], false);
  },
  hud: ['moves', 'time', 'score', 'stock', 'passes'],
};

export const klondike = defineGame({
  ...klondikeBase,
  id: 'klondike',
  name: 'Klondike Solitaire',
  short: 'Klondike',
  defaults: { draw: 1 },
  difficulty: 2,
  minutes: 7,
  info: {
    tagline: 'The classic solitaire everyone knows — turn one card at a time.',
    about: 'Klondike is the game most people simply call "Solitaire". Seven tableau columns, a stock to draw from and four foundations to build from Ace up to King. Turn-one Klondike draws a single card at a time, which makes most deals winnable with careful play.',
    rules: [
      'Build the four foundations up by suit from Ace to King.',
      'On the tableau, build down in alternating colours (red 9 on black 10).',
      'You can move any face-up run that is already in sequence.',
      'Only a King (or a run starting with a King) may fill an empty column.',
      'Tap the stock to turn over one card. When the stock is empty, tap it again to recycle the waste.',
    ],
    tips: [
      'Turn over face-down cards first — they are the cards you cannot plan around.',
      'Prefer moves from the column with the most face-down cards.',
      'Do not empty a column unless you have a King ready to move into it.',
      'Keep Aces and Twos flowing to the foundations, but hold back mid-ranks if you still need them to build on.',
      'Use Hint — it is powered by a real solver and will tell you exactly how many times to tap the stock.',
    ],
  },
});

export const klondike3 = defineGame({
  ...klondikeBase,
  id: 'klondike-turn-3',
  name: 'Klondike Turn 3',
  short: 'Klondike Turn 3',
  defaults: { draw: 3 },
  difficulty: 3,
  minutes: 9,
  info: {
    tagline: 'Three cards at a time — the traditional, tougher way to play Klondike.',
    about: 'Turn-three Klondike flips the stock three cards at a time and only the top card of the waste is playable. The cards you need are often buried in the middle of a group, so planning when to cycle the stock is the heart of the game.',
    rules: [
      'Same rules as Klondike, but the stock deals three cards at a time.',
      'Only the top card of the waste pile can be played.',
      'The stock can be recycled as many times as you like.',
    ],
    tips: [
      'Count the stock: every play from the waste shifts which cards come up on the next pass.',
      'Sometimes it is better not to play a waste card so that the next pass reveals a different set.',
      'Hint counts the exact number of stock taps needed to reach a playable card.',
    ],
  },
});

const vegasInfo = (draw) => ({
  tagline: draw === 1 ? 'Buy in, play one pass, and get paid for every card you send home.' : 'Turn three with three passes — the classic casino table.',
  about: `Las Vegas Solitaire is Klondike played for coins. You buy into each deal for 52 coins and earn 5 coins for every card that reaches a foundation, so a complete win pays 260 coins — a profit of 208. ${draw === 1 ? 'Cards are turned one at a time and the stock can only be gone through once.' : 'Cards are turned three at a time and you may go through the stock three times.'} Your balance carries over between games and between visits.`,
  rules: [
    'Each deal costs the table buy-in (52 coins at the standard table).',
    'Every card played to a foundation pays the table rate (5 coins at the standard table).',
    'Moving a card back off a foundation returns that payment.',
    draw === 1 ? 'The stock is dealt one card at a time, and only once.' : 'The stock is dealt three at a time, with three passes.',
    'High-roller tables multiply both the buy-in and the payout.',
  ],
  tips: [
    'You break even after 11 cards — aim to get the Aces and low cards out fast.',
    'Because passes are limited, think before you draw: each card may only come around once.',
    'Claim your daily bonus on the home page to keep your bankroll topped up.',
  ],
});

export const vegas = defineGame({
  ...klondikeBase,
  id: 'vegas',
  name: 'Las Vegas Solitaire',
  short: 'Vegas Turn 1',
  scoring: 'vegas',
  vegas: true,
  defaults: { draw: 1, passes: 1, buyIn: 52, payout: 5 },
  difficulty: 3,
  minutes: 6,
  hud: ['coins', 'time', 'moves', 'stock', 'passes'],
  info: vegasInfo(1),
});

export const vegas3 = defineGame({
  ...klondikeBase,
  id: 'vegas-turn-3',
  name: 'Las Vegas Solitaire Turn 3',
  short: 'Vegas Turn 3',
  scoring: 'vegas',
  vegas: true,
  defaults: { draw: 3, passes: 3, buyIn: 52, payout: 5 },
  difficulty: 4,
  minutes: 7,
  hud: ['coins', 'time', 'moves', 'stock', 'passes'],
  info: vegasInfo(3),
});

export const doubleKlondike = defineGame({
  ...klondikeBase,
  id: 'double-klondike',
  name: 'Double Klondike',
  short: 'Double Klondike',
  decks: () => 2,
  defaults: { draw: 1 },
  difficulty: 3,
  minutes: 15,
  piles(o) { return klondikePiles(o, 9, 8); },
  layout(o, aspect) { return klondikeLayout(o, aspect, { cols: 9, found: 8 }); },
  info: {
    tagline: 'Two decks, nine columns, eight foundations — Klondike on a grand scale.',
    about: 'Double Klondike uses two full packs. Nine tableau columns are dealt in the familiar staircase and eight foundations must each be built from Ace to King. It plays like Klondike but lasts longer and rewards patience.',
    rules: [
      'Build eight foundations up by suit from Ace to King (two per suit).',
      'Build the tableau down in alternating colours; move any valid run.',
      'Only Kings may fill empty columns.',
      'The stock deals one card at a time with unlimited recycling.',
    ],
    tips: ['With two of every card, there is usually more than one place to play — choose the one that frees face-down cards.', 'Empty columns are precious; save them for long King runs.'],
  },
});

export const thoughtful = defineGame({
  ...klondikeBase,
  id: 'thoughtful',
  name: 'Thoughtful Solitaire',
  short: 'Thoughtful',
  defaults: { draw: 1, open: true },
  difficulty: 1,
  minutes: 6,
  info: {
    tagline: 'Klondike with every tableau card face up. No secrets — just planning.',
    about: 'Thoughtful Solitaire (also called open Klondike) deals the tableau entirely face up, so you can see every card from the start. It is perfect for learning Klondike strategy and for relaxing games where skill, not luck, decides the result.',
    rules: ['Klondike rules, but all tableau cards are dealt face up.', 'Build foundations Ace to King by suit; build tableau down in alternating colours.', 'Only Kings may fill empty columns. The stock turns one card at a time.'],
    tips: ['Look for the Aces and Twos buried deep in columns and plan how to reach them.', 'Because everything is visible, you can plan several moves ahead — take your time.'],
  },
});

export const easthaven = defineGame({
  ...klondikeBase,
  id: 'easthaven',
  name: 'Easthaven',
  short: 'Easthaven',
  defaults: { draw: 7, emptyLabel: '' },
  difficulty: 3,
  minutes: 8,
  hud: ['moves', 'time', 'score', 'stock'],
  piles(o) {
    const piles = [{ kind: 'stock' }];
    for (let k = 0; k < 4; k++) piles.push({ kind: 'found' });
    for (let k = 0; k < 7; k++) piles.push({ kind: 'tab', build: 'alt-down', seq: 'alt-down', empty: 'any' });
    return piles;
  },
  layout(o, aspect) { return klondikeLayout(o, aspect, { hasWaste: false }); },
  deal(st, deck) {
    for (let r = 0; r < 3; r++) for (const t of st.ix.tab) { const c = deck.pop(); st.p[t].push(c); st.up[c] = r === 2 ? 1 : 0; }
    dealRest(st, deck, st.ix.stock[0], false);
  },
  canStock(st) { return st.p[st.ix.stock[0]].length > 0; },
  stock(st, ev) {
    const s = st.p[st.ix.stock[0]];
    if (!s.length) return false;
    let n = 0;
    for (const t of st.ix.tab) { if (!s.length) break; const c = s.pop(); st.up[c] = 1; st.p[t].push(c); n++; }
    ev.dealt = n;
    return true;
  },
  info: {
    tagline: 'A Klondike cousin where the stock deals a card onto every column.',
    about: 'Easthaven starts with seven columns of three cards. Instead of a waste pile, each tap of the stock deals one new face-up card onto every column. Any card or run may fill an empty column, which gives you more freedom than Klondike — but every deal buries the cards you were working on.',
    rules: ['Build foundations up by suit from Ace to King.', 'Build the tableau down in alternating colours and move any valid run.', 'Any card or run may be placed in an empty column.', 'Tap the stock to deal one card face up onto each column.'],
    tips: ['Make every move you can before dealing — each deal covers seven cards.', 'Try to keep an empty column available before you deal.'],
  },
});

export const whitehead = defineGame({
  ...klondikeBase,
  id: 'whitehead',
  name: 'Whitehead',
  short: 'Whitehead',
  defaults: { draw: 1, passes: 1, build: 'same-color-down', seq: 'suit-down', empty: 'any', open: true, emptyLabel: '' },
  difficulty: 3,
  minutes: 8,
  info: {
    tagline: 'Open Klondike where you build down in the same colour.',
    about: 'Whitehead is a fully open Klondike variant: every tableau card is dealt face up, but cards are built down in the same colour (red on red, black on black). Runs can only be moved together if they are all one suit, and the stock may be gone through only once.',
    rules: ['Build foundations up by suit from Ace to King.', 'Build the tableau down by colour (e.g. 8♥ on 9♦).', 'Only same-suit runs can be moved as a unit.', 'Any card may fill an empty column. One pass through the stock.'],
    tips: ['Prefer building in suit — those runs stay movable.', 'Use the single pass wisely: plan before you draw.'],
  },
});

export default [klondike, klondike3, vegas, vegas3, doubleKlondike, thoughtful, easthaven, whitehead];
