// Card primitives shared by the engine, the solver and the renderer.
// Suit order alternates colour: 0 ♠ (black), 1 ♥ (red), 2 ♣ (black), 3 ♦ (red).

export const SUIT_SYMBOLS = ['♠', '♥', '♣', '♦'];
export const SUIT_NAMES = ['Spades', 'Hearts', 'Clubs', 'Diamonds'];
export const RANK_LABELS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const RANK_NAMES = ['', 'Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King'];

export const isRedSuit = (s) => s === 1 || s === 3;

/**
 * Build the card table for a game.
 * @param {number} decks number of 52-card packs
 * @param {number[]} suits suits to use; fewer than 4 suits are repeated to fill the packs (Spider 1/2 suits)
 * @returns {{rank:number, suit:number, red:boolean}[]} index = card id
 */
export function makeCards(decks = 1, suits = [0, 1, 2, 3]) {
  const total = decks * 52;
  const cards = [];
  let i = 0;
  while (cards.length < total) {
    const suit = suits[i % suits.length];
    for (let r = 1; r <= 13; r++) cards.push({ rank: r, suit, red: isRedSuit(suit) });
    i++;
  }
  return cards;
}

export const cardLabel = (c) => RANK_LABELS[c.rank] + SUIT_SYMBOLS[c.suit];
export const cardName = (c) => `${RANK_NAMES[c.rank]} of ${SUIT_NAMES[c.suit]}`;

/** Key used for texture caching: two identical cards from different packs share artwork. */
export const faceKey = (c) => c.suit * 13 + (c.rank - 1);
