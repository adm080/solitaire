// Site chrome shared by every page: header wallet & level, daily bonus, menus, modals, toasts, coin effects.
import { profile, onProfile, levelInfo, dailyAvailable, claimDaily, dailyBonusAmount, nextDailyStreak, refillAvailable, claimRefill, refillWait, REFILL_COINS, REFILL_HOURS, checkAchievements } from './profile.js';
import { sfx, setSoundEnabled, setSoundPack } from '../ui/sound.js';
import { DAILY_CHALLENGE_BONUS, winCoins } from './economy.js';
import { settings } from './profile.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
export const fmt = (n) => Math.round(n).toLocaleString('en-US');
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const COIN_SVG = '<svg class="coin-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="url(#cg)"/><circle cx="12" cy="12" r="7.6" fill="none" stroke="#9a6a10" stroke-width="1.3" opacity=".7"/><path d="M12 7.2l1.5 3.1 3.4.4-2.5 2.3.7 3.4-3.1-1.7-3.1 1.7.7-3.4-2.5-2.3 3.4-.4z" fill="#8a5a06" opacity=".75"/><defs><radialGradient id="cg" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff2b0"/><stop offset=".45" stop-color="#f4c542"/><stop offset="1" stop-color="#b9820f"/></radialGradient></defs></svg>';

// ---------------------------------------------------------------- toasts
let toastWrap = null;
export function toast(msg, { kind = '', ms = 2600, icon = '' } = {}) {
  if (!toastWrap) { toastWrap = document.createElement('div'); toastWrap.className = 'toasts'; toastWrap.setAttribute('role', 'status'); toastWrap.setAttribute('aria-live', 'polite'); document.body.appendChild(toastWrap); }
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.innerHTML = `${icon}<span>${msg}</span>`;
  toastWrap.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, ms);
  return el;
}

// ---------------------------------------------------------------- modal
export function modal({ title = '', body = '', actions = [], className = '', dismissible = true, onClose } = {}) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  const box = document.createElement('div');
  box.className = `modal ${className}`;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  if (title) box.setAttribute('aria-label', title.replace(/<[^>]+>/g, ''));
  box.innerHTML = `${dismissible ? '<button class="modal-x" aria-label="Close">✕</button>' : ''}${title ? `<h2 class="modal-title">${title}</h2>` : ''}<div class="modal-body"></div><div class="modal-actions"></div>`;
  const bodyEl = box.querySelector('.modal-body');
  if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body);
  const actEl = box.querySelector('.modal-actions');
  let closed = false;
  const close = (why) => {
    if (closed) return;
    closed = true;
    back.classList.remove('show');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => back.remove(), 220);
    onClose?.(why);
  };
  for (const a of actions) {
    const b = document.createElement('button');
    b.className = `btn ${a.cls || ''}`;
    b.innerHTML = a.label;
    if (a.disabled) b.disabled = true;
    b.addEventListener('click', () => { const keep = a.onClick?.(b, close); if (keep !== true && a.close !== false) close('action'); });
    actEl.appendChild(b);
  }
  if (!actions.length) actEl.remove();
  const onKey = (e) => { if (e.key === 'Escape' && dismissible) close('esc'); };
  document.addEventListener('keydown', onKey);
  box.querySelector('.modal-x')?.addEventListener('click', () => close('x'));
  back.addEventListener('pointerdown', (e) => { if (e.target === back && dismissible) close('backdrop'); });
  back.appendChild(box);
  document.body.appendChild(back);
  requestAnimationFrame(() => back.classList.add('show'));
  // focus the main button without scrolling a tall dialog (Settings) to its bottom
  setTimeout(() => (box.querySelector('.btn.gold') || box.querySelector('.btn'))?.focus({ preventScroll: true }), 50);
  return { close, el: box, body: bodyEl };
}

