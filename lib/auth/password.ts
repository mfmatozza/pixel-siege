import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

/**
 * SERVER ONLY. This module pulls in `node:crypto`, so importing it from a
 * client component puts `scrypt` in the browser bundle where it's undefined
 * and the page dies at module evaluation. If the browser needs a value from
 * here — MIN_PASSWORD_LENGTH, say — import it from `./policy` instead.
 */
export { MIN_PASSWORD_LENGTH } from "./policy";

const scryptAsync = promisify(scrypt) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

/**
 * scrypt rather than bcrypt: it's built into Node (no native module to fail a
 * serverless build) and it's memory-hard, which bcrypt isn't — that's what
 * makes GPU cracking expensive.
 *
 * N=16384/r=8 costs ~16MB and ~100ms per hash. Raising N further is better
 * cryptographically but starts to eat the function's time budget on a cold
 * start, and 2^14 is still comfortably above bcrypt cost 12.
 */
const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;
const MAXMEM = 64 * 1024 * 1024;

/** Encoded as `scrypt$N$r$p$salt$hash`, all base64url. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scryptAsync(password.normalize("NFKC"), salt, KEYLEN, {
    N,
    r: R,
    p: P,
    maxmem: MAXMEM,
  });
  return [
    "scrypt",
    N,
    R,
    P,
    salt.toString("base64url"),
    derived.toString("base64url"),
  ].join("$");
}

/**
 * Constant-time verify. Returns false rather than throwing on a malformed
 * stored value, so a corrupted row can't crash the sign-in route.
 */
export async function verifyPassword(
  password: string,
  stored: string | null | undefined,
): Promise<boolean> {
  if (!stored) return false;

  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;

  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isInteger(n) || !Number.isInteger(r) || !Number.isInteger(p)) {
    return false;
  }

  let salt: Buffer;
  let expected: Buffer;
  try {
    salt = Buffer.from(parts[4], "base64url");
    expected = Buffer.from(parts[5], "base64url");
  } catch {
    return false;
  }
  if (expected.length === 0) return false;

  try {
    const derived = await scryptAsync(
      password.normalize("NFKC"),
      salt,
      expected.length,
      { N: n, r, p, maxmem: MAXMEM },
    );
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
