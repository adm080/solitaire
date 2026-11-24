# Solitaire Lounge

36 free solitaire games on a real-time 3D card table, with Vegas coin tables, daily challenges and a bankroll that carries over between visits.

It's a static site with no build tooling and no libraries: vanilla ES modules only. It runs on GitHub Pages or any static host, and the card table needs neither WebGL nor a graphics card.

## Run it

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080.

On Windows you can put a "Solitaire Lounge" icon on the desktop instead. Double-clicking it starts the server in the background (no console window) and opens the game in its own Chrome or Edge window:

```powershell
powershell -ExecutionPolicy Bypass -File tools\desktop\install-shortcut.ps1
```

## Regenerate pages after editing games or templates

```bash
node tools/build.mjs
```

## Check smoothness on your device

Add `?fps=1` to any game page, for example http://localhost:8080/games/klondike/?fps=1. A small meter in the corner shows the frame rate, 95th-percentile frame time, the number of stutters (frames over 50 ms), which graphics card the browser is using (or that it has none), the size cards are drawn at, and how long the table's own work takes per frame. Drag a card around or play a few moves while watching it.

To measure instead of watch, `tools/perf/bench.mjs` drives a private headless Chrome through the same scenarios (deal, drag, stock, camera, win, a 104-card deal) on a real GPU, on software rendering and on software rendering pinned to two cores:

```bash
node tools/perf/bench.mjs http://localhost:8080
```

## Run the engine tests

```bash
npm test
```

The tests deal every game, run random playouts that check no card is lost or duplicated, and replay solver solutions to confirm they actually win.

## Games

| Family | Games |
| --- | --- |
| Klondike | Klondike (Turn 1 / Turn 3), Thoughtful, Double Klondike, Whitehead, Easthaven, Canfield |
| Vegas casino | Vegas Turn 1, Vegas Turn 3, Vegas TriPeaks, Vegas Golf, Vegas Pyramid |
| Spider | Spider 1 / 2 / 4 suits, Spiderette, Scorpion |
| FreeCell | FreeCell, Baker's Game, Eight Off, Seahaven Towers, Double FreeCell |
| Pyramid & Peaks | Pyramid, TriPeaks, Golf, Aces Up |
| Yukon | Yukon, Russian, Alaska |
| Classics | Forty Thieves, Baker's Dozen, Beleaguered Castle, La Belle Lucie, Crescent, Calculation, Addiction (Gaps) |

## Highlights

- **Hints that count.** Hint runs a real solver in a Web Worker. When the next useful play is in the stock, it says *"Tap the stock 3 times, then move 4♠ onto 5♥"*. A bubble on the stock counts down with each tap.
- **Rewind to the last winnable move.** When no moves are left, a banner offers to rewind. The solver searches back through your history and returns you to the last position that can still be won. The undone moves stay on the redo stack.
- **Big, thumb-friendly controls.** Undo and Hint are the largest buttons in the dock. There is also redo, auto-finish, keyboard shortcuts (Z, Y, H, Space, F, N), and tap-to-move.
- **3D table.** Procedural card art (pips, illustrated double-headed courts, themed backs, and a compact face for small phone cards), felt with a lamp glow, a wooden rail and soft shadows, seen through a perspective camera with four views. A pressed card rises in the same frame, a dragged card stays under the finger at the spot it was picked up and sways with its motion, and cards arc, flip and land with a sound. A win ends with a trailing card cascade and confetti.
- **Vegas and progression.** Buy-ins and per-card payouts, high-roller tables unlocked by level, a daily bonus streak, free refills, XP levels, 18 achievements, and a shop for card backs and felts.
- **Site structure.** Modelled on solitaired.com: game pages with how-to-play content, all-games directory, daily challenge calendar, stats, casino and shop.

## Code map

- `assets/js/engine/`: DOM-free rules engine (`core.js`), solver and hints (`solver.js`), worker, RNG, layout helpers.
- `assets/js/games/`: game definitions: piles, rules, deal, layout and how-to-play content.
- `assets/js/render/`: the card table. `board.js` gives every card its own bitmap and places it with a perspective `matrix3d()`, so the browser's compositor does all the moving and nothing is redrawn during animation; `math.js` holds the camera, springs and easing; `table.js` paints felt and rail; `fx.js` draws the win cascade, confetti and sparkles; `cardart.js` draws faces and backs.
- `assets/js/ui/game.js`: game controller (HUD, dock, hints, rewind, Vegas, win flow).
- `assets/js/site/`: profile (coins, XP, stats, achievements), shell (header, modals, toasts), thumbnails.
- `tools/build.mjs`: generates every HTML page.
- `tools/perf/`: frame-rate benchmark (headless Chrome over the DevTools protocol, no packages).

All player data stays in the browser's `localStorage`. Coins have no cash value.
