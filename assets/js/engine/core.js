// Generic solitaire engine. DOM-free so it runs in the page, in the solver worker and in Node tests.
//
// A game definition ("def") describes piles with declarative rules and may override any of the
// base methods below. State is a plain object:
//   st.def    the definition            st.o   options (draw count, suits, ...)
//   st.cards  card table (id -> {rank, suit, red})
//   st.specs  pile rule specs           st.p   pile contents (arrays of card ids, bottom -> top)
//   st.up     Uint8Array face-up flags  st.v   game variables (score, passes, earnings, ...)
//   st.ix     pile indices grouped by kind

import { makeCards } from './cards.js';
import { makeRng, shuffle } from './rng.js';

export const MOVE = 'x', STOCK = 's', ACTION = 'a';

// ---------------------------------------------------------------- rank / build helpers
const up1 = (r, wrap) => (r === 13 ? (wrap ? 1 : 14) : r + 1);
const dn1 = (r, wrap) => (r === 1 ? (wrap ? 13 : 0) : r - 1);

/** Does card `c` go on top of card `t` according to `rule`? */
export function buildOK(rule, t, c, wrap) {
  switch (rule) {
    case 'alt-down': return c.red !== t.red && c.rank === dn1(t.rank, wrap);
    case 'suit-down': return c.suit === t.suit && c.rank === dn1(t.rank, wrap);
    case 'down': return c.rank === dn1(t.rank, wrap);
    case 'alt-up': return c.red !== t.red && c.rank === up1(t.rank, wrap);
    case 'suit-up': return c.suit === t.suit && c.rank === up1(t.rank, wrap);
    case 'up': return c.rank === up1(t.rank, wrap);
    case 'suit-updown': return c.suit === t.suit && (c.rank === up1(t.rank, wrap) || c.rank === dn1(t.rank, wrap));
    case 'updown': return c.rank === up1(t.rank, wrap) || c.rank === dn1(t.rank, wrap);
    case 'same-color-down': return c.red === t.red && c.rank === dn1(t.rank, wrap);
    case 'any': return true;
    default: return false;
  }
}

/** Is the run p[from..] a valid movable sequence under `rule`? */
export function isRun(st, pile, from, rule, wrap) {
  const { cards, up } = st;
  for (let k = from; k < pile.length; k++) if (!up[pile[k]]) return false;
  if (rule === 'any') return true;
  for (let k = from + 1; k < pile.length; k++) {
    if (!buildOK(rule, cards[pile[k - 1]], cards[pile[k]], wrap)) return false;
  }
  return true;
}

