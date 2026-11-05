// Layout helpers. Units: a card is 1 wide and 1.4 tall; positions are card centres, y grows downwards.

export const CW = 1, CH = 1.4;
export const GAP = 0.32; // column pitch 1.32, as in the reference
export const PITCH = CW + GAP;
export const FAN_UP = 0.40, FAN_DOWN = 0.17;

/** Height to give the board so it fills the viewport (fans compress inside it). */
export function fillHeight(width, aspect, minH, maxH = Infinity) {
  const h = width / Math.max(0.3, aspect || 1.6);
  return Math.min(maxH, Math.max(minH, h));
}

export function bounds(x0, y0, x1, y1) { return { x0, y0, x1, y1 }; }

export const tabPile = (x, y, extra = {}) => ({ x, y, fan: 'down', fu: FAN_UP, fd: FAN_DOWN, ...extra });
export const stackPile = (x, y, extra = {}) => ({ x, y, fan: 'none', ...extra });

/** Horizontal x position of column k for n columns centred in width w. */
export const colX = (k, x0 = 0) => x0 + CW / 2 + k * PITCH;
export const rowWidth = (n) => n * CW + (n - 1) * GAP;
