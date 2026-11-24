# Changelog

Every released version is also a git tag (`v1.0.0`, `v1.1.0`, …), so any of them can be played again. See "Play an older version" in the README.

## 1.2.4 (2026-11-24)

- Tapping a picked-up card (the one glowing blue) a second time sends it to the best spot by itself, so you never have to drag. Tapping where it should go still works too. If the card has nowhere to go, it shakes.

## 1.2.3 (2026-11-24)

- Fixed: after an update the page could show the new version number while still running the old game code (old sounds, old settings), because the browser kept its copies of scripts whose addresses never changed. Every page now carries an import map that gives each script a new address per version (`sound.js?v=1.2.3`), so old copies can't be reused. The solver worker is versioned the same way.
- Desktop icon: each launch opens a fresh address and the server answers it by clearing the browser's cached files for the game (`Clear-Site-Data: "cache"`). Coins, settings and saved games are not touched.

## 1.2.2 (2026-11-24)

- **Real deck** is the default sound style (it was Classic) and is listed first in Settings → Sound. Anyone who already picked a style keeps their pick.

## 1.2.1 (2026-11-24)

- Desktop icon: the launcher's server now tells the browser to check for newer files every time (`Cache-Control: no-cache`), so the game window always shows the version in this folder. Before, Chrome could keep showing an older copy of some scripts for hours after an update, or mix old and new ones.

## 1.2.0 (2026-11-24)

**Keep the player thinking**
- Tap-to-move is off by default. Tapping a card now picks it up; tap where it should go to put it there. Dragging works as before.
- Auto-collect is off by default. Aces and the cards after them no longer jump to the foundations by themselves; you move every card home yourself.
- Both are still in Settings → Gameplay for anyone who wants them back. A choice a player already made in Settings is kept.
- The "Finish" button is unchanged: it still appears once every card is face up, and only acts when pressed.

**Coins are earned by winning**
| Source | Before | Now |
| --- | --- | --- |
| New player's bankroll | 1,000 | 300 |
| Daily bonus (day 1 → day 7 of a streak) | 100 → 400 | 25 → 85 |
| Free refill | up to 500, every 4 h | up to 100, every 12 h |
| Level-up reward | 100 × level | 25 × level |
| Daily challenge win | +150 | +50 |
| Achievements | 100 – 5,000 | 40 – 2,000 (about 40% of before) |
| Winning a regular game | 35 – 95 | 35 – 95 (unchanged) |
| Vegas buy-ins and payouts | unchanged | unchanged |

Existing balances are not touched. All of these numbers live in `assets/js/site/economy.js` (achievements in `profile.js`).

**Sound packs**
- Six sound styles to choose from in Settings → Sound: Soft felt, Real deck, Chimes, Arcade, Quiet and Classic (the old sounds, still the default until one is chosen).
- In Soft felt, Chimes and Arcade, each card sent to a foundation plays a note that climbs with its rank, so building a pile from A to K plays a rising tune.
- `tools/sound-lab/` plays every pack side by side, with a short sample game for each.
- Fixed random loud clicks in delayed sounds (deal, shuffle and a few others): filter and volume now start at their real values instead of the browser defaults.

**Other**
- The Settings panel is grouped into Gameplay, Sound and Table, and opens at the top instead of scrolled to the Done button.
- The version number is shown in the site footer and at the bottom of Settings.

## 1.1.0 (2026-11-09 to 2026-11-24)

- The card table no longer uses WebGL or Three.js: every card is its own bitmap moved by the browser's compositor, so it runs smoothly without a graphics card.
- Live "Reduce effects" setting, win-cascade fix and a frame-rate benchmark (`tools/perf/`).
- Hints no longer go round in circles or suggest taking a card straight back.
- Windows desktop shortcut that starts the game in its own window (`tools/desktop/`).

## 1.0.0 (2026-11-05)

- Solitaire Lounge: 36 solitaire games on a 3D felt table (Three.js), with Vegas coin tables, daily challenges, XP levels, achievements and a shop.
- Hints and "rewind to the last winnable move" from a real solver running in a Web Worker.
- Performance work for slow devices and a `?fps=1` meter.
