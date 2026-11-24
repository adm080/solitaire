// Game page controller: glues the engine, the 3D board, the solver worker, the wallet and the HUD together.
import { GAMES, VARIANT_TABS, winReward } from '../games/index.js';
import { createGame, applyMove, snapshot, restore, bestTarget, findSafeFoundationMove, canAutoFinish, findFoundationMove, MOVE, STOCK, ACTION } from '../engine/core.js';
import { hasUsefulMove } from '../engine/solver.js';
import { randomDealNumber, dailyKey } from '../engine/rng.js';
import { cardLabel } from '../engine/cards.js';
import { Board, VIEWS } from '../render/board.js';
import { BACK_THEMES } from '../render/cardart.js';
import { FELT_THEMES } from '../render/table.js';
import { sfx, SOUND_PACKS, DEFAULT_SOUND_PACK, previewPack } from './sound.js';
import { store } from '../site/store.js';
import * as prof from '../site/profile.js';
import { DAILY_CHALLENGE_BONUS } from '../site/economy.js';
import { $, $$, modal, toast, flyCoins, floatText, fmt, esc, COIN_SVG, offerRefill, refillText } from '../site/shell.js';

const ICON = {
  undo: '<svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  redo: '<svg viewBox="0 0 24 24"><path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>',
  hint: '<svg viewBox="0 0 24 24"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5a6 6 0 0 0-12 0c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6M10 22h4"/></svg>',
  cards: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="12" height="16" rx="2"/><path d="M8 3h11a2 2 0 0 1 2 2v13"/></svg>',
  finish: '<svg viewBox="0 0 24 24"><path d="m17 11-5-5-5 5"/><path d="m17 18-5-5-5 5"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/></svg>',
  rewind: '<svg viewBox="0 0 24 24"><path d="M11 19 2 12l9-7v14z"/><path d="M22 19l-9-7 9-7v14z"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24"><path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="m15 15 6 6"/><path d="M4 4l5 5"/></svg>',
  dice: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>',
  restart: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  cal: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  hash: '<svg viewBox="0 0 24 24"><path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
  share: '<svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>',
};