// ---------------------------------------------------------------- base definition
export const base = {
  id: 'base',
  name: 'Solitaire',
  decks: () => 1,
  suits: () => [0, 1, 2, 3],
  defaults: {},
  autoFlip: true,          // flip the exposed top card of tableau piles
  supermove: false,        // FreeCell-style capacity limit for moving runs
  foundTakeback: true,     // allow dragging a card back off a foundation
  scoring: 'standard',     // 'standard' | 'vegas' | 'count' | 'peaks' | 'none'
  winnableCheck: true,     // solver is useful for this game (hints, winnable deals)

  piles(/* o */) { return []; },
  deal(/* st, deck, rng */) {},
  vars(/* o */) { return {}; },

  // ---- dragging
  canDrag(st, pi, ci) {
    const pile = st.p[pi], len = pile.length;
    if (ci < 0 || ci >= len || !st.up[pile[ci]]) return false;
    const s = st.specs[pi];
    switch (s.kind) {
      case 'tab':
        if (ci === len - 1) return s.move !== 'none';
        if (!s.seq) return false;
        return isRun(st, pile, ci, s.seq, s.wrap);
      case 'found':
        return this.foundTakeback && ci === len - 1 && !s.locked;
      case 'slot':
        return ci === len - 1 && this.isFree(st, pi);
      case 'waste': case 'cell': case 'reserve':
        return ci === len - 1 && s.move !== 'none';
      default:
        return false;
    }
  },

  /** Slot piles (Pyramid, TriPeaks) are free when every covering pile is empty. */
  isFree(st, pi) {
    const cov = st.specs[pi].covers;
    if (!cov) return true;
    for (let k = 0; k < cov.length; k++) if (st.p[cov[k]].length) return false;
    return true;
  },

  maxMovable(st, to) {
    let cells = 0, empty = 0;
    for (const c of st.ix.cell) if (!st.p[c].length) cells++;
    for (const t of st.ix.tab) if (t !== to && !st.p[t].length && st.specs[t].empty !== 'none') empty++;
    return (cells + 1) * (1 << empty);
  },

  // ---- dropping
  canDrop(st, from, ci, to) {
    if (from === to) return false;
    const s = st.specs[to], dst = st.p[to], src = st.p[from];
    const n = src.length - ci;
    const c = st.cards[src[ci]];
    switch (s.kind) {
      case 'tab': {
        if (s.accept === 'none') return false;
        if (s.max && dst.length + n > s.max) return false;
        if (s.from && !s.from.includes(st.specs[from].kind)) return false;
        if (!dst.length) {
          if (!this.emptyOK(st, s.empty, c, from, ci)) return false;
        } else if (!buildOK(s.build, st.cards[dst[dst.length - 1]], c, s.wrap)) return false;
        if (this.supermove && n > 1 && n > this.maxMovable(st, dst.length ? -1 : to)) return false;
        return true;
      }
      case 'found': {
        if (n !== 1 || s.accept === 'none') return false;
        if (st.specs[from].kind === 'found') return false; // shuffling between foundations never helps
        return this.foundOK(st, s, dst, c);
      }
      case 'cell':
        return n === 1 && !dst.length;
      case 'waste':
        if (!s.build || n !== 1 || !dst.length) return false;
        if (s.from && !s.from.includes(st.specs[from].kind)) return false;
        return buildOK(s.build, st.cards[dst[dst.length - 1]], c, s.wrap);
      default:
        return false;
    }
  },

  emptyOK(st, rule, c /*, from, ci */) {
    switch (rule) {
      case undefined: case 'any': return true;
      case 'king': return c.rank === 13;
      case 'none': return false;
      default: return typeof rule === 'number' ? c.rank === rule : false;
    }
  },

  foundOK(st, s, dst, c) {
    const wrap = s.wrap;
    if (!dst.length) {
      const base = s.base === 'v' ? st.v.base : (s.base || (s.dir === 'down' ? 13 : 1));
      return c.rank === base && (s.suit === undefined || s.suit === c.suit);
    }
    if (dst.length >= (s.full || 13)) return false;
    const t = st.cards[dst[dst.length - 1]];
    if (s.step) return c.rank === ((t.rank - 1 + s.step) % 13) + 1;
    if (!s.anySuit && t.suit !== c.suit) return false;
    return s.dir === 'down' ? c.rank === dn1(t.rank, wrap) : c.rank === up1(t.rank, wrap);
  },

  // ---- applying
  transfer(st, from, ci, to) {
    const moved = st.p[from].splice(ci);
    const dst = st.p[to];
    for (let k = 0; k < moved.length; k++) { dst.push(moved[k]); st.up[moved[k]] = 1; }
    return moved;
  },

  /** Default stock: Klondike style. Draw `o.draw` cards to waste, recycle while passes remain. */
  canStock(st) {
    const sx = st.ix.stock[0];
    if (sx === undefined) return false;
    if (st.p[sx].length) return true;
    const wx = st.ix.waste[0];
    return wx !== undefined && st.p[wx].length > 0 && this.passesLeft(st) > 0;
  },
  /** Recycles of the waste still allowed. `o.passes` is the total number of passes through the stock. */
  passesLeft(st) {
    const max = st.o.passes ?? Infinity;
    return max - 1 - st.v.pass;
  },
  /** Explain why the stock can't be used right now (shown as a toast), or '' if it can. */
  stockBlocked(st) {
    const sx = st.ix.stock[0];
    if (sx === undefined) return '';
    if (!st.p[sx].length && st.ix.waste.length && st.p[st.ix.waste[0]].length && this.passesLeft(st) <= 0) return 'No passes left through the stock.';
    return '';
  },
  stock(st, ev) {
    const sx = st.ix.stock[0], wx = st.ix.waste[0];
    const s = st.p[sx], w = st.p[wx];
    if (s.length) {
      const n = Math.min(st.o.draw || 1, s.length);
      for (let k = 0; k < n; k++) { const c = s.pop(); st.up[c] = 1; w.push(c); }
      ev.dealt = n;
      return true;
    }
    if (w.length && this.passesLeft(st) > 0) {
      while (w.length) { const c = w.pop(); st.up[c] = 0; s.push(c); }
      st.v.pass++;
      ev.recycled = true;
      return true;
    }
    return false;
  },

  action(/* st, name, ev */) { return false; },
  actions(/* st */) { return []; },

  /** Post-move housekeeping: flip exposed tableau cards. */
  after(st, ev) {
    if (!this.autoFlip) return;
    for (const t of st.ix.tab) {
      const pile = st.p[t];
      if (pile.length && !st.up[pile[pile.length - 1]]) { st.up[pile[pile.length - 1]] = 1; ev.flips = (ev.flips || 0) + 1; }
    }
    for (const t of st.ix.slot) {
      const pile = st.p[t];
      if (pile.length && !st.up[pile[pile.length - 1]] && this.isFree(st, t)) { st.up[pile[pile.length - 1]] = 1; ev.flips = (ev.flips || 0) + 1; }
    }
  },

  foundCount(st) {
    let n = 0;
    for (const f of st.ix.found) n += st.p[f].length;
    return n;
  },
  isWon(st) { return this.foundCount(st) === st.n; },
  progress(st) { return this.foundCount(st) / st.n; },

  /** Extra legal moves beyond transfers and stock (pyramid kings, etc.). */
  extraMoves(/* st, out */) {},

  /** Order moves for hints and the solver; higher = better. */
  moveScore(st, m) { return defaultMoveScore(st, m); },

  /** Scoring hook. */
  score(st, m, ev) { scoreStandard(st, m, ev); },
};

