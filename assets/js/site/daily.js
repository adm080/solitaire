// Daily challenge rotation: one game per day, the same for everyone.
import { dailyKey } from '../engine/rng.js';

export const DAILY_ROTATION = ['klondike', 'spider', 'freecell', 'pyramid', 'tripeaks', 'klondike-turn-3', 'golf', 'yukon', 'spider-2-suits', 'canfield', 'bakers-game', 'scorpion', 'easthaven', 'la-belle-lucie', 'seahaven-towers', 'thoughtful'];

export function dailyGame(key = dailyKey()) {
  const d = new Date(key + 'T12:00:00');
  const n = Math.floor(d.getTime() / 86400000);
  return DAILY_ROTATION[((n % DAILY_ROTATION.length) + DAILY_ROTATION.length) % DAILY_ROTATION.length];
}