const fmtTime = (s) => { s = Math.max(0, Math.floor(s)); const m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, '0')}`; };
const ser = (snap) => ({ p: snap.p, up: Array.from(snap.up), v: snap.v });
const deser = (o) => ({ p: o.p, up: Uint8Array.from(o.up), v: o.v });

// ---------------------------------------------------------------- worker RPC
class SolverClient {
  constructor() {
    this.seq = 0;
    this.pending = new Map();
    this.boot();
  }
  boot() {
    try {
      // versioned like the page's own scripts, so an update never runs an old solver
      this.w = new Worker(new URL(`../engine/worker.js?v=${document.body.dataset.version || ''}`, import.meta.url), { type: 'module' });
      this.w.onmessage = (e) => {
        const { id, progress, result, error } = e.data;
        const p = this.pending.get(id);
        if (!p) return;
        if (progress) { p.onProgress?.(progress); return; }
        this.pending.delete(id);
        if (error) p.reject(new Error(error)); else p.resolve(result);
      };
      this.w.onerror = (e) => { console.warn('solver worker error', e.message); };
    } catch (e) { this.w = null; console.warn('no worker', e); }
  }
  request(cmd, payload, onProgress) {
    if (!this.w) return Promise.reject(new Error('worker unavailable'));
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, onProgress });
      this.w.postMessage({ id, cmd, ...payload });
    });
  }
  /** Abort everything in flight (e.g. a long rewind search when the player moves on). */
  reset() {
    for (const p of this.pending.values()) p.reject(new Error('cancelled'));
    this.pending.clear();
    this.w?.terminate();
    this.boot();
  }
}

// ---------------------------------------------------------------- controller
export class GameController {
  constructor(root, gameId, params = {}) {
    this.root = root;
    this.def = GAMES[gameId];
    this.id = gameId;
    this.params = params;
    this.settings = prof.settings();
    this.solver = new SolverClient();
    this.hist = [];
    this.redoStack = [];
    this.timer = { elapsed: 0, since: null };
    this.selected = null;
    this.stockPlan = null;
    this.autoT = null;
    this.busy = false;
    this.buildDom();
    // the table needs neither WebGL nor a GPU; this only guards against a browser too old to run it at all
    try {
      this.board = new Board(this.boardEl, this.boardHooks(), { tilt: this.settings.tilt, bigIndex: this.settings.bigIndex, back: this.settings.back, felt: this.settings.felt, lowfx: this.settings.lowfx, view: this.settings.view || 'play' });
    } catch (e) {
      console.error(e);
      this.boardEl.innerHTML = '<div class="no-webgl"><h2>Your browser can’t show the card table</h2><p>Please try a recent version of Chrome, Edge, Firefox or Safari.</p></div>';
      return;
    }
    this.markView();
    this.observeInsets();
    this.bindKeys();
    prof.onProfile((P, evt) => { if (evt?.type === 'coins' || evt?.type === 'sync') this.renderHud(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pauseTimer(); else if (this.started && !this.won) this.resumeTimer(); });
    setInterval(() => this.tickTimer(), 500);
    this.boot();
  }

  // ------------------------------------------------------------ DOM
  buildDom() {
    const d = this.def;
    const tabs = VARIANT_TABS[this.id] || [];
    const root = document.body.dataset.root || '/';
    this.root.innerHTML = `
      <div class="board" tabindex="-1">
        <div class="hud">
          <div class="hud-left">
            ${tabs.length ? `<nav class="variant-tabs" aria-label="Variants">${tabs.map((t) => `<a href="${root}games/${t}/" class="${t === this.id ? 'on' : ''}" ${t === this.id ? 'aria-current="page"' : ''}>${esc(GAMES[t].short)}</a>`).join('')}</nav>` : `<div class="hud-title">${esc(d.short)}</div>`}
          </div>
          <div class="hud-stats" role="group" aria-label="Game information"></div>
          <div class="hud-right">
            <div class="view-tabs" role="group" aria-label="Camera view">${Object.entries(VIEWS).map(([k, v], i) => `<button data-view="${k}" title="${v.label} view (${i + 1})">${v.label}</button>`).join('')}</div>
            <button class="deal-chip" title="Deal number — click to share or play a specific deal"><span class="deal-tag"></span><span class="deal-no"></span></button>
          </div>
        </div>
        <div class="stuck-banner" hidden></div>
        <div class="dock" role="toolbar" aria-label="Game controls">
          <div class="dock-side dock-l">
            <button class="dbtn new-btn" aria-haspopup="menu">${ICON.cards}<span>New</span></button>
            <button class="dbtn action-btn" hidden>${ICON.shuffle}<span class="action-label">Redeal</span></button>
          </div>
          <div class="dock-main">
            <button class="redo-btn dbtn small" title="Redo (Y)" aria-label="Redo">${ICON.redo}</button>
            <button class="big-btn undo-btn" title="Undo (Z)">${ICON.undo}<span>Undo</span></button>
            <button class="big-btn hint-btn" title="Hint (H)">${ICON.hint}<span>Hint</span></button>
            <button class="dbtn finish-btn" hidden title="Finish automatically (F)">${ICON.finish}<span>Finish</span></button>
          </div>
          <div class="dock-side dock-r">
            <button class="dbtn rules-btn" title="How to play">${ICON.help}<span>Rules</span></button>
            <button class="dbtn settings-btn" title="Settings">${ICON.gear}<span>Settings</span></button>
          </div>
        </div>
        <div class="board-loading"><div class="spinner-suits"><i>♠</i><i>♥</i><i>♣</i><i>♦</i></div><div>Shuffling…</div></div>
      </div>`;
    this.boardEl = $('.board', this.root);
    this.hudEl = $('.hud', this.root);
    this.statsEl = $('.hud-stats', this.root);
    this.dockEl = $('.dock', this.root);
    this.bannerEl = $('.stuck-banner', this.root);
    $('.undo-btn', this.root).addEventListener('click', () => this.undo());
    $('.redo-btn', this.root).addEventListener('click', () => this.redo());
    $('.hint-btn', this.root).addEventListener('click', () => this.hint());
    $('.finish-btn', this.root).addEventListener('click', () => this.autoFinish());
    $('.new-btn', this.root).addEventListener('click', (e) => this.openNewMenu(e.currentTarget));
    $('.settings-btn', this.root).addEventListener('click', () => this.openSettings());
    $('.rules-btn', this.root).addEventListener('click', () => this.openRules());
    $('.action-btn', this.root).addEventListener('click', () => this.doAction());
    $('.deal-chip', this.root).addEventListener('click', () => this.openDealMenu());
    $('.view-tabs', this.root).addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) this.setView(b.dataset.view); });
  }

  observeInsets() {
    const measure = () => {
      const b = this.boardEl.getBoundingClientRect();
      const h = this.hudEl.getBoundingClientRect(), d = this.dockEl.getBoundingClientRect();
      this.board.setInsets({ top: Math.max(0, h.bottom - b.top) + 4, bottom: Math.max(0, b.bottom - d.top) + 4 });
    };
    // once right away, so the first deal already lands where the HUD leaves room
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(this.hudEl); ro.observe(this.dockEl); ro.observe(this.boardEl);
  }

  // ------------------------------------------------------------ lifecycle
  boot() {
    const p = this.params;
    const saved = store.get('cur:' + this.id);
    if (p.daily) return this.newGame({ kind: 'daily' });
    if (p.deal) return this.newGame({ kind: 'number', seed: p.deal });
    if (saved && !saved.won && saved.snap) {
      try { return this.resume(saved); } catch (e) { console.warn('resume failed', e); }
    }
    // Vegas: never charge just for visiting — show the table and let the player buy in
    if (this.def.vegas) return this.showBuyIn();
    this.newGame({ kind: 'random' });
  }

  /** Vegas table intro: deck stacked on the felt, stakes, and a Deal button that takes the buy-in. */
  showBuyIn() {
    this.preview = true;
    const st = createGame(this.def, this.makeOpts(), randomDealNumber());
    this.st = st;
    this.seed = st.seed;
    this.board.setGame(st, { watermark: this.def.short });
    this.board.stackAll(st);
    this.loading(false);
    this.renderHud();
    this.renderDealChip('preview');
    let el = $('.buyin', this.root);
    if (!el) { el = document.createElement('div'); el.className = 'buyin'; this.boardEl.appendChild(el); }
    const render = () => {
      const cur = store.get('stake:' + this.id, 'std');
      const o = this.makeOpts();
      const maxWin = this.def.family === 'klondike' ? o.payout * 52 : null;
      el.innerHTML = `<div class="buyin-card">
        <div class="eyebrow">♦ Vegas table</div>
        <h2>${esc(this.def.short)}</h2>
        <div class="stake-pills">${prof.STAKES.map((s) => {
          const ok = prof.stakeUnlocked(s);
          return `<button class="stake-pill ${cur === s.id && ok ? 'on' : ''}" data-stake="${s.id}" ${ok ? '' : 'disabled'} title="${ok ? '' : `Unlocks at level ${s.level}`}"><b>${s.mult}×</b><small>${ok ? esc(s.name) : `Lv ${s.level}`}</small></button>`;
        }).join('')}</div>
        <div class="buyin-facts">
          <div><small>Buy-in</small><b>${COIN_SVG}${fmt(o.buyIn)}</b></div>
          <div><small>Pays</small><b>${fmt(o.payout)}<span class="muted"> / card</span></b></div>
          ${maxWin ? `<div><small>Full table</small><b class="pos">+${fmt(maxWin - o.buyIn)}</b></div>` : ''}
          <div><small>Your coins</small><b>${fmt(prof.coins())}</b></div>
        </div>
        <button class="btn gold big deal-btn">${ICON.cards}<span>Deal — ${fmt(o.buyIn)} coins</span></button>
        <p class="muted small">Coins are just for fun. Collect a free bonus every day.</p>
      </div>`;
    };
    render();
    el.hidden = false;
    el.onclick = (e) => {
      const sb = e.target.closest('[data-stake]');
      if (sb) { store.set('stake:' + this.id, sb.dataset.stake); render(); return; }
      if (e.target.closest('.deal-btn')) {
        if (prof.coins() < this.makeOpts().buyIn) { this.noCoins(this.makeOpts().buyIn); return; }
        el.hidden = true;
        this.preview = false;
        this.newGame({ kind: 'random' });
      }
    };
    this.unsubBuyIn?.();
    this.unsubBuyIn = prof.onProfile(() => { if (!el.hidden) render(); });
  }

  stakeMult() {
    if (!this.def.vegas) return 1;
    const id = store.get('stake:' + this.id, 'std');
    const s = prof.STAKES.find((x) => x.id === id) || prof.STAKES[0];
    return prof.stakeUnlocked(s) ? s.mult : 1;
  }
  makeOpts() {
    const o = { ...this.def.defaults };
    if (this.def.vegas) {
      const m = this.stakeMult();
      o.buyIn = (this.def.defaults.buyIn || 52) * m;
      o.payout = (this.def.defaults.payout || 5) * m;
      o.stake = m;
    }
    return o;
  }

  async newGame({ kind = 'random', seed = null } = {}) {
    this.cancelAuto();
    this.solver.reset();
    if (this.started && !this.won) prof.recordLoss(this.id);
    const opts = this.makeOpts();
    // Vegas buy-in
    if (this.def.vegas) {
      if (prof.coins() < opts.buyIn) {
        this.noCoins(opts.buyIn);
        if (!this.st) { this.startState(createGame(this.def, opts, randomDealNumber()), { kind: 'preview', charge: false }); }
        return;
      }
    }
    let daily = null, winnable = false;
    if (kind === 'restart') seed = this.seed;
    else if (kind === 'number') seed = String(seed).replace(/[^\w-]/g, '').slice(0, 24) || randomDealNumber();
    else if (kind === 'daily') {
      daily = typeof this.params.daily === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(this.params.daily) ? this.params.daily : dailyKey();
      this.loading(true, 'Dealing today’s challenge…');
      seed = await this.findWinnable(Array.from({ length: 24 }, (_, k) => `daily-${daily}-${k}`), true);
      winnable = true;
    } else if (kind === 'winnable') {
      this.loading(true, 'Finding a winnable deal…');
      const seeds = Array.from({ length: 40 }, () => randomDealNumber());
      seed = await this.findWinnable(seeds, false);
      winnable = !!seed;
      if (!seed) { seed = seeds[0]; toast('Couldn’t verify a deal in time — here’s a random one.'); }
    } else seed = randomDealNumber();
    this.loading(false);
    if (this.def.vegas && kind !== 'preview') {
      prof.spendCoins(opts.buyIn, 'buy-in');
      const r = this.boardEl.getBoundingClientRect();
      floatText(r.left + r.width / 2, r.top + 80, `−${fmt(opts.buyIn)} buy-in`, 'neg');
    }
    this.daily = daily;
    this.winnable = winnable;
    this.preview = false;
    const bi = $('.buyin', this.root);
    if (bi) bi.hidden = true;
    this.startState(createGame(this.def, opts, seed), { kind });
  }

  async findWinnable(seeds, deterministic) {
    if (!this.def.winnableCheck) return seeds[0];
    try {
      const res = await this.solver.request('winnable', { game: this.id, opts: this.solverOpts(), seeds, budget: { maxNodes: 50000, maxMs: 1800, totalMs: deterministic ? 20000 : 9000 } });
      return res.seed || seeds[0];
    } catch { return seeds[0]; }
  }
  solverOpts() { const o = { ...this.makeOpts() }; return o; }

  loading(on, text = 'Shuffling…') {
    const el = $('.board-loading', this.root);
    if (!el) return;
    el.lastElementChild.textContent = text;
    el.classList.toggle('show', on);
    if (!on) el.classList.add('done');
  }

  startState(st, { kind = 'random', resume = null } = {}) {
    this.st = st;
    this.seed = st.seed;
    this.won = false;
    this.selected = null;
    this.stockPlan = null;
    this.hideBanner();
    if (!resume) {
      this.hist = [];
      this.redoStack = [];
      this.timer = { elapsed: 0, since: null };
      this.started = false;
      this.usedUndo = false;
      this.hints = 0;
      this.earnedSynced = st.v.earned;
    }
    this.board.setGame(st, { watermark: this.def.short });
    this.loading(false);
    if (resume) this.board.sync(st, { instant: true });
    else {
      const dur = this.board.dealIn(st);
      sfx.shuffle();
      setTimeout(() => sfx.deal(), 250);
      setTimeout(() => this.afterChange({ settle: true }), dur * 1000);
    }
    this.renderHud();
    this.renderDealChip(kind);
    this.updateBadges();
    this.save();
  }

  resume(saved) {
    const st = createGame(this.def, saved.opts, saved.seed);
    restore(st, deser(saved.snap));
    this.hist = (saved.hist || []).map(deser);
    this.redoStack = [];
    this.timer = { elapsed: saved.elapsed || 0, since: null };
    this.started = !!saved.started;
    this.usedUndo = !!saved.usedUndo;
    this.hints = saved.hints || 0;
    this.daily = saved.daily || null;
    this.winnable = !!saved.winnable;
    this.earnedSynced = st.v.earned;
    this.startState(st, { resume: true, kind: saved.daily ? 'daily' : 'resume' });
    if (this.started) this.resumeTimer();
    toast('Welcome back — your game was saved.', { ms: 2000 });
    this.afterChange({ settle: true, quiet: true });
  }

  save() {
    clearTimeout(this.saveT);
    this.saveT = setTimeout(() => {
      if (!this.st) return;
      store.set('cur:' + this.id, {
        seed: this.seed, opts: this.st.o, snap: ser(snapshot(this.st)), hist: this.hist.slice(-300).map(ser),
        elapsed: this.elapsed(), started: this.started, usedUndo: this.usedUndo, hints: this.hints, won: this.won, daily: this.daily, winnable: this.winnable, at: Date.now(),
      });
    }, 250);
  }

  // ------------------------------------------------------------ timer
  elapsed() { return this.timer.elapsed + (this.timer.since ? (performance.now() - this.timer.since) / 1000 : 0); }
  resumeTimer() { if (!this.timer.since) this.timer.since = performance.now(); }
  pauseTimer() { if (this.timer.since) { this.timer.elapsed = this.elapsed(); this.timer.since = null; } }
  tickTimer() { const el = this.statsEl?.querySelector('[data-k="time"] b'); if (el) el.textContent = fmtTime(this.elapsed()); }

  // ------------------------------------------------------------ board hooks
  boardHooks() {
    return {
      canDrag: (p, i) => !this.won && !this.finishing && !this.preview && this.st && this.st.def.canDrag(this.st, p, i),
      isClickable: (p) => this.st && this.st.specs[p]?.kind === 'stock',
      targets: (p, i) => { const out = []; for (let t = 0; t < this.st.p.length; t++) if (this.st.def.canDrop(this.st, p, i, t)) out.push(t); return out; },
      drop: (p, i, t) => !!this.doMove({ t: MOVE, f: p, i, to: t }),
      dropMiss: () => {},
      tap: (p, i) => this.tap(p, i),
      tapPile: (p) => this.tapPile(p),
      tapEmpty: () => this.clearSelection(),
      dragStart: () => { this.cancelAuto(); this.clearSelection(); sfx.pick(); },
      pointerDown: () => { this.hideStockBubbleSoon?.(); },
      celebrationTap: () => this.showWinModal(),
    };
  }

  tap(p, i) {
    if (this.won || this.finishing || !this.st || this.preview) return;
    const st = this.st, def = st.def, kind = st.specs[p].kind;
    if (kind === 'stock') return this.stock();
    // pairing games: select one card, then its partner
    if (def.tapSelect || !this.settings.tapToMove) {
      if (this.selected && this.selected.p !== p && def.canDrop(st, this.selected.p, this.selected.i, p)) {
        const sel = this.selected;
        this.clearSelection();
        return this.doMove({ t: MOVE, f: sel.p, i: sel.i, to: p });
      }
      if (def.tapSelect && def.canDrag(st, p, i)) {
        const t = bestTarget(st, p, i);
        if (t >= 0 && st.specs[t].kind === 'found') return this.doMove({ t: MOVE, f: p, i, to: t });
      }
      if (def.canDrag(st, p, i)) {
        if (this.selected && this.selected.p === p && this.selected.i === i) {
          this.clearSelection();
          if (def.tapSelect) return;
          // second tap on the picked-up card: send it where it fits, no drag needed
          const t = bestTarget(st, p, i);
          if (t >= 0) return this.doMove({ t: MOVE, f: p, i, to: t });
          this.board.shake(st.p[p].slice(i));
          sfx.invalid();
          return;
        }
        this.selected = { p, i };
        this.board.setSelected(st.p[p].slice(i));
        sfx.pick();
        return;
      }
      this.clearSelection();
      return;
    }
    if (!def.canDrag(st, p, i)) {
      // tapping a face-down/blocked card: gentle shake
      this.board.shake([st.p[p][i]]);
      return;
    }
    const t = bestTarget(st, p, i);
    if (t >= 0) this.doMove({ t: MOVE, f: p, i, to: t });
    else { this.board.shake(st.p[p].slice(i)); sfx.invalid(); }
  }

  tapPile(p) {
    if (this.won || !this.st || this.preview) return;
    const kind = this.st.specs[p].kind;
    if (kind === 'stock') return this.stock();
    if (this.selected && this.st.def.canDrop(this.st, this.selected.p, this.selected.i, p)) {
      const sel = this.selected;
      this.clearSelection();
      this.doMove({ t: MOVE, f: sel.p, i: sel.i, to: p });
    }
  }

  clearSelection() {
    if (!this.selected) return;
    this.selected = null;
    this.board.setSelected([]);
  }

  stock() {
    const st = this.st;
    if (st.def.canStock(st)) return this.doMove({ t: STOCK });
    const why = st.def.stockBlocked(st);
    if (why) toast(why, { kind: 'warn' });
    const sx = st.ix.stock[0];
    if (sx !== undefined && st.p[sx].length) this.board.shake([st.p[sx][st.p[sx].length - 1]]);
    sfx.invalid();
  }

  doAction() {
    const acts = this.st.def.actions(this.st);
    if (!acts.length) return;
    this.doMove({ t: ACTION, a: acts[0] });
  }

  // ------------------------------------------------------------ moves
  doMove(m, { chain = false } = {}) {
    if (!this.st || this.won) return null;
    const before = snapshot(this.st);
    const ev = applyMove(this.st, m);
    if (!ev) return null;
    if (!chain) {
      this.hist.push(before);
      this.redoStack = [];
      this.board.clearHint();
      this.clearSelection();
    }
    if (!this.started) {
      this.started = true;
      prof.recordStart(this.id);
      this.resumeTimer();
    }
    // stock plan countdown ("tap the stock 3 times")
    if (m.t === STOCK && this.stockPlan) {
      this.stockPlan.left--;
      if (this.stockPlan.left <= 0) {
        const then = this.stockPlan.then;
        this.stockPlan = null;
        setTimeout(() => { if (then && this.isLegal(then)) this.presentMove(then, 'Now: '); }, 380);
      } else this.showStockPlan();
    } else if (!chain) this.stockPlan = null;

    let delays = null;
    if (m.t === STOCK && ev.dealt > 1) {
      delays = new Map();
      // deal the new cards one after another
      const moved = [];
      for (let i = 0; i < this.st.p.length; i++) { const pile = this.st.p[i]; if (pile.length && before.p[i].length !== pile.length) moved.push(pile[pile.length - 1]); }
      if (this.st.ix.waste.length) { const w = this.st.p[this.st.ix.waste[0]]; for (let k = 0; k < ev.dealt; k++) moved.push(w[w.length - ev.dealt + k]); }
      moved.forEach((id, k) => delays.set(id, k * 0.05));
    }
    if (ev.redeal) { delays = new Map(); this.st.cards.forEach((_, id) => delays.set(id, Math.random() * 0.35)); sfx.shuffle(); }
    // sounds and sparkles fire when the card touches down, not when the finger lets go
    let onLand = null;
    if (ev.toFound || ev.removedRuns) {
      const target = m.t === MOVE ? m.to : this.st.ix.found.find((f) => this.st.p[f].length) ?? -1;
      const rank = m.t === MOVE && ev.toFound ? this.topRank(m.to) : 0;
      onLand = () => { sfx.found(rank); if (target >= 0 && this.st?.specs[target]?.kind === 'found') this.board.sparkle(target); };
    } else if (ev.recycled) sfx.shuffle();
    else if (m.t === STOCK) sfx.flip();
    else onLand = () => sfx.place();
    this.board.sync(this.st, { delays, onLand });
    if (ev.flips) setTimeout(() => sfx.flip(), 200);
    this.syncEarnings(m);
    this.afterChange({});
    return ev;
  }

  /** Rank of the top card of a pile (for sound packs whose foundation notes climb with rank). */
  topRank(p) {
    const pile = this.st?.p[p];
    return pile?.length ? this.st.cards[pile[pile.length - 1]].rank : 0;
  }

  isLegal(m) {
    if (!m) return false;
    if (m.t === STOCK) return this.st.def.canStock(this.st);
    if (m.t === ACTION) return this.st.def.actions(this.st).includes(m.a);
    return this.st.p[m.f]?.length > m.i && this.st.def.canDrag(this.st, m.f, m.i) && this.st.def.canDrop(this.st, m.f, m.i, m.to);
  }

  /** Vegas: move coins between the table and the wallet as cards are paid out (or taken back). */
  syncEarnings(m) {
    if (this.st.def.scoring !== 'vegas') return;
    const delta = this.st.v.earned - this.earnedSynced;
    if (!delta) return;
    this.earnedSynced = this.st.v.earned;
    prof.addCoins(delta, 'vegas');
    const pile = m && m.t === MOVE ? m.to : this.st.ix.found[0] ?? this.st.ix.waste[0];
    if (pile !== undefined && pile >= 0) {
      const r = this.boardEl.getBoundingClientRect();
      const s = this.board.pileScreen(pile);
      if (delta > 0) { flyCoins(r.left + s.x, r.top + s.y, delta, { count: Math.min(6, 2 + Math.round(delta / 10)) }); floatText(r.left + s.x, r.top + s.y - 20, `+${fmt(delta)}`, 'pos'); }
      else floatText(r.left + s.x, r.top + s.y - 20, `${fmt(delta)}`, 'neg');
    }
  }

  afterChange({ settle = false, quiet = false } = {}) {
    this.renderHud();
    this.updateBadges();
    this.save();
    if (!this.st) return;
    if (this.st.def.isWon(this.st)) { this.onWin(); return; }
    // auto-collect safe cards
    if (this.settings.autoCollect && this.st.def.autoCollect !== false && !settle) this.scheduleAuto();
    clearTimeout(this.stuckT);
    this.stuckT = setTimeout(() => this.checkStuck(quiet), 650);
    const fin = $('.finish-btn', this.root);
    const can = !this.won && canAutoFinish(this.st);
    fin.hidden = !can;
    fin.classList.toggle('pulse', can);
  }

  scheduleAuto() {
    clearTimeout(this.autoT);
    this.autoT = setTimeout(() => {
      if (this.won || this.board.dragging || !this.st) return;
      const m = findSafeFoundationMove(this.st);
      if (m) this.doMove(m, { chain: true });
    }, 170);
  }
  cancelAuto() { clearTimeout(this.autoT); this.autoT = null; }

  undo() {
    if (!this.hist.length || this.won || this.finishing) { if (!this.hist.length) toast('Nothing to undo.'); return; }
    this.cancelAuto();
    this.redoStack.push(snapshot(this.st));
    restore(this.st, this.hist.pop());
    this.usedUndo = true;
    this.stockPlan = null;
    this.board.clearHint();
    this.clearSelection();
    this.hideBanner();
    this.board.sync(this.st);
    sfx.undo();
    this.syncEarnings(null);
    this.afterChange({ settle: true });
  }
  redo() {
    if (!this.redoStack.length || this.won) return;
    this.hist.push(snapshot(this.st));
    restore(this.st, this.redoStack.pop());
    this.board.sync(this.st);
    sfx.place();
    this.syncEarnings(null);
    this.afterChange({ settle: true });
  }

  // ------------------------------------------------------------ hints
  async hint() {
    if (!this.st || this.won || this.preview) return;
    if (this.stockPlan) { this.showStockPlan(true); return; }
    this.cancelAuto();
    this.hints = (this.hints || 0) + 1;
    const btn = $('.hint-btn', this.root);
    btn.classList.add('thinking');
    const reqId = (this.hintReq = (this.hintReq || 0) + 1);
    let h;
    try {
      h = await this.solver.request('hint', { game: this.id, opts: this.st.o, seed: this.seed, snap: ser(snapshot(this.st)), budget: { maxNodes: 60000, maxMs: 700 } });
    } catch {
      const { findHint } = await import('../engine/solver.js');
      h = findHint(this.st, { maxNodes: 8000, maxMs: 150 });
    }
    btn.classList.remove('thinking');
    if (reqId !== this.hintReq) return;
    sfx.hint();
    if (h.kind === 'move') this.presentMove(h.move, '', h.status);
    else if (h.kind === 'stock') {
      this.stockPlan = { left: h.count, total: h.count, then: h.then };
      this.showStockPlan(true);
    } else {
      toast(h.status === 'lost' ? 'This position can’t be won any more.' : 'No useful moves left.', { kind: 'warn' });
      this.showBanner(true);
    }
  }

  presentMove(m, prefix = '', status = '') {
    const st = this.st;
    if (m.t === STOCK) { this.stockPlan = { left: 1, total: 1, then: null }; return this.showStockPlan(true); }
    if (m.t === ACTION) {
      const label = st.def.actionLabel ? st.def.actionLabel() : 'Redeal';
      toast(`${prefix}Use <b>${label}</b> to bring new cards to the top.`, { icon: '<span class="toast-ico">💡</span>' });
      $('.action-btn', this.root).classList.add('pulse');
      setTimeout(() => $('.action-btn', this.root)?.classList.remove('pulse'), 4000);
      return;
    }
    const ids = st.def.canDrag(st, m.f, m.i) ? st.p[m.f].slice(m.i) : [st.p[m.f][m.i]];
    this.board.showHint({ cards: ids, target: m.to });
    const sure = status === 'won' ? ' <span class="muted">(winning line)</span>' : '';
    toast(prefix + describeMove(st, m) + sure, { icon: '<span class="toast-ico">💡</span>', ms: 3400 });
  }

  showStockPlan(announce = false) {
    const st = this.st, p = this.stockPlan;
    if (!p) return;
    const sx = st.ix.stock[0];
    if (sx === undefined) return;
    const empty = !st.p[sx].length;
    const n = p.left;
    const then = p.then && p.then.t === MOVE ? describeMove(this.simulateStock(n), p.then, true) : '';
    const verb = empty ? 'Turn the waste over' : 'Tap the stock';
    const bubble = n > 1 ? `<b>Tap ×${n}</b>` : empty ? '<b>Tap to recycle</b>' : '<b>Tap ×1</b>';
    this.board.showHint({ pile: sx, bubble, duration: 30 });
    if (announce) {
      const times = n === 1 ? (empty ? '' : ' once') : ` <b>${n} times</b>`;
      toast(`${verb}${times}${then ? ` — then ${then}` : ''}.`, { icon: '<span class="toast-ico">💡</span>', ms: 4200 });
    }
  }

  simulateStock(n) {
    const c = { ...this.st, p: this.st.p.map((a) => a.slice()), up: this.st.up.slice(), v: { ...this.st.v } };
    for (let k = 0; k < n; k++) applyMove(c, { t: STOCK });
    return c;
  }

  // ------------------------------------------------------------ stuck & rewind
  checkStuck(quiet) {
    if (!this.st || this.won || this.finishing) return;
    if (hasUsefulMove(this.st)) { this.hideBanner(); return; }
    if (this.st.def.actions(this.st).length) {
      const label = this.st.def.actionLabel ? this.st.def.actionLabel() : 'Redeal';
      if (!quiet) toast(`No moves left — use <b>${label}</b> to continue.`, { kind: 'warn' });
      $('.action-btn', this.root).classList.add('pulse');
      return;
    }
    if (!quiet) sfx.stuck();
    this.showBanner(false);
  }

  showBanner() {
    const b = this.bannerEl;
    const canRewind = this.hist.length > 0 && this.st.def.winnableCheck;
    b.innerHTML = `
      <div class="stuck-text"><b>No more moves.</b> <span>${canRewind ? 'Go back to the last position that can still be won?' : 'Undo a few moves or start a new deal.'}</span></div>
      <div class="stuck-actions">
        ${canRewind ? `<button class="btn gold rewind-btn">${ICON.rewind}<span>Rewind to last winnable move</span></button>` : ''}
        <button class="btn undo2">${ICON.undo}<span>Undo</span></button>
        <button class="btn new2">${ICON.cards}<span>New deal</span></button>
      </div>`;
    b.hidden = false;
    requestAnimationFrame(() => b.classList.add('show'));
    b.querySelector('.rewind-btn')?.addEventListener('click', () => this.rewind());
    b.querySelector('.undo2').addEventListener('click', () => this.undo());
    b.querySelector('.new2').addEventListener('click', () => this.newGame({ kind: this.def.winnableCheck ? 'winnable' : 'random' }));
  }
  hideBanner() {
    const b = this.bannerEl;
    if (!b || b.hidden) return;
    b.classList.remove('show');
    setTimeout(() => { if (!b.classList.contains('show')) b.hidden = true; }, 250);
  }

  async rewind() {
    const btn = this.bannerEl.querySelector('.rewind-btn');
    const snaps = [...this.hist, snapshot(this.st)].map(ser);
    if (btn) { btn.disabled = true; btn.querySelector('span').textContent = 'Searching…'; }
    let res;
    try {
      res = await this.solver.request('rewind', { game: this.id, opts: this.st.o, seed: this.seed, snaps, budget: { perNodes: 30000, totalMs: 12000 } }, ({ k, n }) => {
        if (btn) btn.querySelector('span').textContent = `Checking ${k + 1} of ${n} positions…`;
      });
    } catch (e) {
      if (btn) { btn.disabled = false; btn.querySelector('span').textContent = 'Rewind to last winnable move'; }
      return;
    }
    const count = snaps.length;
    if (res.index >= 0) {
      const back = count - 1 - res.index;
      if (back === 0) {
        this.hideBanner();
        toast('This position can still be won! Here’s the next move.', { kind: 'gold' });
        if (res.path?.[0]) this.presentFirst(res.path);
        return;
      }
      for (let k = 0; k < back; k++) { this.redoStack.push(snapshot(this.st)); restore(this.st, this.hist.pop()); }
      this.usedUndo = true;
      this.board.sync(this.st);
      sfx.undo();
      this.syncEarnings(null);
      this.hideBanner();
      this.afterChange({ settle: true, quiet: true });
      toast(`Rewound <b>${back} move${back > 1 ? 's' : ''}</b> — from here the game can still be won.`, { kind: 'gold', ms: 4200, icon: '<span class="toast-ico">⏪</span>' });
      if (res.path?.length) setTimeout(() => this.presentFirst(res.path), 700);
    } else {
      const lost = res.reason === 'lost';
      modal({
        title: lost ? 'This deal can’t be won' : 'No winning line found',
        body: `<p>${lost ? 'Even from the opening position there is no way to win this deal — it happens with some shuffles.' : 'The solver couldn’t find a winning line from any earlier position in the time it had. The deal may be unwinnable.'}</p><p class="muted">Winnable deals are checked by the solver before you play, so they can always be won.</p>`,
        actions: [{ label: 'Deal a winnable game', cls: 'gold', onClick: () => this.newGame({ kind: 'winnable' }) }, { label: 'Keep looking' }],
      });
      if (btn) { btn.disabled = false; btn.querySelector('span').textContent = 'Rewind to last winnable move'; }
    }
  }

  presentFirst(path) {
    let k = 0;
    while (k < path.length && path[k].t === STOCK) k++;
    if (k > 0) { this.stockPlan = { left: k, total: k, then: path[k] || null }; this.showStockPlan(true); }
    else this.presentMove(path[0], '', 'won');
  }

  async checkWinnable() {
    toast('Checking…', { ms: 1200 });
    try {
      const r = await this.solver.request('solve', { game: this.id, opts: this.st.o, seed: this.seed, snap: ser(snapshot(this.st)), budget: { maxNodes: 200000, maxMs: 5000 } });
      if (r.status === 'won') toast(`Yes — this position can still be won (${r.length} moves to go).`, { kind: 'gold' });
      else if (r.status === 'lost') { toast('No — this position can’t be won.', { kind: 'warn' }); this.showBanner(); }
      else toast('Couldn’t find a winning line quickly. It may still be possible.', { kind: 'warn' });
    } catch { /* ignore */ }
  }

  // ------------------------------------------------------------ auto finish
  autoFinish() {
    if (!canAutoFinish(this.st)) return;
    this.finishing = true;
    this.cancelAuto();
    this.hist.push(snapshot(this.st));
    const step = () => {
      if (!this.st || this.st.def.isWon(this.st)) { this.finishing = false; this.afterChange({ settle: true }); return; }
      const m = findFoundationMove(this.st) || (this.st.def.canStock(this.st) ? { t: STOCK } : null);
      if (!m) { this.finishing = false; this.afterChange({}); return; }
      const ev = applyMove(this.st, m);
      const to = m.to;
      const rank = ev?.toFound ? this.topRank(to) : 0;
      this.board.sync(this.st, { fast: true, onLand: ev?.toFound ? () => { sfx.found(rank); this.board.sparkle(to); } : null });
      this.syncEarnings(m);
      this.renderHud();
      setTimeout(step, 85);
    };
    step();
  }

  // ------------------------------------------------------------ win
  onWin() {
    if (this.won) return;
    this.won = true;
    this.cancelAuto();
    this.pauseTimer();
    this.hideBanner();
    $('.finish-btn', this.root).hidden = true;
    const time = Math.round(this.elapsed()), moves = this.st.v.moves, score = this.st.v.score;
    const { stats, best } = prof.recordWin(this.id, { time, moves, score });
    let coinsWon = 0;
    if (this.def.vegas) {
      prof.setFlag('vegas-win');
      if ((this.st.o.stake || 1) >= 5) prof.setFlag('high-roller');
    } else coinsWon = winReward(this.def);
    if (this.daily && !prof.dailyDone(this.daily)) {
      // the bonus is paid for today's challenge; earlier days still count towards the calendar
      if (this.daily === dailyKey()) coinsWon += DAILY_CHALLENGE_BONUS;
      prof.markDaily(this.id, this.daily);
    }
    if (!this.usedUndo) prof.setFlag('no-undo');
    if (this.id.startsWith('klondike') && time < 180) prof.setFlag('speedster');
    if (this.id === 'spider-4-suits') prof.setFlag('spider-4');
    this.winInfo = { time, moves, score, best, stats, coinsWon, xp: 20 + (this.def.difficulty || 2) * 10 + (this.daily ? 30 : 0) };
    this.save();
    sfx.win();
    this.board.celebrate({ coins: !!this.def.vegas });
    this.winModalT = setTimeout(() => this.showWinModal(), 2800);
  }

  showWinModal() {
    clearTimeout(this.winModalT);
    if (!this.winInfo || this.winModal) return;
    const w = this.winInfo;
    const net = this.def.vegas ? this.st.v.score : null;
    const st = w.stats;
    const rate = st.played ? Math.round((st.won / st.played) * 100) : 100;
    const root = document.body.dataset.root || '/';
    const sugg = suggestNext(this.id);
    const body = `
      <div class="win-grid">
        <div><small>Time</small><b>${fmtTime(w.time)}</b>${w.best.time ? '<em>Best!</em>' : ''}</div>
        <div><small>Moves</small><b>${w.moves}</b>${w.best.moves ? '<em>Best!</em>' : ''}</div>
        <div><small>${this.def.vegas ? 'Table profit' : 'Score'}</small><b>${this.def.vegas ? (net >= 0 ? '+' : '') + fmt(net) : fmt(w.score)}</b></div>
        <div><small>Win rate</small><b>${rate}%</b></div>
      </div>
      <div class="win-rewards">${w.coinsWon ? `<span class="rw coins">${COIN_SVG}+${fmt(w.coinsWon)}</span>` : ''}<span class="rw xp">⭐ +${w.xp} XP</span>${st.streak > 1 ? `<span class="rw streak">🔥 ${st.streak} wins in a row</span>` : ''}</div>
      ${this.daily ? '<p class="center gold-text">Daily challenge complete!</p>' : ''}
      <p class="center muted small">Next up: <a href="${root}games/${sugg.id}/">${esc(sugg.short)}</a> — ${esc(sugg.info.tagline)}</p>`;
    this.winModal = modal({
      title: this.def.vegas ? 'Table cleared!' : 'You won!',
      className: 'win-modal',
      body,
      actions: [
        { label: `${ICON.cards}<span>New game</span>`, cls: 'gold big', onClick: () => this.newGame({ kind: 'random' }) },
        { label: `${ICON.restart}<span>Replay deal</span>`, onClick: () => this.newGame({ kind: 'restart' }) },
      ],
      onClose: () => { this.winModal = null; this.board.clearCelebration(); this.board.sync(this.st, { fast: true }); },
    });
    // pay out after the modal appears so the coins fly to the wallet
    setTimeout(() => {
      if (w.coinsWon) {
        const el = this.winModal?.el.querySelector('.rw.coins') || this.winModal?.el;
        const r = el.getBoundingClientRect();
        prof.addCoins(w.coinsWon, 'win');
        flyCoins(r.left + r.width / 2, r.top + r.height / 2, w.coinsWon);
      }
      prof.addXP(w.xp);
      prof.checkAchievements();
      w.coinsWon = 0; w.xp = 0;
    }, 450);
  }

  noCoins(need) {
    const canRefill = prof.refillAvailable(need);
    const daily = prof.dailyAvailable();
    const root = document.body.dataset.root || '/';
    modal({
      title: 'Not enough coins',
      body: `<p class="center">This table needs <b>${fmt(need)}</b> coins to buy in. You have <b>${fmt(prof.coins())}</b>.</p>
        <p class="center muted">${daily ? 'Your daily bonus is waiting!' : canRefill ? 'The house will spot you some coins.' : `Free refill available in ${refillText()}. Win any regular game to earn coins.`}</p>`,
      actions: [
        ...(daily ? [{ label: 'Collect daily bonus', cls: 'gold', onClick: () => import('../site/shell.js').then((m) => m.openDailyBonus()) }] : []),
        ...(canRefill ? [{ label: 'Free refill', cls: daily ? '' : 'gold', onClick: () => offerRefill(need) }] : []),
        { label: 'Lower stakes', onClick: () => { store.set('stake:' + this.id, 'std'); this.newGame({}); } },
        { label: 'Play Klondike for free', onClick: () => { location.href = `${root}games/klondike/`; } },
      ],
    });
  }

  // ------------------------------------------------------------ HUD
  renderHud() {
    if (!this.st) return;
    const st = this.st, def = st.def, v = st.v;
    const items = [];
    for (const k of def.hud || ['moves', 'time', 'score']) {
      switch (k) {
        case 'moves': items.push(['moves', 'Moves', v.moves]); break;
        case 'time': if (this.settings.showTimer) items.push(['time', 'Time', fmtTime(this.elapsed())]); break;
        case 'score': items.push(['score', 'Score', fmt(v.score)]); break;
        case 'coins': items.push(['coins', `Table ×${st.o.stake || 1}`, this.preview ? '—' : `<span class="${v.score >= 0 ? 'pos' : 'neg'}">${v.score >= 0 ? '+' : '−'}${fmt(Math.abs(v.score))}</span>`]); break;
        case 'stock': if (st.ix.stock.length) items.push(['stock', 'Stock', st.p[st.ix.stock[0]].length]); break;
        case 'passes': {
          const max = st.o.passes;
          if (max && max !== Infinity) items.push(['passes', 'Pass', `${Math.min(max, v.pass + 1)}/${max}`]);
          break;
        }
        case 'found': items.push(['found', 'Home', `${def.foundCount(st)}/${st.n}`]); break;
        case 'deals': items.push(['deals', 'Deals left', Math.ceil(st.p[st.ix.stock[0]].length / Math.max(1, st.o.cols || st.ix.tab.length))]); break;
        case 'runs': items.push(['runs', 'Runs', `${st.ix.found.filter((f) => st.p[f].length).length}/${st.ix.found.length}`]); break;
        case 'streak': items.push(['streak', 'Chain', `${v.streak || 0}<small> best ${v.best || 0}</small>`]); break;
        case 'reserve': items.push(['reserve', 'Reserve', st.p[st.ix.reserve[0]].length]); break;
        case 'redeals': items.push(['redeals', 'Redeals', `${2 - (v.redeals || 0)}`]); break;
        case 'shuffles': items.push(['shuffles', 'Shuffles', `${(def.id === 'crescent' ? 3 : 2) - (v.shuffles || 0)}`]); break;
        default: break;
      }
    }
    const prog = Math.round(def.progress(st) * 100);
    this.statsEl.innerHTML = items.map(([k, l, val]) => `<div class="stat" data-k="${k}"><small>${l}</small><b>${val}</b></div>`).join('') +
      `<div class="stat prog" title="Progress"><small>Progress</small><div class="bar"><i style="width:${prog}%"></i></div></div>`;
    $('.undo-btn', this.root).disabled = !this.hist.length || this.won;
    $('.redo-btn', this.root).disabled = !this.redoStack.length || this.won;
    const acts = def.actions(st);
    const ab = $('.action-btn', this.root);
    ab.hidden = !(def.actions && def.actionLabel);
    if (def.actionLabel) {
      ab.querySelector('.action-label').textContent = `${def.actionLabel()}${acts.length ? '' : ''}`;
      ab.disabled = !acts.length;
    }
  }

  renderDealChip(kind) {
    const tag = $('.deal-tag', this.root), no = $('.deal-no', this.root);
    tag.textContent = this.daily ? 'Daily' : this.winnable ? 'Winnable' : kind === 'preview' ? '' : 'Deal';
    tag.className = 'deal-tag ' + (this.daily ? 'daily' : this.winnable ? 'win' : '');
    no.textContent = this.daily ? this.daily.slice(5).replace('-', '/') : `#${this.seed}`;
  }

  updateBadges() {
    const st = this.st, b = this.board;
    if (!b || !b.lay) return;
    b.lay.piles.forEach((p, i) => {
      if (!p.badge) return b.setBadge(i, null);
      const n = st.p[i].length;
      if (p.badge === 'deals') b.setBadge(i, n ? `${Math.ceil(n / st.ix.tab.length)}` : null, 'deals');
      else b.setBadge(i, n ? String(n) : null);
    });
  }

  setView(name) {
    if (!VIEWS[name]) return;
    if (!this.settings.tilt) prof.setSetting('tilt', true);
    prof.setSetting('view', name);
    this.settings = prof.settings();
    this.board.setView(name);
    this.markView();
  }
  markView() {
    const cur = this.settings.tilt ? (this.settings.view || 'play') : 'top';
    $$('.view-tabs [data-view]', this.root).forEach((b) => b.classList.toggle('on', b.dataset.view === cur));
  }

  // ------------------------------------------------------------ menus
  openNewMenu(anchor) {
    const def = this.def;
    const items = [
      { icon: ICON.dice, label: 'Random deal', sub: def.vegas ? `Buy in ${fmt(this.makeOpts().buyIn)} coins` : 'A fresh shuffle', fn: () => this.newGame({ kind: 'random' }) },
      ...(def.winnableCheck ? [{ icon: ICON.check, label: 'Winnable deal', sub: 'Verified by the solver', fn: () => this.newGame({ kind: 'winnable' }) }] : []),
      { icon: ICON.restart, label: 'Restart this deal', sub: def.vegas ? 'Costs a new buy-in' : 'Same cards, from the start', fn: () => this.newGame({ kind: 'restart' }) },
      { icon: ICON.cal, label: 'Game of the Day', sub: prof.dailyDone() ? 'Completed today ✓' : `+${DAILY_CHALLENGE_BONUS} bonus coins`, fn: () => { this.params.daily = true; this.newGame({ kind: 'daily' }); } },
      { icon: ICON.hash, label: 'Play deal number…', sub: 'Replay or share a deal', fn: () => this.openDealMenu() },
      ...(def.winnableCheck ? [{ icon: ICON.search, label: 'Is this still winnable?', sub: 'Ask the solver', fn: () => this.checkWinnable() }] : []),
    ];
    let stakes = '';
    if (def.vegas) {
      const cur = store.get('stake:' + this.id, 'std');
      stakes = `<div class="menu-sep">Table stakes</div>` + prof.STAKES.map((s) => {
        const ok = prof.stakeUnlocked(s);
        const bi = (def.defaults.buyIn || 52) * s.mult, po = (def.defaults.payout || 5) * s.mult;
        return `<button class="menu-item stake ${cur === s.id ? 'on' : ''}" data-stake="${s.id}" ${ok ? '' : 'disabled'}><span class="mi-ico">${s.mult}×</span><span><b>${s.name}</b><small>${ok ? `Buy in ${fmt(bi)} · pays ${fmt(po)}/card` : `Unlocks at level ${s.level}`}</small></span></button>`;
      }).join('');
    }
    const m = popover(anchor, `<div class="menu" role="menu">${items.map((it, k) => `<button class="menu-item" role="menuitem" data-k="${k}"><span class="mi-ico">${it.icon}</span><span><b>${it.label}</b><small>${it.sub}</small></span></button>`).join('')}${stakes}</div>`);
    m.el.addEventListener('click', (e) => {
      const b = e.target.closest('.menu-item');
      if (!b) return;
      if (b.dataset.stake) { store.set('stake:' + this.id, b.dataset.stake); m.close(); toast(`Next deal at the <b>${prof.STAKES.find((s) => s.id === b.dataset.stake).name}</b>.`); return; }
      m.close();
      items[+b.dataset.k].fn();
    });
  }

  openDealMenu() {
    const url = `${location.origin}${location.pathname}?deal=${encodeURIComponent(this.seed)}`;
    const body = document.createElement('div');
    body.innerHTML = `<p class="muted">Every deal has a number. Share it with a friend to play the exact same cards.</p>
      <label class="field"><span>Deal number</span><input class="deal-input" value="${esc(this.seed)}" maxlength="24" inputmode="numeric" spellcheck="false"></label>
      <button class="btn copy-link">${ICON.share}<span>Copy link to this deal</span></button>`;
    const md = modal({
      title: 'Deal number',
      body,
      actions: [{ label: 'Play this deal', cls: 'gold', onClick: () => { this.newGame({ kind: 'number', seed: body.querySelector('.deal-input').value }); } }],
    });
    body.querySelector('.copy-link').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(url); toast('Link copied!'); } catch { prompt('Copy this link:', url); }
    });
    body.querySelector('.deal-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { md.close(); this.newGame({ kind: 'number', seed: e.target.value }); } });
  }

  openRules() {
    const i = this.def.info || {};
    modal({
      title: `How to play ${esc(this.def.short)}`,
      className: 'rules-modal',
      body: `<p>${esc(i.about || '')}</p><h3>Rules</h3><ul>${(i.rules || []).map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
        <h3>Controls</h3><ul><li>${this.settings.tapToMove || this.def.tapSelect ? '<b>Drag</b> cards, or <b>tap</b> a card to send it to the best spot.' : '<b>Drag</b> cards, or <b>tap</b> a card to pick it up, then tap where it should go. Tap it a second time and it goes to the best spot by itself.'}</li><li><b>Hint</b> uses a real solver and tells you exactly how many times to tap the stock.</li><li>Stuck? <b>Rewind</b> jumps back to the last position that can still be won.</li>
        <li>Keys: <kbd>Z</kbd> undo · <kbd>Y</kbd> redo · <kbd>H</kbd> hint · <kbd>Space</kbd> stock · <kbd>F</kbd> finish · <kbd>N</kbd> new game</li></ul>`,
      actions: [{ label: 'Play', cls: 'gold' }],
    });
  }

  openSettings() {
    const s = prof.settings();
    const P = prof.profile();
    const root = document.body.dataset.root || '/';
    const toggle = ([k, l, hint]) => `<label class="toggle"><input type="checkbox" data-k="${k}" ${s[k] ? 'checked' : ''}><span class="sw"></span><span>${l}${hint ? `<small>${hint}</small>` : ''}</span></label>`;
    const play = [
      ['tapToMove', 'Tap a card to send it where it fits', 'Off: the first tap picks a card up. Tap where it goes, or tap it again and it goes to the best spot by itself.'],
      ['autoCollect', 'Send cards to the foundations automatically', 'Off: you move every card home yourself.'],
    ];
    const table = [['tilt', '3D tilted table'], ['bigIndex', 'Large, easy-read cards'], ['showTimer', 'Show the timer'], ['lowfx', 'Reduce effects (faster on old devices)']];
    const curPack = s.soundPack || DEFAULT_SOUND_PACK;
    const version = document.body.dataset.version;
    const body = document.createElement('div');
    body.innerHTML = `<h3>Gameplay</h3><div class="toggles">${play.map(toggle).join('')}</div>
      <h3>Sound</h3><div class="toggles">${toggle(['sound', 'Sound effects'])}</div>
      <div class="pack-pills" role="radiogroup" aria-label="Sound style">${SOUND_PACKS.map((p) => `<button class="pack-pill ${p.id === curPack ? 'on' : ''}" data-pack="${p.id}" role="radio" aria-checked="${p.id === curPack}" title="${esc(p.desc)}"><b>${esc(p.name)}</b><small>${esc(p.desc)}</small></button>`).join('')}</div>
      <h3>Table</h3><div class="toggles">${table.map(toggle).join('')}</div>
      <h3>Card back</h3><div class="swatches backs">${Object.entries(BACK_THEMES).map(([id, t]) => {
        const own = P.owned.backs.includes(id);
        return `<button class="swatch ${s.back === id ? 'on' : ''} ${own ? '' : 'locked'}" data-back="${id}" title="${esc(t.name)}${own ? '' : ' — in the shop'}" style="--a:${t.base};--b:${t.base2};--c:${t.accent}">${own ? '' : '🔒'}</button>`;
      }).join('')}</div>
      <h3>Table felt</h3><div class="swatches felts">${Object.entries(FELT_THEMES).map(([id, t]) => {
        const own = P.owned.felts.includes(id);
        return `<button class="swatch felt ${s.felt === id ? 'on' : ''} ${own ? '' : 'locked'}" data-felt="${id}" title="${esc(t.name)}${own ? '' : ' — in the shop'}" style="--a:${t.felt};--b:${t.dark};--c:${t.line}">${own ? '' : '🔒'}</button>`;
      }).join('')}</div>
      <p class="muted small">Unlock more card backs and felts in the <a href="${root}shop/">shop</a> with the coins you win.</p>
      ${version ? `<p class="muted small version-line">Solitaire Lounge v${esc(version)}</p>` : ''}`;
    body.addEventListener('change', (e) => {
      const k = e.target.dataset.k;
      if (!k) return;
      prof.setSetting(k, e.target.checked);
      this.applySettings();
    });
    body.addEventListener('click', (e) => {
      const pk = e.target.closest('.pack-pill');
      if (pk) {
        // choosing a sound style turns sound on, and plays a short sample of it
        if (!prof.settings().sound) { prof.setSetting('sound', true); const cb = body.querySelector('[data-k="sound"]'); if (cb) cb.checked = true; }
        prof.setSetting('soundPack', pk.dataset.pack);
        pk.parentElement.querySelectorAll('.pack-pill').forEach((x) => { x.classList.toggle('on', x === pk); x.setAttribute('aria-checked', String(x === pk)); });
        previewPack(pk.dataset.pack);
        return;
      }
      const b = e.target.closest('.swatch');
      if (!b) return;
      if (b.classList.contains('locked')) { location.href = `${root}shop/`; return; }
      if (b.dataset.back) prof.setSetting('back', b.dataset.back);
      if (b.dataset.felt) prof.setSetting('felt', b.dataset.felt);
      b.parentElement.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('on', x === b));
      this.applySettings();
    });
    modal({ title: 'Settings', className: 'settings-modal', body, actions: [{ label: 'Done', cls: 'gold' }] });
  }

  applySettings() {
    this.settings = prof.settings();
    this.board.setTheme({ back: this.settings.back, felt: this.settings.felt, bigIndex: this.settings.bigIndex, tilt: this.settings.tilt, lowfx: this.settings.lowfx });
    this.markView();
    this.renderHud();
  }

  bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.target.closest('input, textarea, select, .modal')) return;
      const k = e.key.toLowerCase();
      if ((k === 'z' && !e.shiftKey) || (k === 'backspace')) { e.preventDefault(); this.undo(); }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); this.redo(); }
      else if (k === 'h' || k === '?') { e.preventDefault(); this.hint(); }
      else if (k === ' ' || k === 'd') { e.preventDefault(); if (this.st?.ix.stock.length) this.stock(); }
      else if (k === 'f') { e.preventDefault(); this.autoFinish(); }
      else if (k === 'n' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); this.newGame({ kind: 'random' }); }
      else if (k === 'escape') this.clearSelection();
      else if (['1', '2', '3', '4'].includes(k)) this.setView(Object.keys(VIEWS)[+k - 1]);
    });
  }
}