export function defineGame(over) {
  const d = Object.assign(Object.create(base), over);
  d.defaults = { ...(over.defaults || {}) };
  return d;
}

// ---------------------------------------------------------------- state
export function createGame(def, opts = {}, seed = '1') {
  const o = { ...def.defaults, ...opts };
  const cards = makeCards(def.decks(o), def.suits(o));
  const specs = def.piles(o);
  const st = {
    def, o, seed: String(seed), cards, specs,
    n: cards.length,
    p: specs.map(() => []),
    up: new Uint8Array(cards.length),
    v: { pass: 0, score: 0, moves: 0, earned: 0, ...def.vars(o) },
    ix: indexPiles(specs),
  };
  const deck = shuffle(cards.map((_, i) => i), makeRng(`${def.id}|${JSON.stringify(sortKeys(o))}|${seed}`));
  def.deal(st, deck, makeRng(`${seed}|aux`));
  if (def.scoring === 'vegas') st.v.score = -(o.buyIn ?? 52);
  const ev = {};
  def.after(st, ev);
  return st;
}

function sortKeys(o) {
  const out = {};
  for (const k of Object.keys(o).sort()) if (!['buyIn', 'payout', 'stake'].includes(k)) out[k] = o[k];
  return out;
}

export function indexPiles(specs) {
  const ix = { stock: [], waste: [], found: [], tab: [], cell: [], reserve: [], slot: [], discard: [] };
  specs.forEach((s, i) => { (ix[s.kind] || (ix[s.kind] = [])).push(i); });
  return ix;
}

export function snapshot(st) {
  return { p: st.p.map((a) => a.slice()), up: st.up.slice(), v: { ...st.v } };
}
export function restore(st, snap) {
  st.p = snap.p.map((a) => a.slice());
  st.up = snap.up.slice();
  st.v = { ...snap.v };
}
export function cloneState(st) {
  return { ...st, p: st.p.map((a) => a.slice()), up: st.up.slice(), v: { ...st.v } };
}

/** Deal helper: put `n` cards from the deck onto pile `pi`, the last `upCount` face up. */
export function dealTo(st, deck, pi, n, upCount = 1) {
  for (let k = 0; k < n; k++) {
    const c = deck.pop();
    st.p[pi].push(c);
    st.up[c] = k >= n - upCount ? 1 : 0;
  }
}
export function dealRest(st, deck, pi, faceUp = false) {
  while (deck.length) { const c = deck.pop(); st.p[pi].push(c); st.up[c] = faceUp ? 1 : 0; }
}

// ---------------------------------------------------------------- moves
export function applyMove(st, m) {
  const def = st.def;
  const ev = { type: m.t };
  if (m.t === MOVE) {
    const fromKind = st.specs[m.f].kind, toKind = st.specs[m.to].kind;
    ev.fromKind = fromKind; ev.toKind = toKind;
    ev.cards = def.transfer(st, m.f, m.i, m.to, ev);
    ev.toFound = toKind === 'found';
    ev.fromFound = fromKind === 'found';
  } else if (m.t === STOCK) {
    if (!def.stock(st, ev)) return null;
  } else if (m.t === ACTION) {
    if (!def.action(st, m.a, ev)) return null;
  }
  def.after(st, ev);
  st.v.moves++;
  def.score(st, m, ev);
  return ev;
}

