// Depth-first solver with transposition table, forced safe moves and move ordering.
// Used for hints ("best move"), winnable-deal generation, and rewinding to the last winnable position.

import { applyMove, cloneState, legalMoves, findSafeFoundationMove, buildOK, MOVE, STOCK } from './core.js';

function stateKey(s) {
  const parts = [];
  const tabs = [];
  const sym = s.def.symmetricTabs !== false;
  for (let i = 0; i < s.p.length; i++) {
    const str = s.p[i].join(',');
    if (sym && s.specs[i].kind === 'tab') tabs.push(str);
    else parts.push(str);
  }
  if (sym) tabs.sort();
  let k = parts.join('|') + '#' + tabs.join('|');
  if (s.o.passes !== undefined && s.o.passes !== Infinity) k += '#' + s.v.pass;
  if (s.def.keyExtra) k += '#' + s.def.keyExtra(s);
  return k;
}

/** Moves that only shuffle cards between equivalent places and cannot help. */
function pointless(s, m) {
  if (m.t !== MOVE) return false;
  const fs = s.specs[m.f], ts = s.specs[m.to];
  if (fs.kind !== 'tab' || ts.kind !== 'tab') return false;
  const src = s.p[m.f];
  if (m.i === 0) return !s.p[m.to].length; // whole column into an empty column
  if (!s.up[src[m.i - 1]]) return false; // reveals a card: useful
  // Only a run that already sits on a proper parent is just "shuffled" by moving it.
  const rule = fs.seq && fs.seq !== 'any' ? fs.seq : fs.build;
  if (!buildOK(rule, s.cards[src[m.i - 1]], s.cards[src[m.i]], fs.wrap)) return false;
  // exposing that parent is still useful if it can then go to a foundation
  const card = s.cards[src[m.i - 1]];
  for (const f of s.ix.found) {
    const pile = s.p[f];
    if (!pile.length) { if (card.rank === 1) return false; continue; }
    const t = s.cards[pile[pile.length - 1]];
    if (t.suit === card.suit && t.rank === card.rank - 1) return false;
  }
  return true;
}

/**
 * @returns {{status:'won'|'lost'|'unknown', path:object[], nodes:number}}
 */
export function solve(st0, { maxNodes = 50000, maxMs = Infinity, allowPointless = false } = {}) {
  const def = st0.def;
  const branch = def.solverBranch || 0;
  const seen = new Set();
  const path = [];
  const t0 = Date.now();
  let nodes = 0, aborted = false, pruned = false;

  const root = cloneState(st0);
  seen.add(stateKey(root));

  function dfs(s, depth) {
    if (def.isWon(s)) return true;
    if (++nodes > maxNodes || ((nodes & 127) === 0 && Date.now() - t0 > maxMs) || depth > 1500) { aborted = true; return false; }

    const safe = def.solverSafe !== false ? findSafeFoundationMove(s) : null;
    let moves;
    if (safe) moves = [safe];
    else {
      moves = legalMoves(s, true);
      if (!allowPointless) {
        const n0 = moves.length;
        moves = moves.filter((m) => !pointless(s, m));
        if (moves.length !== n0) pruned = true;
      }
      if (moves.length > 1) {
        const sc = moves.map((m) => def.moveScore(s, m));
        const order = moves.map((_, i) => i).sort((a, b) => sc[b] - sc[a]);
        moves = order.map((i) => moves[i]);
        // Optional beam: only the best few moves per node (keeps two-deck games tractable).
        if (branch && moves.length > branch) {
          const stock = moves.find((m) => m.t === STOCK);
          moves = moves.slice(0, branch);
          pruned = true;
          if (stock && !moves.includes(stock)) moves.push(stock);
        }
      }
    }
    for (const m of moves) {
      const c = cloneState(s);
      if (!applyMove(c, m)) continue;
      const k = stateKey(c);
      if (seen.has(k)) continue;
      seen.add(k);
      path.push(m);
      if (dfs(c, depth + 1)) return true;
      if (aborted) return false;
      path.pop();
    }
    return false;
  }

  const won = dfs(root, 0);
  // A search that skipped moves can't prove a position lost.
  return { status: won ? 'won' : aborted || pruned ? 'unknown' : 'lost', path: won ? path.slice() : [], nodes };
}