// ---------------------------------------------------------------- helpers
function popover(anchor, html) {
  const el = document.createElement('div');
  el.className = 'popover';
  el.innerHTML = html;
  document.body.appendChild(el);
  const r = anchor.getBoundingClientRect();
  const w = el.offsetWidth, h = el.offsetHeight;
  const x = Math.min(window.innerWidth - w - 8, Math.max(8, r.left));
  const y = r.top - h - 10 > 8 ? r.top - h - 10 : r.bottom + 10;
  el.style.left = `${x}px`; el.style.top = `${y}px`;
  requestAnimationFrame(() => el.classList.add('show'));
  const close = () => { el.classList.remove('show'); setTimeout(() => el.remove(), 180); document.removeEventListener('pointerdown', out, true); document.removeEventListener('keydown', esc_); };
  const out = (e) => { if (!el.contains(e.target) && !anchor.contains(e.target)) close(); };
  const esc_ = (e) => { if (e.key === 'Escape') close(); };
  setTimeout(() => { document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', esc_); }, 0);
  return { el, close };
}

export function describeMove(st, m, short = false) {
  if (m.t === STOCK) return 'tap the stock';
  if (m.t === ACTION) return `use ${m.a}`;
  const src = st.p[m.f], dst = st.p[m.to];
  const c = st.cards[src[m.i]];
  const lbl = `<b class="${c.red ? 'red' : ''}">${cardLabel(c)}</b>`;
  const tk = st.specs[m.to].kind;
  const run = src.length - m.i > 1 ? ` <span class="muted">(with the ${src.length - m.i - 1} card${src.length - m.i > 2 ? 's' : ''} on it)</span>` : '';
  const top = dst.length ? st.cards[dst[dst.length - 1]] : null;
  const topLbl = top ? `<b class="${top.red ? 'red' : ''}">${cardLabel(top)}</b>` : '';
  let s;
  if (st.def.family === 'pyramid') s = tk === 'found' ? `remove ${lbl}` : `pair ${lbl} with ${topLbl}`;
  else if (tk === 'found') s = st.def.id === 'aces-up' ? `discard ${lbl}` : `send ${lbl} to the foundation`;
  else if (tk === 'waste') s = `play ${lbl} on ${topLbl}`;
  else if (tk === 'cell') s = st.specs[m.to].grid ? `move ${lbl} into the gap` : `park ${lbl} in a free cell`;
  else if (!dst.length) s = `move ${lbl}${short ? '' : run} to the empty column`;
  else s = `move ${lbl}${short ? '' : run} onto ${topLbl}`;
  return short ? s : s.charAt(0).toUpperCase() + s.slice(1);
}

function suggestNext(id) {
  const order = ['klondike', 'spider', 'freecell', 'tripeaks', 'pyramid', 'golf', 'yukon', 'vegas', 'spider-2-suits', 'klondike-turn-3', 'canfield', 'forty-thieves', 'scorpion', 'bakers-dozen', 'la-belle-lucie', 'addiction'];
  const k = order.indexOf(id);
  const next = order[(k + 1 + Math.floor(Math.random() * 3)) % order.length];
  return GAMES[next === id ? 'klondike' : next];
}
