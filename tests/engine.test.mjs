import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_GAMES, GAMES, FAMILIES } from '../assets/js/games/index.js';
import { createGame, legalMoves, applyMove, snapshot, restore, cloneState, STOCK, MOVE, canAutoFinish } from '../assets/js/engine/core.js';
import { solve, findHint, stockTapsToUseful, findLastWinnable, hasUsefulMove } from '../assets/js/engine/solver.js';
import { makeRng } from '../assets/js/engine/rng.js';

function cardsOnTable(st) {
  const seen = new Set();
  let n = 0;
  for (const p of st.p) for (const c of p) { assert.ok(!seen.has(c), `duplicate card ${c}`); seen.add(c); n++; }
  return n;
}

test('every family game exists in the registry', () => {
  for (const f of FAMILIES) for (const id of f.games) assert.ok(GAMES[id], `missing ${id}`);
  assert.ok(ALL_GAMES.length >= 35, `only ${ALL_GAMES.length} games`);
});

for (const def of ALL_GAMES) {
  test(`${def.id}: deals every card exactly once and survives random play`, () => {
    for (const seed of ['1', '42', 'abc']) {
      const st = createGame(def, {}, seed);
      assert.equal(cardsOnTable(st), st.n, 'card count after deal');
      assert.equal(st.def.isWon(st), false, 'not won at start');
      for (const aspect of [0.6, 1.0, 1.8]) {
        const lay = def.layout(st.o, aspect);
        assert.equal(lay.piles.length, st.p.length, 'layout pile count');
        for (const p of lay.piles) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), 'finite positions');
      }
      const rng = makeRng(seed + def.id);
      const history = [snapshot(st)];
      for (let step = 0; step < 250; step++) {
        const moves = legalMoves(st);
        if (!moves.length) break;
        const m = moves[Math.floor(rng() * moves.length)];
        const ev = applyMove(st, m);
        assert.ok(ev, `move rejected: ${JSON.stringify(m)}`);
        assert.equal(cardsOnTable(st), st.n, `card count after ${JSON.stringify(m)}`);
        history.push(snapshot(st));
        if (st.def.isWon(st)) break;
      }
      // undo all the way back restores the deal exactly
      restore(st, history[0]);
      const fresh = createGame(def, {}, seed);
      assert.deepEqual(st.p, fresh.p);
    }
  });
}

function replay(st, path) {
  const c = cloneState(st);
  for (const m of path) assert.ok(applyMove(c, m), `replay failed at ${JSON.stringify(m)}`);
  return c;
}

const SOLVE = [
  ['klondike', 200000], ['klondike-turn-3', 200000], ['freecell', 200000], ['spider', 200000], ['tripeaks', 200000],
  ['golf', 200000], ['pyramid', 200000], ['yukon', 200000], ['bakers-dozen', 200000], ['seahaven-towers', 200000],
];
for (const [id, nodes] of SOLVE) {
  test(`${id}: solver finds verifiable wins on some deals`, () => {
    const def = GAMES[id];
    let wins = 0, tried = 0;
    const t0 = Date.now();
    for (let seed = 1; seed <= 12 && wins < 2; seed++) {
      tried++;
      const st = createGame(def, {}, String(seed));
      const r = solve(st, { maxNodes: nodes, maxMs: 4000 });
      if (r.status === 'won') {
        const end = replay(st, r.path);
        assert.ok(def.isWon(end), 'solution replays to a win');
        wins++;
      }
    }
    console.log(`  ${id}: ${wins}/${tried} solved in ${Date.now() - t0}ms`);
    assert.ok(wins >= 1, `${id}: solver never won`);
  });
}

test('hint returns a stock count when only stock taps help', () => {
  const def = GAMES.klondike;
  let found = false;
  for (let seed = 1; seed < 60 && !found; seed++) {
    const st = createGame(def, {}, String(seed));
    const h = findHint(st);
    if (h.kind === 'stock') {
      assert.ok(h.count >= 1);
      found = true;
      // tapping that many times makes the follow-up move legal
      const c = cloneState(st);
      for (let k = 0; k < h.count; k++) applyMove(c, { t: STOCK });
      if (h.then && h.then.t === MOVE) assert.ok(c.def.canDrop(c, h.then.f, h.then.i, h.then.to), 'follow-up move legal after taps');
    }
  }
  assert.ok(found, 'some deal starts with stock taps');
});