// ---------------------------------------------------------------- coin effects
export function walletTarget() {
  const el = $('.wallet .coin-ico') || $('.wallet');
  if (!el) return { x: window.innerWidth - 60, y: 30 };
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** Animate a few coins flying from (x, y) to the wallet. */
export function flyCoins(x, y, amount = 10, { count } = {}) {
  const n = count ?? Math.min(14, Math.max(3, Math.round(Math.sqrt(Math.abs(amount)) * 1.2)));
  const tgt = walletTarget();
  for (let i = 0; i < n; i++) {
    const c = document.createElement('div');
    c.className = 'fly-coin';
    c.innerHTML = COIN_SVG;
    document.body.appendChild(c);
    const sx = x + (Math.random() - 0.5) * 50, sy = y + (Math.random() - 0.5) * 30;
    const mx = (sx + tgt.x) / 2 + (Math.random() - 0.5) * 120, my = Math.min(sy, tgt.y) - 60 - Math.random() * 80;
    const delay = i * 45;
    const anim = c.animate([
      { transform: `translate(${sx}px, ${sy}px) scale(.4)`, opacity: 0 },
      { transform: `translate(${sx}px, ${sy - 16}px) scale(1)`, opacity: 1, offset: 0.15 },
      { transform: `translate(${mx}px, ${my}px) scale(1.1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${tgt.x}px, ${tgt.y}px) scale(.6)`, opacity: 0.9 },
    ], { duration: 800 + Math.random() * 200, delay, easing: 'cubic-bezier(.45,.05,.4,1)', fill: 'forwards' });
    anim.onfinish = () => {
      c.remove();
      if (i === n - 1) { bumpWallet(); }
      if (i % 3 === 0) sfx.coin();
    };
  }
}

function bumpWallet() {
  const w = $('.wallet');
  if (!w) return;
  w.classList.remove('bump');
  void w.offsetWidth;
  w.classList.add('bump');
}

/** Floating "+25" label. */
export function floatText(x, y, text, cls = '') {
  const el = document.createElement('div');
  el.className = `float-text ${cls}`;
  el.textContent = text;
  el.style.left = `${x}px`; el.style.top = `${y}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

// ---------------------------------------------------------------- header wallet
let shownCoins = null;
function renderWallet(animate = true) {
  const P = profile();
  const amt = $('.wallet-amt');
  if (amt) {
    const from = shownCoins ?? P.coins, to = P.coins;
    shownCoins = to;
    if (!animate || from === to) amt.textContent = fmt(to);
    else {
      const t0 = performance.now(), dur = Math.min(1200, 300 + Math.abs(to - from) * 2);
      const step = (t) => {
        const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        amt.textContent = fmt(from + (to - from) * e);
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      const w = $('.wallet');
      if (w) { w.classList.toggle('down', to < from); w.classList.toggle('up', to > from); setTimeout(() => w.classList.remove('up', 'down'), 900); }
    }
  }
  const li = levelInfo();
  const lv = $('.level-num');
  if (lv) lv.textContent = li.level;
  const ring = $('.level-ring');
  if (ring) ring.style.setProperty('--p', String(li.frac));
  const lvl = $('.level');
  if (lvl) lvl.title = `Level ${li.level} — ${li.into}/${li.need} XP to next level`;
  const bonus = $('.bonus-btn');
  if (bonus) {
    const avail = dailyAvailable();
    bonus.classList.toggle('ready', avail);
    bonus.title = avail ? 'Your daily bonus is ready!' : 'Daily bonus claimed — come back tomorrow';
  }
}

export function openDailyBonus() {
  if (!dailyAvailable()) {
    const P = profile();
    modal({
      title: 'Daily bonus',
      className: 'bonus-modal',
      body: `<p class="center">You've already collected today's bonus.</p><p class="center muted">Current streak: <b>${P.dailyStreak + 1} day${P.dailyStreak ? 's' : ''}</b>. Come back tomorrow for <b>${fmt(dailyBonusAmount(Math.min(6, P.dailyStreak + 1)))}</b> coins.</p>${streakRow(P.dailyStreak)}`,
      actions: [{ label: 'Got it', cls: 'gold' }],
    });
    return;
  }
  const streak = nextDailyStreak();
  const amount = dailyBonusAmount(streak);
  modal({
    title: 'Daily bonus',
    className: 'bonus-modal',
    body: `<div class="bonus-coin">${COIN_SVG}</div><p class="bonus-amt">+${fmt(amount)}</p><p class="center muted">Day ${streak + 1} streak — come back every day for bigger bonuses (up to ${fmt(dailyBonusAmount(6))}).</p>${streakRow(streak)}`,
    actions: [{
      label: `Collect ${fmt(amount)} coins`, cls: 'gold big', onClick: (btn) => {
        const r = btn.getBoundingClientRect();
        const got = claimDaily();
        if (got) { flyCoins(r.left + r.width / 2, r.top, got, { count: 14 }); sfx.coin(); }
      },
    }],
  });
}

function streakRow(streak) {
  let html = '<div class="streak-row">';
  for (let d = 0; d < 7; d++) html += `<div class="streak-day ${d < streak ? 'done' : d === streak ? 'today' : ''}"><small>Day ${d + 1}</small><b>${fmt(dailyBonusAmount(d))}</b></div>`;
  return html + '</div>';
}

export function offerRefill(min = 52) {
  if (refillAvailable(min)) {
    modal({
      title: 'The house is on us',
      body: `<p class="center">You're running low. The house will top your bankroll up to <b>${fmt(REFILL_COINS)}</b> coins, once every ${REFILL_HOURS} hours.</p>`,
      actions: [{ label: `Top up to ${fmt(REFILL_COINS)} coins`, cls: 'gold big', onClick: (b) => { const r = b.getBoundingClientRect(); const n = claimRefill(); if (n) flyCoins(r.left + r.width / 2, r.top, n); } }],
    });
    return true;
  }
  return false;
}
export function refillText() {
  const ms = refillWait();
  const h = Math.floor(ms / 3600e3), m = Math.ceil((ms % 3600e3) / 60e3);
  return h ? `${h}h ${m}m` : `${m}m`;
}

