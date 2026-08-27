/** Grid geometry. 400 × 250 = 100,000 blocks exactly. */
export const GRID_COLS = 400;
export const GRID_ROWS = 250;
export const TOTAL_BLOCKS = GRID_COLS * GRID_ROWS;

/** Rendering. */
export const BLOCK_SIZE = 18; // px at default zoom
export const BLOCK_GAP = 1; // px border between blocks
export const CELL = BLOCK_SIZE + BLOCK_GAP;

/** Realtime sharding: 50×50-block chunks → 8 cols × 5 rows = 40 channels. */
export const CHUNK_SIZE = 50;
export const CHUNK_COLS = GRID_COLS / CHUNK_SIZE; // 8
export const CHUNK_ROWS = GRID_ROWS / CHUNK_SIZE; // 5

export function chunkIndexFor(x: number, y: number) {
  return {
    cx: Math.floor(x / CHUNK_SIZE),
    cy: Math.floor(y / CHUNK_SIZE),
  };
}

export function chunkChannelName(cx: number, cy: number) {
  return `grid-${cx}-${cy}`;
}

export function channelForBlock(x: number, y: number) {
  const { cx, cy } = chunkIndexFor(x, y);
  return chunkChannelName(cx, cy);
}

/* ------------------------------------------------------------------ */
/* Economy. Closed-loop: coins are never redeemable for cash.          */
/* ------------------------------------------------------------------ */

/** What an untouched square costs. */
export const BASE_PRICE = 1;

/**
 * Every square gets more expensive each time it changes hands: empty costs 1,
 * the next owner pays 2, the one after 3, and so on. A square's history is
 * its price, so contested ground is visibly expensive ground.
 *
 * Capped so a long-running feud can't push a square to a number that breaks
 * the UI or puts it beyond any plausible balance.
 */
export const MAX_BLOCK_PRICE = 500;

/** `claims` is how many times the square has already been taken. */
export function priceFor(claims: number): number {
  return Math.min(BASE_PRICE + Math.max(0, claims), MAX_BLOCK_PRICE);
}

/** Cost of an untouched square — the cheapest anything on the board can be. */
export const CLAIM_COST = BASE_PRICE;

/**
 * Most squares one drawing can commit at once. Bounds the transaction (every
 * row in the set is locked for its duration) and the size of a single request.
 */
export const MAX_DRAFT_SQUARES = 300;

/** Coin flip pays 1.9× on a correct call (rounded). */
export const COINFLIP_MULTIPLIER = 1.9;
export const MIN_BET = 1;
export const MAX_BET = 1000;

/** Coin bundles. Product ids come from the Polar dashboard. */
export type Bundle = {
  key: string;
  name: string;
  coins: number;
  priceLabel: string;
  bonusLabel?: string;
  productIdEnv: string;
};

export const BUNDLES: Bundle[] = [
  {
    key: "handful",
    name: "Handful",
    coins: 100,
    priceLabel: "$1",
    productIdEnv: "POLAR_PRODUCT_HANDFUL",
  },
  {
    key: "stack",
    name: "Stack",
    coins: 550,
    priceLabel: "$5",
    bonusLabel: "+10%",
    productIdEnv: "POLAR_PRODUCT_STACK",
  },
  {
    key: "chest",
    name: "Chest",
    coins: 1200,
    priceLabel: "$10",
    bonusLabel: "+20%",
    productIdEnv: "POLAR_PRODUCT_CHEST",
  },
  {
    key: "vault",
    name: "Vault",
    coins: 6500,
    priceLabel: "$50",
    bonusLabel: "+30%",
    productIdEnv: "POLAR_PRODUCT_VAULT",
  },
];

/**
 * Minimap resolution: blocks per minimap cell. 8 gives a 50 × 32 grid, which
 * is small enough to send whole and big enough to show where the action is.
 */
export const MINIMAP_BUCKET = 8;
export const MINIMAP_COLS = Math.ceil(GRID_COLS / MINIMAP_BUCKET);
export const MINIMAP_ROWS = Math.ceil(GRID_ROWS / MINIMAP_BUCKET);

/** Palette assigned to owners, deterministic from user id. */
export const OWNER_COLORS = [
  "#e05252",
  "#e0873f",
  "#3f9e5c",
  "#3f7fe0",
  "#8b5fd6",
  "#c94f9e",
  "#2fa3a3",
  "#7a6a4f",
] as const;

export function colorForUserId(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return OWNER_COLORS[h % OWNER_COLORS.length];
}
