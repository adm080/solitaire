// Solver worker: hints, "is it still winnable?", rewind to the last winnable position, winnable deals.
import { GAMES } from '../games/index.js';
import { createGame, restore } from './core.js';
import { solve, findHint, findLastWinnable } from './solver.js';

function make(game, opts, seed, snap) {
  const st = createGame(GAMES[game], opts, seed);
  if (snap) restore(st, { p: snap.p, up: Uint8Array.from(snap.up), v: snap.v });
  return st;
}

self.onmessage = (e) => {
  const { id, cmd, game, opts, seed, snap, snaps, budget, seeds } = e.data;
  const post = (msg) => self.postMessage({ id, ...msg });
  try {
    if (cmd === 'hint') {
      const st = make(game, opts, seed, snap);
      post({ result: findHint(st, budget) });
    } else if (cmd === 'solve') {
      const st = make(game, opts, seed, snap);
      const r = solve(st, budget || { maxNodes: 150000, maxMs: 4000 });
      post({ result: { status: r.status, length: r.path.length, first: r.path[0] || null, nodes: r.nodes } });
    } else if (cmd === 'rewind') {
      const res = findLastWinnable(snaps.length, (i) => make(game, opts, seed, snaps[i]), {
        perNodes: budget?.perNodes || 25000,
        totalMs: budget?.totalMs || 10000,
        onProgress: (k, n) => post({ progress: { k, n } }),
      });
      post({ result: res });
    } else if (cmd === 'winnable') {
      // try candidate seeds in order and return the first the solver can win
      const t0 = Date.now();
      for (const s of seeds) {
        if (Date.now() - t0 > (budget?.totalMs || 9000)) break;
        const st = make(game, opts, s, null);
        const r = solve(st, { maxNodes: budget?.maxNodes || 60000, maxMs: budget?.maxMs || 2500 });
        if (r.status === 'won') { post({ result: { seed: s, length: r.path.length } }); return; }
      }
      post({ result: { seed: null } });
    }
  } catch (err) {
    post({ error: String(err && err.stack || err) });
  }
};
