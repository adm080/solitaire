// Registry of every game, grouped into families for navigation.
import { winCoins } from '../site/economy.js';
import klondikeGames from './klondike.js';
import spiderGames from './spider.js';
import freecellGames from './freecell.js';
import peaksGames from './peaks.js';
import miscGames from './misc.js';

export const ALL_GAMES = [...klondikeGames, ...spiderGames, ...freecellGames, ...peaksGames, ...miscGames];
export const GAMES = Object.fromEntries(ALL_GAMES.map((g) => [g.id, g]));

export const FAMILIES = [
  { id: 'klondike', name: 'Klondike', icon: '♠', blurb: 'The classic. Build down in alternating colours and send every suit home.', games: ['klondike', 'klondike-turn-3', 'thoughtful', 'double-klondike', 'whitehead', 'easthaven', 'canfield'] },
  { id: 'vegas', name: 'Vegas Casino', icon: '◎', blurb: 'Buy in with coins, get paid for every card. Your bankroll carries over between visits.', games: ['vegas', 'vegas-turn-3', 'vegas-tripeaks', 'vegas-golf', 'vegas-pyramid'] },
  { id: 'spider', name: 'Spider', icon: '✶', blurb: 'Two decks, ten columns. Assemble King-to-Ace runs to clear the table.', games: ['spider', 'spider-2-suits', 'spider-4-suits', 'spiderette', 'scorpion'] },
  { id: 'freecell', name: 'FreeCell', icon: '▣', blurb: 'Every card face up and a few free cells — pure skill, no luck.', games: ['freecell', 'bakers-game', 'eight-off', 'seahaven-towers', 'double-freecell'] },
  { id: 'peaks', name: 'Pyramid & Peaks', icon: '▲', blurb: 'Fast, satisfying games of pairs and chains.', games: ['pyramid', 'tripeaks', 'golf', 'aces-up'] },
  { id: 'yukon', name: 'Yukon', icon: '❄', blurb: 'No stock — move any face-up card with everything on top of it.', games: ['yukon', 'russian', 'alaska'] },
  { id: 'classic', name: 'Patience Classics', icon: '♕', blurb: 'Timeless games from the golden age of patience.', games: ['forty-thieves', 'bakers-dozen', 'beleaguered-castle', 'la-belle-lucie', 'crescent', 'calculation', 'addiction'] },
];

/** Quick-switch tabs shown above the board (related variants). */
export const VARIANT_TABS = {
  klondike: ['klondike', 'klondike-turn-3', 'vegas', 'vegas-turn-3'],
  'klondike-turn-3': ['klondike', 'klondike-turn-3', 'vegas', 'vegas-turn-3'],
  vegas: ['vegas', 'vegas-turn-3', 'klondike', 'klondike-turn-3'],
  'vegas-turn-3': ['vegas', 'vegas-turn-3', 'klondike', 'klondike-turn-3'],
  spider: ['spider', 'spider-2-suits', 'spider-4-suits', 'spiderette'],
  'spider-2-suits': ['spider', 'spider-2-suits', 'spider-4-suits', 'spiderette'],
  'spider-4-suits': ['spider', 'spider-2-suits', 'spider-4-suits', 'spiderette'],
  spiderette: ['spider', 'spider-2-suits', 'spider-4-suits', 'spiderette'],
  freecell: ['freecell', 'bakers-game', 'eight-off', 'seahaven-towers', 'double-freecell'],
  'bakers-game': ['freecell', 'bakers-game', 'eight-off', 'seahaven-towers', 'double-freecell'],
  'eight-off': ['freecell', 'bakers-game', 'eight-off', 'seahaven-towers', 'double-freecell'],
  'seahaven-towers': ['freecell', 'bakers-game', 'eight-off', 'seahaven-towers', 'double-freecell'],
  'double-freecell': ['freecell', 'bakers-game', 'eight-off', 'seahaven-towers', 'double-freecell'],
  pyramid: ['pyramid', 'vegas-pyramid'],
  'vegas-pyramid': ['pyramid', 'vegas-pyramid'],
  tripeaks: ['tripeaks', 'vegas-tripeaks'],
  'vegas-tripeaks': ['tripeaks', 'vegas-tripeaks'],
  golf: ['golf', 'vegas-golf'],
  'vegas-golf': ['golf', 'vegas-golf'],
  yukon: ['yukon', 'russian', 'alaska'],
  russian: ['yukon', 'russian', 'alaska'],
  alaska: ['yukon', 'russian', 'alaska'],
};

export function familyOf(id) {
  return FAMILIES.find((f) => f.games.includes(id)) || FAMILIES[0];
}

/** Coins awarded for winning a non-Vegas game (scaled by difficulty). */
export function winReward(def) {
  return winCoins(def.difficulty || 2);
}