/** Enumerate legal moves. `lean` skips duplicate empty targets (used by the solver). */
export function legalMoves(st, lean = false) {
  const def = st.def, out = [];
  const np = st.p.length;
  for (let f = 0; f < np; f++) {
    const pile = st.p[f], len = pile.length;
    if (!len) continue;
    const kind = st.specs[f].kind;
    if (kind === 'stock' && !def.stockDraggable) continue;
    for (let ci = len - 1; ci >= 0; ci--) {
      if (!def.canDrag(st, f, ci)) break;
      let usedEmpty = false;
      for (let t = 0; t < np; t++) {
        if (t === f) continue;
        const tk = st.specs[t].kind;
        const dedupe = lean && def.leanEmpty !== false && !st.p[t].length && (tk === 'tab' || tk === 'cell');
        if (dedupe) {
          if (usedEmpty === tk) continue;
          if (ci === 0 && kind === tk && !def.wholePileToEmpty) continue; // pointless relocation
        }
        if (def.canDrop(st, f, ci, t)) {
          out.push({ t: MOVE, f, i: ci, to: t });
          if (dedupe) usedEmpty = tk;
        }
      }
      if (kind !== 'tab') break;
    }
  }
  def.extraMoves(st, out);
  if (def.canStock(st)) out.push({ t: STOCK });
  for (const a of def.actions(st)) out.push({ t: ACTION, a });
  return out;
}

export function sameMove(a, b) {
  return a && b && a.t === b.t && a.f === b.f && a.i === b.i && a.to === b.to && a.a === b.a;
}

// ---------------------------------------------------------------- heuristics
export function defaultMoveScore(st, m) {
  if (m.t === STOCK) return -5;
  if (m.t === ACTION) return -40;
  const fs = st.specs[m.f], ts = st.specs[m.to];
  const src = st.p[m.f];
  let s = 0;
  if (ts.kind === 'found') s += 100 - st.cards[src[m.i]].rank;
  if (fs.kind === 'found') s -= 60;
  if (ts.kind === 'cell') s -= 15;
  if (fs.kind === 'cell') s += 25;
  if (fs.kind === 'waste') s += 30;
  if (fs.kind === 'reserve') s += 35;
  if (fs.kind === 'tab' || fs.kind === 'slot') {
    if (m.i > 0 && !st.up[src[m.i - 1]]) s += 60; // reveals a face-down card
    if (m.i === 0) s += st.p[m.to].length ? 25 : -20; // empties a column (good) / just relocates
    if (m.i > 0 && st.up[src[m.i - 1]] && ts.kind === 'tab') s -= 8; // shifting between face-up parents
  }
  if (ts.kind === 'tab' && !st.p[m.to].length) s -= 10;
  // dig towards low cards in the source; avoid burying low cards in the destination
  if (fs.kind === 'tab') {
    let low = 14;
    for (let k = 0; k < m.i; k++) if (st.up[src[k]]) low = Math.min(low, st.cards[src[k]].rank);
    s += (14 - low) * 0.8;
  }
  if (ts.kind === 'tab') {
    const dst = st.p[m.to];
    let low = 14;
    for (let k = 0; k < dst.length; k++) low = Math.min(low, st.cards[dst[k]].rank);
    s -= (14 - low) * 0.5;
  }
  return s;
}

/** Standard Windows-like scoring for Klondike-family games, plus Vegas earnings. */
export function scoreStandard(st, m, ev) {
  const v = st.v;
  if (st.def.scoring === 'vegas') {
    const pay = st.o.payout ?? 5;
    if (ev.toFound) { v.score += pay; v.earned += pay; }
    if (ev.fromFound) { v.score -= pay; v.earned -= pay; }
    return;
  }
  if (st.def.scoring === 'none') return;
  if (m.t === MOVE) {
    if (ev.toFound) v.score += 10;
    if (ev.fromFound) v.score -= 15;
    if (ev.fromKind === 'waste' && ev.toKind === 'tab') v.score += 5;
  }
  if (ev.flips) v.score += 5 * ev.flips;
  if (ev.recycled && (st.o.draw || 1) === 1) v.score = Math.max(0, v.score - 100);
  if (ev.removedRuns) v.score += 100 * ev.removedRuns;
  if (v.score < 0 && st.def.scoring !== 'vegas') v.score = 0;
}