/** Find the first non-pointless useful move by heuristics only (fallback when the solver gives up). */
export function heuristicMove(st) {
  const moves = legalMoves(st, true).filter((m) => m.t !== STOCK && !pointless(st, m));
  let best = null, bestScore = 0;
  for (const m of moves) {
    const sc = st.def.moveScore(st, m);
    if (sc > bestScore) { bestScore = sc; best = m; }
  }
  return best;
}

/**
 * How many stock taps until a useful move appears? Returns {count, move} or null.
 * Simulates up to two full stock cycles.
 */
export function stockTapsToUseful(st) {
  if (!st.def.canStock(st)) return null;
  const c = cloneState(st);
  const limit = c.n * 2 + 4;
  const seen = new Set();
  for (let k = 1; k <= limit; k++) {
    if (!c.def.canStock(c)) return null;
    if (!applyMove(c, { t: STOCK })) return null;
    const key = c.p.join('|');
    if (seen.has(key)) return null;
    seen.add(key);
    const m = heuristicMove(c);
    if (m) return { count: k, move: m, state: c };
  }
  return null;
}

/** Is there anything productive left to do? (cheap check used for the "no more moves" banner) */
export function hasUsefulMove(st) {
  if (heuristicMove(st)) return true;
  const any = legalMoves(st, true).filter((m) => m.t !== STOCK && !pointless(st, m));
  if (any.length) return true;
  return !!stockTapsToUseful(st);
}

/**
 * Hint for the current position.
 * Returns one of:
 *   {kind:'move', move, source:'solver'|'heuristic'}
 *   {kind:'stock', count, then:move}      — tap the stock `count` times, then play `then`
 *   {kind:'none', status}                 — nothing useful ('lost' if proven unwinnable)
 */
export function findHint(st, budget = { maxNodes: 40000, maxMs: 450 }) {
  let res = { status: 'unknown', path: [] };
  if (st.def.winnableCheck) res = solve(st, budget);
  if (res.status === 'won' && res.path.length) {
    let k = 0;
    while (k < res.path.length && res.path[k].t === STOCK) k++;
    if (k === 0) return { kind: 'move', move: res.path[0], source: 'solver', status: 'won' };
    return { kind: 'stock', count: k, then: res.path[k] || null, source: 'solver', status: 'won' };
  }
  const h = heuristicMove(st);
  if (h) return { kind: 'move', move: h, source: 'heuristic', status: res.status };
  const sk = stockTapsToUseful(st);
  if (sk) return { kind: 'stock', count: sk.count, then: sk.move, source: 'heuristic', status: res.status };
  const any = legalMoves(st, true).filter((m) => m.t !== STOCK);
  if (any.length && res.status !== 'lost') return { kind: 'move', move: any[0], source: 'fallback', status: res.status };
  return { kind: 'none', status: res.status };
}

/**
 * Walk back through history snapshots and return the latest index the solver can still win from.
 * `restoreAt(i)` must return a state for snapshot i. Calls `onProgress(i, total)`.
 */
export function findLastWinnable(count, restoreAt, { perNodes = 20000, totalMs = 9000, onProgress } = {}) {
  const t0 = Date.now();
  let unknownSeen = false;
  for (let i = count - 1; i >= 0; i--) {
    if (Date.now() - t0 > totalMs) return { index: -1, reason: 'timeout', unknownSeen: true };
    const st = restoreAt(i);
    if (onProgress) onProgress(count - 1 - i, count);
    const r = solve(st, { maxNodes: perNodes, maxMs: 900 });
    if (r.status === 'won') return { index: i, path: r.path };
    if (r.status === 'unknown') unknownSeen = true;
  }
  return { index: -1, reason: unknownSeen ? 'unknown' : 'lost', unknownSeen };
}
