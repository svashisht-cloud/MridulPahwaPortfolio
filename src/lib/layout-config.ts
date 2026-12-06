/**
 * Project-page layout switches. Spacing values themselves are CSS variables in
 * src/app/globals.css (--media-gap, --column-max, --column-pad, --image-max-h).
 */

/**
 * Cap every image (and every portrait pair) at 90vh tall, centered at its natural
 * aspect ratio. false = everything fills the full column width.
 */
export const CAP_IMAGE_HEIGHT = true;

/**
 * Show two consecutive portraits side by side at the same height (no crop).
 * Pairs stack again below 600px. false = one item per row.
 */
export const PAIR_PORTRAITS = true;

/** width / height at or below this counts as portrait (0.9 covers 2:3, 4:5 and 7:8). */
export const PORTRAIT_MAX_RATIO = 0.9;

/**
 * A portrait with no portrait right after it pulls the next portrait up beside
 * it, from at most this many items ahead. 1 = neighbours only (no reordering).
 */
export const PAIR_MAX_LOOKAHEAD = 6;
