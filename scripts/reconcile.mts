/**
 * Audit: every user's cached `gold_balance` must equal the sum of their
 * ledger rows. If this ever disagrees, a coin movement bypassed the ledger.
 *
 *   npx tsx scripts/reconcile.ts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL!, { max: 1, prepare: false });

const rows = await sql<
  { email: string | null; cached: number; ledger_sum: number }[]
>`
  SELECT u.email,
         u.gold_balance AS cached,
         COALESCE(SUM(l.amount), 0)::int AS ledger_sum
  FROM users u
  LEFT JOIN ledger l ON l.user_id = u.id
  GROUP BY u.id, u.email, u.gold_balance
  ORDER BY u.email
`;

let bad = 0;
for (const r of rows) {
  const ok = r.cached === r.ledger_sum;
  if (!ok) bad++;
  console.log(
    `${ok ? "OK  " : "DRIFT"}  ${(r.email ?? "(no email)").padEnd(28)} cached=${String(
      r.cached,
    ).padStart(8)}  ledger=${String(r.ledger_sum).padStart(8)}`,
  );
}

console.log(
  `\n${rows.length} user(s) checked, ${bad} drifted.${bad ? " Investigate before trusting balances." : ""}`,
);

await sql.end();
process.exit(bad ? 1 : 0);