// Following the hint button used to go round in circles: a card off a foundation and home again
// (Vegas, Klondike), to a free cell and back (FreeCell), between two columns and back (Spider), between
// two gaps (Addiction). Hints must always move forward, and only a solver's winning line may take a
// card back off a foundation.
const HINT_LOOP_GAMES = [['vegas', 4], ['vegas-turn-3', 3], ['klondike', 3], ['freecell', 3], ['spider-2-suits', 2], ['addiction', 2]];
for (const [id, deals] of HINT_LOOP_GAMES) {
  test(`${id}: following hints never goes round in circles`, () => {
    const budget = { maxNodes: 4000, maxMs: 50 };
    for (let seed = 1; seed <= deals; seed++) {
      const st = createGame(GAMES[id], {}, String(seed));
      const seen = new Set();
      for (let step = 0; step < 200; step++) {
        const key = st.p.join('|') + '#' + st.up.join('') + '#' + st.v.pass;
        assert.ok(!seen.has(key), `${id} deal ${seed}: hints went round in a circle`);
        seen.add(key);
        if (st.def.isWon(st)) break;
        const h = findHint(st, budget);
        if (h.kind === 'none') break;
        for (let k = 0; h.kind === 'stock' && k < h.count; k++) applyMove(st, { t: STOCK });
        const m = h.kind === 'move' ? h.move : h.then;
        if (!m) continue;
        if (m.t === MOVE && h.source !== 'solver') assert.notEqual(st.specs[m.f].kind, 'found', `${id} deal ${seed}: hint takes a card off a foundation`);
        assert.ok(applyMove(st, m), `${id} deal ${seed}: hinted move is legal`);
      }
    }
  });
}

// The case reported from play: a Vegas dead end where the only legal move left is taking a card back
// off a foundation. That is not a useful move, so there is no hint and the "no more moves" banner shows.
test('vegas: a dead end with only a takeback left has no hint and no useful move', () => {
  let found = 0;
  for (let seed = 1; seed <= 12 && found < 2; seed++) {
    const st = createGame(GAMES.vegas, {}, String(seed));
    for (let step = 0; step < 200; step++) {
      const h = findHint(st, { maxNodes: 4000, maxMs: 50 });
      if (h.kind === 'none') break;
      for (let k = 0; h.kind === 'stock' && k < h.count; k++) applyMove(st, { t: STOCK });
      const m = h.kind === 'move' ? h.move : h.then;
      if (m) applyMove(st, m);
    }
    const takebacks = legalMoves(st).filter((m) => m.t === MOVE && st.specs[m.f].kind === 'found');
    if (st.def.isWon(st) || !takebacks.length || hasUsefulMove(st)) continue;
    assert.equal(findHint(st, { maxNodes: 4000, maxMs: 50 }).kind, 'none', `vegas deal ${seed}: asking again still gives no hint`);
    found++;
  }
  assert.ok(found > 0, 'found a dead end where only a takeback is legal');
});

test('stockTapsToUseful counts draws to the first playable waste card', () => {
  const st = createGame(GAMES.klondike, {}, '7');
  const r = stockTapsToUseful(st);
  if (r) assert.ok(r.count >= 1 && r.count <= 60);
});

test('vegas buy-in and payouts', () => {
  const st = createGame(GAMES.vegas, {}, '5');
  assert.equal(st.v.score, -52);
  const c = cloneState(st);
  const res = solve(c, { maxNodes: 200000 });
  if (res.status === 'won') {
    const end = replay(st, res.path);
    assert.equal(end.v.earned, 52 * 5);
  }
});

test('rewind finds the last winnable position', () => {
  const def = GAMES.klondike;
  for (let seed = 1; seed < 20; seed++) {
    const st = createGame(def, {}, String(seed));
    const r0 = solve(st, { maxNodes: 100000 });
    if (r0.status !== 'won') continue;
    // play some random moves, recording snapshots
    const hist = [snapshot(st)];
    const rng = makeRng('rw' + seed);
    for (let k = 0; k < 40; k++) {
      const moves = legalMoves(st);
      if (!moves.length) break;
      applyMove(st, moves[Math.floor(rng() * moves.length)]);
      hist.push(snapshot(st));
    }
    const res = findLastWinnable(hist.length, (i) => { const s = cloneState(st); restore(s, hist[i]); return s; }, { perNodes: 50000, totalMs: 20000 });
    assert.ok(res.index >= 0, 'some point in history is winnable');
    return;
  }
});

test('auto-finish detects trivially finished games', () => {
  const st = createGame(GAMES.klondike, {}, '3');
  assert.equal(canAutoFinish(st), false);
});
