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
 * Taking a card back off a foundation. Many games allow it and a few deals need it, but as a hint on
 * its own it starts a loop: the next hint just sends the card home again (and in Vegas each trip costs
 * and repays coins). Only a winning line found by the solver may use one.
 */
function fromFoundation(s, m) {
  return m.t === MOVE && s.specs[m.f].kind === 'found';
}

/** Moves worth suggesting when nothing better is known: no takebacks, no pointless shuffles, no stock. */
function productiveMoves(st) {
  return legalMoves(st, true).filter((m) => m.t !== STOCK && !fromFoundation(st, m) && !pointless(st, m));
}

/**
 * Look for a winning line.
 *
 * By default it first looks for a line that leaves the foundations alone, and only if that fails does
 * it search again with takebacks allowed, in whatever budget is left. Winning lines therefore take a
 * card back only when nothing simpler was found. `allowTakebacks: true / false` runs a single search.
 *
 * @returns {{status:'won'|'lost'|'unknown', path:object[], nodes:number}}
 */
export function solve(st0, { maxNodes = 50000, maxMs = Infinity, allowPointless = false, allowTakebacks, avoid = null } = {}) {
  if (allowTakebacks !== undefined) return search(st0, { maxNodes, maxMs, allowPointless, allowTakebacks, avoid });
  const t0 = Date.now();
  const first = search(st0, { maxNodes, maxMs, allowPointless, allowTakebacks: false, avoid });
  // Nothing was skipped (the game has no takebacks, or none ever came up): the second search would repeat the first.
  if (first.status === 'won' || !first.skippedTakebacks) return first;
  const nodesLeft = maxNodes - first.nodes, msLeft = maxMs - (Date.now() - t0);
  if (nodesLeft <= 0 || msLeft <= 0) return first;
  const second = search(st0, { maxNodes: nodesLeft, maxMs: msLeft, allowPointless, allowTakebacks: true, avoid });
  return { ...second, nodes: first.nodes + second.nodes };
}

/** One depth-first search. `avoid` holds position keys (see stateKey) the line must not pass through. */
function search(st0, { maxNodes, maxMs, allowPointless, allowTakebacks, avoid }) {
  const def = st0.def;
  const branch = def.solverBranch || 0;
  const seen = new Set();
  const path = [];
  const t0 = Date.now();
  let nodes = 0, aborted = false, pruned = false, skippedTakebacks = false;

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
      if (!allowPointless || !allowTakebacks) {
        const n0 = moves.length;
        moves = moves.filter((m) => {
          if (!allowTakebacks && fromFoundation(s, m)) { skippedTakebacks = true; return false; }
          return allowPointless || !pointless(s, m);
        });
        if (moves.length !== n0) pruned = true; // skipped moves: a failed search proves nothing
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
      if (avoid && avoid.has(k)) { pruned = true; continue; }
      path.push(m);
      if (dfs(c, depth + 1)) return true;
      if (aborted) return false;
      path.pop();
    }
    return false;
  }

  const won = dfs(root, 0);
  // A search that skipped moves can't prove a position lost.
  return { status: won ? 'won' : aborted || pruned ? 'unknown' : 'lost', path: won ? path.slice() : [], nodes, skippedTakebacks };
}

/**
 * Find the first non-pointless useful move by heuristics only (fallback when the solver gives up).
 * `avoid` (exact position keys, see exactKey) rules out moves that lead back to one of those positions.
 */
export function heuristicMove(st, avoid = null) {
  const moves = productiveMoves(st);
  let best = null, bestScore = 0;
  for (const m of moves) {
    const sc = st.def.moveScore(st, m);
    if (sc > bestScore && !leadsTo(st, m, avoid)) { bestScore = sc; best = m; }
  }
  return best;
}

/** Exact position: every pile, every face, and the stock pass (unlike stateKey, nothing is merged). */
function exactKey(st) {
  return st.p.join('|') + '#' + st.up.join('') + '#' + st.v.pass;
}

/** Does playing `m` arrive at one of the positions in `avoid`? */
function leadsTo(st, m, avoid) {
  if (!avoid || !avoid.size) return false;
  const c = cloneState(st);
  return applyMove(c, m) ? avoid.has(exactKey(c)) : false;
}

