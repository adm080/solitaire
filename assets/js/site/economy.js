// The coin economy in one place, shared by the site, the game page and the page builder.
// Coins are meant to be earned by winning: free handouts are kept small (v1.2.0 cut them
// sharply), while win rewards, Vegas payouts and achievements carry most of the income.

/** Bankroll for a brand-new player. */
export const START_COINS = 300;

/** Daily bonus: day 1 of a streak pays BASE, each further day adds STEP, up to day MAX_DAYS + 1. */
export const DAILY_BONUS_BASE = 25;
export const DAILY_BONUS_STEP = 10;
export const DAILY_BONUS_MAX_DAYS = 6;

/** When the bankroll can't cover a buy-in, the house tops it up to this, at most once per REFILL_HOURS. */
export const REFILL_COINS = 100;
export const REFILL_HOURS = 12;

/** Reaching level N pays LEVEL_REWARD × N. */
export const LEVEL_REWARD = 25;

/** Extra coins for winning today's daily challenge. */
export const DAILY_CHALLENGE_BONUS = 50;

/** Coins for winning a regular (non-Vegas) game, by difficulty 1–5. */
export const winCoins = (difficulty = 2) => 20 + difficulty * 15;
