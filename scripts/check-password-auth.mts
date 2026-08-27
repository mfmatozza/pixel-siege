/**
 * Password hashing and sign-in throttle checks.
 *
 * Uses a throwaway account, cleaned up at the end.
 *
 *   npx tsx scripts/check-password-auth.mts
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { eq } from "drizzle-orm";

// Imported dynamically: static imports are hoisted above the dotenv calls
// above, and lib/db throws at module evaluation when DATABASE_URL is unset.
const { db } = await import("../lib/db/index.ts");
const { users } = await import("../lib/db/schema.ts");
const { hashPassword, verifyPassword } = await import("../lib/auth/password.ts");
const { registerWithPassword, signInWithPassword, MAX_FAILED_ATTEMPTS } =
  await import("../lib/auth/credentials.ts");

let failures = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(
    `${ok ? "ok  " : "FAIL"}  ${label}${ok ? "" : `  — got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`}`,
  );
}

const EMAIL = `pwcheck-${crypto.randomUUID()}@invalid.local`;
const PASSWORD = "correct-horse-battery";

try {
  console.log("— hashing —");
  const h = await hashPassword(PASSWORD);
  check("format is scrypt$N$r$p$salt$hash", h.split("$").length === 6 && h.startsWith("scrypt$"), true);
  check("correct password verifies", await verifyPassword(PASSWORD, h), true);
  check("wrong password rejected", await verifyPassword("wrong", h), false);
  check("empty password rejected", await verifyPassword("", h), false);
  check("null hash rejected", await verifyPassword(PASSWORD, null), false);
  check("garbage hash rejected, no throw", await verifyPassword(PASSWORD, "nonsense"), false);
  check(
    "truncated hash rejected, no throw",
    await verifyPassword(PASSWORD, "scrypt$16384$8$1$abc"),
    false,
  );

  const h2 = await hashPassword(PASSWORD);
  check("same password hashes differently (random salt)", h === h2, false);
  check("both hashes still verify", await verifyPassword(PASSWORD, h2), true);

  console.log("\n— registration —");
  const reg = await registerWithPassword(EMAIL, PASSWORD);
  check("registers", reg.ok, true);
  check("short password refused", (await registerWithPassword(`x-${EMAIL}`, "short")).ok, false);
  check("bad email refused", (await registerWithPassword("not-an-email", PASSWORD)).ok, false);
  check("duplicate email refused", (await registerWithPassword(EMAIL, PASSWORD)).ok, false);

  console.log("\n— sign in —");
  check("correct credentials", (await signInWithPassword(EMAIL, PASSWORD)).ok, true);
  check("wrong password", await signInWithPassword(EMAIL, "nope-nope-nope"), {
    ok: false,
    reason: "invalid",
  });
  check(
    "unknown email gives the same reason (no enumeration)",
    await signInWithPassword("nobody@invalid.local", PASSWORD),
    { ok: false, reason: "invalid" },
  );
  check(
    "email is case-insensitive",
    (await signInWithPassword(EMAIL.toUpperCase(), PASSWORD)).ok,
    true,
  );
  check(
    "surrounding whitespace tolerated",
    (await signInWithPassword(`  ${EMAIL} `, PASSWORD)).ok,
    true,
  );

  console.log("\n— lockout —");
  // A success just above reset the counter, so this starts from zero.
  for (let i = 1; i < MAX_FAILED_ATTEMPTS; i++) {
    await signInWithPassword(EMAIL, "wrong");
  }
  check(
    `still only "invalid" after ${MAX_FAILED_ATTEMPTS - 1} failures`,
    await signInWithPassword(EMAIL, "wrong"),
    { ok: false, reason: "invalid" },
  );
  check(
    "locked once the threshold is hit",
    await signInWithPassword(EMAIL, "wrong"),
    { ok: false, reason: "locked" },
  );
  check(
    "correct password is refused while locked",
    await signInWithPassword(EMAIL, PASSWORD),
    { ok: false, reason: "locked" },
  );

  // Expire the lock and confirm recovery.
  await db
    .update(users)
    .set({ lockedUntil: new Date(Date.now() - 1000) })
    .where(eq(users.email, EMAIL));
  check("works again once the lock expires", (await signInWithPassword(EMAIL, PASSWORD)).ok, true);

  const [after] = await db
    .select({ n: users.failedLoginAttempts, until: users.lockedUntil })
    .from(users)
    .where(eq(users.email, EMAIL));
  check("counter reset on success", after.n, 0);
  check("lock cleared on success", after.until, null);
} finally {
  await db.delete(users).where(eq(users.email, EMAIL));
  console.log(
    failures === 0
      ? "\nPASS — password auth holds."
      : `\nFAIL — ${failures} check(s) failed.`,
  );
  process.exit(failures ? 1 : 0);
}