/**
 * How many stock taps until a useful move appears? Returns {count, move} or null.
 * Simulates up to two full stock cycles.
 */
export function stockTapsToUseful(st, avoid = null) {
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
    const m = heuristicMove(c, avoid);
    if (m) return { count: k, move: m, state: c };
  }
  return null;
}

/** Is there anything productive left to do? (cheap check used for the "no more moves" banner) */
export function hasUsefulMove(st) {
  if (productiveMoves(st).length) return true;
  return !!stockTapsToUseful(st);
}

// ---------------------------------------------------------------- hint memory
// Each hint used to be worked out from scratch, so two hints in a row could each suggest a move the
// other undoes (a card to a free cell and back, between two columns and back, off a foundation and home
// again) and following the hint button went round in circles. Hints for a deal therefore remember:
//   * the winning line they found last, and keep following it while the player does;
//   * every position a hint was asked in, and never lead back to one of them.
// So following the hints always moves forward. The memory starts again with each deal, and when a game
// is back at its first position (a replay, or undoing everything).
const memo = { deal: '', plan: null, asked: new Set(), askedKeys: new Set() };

function hintMemory(st) {
  const deal = `${st.def.id}|${JSON.stringify(st.o)}|${st.seed}`;
  if (memo.deal !== deal || !st.v.moves) {
    memo.deal = deal; memo.plan = null; memo.asked = new Set(); memo.askedKeys = new Set();
  }
  return memo;
}

/** A winning line plus every position along it, so a later hint can pick it up where the player is. */
function makePlan(st, path) {
  const at = new Map();
  const c = cloneState(st);
  at.set(exactKey(c), 0);
  for (let i = 0; i < path.length; i++) {
    if (!applyMove(c, path[i])) return null;
    at.set(exactKey(c), i + 1);
  }
  return { path, at };
}

function isLegalNow(st, m) {
  if (!m) return false;
  if (m.t === STOCK) return st.def.canStock(st);
  if (m.t !== MOVE) return st.def.actions(st).includes(m.a);
  return st.p[m.f]?.length > m.i && st.def.canDrag(st, m.f, m.i) && st.def.canDrop(st, m.f, m.i, m.to);
}

function hintFromPath(path) {
  let k = 0;
  while (k < path.length && path[k].t === STOCK) k++;
  if (k === 0) return { kind: 'move', move: path[0], source: 'solver', status: 'won' };
  return { kind: 'stock', count: k, then: path[k] || null, source: 'solver', status: 'won' };
}

/**
 * Hint for the current position.
 * Returns one of:
 *   {kind:'move', move, source:'solver'|'heuristic'|'fallback'}
 *   {kind:'stock', count, then:move}      — tap the stock `count` times, then play `then`
 *   {kind:'none', status}                 — nothing useful ('lost' if proven unwinnable)
 */
export function findHint(st, budget = { maxNodes: 40000, maxMs: 450 }) {
  const mem = hintMemory(st);
  const here = exactKey(st);

  // Still on the winning line found earlier: keep following it rather than search for a different one.
  const i = mem.plan ? mem.plan.at.get(here) : undefined;
  if (i !== undefined && i < mem.plan.path.length && isLegalNow(st, mem.plan.path[i])) {
    mem.asked.add(here); mem.askedKeys.add(stateKey(st));
    return hintFromPath(mem.plan.path.slice(i));
  }
  mem.plan = null;

  let res = { status: 'unknown', path: [] };
  if (st.def.winnableCheck) res = solve(st, { ...budget, avoid: mem.askedKeys });
  mem.asked.add(here); mem.askedKeys.add(stateKey(st));
  if (res.status === 'won' && res.path.length) {
    mem.plan = makePlan(st, res.path);
    return hintFromPath(res.path);
  }
  const h = heuristicMove(st, mem.asked);
  if (h) return { kind: 'move', move: h, source: 'heuristic', status: res.status };
  const sk = stockTapsToUseful(st, mem.asked);
  if (sk) return { kind: 'stock', count: sk.count, then: sk.move, source: 'heuristic', status: res.status };
  // Last resort: any move that changes something. Never a takeback, a pointless shuffle, or a way back.
  const any = productiveMoves(st).filter((m) => !leadsTo(st, m, mem.asked));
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
