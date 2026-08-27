import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { hashPassword, verifyPassword } from "./password";
import {
  MIN_PASSWORD_LENGTH,
  MAX_FAILED_ATTEMPTS,
  LOCKOUT_MS,
} from "./policy";
import { colorForUserId } from "@/lib/game/constants";

export { MAX_FAILED_ATTEMPTS, LOCKOUT_MS };

export type SignInResult =
  | { ok: true; user: { id: string; email: string } }
  | { ok: false; reason: "invalid" | "locked" };

export function normalizeEmail(raw: unknown): string {
  return String(raw ?? "").trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  // Deliberately permissive — the only authority on whether an address works
  // is whether mail reaches it, and we don't send mail. This just rejects
  // obvious junk.
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (password.length > 200) return "Password is too long.";
  return null;
}

/**
 * Verifies a sign-in and maintains the failure counter.
 *
 * Returns the same `invalid` reason whether the address is unknown or the
 * password is wrong, so this can't be used to enumerate registered emails.
 */
export async function signInWithPassword(
  emailRaw: unknown,
  passwordRaw: unknown,
): Promise<SignInResult> {
  const email = normalizeEmail(emailRaw);
  const password = String(passwordRaw ?? "");
  if (!email || !password) return { ok: false, reason: "invalid" };

  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      passwordHash: users.passwordHash,
      failedLoginAttempts: users.failedLoginAttempts,
      lockedUntil: users.lockedUntil,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user) {
    // Spend roughly the same time as a real verification would, so response
    // timing doesn't reveal that the address is unregistered.
    await verifyPassword(password, await DUMMY_HASH);
    return { ok: false, reason: "invalid" };
  }

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    return { ok: false, reason: "locked" };
  }

  const valid = await verifyPassword(password, user.passwordHash);

  if (!valid) {
    const attempts = user.failedLoginAttempts + 1;
    await db
      .update(users)
      .set({
        failedLoginAttempts: attempts,
        lockedUntil:
          attempts >= MAX_FAILED_ATTEMPTS
            ? new Date(Date.now() + LOCKOUT_MS)
            : null,
      })
      .where(eq(users.id, user.id));
    return { ok: false, reason: "invalid" };
  }

  if (user.failedLoginAttempts !== 0 || user.lockedUntil) {
    await db
      .update(users)
      .set({ failedLoginAttempts: 0, lockedUntil: null })
      .where(eq(users.id, user.id));
  }

  return { ok: true, user: { id: user.id, email: user.email! } };
}

/** Computed once, only to give the unknown-email path a realistic cost. */
const DUMMY_HASH = hashPassword("unused-placeholder-for-timing-parity");

export type RegisterResult =
  | { ok: true; user: { id: string; email: string } }
  | { ok: false; error: string };

export async function registerWithPassword(
  emailRaw: unknown,
  passwordRaw: unknown,
): Promise<RegisterResult> {
  const email = normalizeEmail(emailRaw);
  const password = String(passwordRaw ?? "");

  if (!isValidEmail(email)) {
    return { ok: false, error: "Enter a valid email address." };
  }
  const problem = passwordProblem(password);
  if (problem) return { ok: false, error: problem };

  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(password);

  // Let the unique index on users.email arbitrate rather than checking first,
  // which would race two simultaneous signups for the same address.
  const inserted = await db
    .insert(users)
    .values({
      id,
      email,
      passwordHash,
      color: colorForUserId(id),
      goldBalance: 0,
    })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id, email: users.email });

  if (inserted.length === 0) {
    return { ok: false, error: "That email is already registered." };
  }

  return { ok: true, user: { id: inserted[0].id, email: inserted[0].email! } };
}

/** Sets or replaces a user's password. Also clears any active lockout. */
export async function setPassword(userId: string, password: string) {
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);
  await db
    .update(users)
    .set({
      passwordHash: await hashPassword(password),
      failedLoginAttempts: 0,
      lockedUntil: null,
    })
    .where(eq(users.id, userId));
}