// ---------------------------------------------------------------- auto play helpers
/** A foundation move that can never hurt (classic "safe" auto-play). */
export function findSafeFoundationMove(st) {
  const def = st.def;
  const found = st.ix.found;
  if (!found.length) return null;
  const minBySuit = [0, 0, 0, 0];
  // minimal rank reached per suit across all foundations of that suit (multi-deck aware)
  const perSuit = [[], [], [], []];
  for (const f of found) {
    const pile = st.p[f];
    if (pile.length) { const c = st.cards[pile[pile.length - 1]]; perSuit[c.suit].push(c.rank); }
  }
  const decks = st.n / 52;
  for (let s = 0; s < 4; s++) {
    const arr = perSuit[s];
    minBySuit[s] = arr.length < decks ? 0 : Math.min(...arr);
  }
  const tabBuild = st.ix.tab.length ? st.specs[st.ix.tab[0]].build : 'alt-down';
  for (let f = 0; f < st.p.length; f++) {
    const k = st.specs[f].kind;
    if (k === 'found' || k === 'stock') continue;
    const pile = st.p[f];
    if (!pile.length) continue;
    const ci = pile.length - 1;
    if (!def.canDrag(st, f, ci)) continue;
    const c = st.cards[pile[ci]];
    let safe = c.rank <= 2;
    if (!safe) {
      if (tabBuild === 'alt-down') {
        const opp = c.red ? [0, 2] : [1, 3];
        safe = minBySuit[opp[0]] >= c.rank - 1 && minBySuit[opp[1]] >= c.rank - 1;
      } else if (tabBuild === 'suit-down' || tabBuild === 'suit-updown' || tabBuild === 'none') {
        safe = true;
      } else {
        safe = Math.min(...minBySuit) >= c.rank - 1;
      }
    }
    if (!safe) continue;
    for (const t of found) if (def.canDrop(st, f, ci, t)) return { t: MOVE, f, i: ci, to: t };
  }
  return null;
}

/** Any move of a card onto a foundation (used for auto-finish). */
export function findFoundationMove(st) {
  for (let f = 0; f < st.p.length; f++) {
    const pile = st.p[f];
    if (!pile.length || st.specs[f].kind === 'found' || st.specs[f].kind === 'stock') continue;
    const ci = pile.length - 1;
    if (!st.def.canDrag(st, f, ci)) continue;
    for (const t of st.ix.found) if (st.def.canDrop(st, f, ci, t)) return { t: MOVE, f, i: ci, to: t };
  }
  return null;
}

/** True when the rest of the game can be won with foundation moves (and stock draws) only. */
export function canAutoFinish(st) {
  if (st.def.isWon(st)) return false;
  for (const t of st.ix.tab) for (const c of st.p[t]) if (!st.up[c]) return false;
  const c = cloneState(st);
  let guard = 0, idle = 0;
  while (!c.def.isWon(c) && guard++ < 2000) {
    const m = findFoundationMove(c);
    if (m) { applyMove(c, m); idle = 0; continue; }
    if (c.def.canStock(c) && idle < c.n + 2) { applyMove(c, { t: STOCK }); idle++; continue; }
    return false;
  }
  return c.def.isWon(c);
}

/** Best destination for a tapped card: foundation first, then built-on piles, then empties. */
export function bestTarget(st, f, ci) {
  const def = st.def;
  if (!def.canDrag(st, f, ci)) return -1;
  let best = -1, bestScore = -Infinity;
  for (let t = 0; t < st.p.length; t++) {
    if (t === f || !def.canDrop(st, f, ci, t)) continue;
    const s = st.specs[t];
    let sc = 0;
    if (s.kind === 'found') sc = 100;
    else if (s.kind === 'waste') sc = 90;
    else if (s.kind === 'slot') sc = 80;
    else if (st.p[t].length) sc = 50;
    else if (s.kind === 'tab') sc = ci === 0 && st.specs[f].kind === 'tab' ? -100 : 20;
    else if (s.kind === 'cell') sc = 5;
    if (def.tapScore) sc = def.tapScore(st, f, ci, t, sc);
    sc -= t * 0.01; // stable left-to-right preference
    if (sc > bestScore) { bestScore = sc; best = t; }
  }
  return bestScore <= -100 ? -1 : best;
}
