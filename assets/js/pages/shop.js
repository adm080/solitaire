import { initShell, $, $$, fmt, esc, toast, COIN_SVG } from '../site/shell.js';
import { profile, onProfile, buy, owns, settings, setSetting } from '../site/profile.js';
import { renderCardCanvas, BACK_THEMES } from '../render/cardart.js';
import { FELT_THEMES } from '../render/table.js';
import { sfx } from '../ui/sound.js';

initShell();

function feltPreview(t) {
  const c = document.createElement('canvas');
  c.width = 280; c.height = 192; c.className = 'felt-prev';
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(140, 80, 10, 140, 96, 180);
  g.addColorStop(0, t.felt); g.addColorStop(1, t.dark);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 280, 192);
  ctx.strokeStyle = t.line; ctx.globalAlpha = 0.6; ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, 256, 168);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#fbf8ef';
  for (let k = 0; k < 3; k++) { ctx.save(); ctx.translate(100 + k * 40, 96); ctx.rotate((k - 1) * 0.18); ctx.fillRect(-22, -32, 44, 62); ctx.restore(); }
  return c;
}

function item(kind, id, t) {
  const s = settings();
  const equipped = (kind === 'backs' ? s.back : s.felt) === id;
  const own = owns(kind, id);
  const el = document.createElement('div');
  el.className = `shop-item ${equipped ? 'equipped' : ''}`;
  el.appendChild(kind === 'backs' ? renderCardCanvas('back', id, 0, 200) : feltPreview(t));
  const label = document.createElement('div');
  label.innerHTML = `<b>${esc(t.name)}</b>`;
  el.appendChild(label);
  const btn = document.createElement('button');
  btn.className = 'btn' + (!own ? ' gold' : '');
  btn.innerHTML = equipped ? 'Equipped ✓' : own ? 'Use' : `${COIN_SVG} ${fmt(t.price)}`;
  btn.disabled = equipped;
  btn.addEventListener('click', () => {
    if (!own) {
      if (!buy(kind, id, t.price)) { toast(`You need ${fmt(t.price - profile().coins)} more coins.`, { kind: 'warn' }); return; }
      sfx.coin();
      toast(`<b>${esc(t.name)}</b> unlocked!`, { kind: 'gold' });
    }
    setSetting(kind === 'backs' ? 'back' : 'felt', id);
    render();
  });
  el.appendChild(btn);
  return el;
}

function render() {
  $$('.bank-num').forEach((el) => { el.textContent = fmt(profile().coins); });
  const bg = $('.backs-grid'), fg = $('.felts-grid');
  bg.replaceChildren(...Object.entries(BACK_THEMES).sort((a, b) => a[1].price - b[1].price).map(([id, t]) => item('backs', id, t)));
  fg.replaceChildren(...Object.entries(FELT_THEMES).sort((a, b) => a[1].price - b[1].price).map(([id, t]) => item('felts', id, t)));
}
render();
onProfile((P, e) => { if (e?.type === 'coins' || e?.type === 'sync') $$('.bank-num').forEach((el) => { el.textContent = fmt(P.coins); }); });
