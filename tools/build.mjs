// Static site generator: writes every HTML page from the game registry. Run: node tools/build.mjs
import { writeFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_GAMES, GAMES, FAMILIES, familyOf, winReward } from '../assets/js/games/index.js';
import { START_COINS, REFILL_COINS, REFILL_HOURS, DAILY_CHALLENGE_BONUS } from '../assets/js/site/economy.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'Solitaire Lounge';
const ORIGIN = process.env.SITE_ORIGIN || 'https://solitaire-lounge.example';
const VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
// Every script under assets/js gets a new address with each version (see importMap), so a browser
// can never mix code it kept from an older version with the new pages.
const MODULES = readdirSync(join(ROOT, 'assets/js'), { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.js')).sort();
const importMap = (root) => `<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(MODULES.map((m) => [`${root}assets/js/${m}`, `${root}assets/js/${m}?v=${VERSION}`])) })}</script>`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function write(rel, html) {
  const file = join(ROOT, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

const LOGO = `<svg class="logo-mark" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8dc84"/><stop offset="1" stop-color="#c28e1f"/></linearGradient></defs><rect x="6" y="3" width="24" height="33" rx="4" transform="rotate(-10 18 20)" fill="#0f2a1c" stroke="url(#lg)" stroke-width="2"/><rect x="11" y="4" width="24" height="33" rx="4" transform="rotate(8 23 20)" fill="#fbf8ef" stroke="url(#lg)" stroke-width="2"/><path d="M23.5 11c1.6 3 6.5 5 6.5 8.4 0 2.3-2.2 3.6-4.3 2.4.3 1.6 1 2.6 2.2 3.4h-8.8c1.2-.8 1.9-1.8 2.2-3.4-2.1 1.2-4.3-.1-4.3-2.4 0-3.4 4.9-5.4 6.5-8.4z" fill="#16181d" transform="rotate(8 23 20)"/></svg>`;
const COIN = '<svg class="coin-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="url(#hcg)"/><circle cx="12" cy="12" r="7.6" fill="none" stroke="#9a6a10" stroke-width="1.3" opacity=".7"/><path d="M12 7.2l1.5 3.1 3.4.4-2.5 2.3.7 3.4-3.1-1.7-3.1 1.7.7-3.4-2.5-2.3 3.4-.4z" fill="#8a5a06" opacity=".75"/><defs><radialGradient id="hcg" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff2b0"/><stop offset=".45" stop-color="#f4c542"/><stop offset="1" stop-color="#b9820f"/></radialGradient></defs></svg>';
const CHEV = '<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>';

function header(root, active = '') {
  const mega = FAMILIES.map((f) => `<div class="mega-col"><h4>${esc(f.name)}</h4>${f.games.map((id) => `<a href="${root}games/${id}/">${esc(GAMES[id].short)}</a>`).join('')}</div>`).join('');
  const nav = (href, label, key, cls = '') => `<a href="${root}${href}" class="${cls} ${active === key ? 'on' : ''}" ${active === key ? 'aria-current="page"' : ''}>${label}</a>`;
  return `<header class="site-header">
  <a class="logo" href="${root}" aria-label="${SITE} home">${LOGO}<span>Solitaire <b>Lounge</b></span></a>
  <nav class="site-nav" aria-label="Main">
    ${nav('games/klondike/', 'Solitaire', 'klondike')}
    ${nav('games/spider/', 'Spider', 'spider')}
    ${nav('games/freecell/', 'FreeCell', 'freecell')}
    ${nav('games/pyramid/', 'Pyramid', 'pyramid', 'opt')}
    ${nav('games/tripeaks/', 'TriPeaks', 'tripeaks', 'opt')}
    ${nav('casino/', '♦ Vegas', 'casino', 'vegas-link')}
    <div class="has-mega"><button type="button" aria-expanded="false" aria-haspopup="true">All games ${CHEV}</button><div class="mega">${mega}<div class="mega-col"><h4>More</h4><a href="${root}games/">Every game</a><a href="${root}daily/">Daily challenge</a><a href="${root}stats/">Stats & trophies</a><a href="${root}shop/">Shop</a></div></div></div>
    ${nav('daily/', 'Daily', 'daily')}
    ${nav('stats/', 'Stats', 'stats', 'opt')}
    ${nav('shop/', 'Shop', 'shop', 'opt')}
  </nav>
  <div class="header-right">
    <button class="bonus-btn" type="button" aria-label="Daily bonus">🎁</button>
    <div class="level" title="Level"><span class="level-num">1</span><small>LV</small></div>
    <button class="wallet" type="button" aria-label="Your coins">${COIN}<span class="wallet-amt">${START_COINS.toLocaleString('en-US')}</span></button>
    <button class="burger" type="button" aria-label="Menu" aria-expanded="false"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
  </div>
</header>`;
}

function footer(root) {
  const col = (fid) => { const f = FAMILIES.find((x) => x.id === fid); return `<div><h4>${esc(f.name)}</h4>${f.games.slice(0, 6).map((id) => `<a href="${root}games/${id}/">${esc(GAMES[id].short)}</a>`).join('')}</div>`; };
  return `<footer class="site-footer"><div class="wrap">
  <div class="foot-grid">
    <div><a class="logo" href="${root}">${LOGO}<span>Solitaire <b>Lounge</b></span></a><p>${ALL_GAMES.length} free solitaire games on a real 3D card table. No sign-up, no downloads — your coins, stats and saved games stay in your browser.</p></div>
    ${col('klondike')}${col('spider')}${col('freecell')}
    <div><h4>Lounge</h4><a href="${root}casino/">Vegas casino</a><a href="${root}daily/">Daily challenge</a><a href="${root}stats/">Stats & trophies</a><a href="${root}shop/">Shop</a><a href="${root}games/">All games</a></div>
  </div>
  <p class="copy">© ${new Date().getFullYear()} ${SITE}. Coins are for fun only and have no cash value. Card artwork is drawn live in your browser. · v${VERSION}</p>
</div></footer>`;
}

function page({ root, title, desc, body, script, active = '', canonical = '', bodyClass = '', extraHead = '' }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
${importMap(root)}
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#06110b">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
${canonical ? `<link rel="canonical" href="${ORIGIN}/${canonical}">` : ''}
<link rel="icon" href="${root}favicon.svg" type="image/svg+xml">
<link rel="manifest" href="${root}manifest.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Playfair+Display:wght@700;800&display=swap">
<link rel="stylesheet" href="${root}assets/css/site.css?v=${VERSION}">
${extraHead}
</head>
<body class="${bodyClass}" data-root="${root}" data-version="${VERSION}">
<a class="sr-only" href="#main">Skip to content</a>
${header(root, active)}
<main id="main">
${body}
</main>
${footer(root)}
<script type="module" src="${root}assets/js/pages/${script}.js?v=${VERSION}"></script>
</body>
</html>
`;
}

const dots = (n) => `<span class="dots" aria-label="Difficulty ${n} of 5">${[1, 2, 3, 4, 5].map((k) => `<i class="${k <= n ? 'on' : ''}"></i>`).join('')}</span>`;
export function gameCard(root, id, { tag = '' } = {}) {
  const g = GAMES[id];
  const decks = g.decks(g.defaults);
  return `<a class="game-card" href="${root}games/${id}/" data-id="${id}">
  <canvas class="thumb" data-thumb="${id}" width="320" height="200" aria-hidden="true"></canvas>
  ${g.vegas ? '<span class="gc-tag vegas">VEGAS</span>' : tag ? `<span class="gc-tag">${tag}</span>` : ''}
  <div class="gc-body"><h3>${esc(g.short)}</h3><p>${esc(g.info.tagline)}</p>
  <div class="gc-meta">${dots(g.difficulty || 2)}<span>~${g.minutes || 6} min</span><span>${decks} deck${decks > 1 ? 's' : ''}</span></div></div>
</a>`;
}

// ---------------------------------------------------------------- game pages
const DIFF = ['', 'Easy', 'Easy', 'Medium', 'Hard', 'Expert'];
for (const g of ALL_GAMES) {
  const root = '../../';
  const fam = familyOf(g.id);
  const i = g.info;
  const decks = g.decks(g.defaults);
  const related = [...new Set([...fam.games, ...FAMILIES.flatMap((f) => f.games)])].filter((x) => x !== g.id).slice(0, 8);
  const faq = [
    [`Is ${g.short} free to play?`, `Yes. Every game on ${SITE} is free, with no sign-up and no downloads. Your progress, coins and statistics are saved in your browser.`],
    [`Can every deal of ${g.short} be won?`, g.winnableCheck ? `Not every shuffle can be won. Choose “Winnable deal” from the New menu and the built-in solver will check a deal before you play it. If you get stuck, “Rewind to last winnable move” takes you back to the last position that can still be won.` : `Not always — luck plays a part in ${g.short}. Use Undo freely and try again with a new deal.`],
    ['How do hints work?', 'Press Hint (or H) and a real solver searches for a winning line from your position. If the next useful play is in the stock, the hint tells you exactly how many times to tap it.'],
    ...(g.vegas ? [['Are the coins real money?', 'No. Coins are just for fun and have no cash value. You earn them mostly by winning games, plus a small daily bonus and level-up rewards, and the house will top up an empty bankroll now and then.']] : []),
    ['Is my game saved if I close the tab?', 'Yes. Your current deal is saved automatically, and you can pick up where you left off.'],
  ];
  const body = `<section class="game-root" data-game="${g.id}" aria-label="${esc(g.name)} game"><noscript><p style="padding:24px">Please enable JavaScript to play ${esc(g.name)}.</p></noscript></section>
<article class="game-content wrap">
  <div class="cols">
    <div>
      <div class="eyebrow">${esc(fam.name)} family</div>
      <h1>${esc(g.name)}</h1>
      <p class="tagline">${esc(i.tagline)}</p>
      <p>${esc(i.about)}</p>
      <h2>How to play ${esc(g.short)}</h2>
      <ol>${i.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>
      <h2>Strategy tips</h2>
      <ul>${i.tips.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
      <h2>Frequently asked questions</h2>
      <div class="faq">${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
    </div>
    <aside class="side-sticky">
      <div class="panel stats-card"><h3>Your ${esc(g.short)} stats</h3><div class="facts" id="my-stats"></div></div>
      <div class="panel stats-card"><h3>At a glance</h3><div class="facts">
        <div><small>Difficulty</small><b>${DIFF[g.difficulty || 2]}</b></div><div><small>Typical game</small><b>~${g.minutes || 6} min</b></div>
        <div><small>Decks</small><b>${decks}</b></div><div><small>${g.vegas ? 'Buy-in' : 'Win reward'}</small><b>${g.vegas ? `${g.defaults.buyIn} coins` : `${winReward(g)} coins`}</b></div>
      </div><a class="btn gold play-again" href="#main" onclick="window.scrollTo({top:0,behavior:'smooth'});return false;">Back to the table</a></div>
    </aside>
  </div>
  <section class="section"><div class="section-head"><div><div class="eyebrow">Keep playing</div><h2>More games you might like</h2></div><a href="${root}games/">All ${ALL_GAMES.length} games →</a></div>
  <div class="cards-grid">${related.map((id) => gameCard(root, id)).join('')}</div></section>
</article>`;
  write(`games/${g.id}/index.html`, page({
    root, title: `${g.name} — Play Free Online | ${SITE}`, desc: `Play ${g.name} free on a smooth 3D card table. ${i.tagline} Smart hints, unlimited undo, rewind to the last winnable move.`,
    body, script: 'game-page', active: g.id, canonical: `games/${g.id}/`, bodyClass: 'game-page',
  }));
}

// ---------------------------------------------------------------- all games
{
  const root = '../';
  const body = `<section class="section"><div class="wrap">
  <div class="section-head"><div><div class="eyebrow">The full collection</div><h1 style="font-family:var(--display);font-size:clamp(32px,4.5vw,50px);margin:6px 0 0">All ${ALL_GAMES.length} solitaire games</h1><p>From the classic you grew up with to rare gems from the golden age of patience.</p></div></div>
  <nav class="family-nav">${FAMILIES.map((f) => `<a href="#${f.id}">${f.icon} ${esc(f.name)}</a>`).join('')}</nav>
  ${FAMILIES.map((f) => `<section class="section" id="${f.id}"><div class="section-head"><div><h2>${f.icon} ${esc(f.name)}</h2><p>${esc(f.blurb)}</p></div></div><div class="cards-grid">${f.games.map((id) => gameCard(root, id)).join('')}</div></section>`).join('')}
</div></section>`;
  write('games/index.html', page({ root, title: `All Solitaire Games — ${ALL_GAMES.length} Free Card Games | ${SITE}`, desc: `Every solitaire game in the lounge: Klondike, Spider, FreeCell, Pyramid, TriPeaks, Golf, Yukon, Vegas tables and more.`, body, script: 'games', canonical: 'games/' }));
}

// ---------------------------------------------------------------- home
{
  const root = './';
  const popular = ['klondike', 'spider', 'freecell', 'pyramid', 'tripeaks', 'golf', 'klondike-turn-3', 'spider-2-suits'];
  const body = `
<section class="hero"><div class="wrap hero-grid">
  <div>
    <div class="eyebrow">${ALL_GAMES.length} games · free · no sign-up</div>
    <h1>Solitaire on a <em>real</em> card table.</h1>
    <p class="lead">Silky-smooth 3D cards on green felt. Hints that tell you exactly what to do, a Rewind button for when you are stuck, and Vegas tables where your coin bankroll follows you from day to day.</p>
    <div class="hero-cta">
      <a class="btn gold big" href="${root}games/klondike/">Play Klondike</a>
      <a class="btn big" href="${root}casino/">Vegas tables</a>
      <a class="btn big ghost daily-cta" href="${root}daily/">Daily challenge</a>
    </div>
    <div class="hero-badges"><span>Real solver hints</span><span>Rewind to last winnable move</span><span>Unlimited undo</span><span>Saves automatically</span></div>
  </div>
  <div class="fan" aria-hidden="true"></div>
</div></section>

<section class="section continue-sec" hidden><div class="wrap">
  <div class="section-head"><div><div class="eyebrow">Pick up where you left off</div><h2>Continue playing</h2></div></div>
  <div class="continue-row"></div>
</div></section>

<section class="section"><div class="wrap promo-grid">
  <div class="panel gold promo"><div class="eyebrow">Your bankroll</div><div class="big-num">${COIN}<span class="bank-num">${START_COINS.toLocaleString('en-US')}</span></div><p>Win coins at the Vegas tables, from your daily bonus, achievements and every game you win.</p><button class="btn gold claim-btn">Collect daily bonus</button></div>
  <div class="panel promo"><div class="eyebrow">Daily challenge</div><h3 class="daily-name">Today’s deal</h3><p class="daily-desc">One hand-picked, solver-verified deal every day. Win it for ${DAILY_CHALLENGE_BONUS} bonus coins.</p><a class="btn gold daily-play" href="${root}daily/">Play today’s deal</a></div>
  <div class="panel promo"><div class="eyebrow">Vegas casino</div><h3>Beat the house</h3><p>Buy in for 52 coins and get paid 5 for every card you send home. High-roller tables unlock as you level up.</p><a class="btn gold" href="${root}casino/">Choose a table</a></div>
</div></section>

<section class="section"><div class="wrap">
  <div class="section-head"><div><div class="eyebrow">Most played</div><h2>Popular games</h2></div><a href="${root}games/">See all ${ALL_GAMES.length} →</a></div>
  <div class="cards-grid">${popular.map((id) => gameCard(root, id)).join('')}</div>
</div></section>

${FAMILIES.map((f) => `<section class="section" id="${f.id}"><div class="wrap"><div class="section-head"><div><div class="eyebrow">${f.icon} ${esc(f.name)}</div><h2>${esc(f.name === 'Vegas Casino' ? 'Vegas tables' : f.name + ' games')}</h2><p>${esc(f.blurb)}</p></div></div><div class="cards-grid">${f.games.map((id) => gameCard(root, id)).join('')}</div></div></section>`).join('')}

<section class="section"><div class="wrap">
  <div class="section-head"><div><div class="eyebrow">Why players stay</div><h2>Made for smooth, satisfying play</h2></div></div>
  <div class="feature-grid">
    <div class="feature"><div class="fi">🃏</div><h3>Real 3D cards</h3><p>Cards lift, tilt and flip with weight. Drag a whole run and watch it trail behind your finger.</p></div>
    <div class="feature"><div class="fi">💡</div><h3>Hints that count</h3><p>A real solver finds the winning line — and tells you to “tap the stock 3 times” instead of making you guess.</p></div>
    <div class="feature"><div class="fi">⏪</div><h3>Rewind when stuck</h3><p>No moves left? Jump back to the last position that can still be won, with one tap.</p></div>
    <div class="feature"><div class="fi">🎰</div><h3>Vegas bankroll</h3><p>Coins carry over between visits. Collect your daily bonus, climb the levels and unlock high-roller tables.</p></div>
  </div>
</div></section>`;
  write('index.html', page({ root, title: `${SITE} — ${ALL_GAMES.length} Free Solitaire Games on a 3D Table`, desc: `Play Klondike, Spider, FreeCell, Pyramid, TriPeaks, Vegas Solitaire and ${ALL_GAMES.length - 6} more free solitaire games on a smooth 3D card table. Smart hints, rewind, daily challenges and a coin bankroll.`, body, script: 'home', active: 'home', canonical: '' }));
}

// ---------------------------------------------------------------- casino
{
  const root = '../';
  const vegas = FAMILIES.find((f) => f.id === 'vegas').games;
  const body = `<section class="hero"><div class="wrap">
  <div class="eyebrow">♦ The Vegas casino</div>
  <h1>Your bankroll. <em>Your table.</em></h1>
  <p class="lead">Every Vegas game costs a buy-in and pays out for each card you play. Coins carry over between games and visits — grow your bankroll, unlock high-roller rooms, and spend your winnings in the shop.</p>
  <div class="promo-grid" style="margin-top:22px">
    <div class="panel gold promo"><div class="eyebrow">Bankroll</div><div class="big-num">${COIN}<span class="bank-num">${START_COINS.toLocaleString('en-US')}</span></div><p class="lvl-line">Level 1</p><button class="btn gold claim-btn">Collect daily bonus</button></div>
    <div class="panel promo"><div class="eyebrow">How Vegas scoring works</div><p>Klondike: buy in 52, earn 5 per card on a foundation — clear the table for +208 profit. TriPeaks pays more for every card in a chain; Golf pays 3 a card plus a stock bonus; Pyramid pays 2 per card removed.</p></div>
    <div class="panel promo refill-panel"><div class="eyebrow">Running low?</div><p class="refill-text">If your bankroll drops below a buy-in, the house tops you up to ${REFILL_COINS} coins, once every ${REFILL_HOURS} hours.</p><button class="btn refill-btn">Free refill</button></div>
  </div>
</div></section>
<section class="section"><div class="wrap">
  <div class="section-head"><div><div class="eyebrow">Tables</div><h2>Choose your game and stakes</h2></div></div>
  <div class="tables">${vegas.map((id) => { const g = GAMES[id]; return `<div class="table-card" data-game="${id}"><h3>${esc(g.short)}</h3><p>${esc(g.info.tagline)}</p><div class="stakes"></div></div>`; }).join('')}</div>
</div></section>`;
  write('casino/index.html', page({ root, title: `Vegas Solitaire Casino — Play for Coins | ${SITE}`, desc: 'Las Vegas Solitaire, Vegas TriPeaks, Vegas Golf and Vegas Pyramid. Buy in with free coins, get paid for every card, and grow a bankroll that carries over between visits.', body, script: 'casino', active: 'casino', canonical: 'casino/' }));
}

// ---------------------------------------------------------------- daily
{
  const root = '../';
  const body = `<section class="hero"><div class="wrap daily-hero">
  <div>
    <div class="eyebrow">Daily challenge</div>
    <h1>One deal. <em>Everyone.</em> Today.</h1>
    <p class="lead">Every day the lounge picks a game and a solver-verified deal that everyone plays. Win it for <b>${DAILY_CHALLENGE_BONUS} bonus coins</b> and keep your streak alive.</p>
    <div class="panel gold promo today-card"><div class="eyebrow">Today</div><h3 class="today-name">…</h3><p class="today-desc"></p><a class="btn gold big today-play" href="#">Play today’s challenge</a><p class="muted small today-status"></p></div>
  </div>
  <div class="panel"><div class="section-head" style="margin-bottom:12px"><div><h2 class="cal-title" style="font-size:24px">This month</h2><p class="streak-line"></p></div></div><div class="cal"></div><p class="muted small">Tap any earlier day to replay its challenge.</p></div>
</div></section>`;
  write('daily/index.html', page({ root, title: `Daily Solitaire Challenge | ${SITE}`, desc: 'A new solver-verified solitaire deal every day. Win it for bonus coins and build a daily streak.', body, script: 'daily', active: 'daily', canonical: 'daily/' }));
}

// ---------------------------------------------------------------- stats
{
  const root = '../';
  const body = `<section class="section"><div class="wrap">
  <div class="eyebrow">Your progress</div>
  <h1 style="font-family:var(--display);font-size:clamp(32px,4.5vw,50px);margin:6px 0 18px">Stats & trophies</h1>
  <div class="stat-tiles"></div>
  <section class="section"><div class="section-head"><div><h2>Trophy case</h2><p class="ach-line"></p></div></div><div class="ach-grid"></div></section>
  <section class="section" style="padding-top:0"><div class="section-head"><div><h2>Game by game</h2></div></div><div class="table-wrap"><table class="data"><thead><tr><th>Game</th><th>Played</th><th>Won</th><th>Win %</th><th>Streak</th><th>Best streak</th><th>Best time</th><th>Fewest moves</th></tr></thead><tbody class="stats-body"></tbody></table></div>
  <p style="margin-top:18px"><button class="btn reset-btn">Reset statistics</button></p></section>
</div></section>`;
  write('stats/index.html', page({ root, title: `Your Solitaire Stats & Trophies | ${SITE}`, desc: 'Win rates, streaks, best times and trophies for every solitaire game you play.', body, script: 'stats', active: 'stats', canonical: 'stats/' }));
}

// ---------------------------------------------------------------- shop
{
  const root = '../';
  const body = `<section class="section"><div class="wrap">
  <div class="section-head"><div><div class="eyebrow">Spend your winnings</div><h1 style="font-family:var(--display);font-size:clamp(32px,4.5vw,50px);margin:6px 0 0">The shop</h1><p>Unlock new card backs and table felts with the coins you win. Everything you buy is yours to keep.</p></div>
  <div class="panel gold" style="padding:12px 18px"><div class="big-num" style="font-size:30px;display:flex;gap:8px;align-items:center;font-weight:800;color:var(--gold-2)">${COIN}<span class="bank-num">${START_COINS.toLocaleString('en-US')}</span></div></div></div>
  <section class="section" style="padding-top:12px"><h2 style="font-family:var(--display)">Card backs</h2><div class="shop-grid backs-grid"></div></section>
  <section class="section" style="padding-top:0"><h2 style="font-family:var(--display)">Table felts</h2><div class="shop-grid felts-grid"></div></section>
</div></section>`;
  write('shop/index.html', page({ root, title: `Shop — Card Backs & Table Felts | ${SITE}`, desc: 'Unlock beautiful card backs and table felts with the coins you win playing solitaire.', body, script: 'shop', active: 'shop', canonical: 'shop/' }));
}

// ---------------------------------------------------------------- 404, sitemap, manifest, favicon
write('404.html', page({ root: '/', title: `Page not found | ${SITE}`, desc: 'This page could not be found.', body: `<section class="hero"><div class="wrap center"><h1>Misdealt!</h1><p class="lead" style="margin:0 auto 20px">That page isn’t in the deck.</p><a class="btn gold big" href="/">Back to the lounge</a></div></section>`, script: 'games' }));
const urls = ['', 'games/', 'casino/', 'daily/', 'stats/', 'shop/', ...ALL_GAMES.map((g) => `games/${g.id}/`)];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${ORIGIN}/${u}</loc></url>`).join('\n')}\n</urlset>\n`);
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${ORIGIN}/sitemap.xml\n`);
write('manifest.webmanifest', JSON.stringify({ name: SITE, short_name: 'Solitaire', start_url: './', display: 'standalone', background_color: '#06110b', theme_color: '#06110b', icons: [{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' }] }, null, 2));
write('favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0f3a24"/><rect x="5" y="5" width="54" height="54" rx="10" fill="none" stroke="#e9bf4a" stroke-width="3"/><path d="M32 12c3 6 13 10 13 17 0 4.6-4.4 7.2-8.6 4.8.6 3.2 2 5.2 4.4 6.8H23.2c2.4-1.6 3.8-3.6 4.4-6.8C23.4 36.2 19 33.6 19 29c0-7 10-11 13-17z" fill="#f5f1e4"/></svg>\n`);
write('.nojekyll', '');
console.log(`Built ${ALL_GAMES.length} game pages + home, games, casino, daily, stats, shop, 404.`);