// ---------------------------------------------------------------- menus
function bindMenus() {
  const burger = $('.burger');
  const nav = $('.site-nav');
  burger?.addEventListener('click', () => {
    const open = !document.body.classList.contains('nav-open');
    document.body.classList.toggle('nav-open', open);
    burger.setAttribute('aria-expanded', String(open));
  });
  for (const dd of $$('.has-mega')) {
    const btn = dd.querySelector('button');
    btn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = !dd.classList.contains('open');
      $$('.has-mega.open').forEach((x) => x.classList.remove('open'));
      dd.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
    });
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.has-mega')) $$('.has-mega.open').forEach((x) => { x.classList.remove('open'); x.querySelector('button')?.setAttribute('aria-expanded', 'false'); });
  });
  nav?.addEventListener('click', (e) => { if (e.target.closest('a')) document.body.classList.remove('nav-open'); });
  $('.bonus-btn')?.addEventListener('click', openDailyBonus);
  $('.wallet')?.addEventListener('click', () => {
    const li = levelInfo();
    const P = profile();
    modal({
      title: 'Your bankroll',
      body: `<div class="bank-big">${COIN_SVG}<span>${fmt(P.coins)}</span></div>
        <p class="center muted">Level ${li.level} · ${fmt(li.into)}/${fmt(li.need)} XP to level ${li.level + 1}</p>
        <ul class="earn-list">
          <li><b>Daily bonus</b> — up to ${fmt(dailyBonusAmount(6))} coins for a 7-day streak</li>
          <li><b>Win any game</b> — ${fmt(winCoins(1))} to ${fmt(winCoins(5))} coins, more for harder games</li>
          <li><b>Vegas tables</b> — buy in and get paid for every card</li>
          <li><b>Daily challenge</b> — ${fmt(DAILY_CHALLENGE_BONUS)} bonus coins</li>
          <li><b>Achievements & level-ups</b> — one-off rewards</li>
        </ul>`,
      actions: [{ label: 'Play Vegas', cls: 'gold', onClick: () => { location.href = document.body.dataset.root + 'casino/'; } }, { label: 'Shop', onClick: () => { location.href = document.body.dataset.root + 'shop/'; } }],
    });
  });
}

// ---------------------------------------------------------------- init
let inited = false;
export function initShell() {
  if (inited) return;
  inited = true;
  setSoundEnabled(settings().sound);
  setSoundPack(settings().soundPack);
  renderWallet(false);
  bindMenus();
  onProfile((P, evt) => {
    renderWallet(true);
    if (evt?.type === 'achievements') {
      for (const a of evt.fresh) toast(`<b>Achievement unlocked:</b> ${esc(a.name)} <span class="muted">+${fmt(a.coins)}</span>`, { kind: 'gold', ms: 4200, icon: '<span class="toast-ico">🏆</span>' });
    }
    if (evt?.type === 'xp' && evt.levelUps?.length) {
      const l = evt.levelUps[evt.levelUps.length - 1];
      sfx.levelUp();
      toast(`<b>Level ${l.level}!</b> +${fmt(evt.levelUps.reduce((a, b) => a + b.coins, 0))} coins`, { kind: 'gold', ms: 4200, icon: '<span class="toast-ico">⭐</span>' });
    }
    if (evt?.type === 'settings' && evt.key === 'sound') setSoundEnabled(evt.value);
    if (evt?.type === 'settings' && evt.key === 'soundPack') setSoundPack(evt.value);
  });
  checkAchievements();
  // gentle nudge for the daily bonus
  if (dailyAvailable()) setTimeout(() => { const b = $('.bonus-btn'); if (b) b.classList.add('nudge'); }, 1200);
}
