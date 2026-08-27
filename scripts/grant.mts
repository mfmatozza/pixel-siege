/**
 * Dev helper: credit a user coins *through the ledger*, so the reconcile
 * check stays green. Never bump `gold_balance` with a bare UPDATE.
 *
 *   npx tsx scripts/grant.ts alice@test.dev 500
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import postgres from "postgres";

const [email, amountRaw] = process.argv.slice(2);
const amount = Number(amountRaw);

if (!email || !Number.isInteger(amount) || amount <= 0) {
  console.error("usage: tsx scripts/grant.ts <email> <positive integer>");
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL!, { max: 1, prepare: false });

const [user] = await sql<{ id: string }[]>`
  SELECT id FROM users WHERE email = ${email}
`;

if (!user) {
  console.error(`no user with email ${email}`);
  await sql.end();
  process.exit(1);
}

await sql.begin(async (tx) => {
  await tx`
    INSERT INTO ledger (user_id, amount, reason, ref_id)
    VALUES (${user.id}, ${amount}, 'purchase', ${"dev-grant-" + crypto.randomUUID()})
  `;
  await tx`
    UPDATE users SET gold_balance = gold_balance + ${amount} WHERE id = ${user.id}
  `;
});

const [after] = await sql<{ gold_balance: number }[]>`
  SELECT gold_balance FROM users WHERE id = ${user.id}
`;

console.log(`granted ${amount} to ${email} — balance now ${after.gold_balance}`);
await sql.end();
