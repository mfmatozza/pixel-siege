/**
 * Guards the purchase-credit path: replaying the same Polar order must never
 * credit a user twice.
 *
 * This exists because the guard depends on two things that can silently drift:
 *   1. the partial unique index on ledger(ref_id) WHERE reason = 'purchase'
 *   2. Drizzle emitting that same predicate on the ON CONFLICT clause
 *      (0.45.2 reads `where`; `targetWhere` is ignored by onConflictDoNothing)
 *
 * If either breaks, Postgres raises 42P10 and every purchase webhook 500s —
 * customers pay and get nothing. Run this after upgrading drizzle-orm.
 *
 *   npx tsx scripts/check-webhook-idempotency.mts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { sql, eq } from "drizzle-orm";
import * as schema from "../lib/db/schema.ts";

const { users, ledger } = schema;

const client = postgres(process.env.DATABASE_URL!, { max: 1, prepare: false });
const db = drizzle(client, { schema });

const REF = `idempotency-check-${crypto.randomUUID()}`;
const TEST_EMAIL = `idempotency-check@invalid.local`;

// Use a throwaway user so a real account's balance is never touched.
const [user] = await db
  .insert(users)
  .values({ id: crypto.randomUUID(), email: TEST_EMAIL })
  .returning({ id: users.id });

async function creditOnce() {
  const inserted = await db
    .insert(ledger)
    .values({ userId: user.id, amount: 1200, reason: "purchase", refId: REF })
    .onConflictDoNothing({
      target: ledger.refId,
      where: sql`${ledger.reason} = 'purchase'`,
    })
    .returning({ id: ledger.id });
  return inserted.length;
}

let failed = false;
try {
  const first = await creditOnce();
  const retry = await creditOnce();
  const retry2 = await creditOnce();

  const rows = await db
    .select({ id: ledger.id })
    .from(ledger)
    .where(eq(ledger.refId, REF));

  console.log(`first delivery: ${first} row(s)`);
  console.log(`polar retry:    ${retry} row(s)`);
  console.log(`polar retry #2: ${retry2} row(s)`);
  console.log(`ledger rows for the order: ${rows.length}`);

  failed = !(first === 1 && retry === 0 && retry2 === 0 && rows.length === 1);
  console.log(
    failed
      ? "\nFAIL — a webhook replay would double-credit (or throw)."
      : "\nPASS — purchase credits are idempotent.",
  );
} catch (err) {
  failed = true;
  console.error("\nFAIL — the ON CONFLICT clause errored:", err);
} finally {
  await db.delete(users).where(eq(users.id, user.id)); // cascades to ledger
  await client.end();
}

process.exit(failed ? 1 : 0);
