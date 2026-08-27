import {
  pgTable,
  serial,
  integer,
  text,
  timestamp,
  primaryKey,
  uniqueIndex,
  index,
  jsonb,
  boolean,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { AdapterAccountType } from "next-auth/adapters";

/* ------------------------------------------------------------------ */
/* Auth.js tables                                                      */
/* ------------------------------------------------------------------ */

export const users = pgTable("users", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
  // scrypt hash, `scrypt$N$r$p$salt$hash`. Null for accounts that predate
  // password auth or were created by an OAuth provider.
  passwordHash: text("password_hash"),
  // Brute-force throttle. Reset to 0/null on a successful sign-in.
  failedLoginAttempts: integer("failed_login_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until"),
  // Game state. Cached total — always reconcilable by summing `ledger`.
  goldBalance: integer("gold_balance").notNull().default(0),
  // Stable per-user block colour, assigned on first claim.
  color: text("color"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const accounts = pgTable(
  "accounts",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })],
);

export const sessions = pgTable("sessions", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verificationToken",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

/* ------------------------------------------------------------------ */
/* Grid                                                                */
/* ------------------------------------------------------------------ */

export const blocks = pgTable(
  "blocks",
  {
    id: serial("id").primaryKey(),
    x: integer("x").notNull(),
    y: integer("y").notNull(),
    ownerId: text("owner_id").references(() => users.id, {
      onDelete: "set null",
    }),
    /**
     * The square's own colour, stamped when it was claimed or repainted, so a
     * player can paint different squares different colours. Null falls back to
     * the owner's colour (rows that predate per-square colour).
     */
    color: text("color"),
    /**
     * How many times this square has been taken. The price to take it next is
     * `claims + 1` (see priceFor), so the count *is* the price ladder — never
     * store the price itself, or the two can drift.
     */
    claims: integer("claims").notNull().default(0),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("blocks_x_y_unique").on(t.x, t.y),
    // Bounding-box queries filter on both axes; the unique index above
    // already covers (x, y) lookups, this one helps range scans on y.
    index("blocks_y_x_idx").on(t.y, t.x),
    index("blocks_owner_idx").on(t.ownerId),
  ],
);

/* ------------------------------------------------------------------ */
/* Ledger — every coin movement, no exceptions                         */
/* ------------------------------------------------------------------ */

export const LEDGER_REASONS = [
  "block_claim",
  "block_outbid",
  "coinflip",
  "blackjack",
  "purchase",
] as const;

export type LedgerReason = (typeof LEDGER_REASONS)[number];

export const ledger = pgTable(
  "ledger",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // positive = credit, negative = debit
    amount: integer("amount").notNull(),
    reason: text("reason").$type<LedgerReason>().notNull(),
    // block id, game round id, or Polar order id — audit trail
    refId: text("ref_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("ledger_user_idx").on(t.userId, t.createdAt),
    // Idempotency guard for webhook replays: one credit per Polar order.
    uniqueIndex("ledger_purchase_ref_unique")
      .on(t.refId)
      .where(sql`${t.reason} = 'purchase'`),
  ],
);

/* ------------------------------------------------------------------ */
/* Game rounds — server holds all authoritative game state             */
/* ------------------------------------------------------------------ */

export const coinflipRounds = pgTable("coinflip_rounds", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  bet: integer("bet").notNull(),
  call: text("call").$type<"heads" | "tails">().notNull(),
  outcome: text("outcome").$type<"heads" | "tails">().notNull(),
  payout: integer("payout").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type BlackjackCard = { rank: string; suit: string };

export const blackjackRounds = pgTable(
  "blackjack_rounds",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    bet: integer("bet").notNull(),
    // Server-only. The client never receives `deck` or the hole card
    // until the round resolves.
    deck: jsonb("deck").$type<BlackjackCard[]>().notNull(),
    playerHand: jsonb("player_hand").$type<BlackjackCard[]>().notNull(),
    dealerHand: jsonb("dealer_hand").$type<BlackjackCard[]>().notNull(),
    status: text("status")
      .$type<"active" | "player_win" | "dealer_win" | "push" | "blackjack">()
      .notNull()
      .default("active"),
    doubled: boolean("doubled").notNull().default(false),
    payout: integer("payout").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("blackjack_user_active_idx").on(t.userId, t.status)],
);
