import { sql, eq } from "drizzle-orm";
import { users, ledger, type LedgerReason } from "@/lib/db/schema";
import { GameError } from "./errors";

/** Anything with `.update()` / `.insert()` — the db handle or a transaction. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

/**
 * Atomically debit a user and write the matching ledger row.
 *
 * The balance guard lives in the UPDATE's WHERE clause, so two concurrent
 * spends can never both pass a "do they have enough?" check and overdraw —
 * the second one matches zero rows and throws.
 *
 * Must be called inside a transaction alongside whatever the coins bought.
 */
export async function debit(
  tx: Db,
  userId: string,
  amount: number,
  reason: LedgerReason,
  refId?: string,
): Promise<number> {
  if (amount <= 0) throw new Error("debit amount must be positive");

  const rows = await tx
    .update(users)
    .set({ goldBalance: sql`${users.goldBalance} - ${amount}` })
    .where(sql`${users.id} = ${userId} AND ${users.goldBalance} >= ${amount}`)
    .returning({ balance: users.goldBalance });

  if (rows.length === 0) {
    throw new GameError(
      "INSUFFICIENT_FUNDS",
      "You don't have enough Gold Coins.",
      402,
    );
  }

  await tx.insert(ledger).values({
    userId,
    amount: -amount,
    reason,
    refId: refId ?? null,
  });

  return rows[0].balance;
}

/** Credit a user and write the matching ledger row. */
export async function credit(
  tx: Db,
  userId: string,
  amount: number,
  reason: LedgerReason,
  refId?: string,
): Promise<number> {
  if (amount <= 0) throw new Error("credit amount must be positive");

  const rows = await tx
    .update(users)
    .set({ goldBalance: sql`${users.goldBalance} + ${amount}` })
    .where(eq(users.id, userId))
    .returning({ balance: users.goldBalance });

  await tx.insert(ledger).values({
    userId,
    amount,
    reason,
    refId: refId ?? null,
  });

  return rows[0]?.balance ?? 0;
}
