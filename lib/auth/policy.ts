/**
 * Auth policy values shared by the server and the browser.
 *
 * Kept in its own module with no Node imports: the sign-in form needs
 * MIN_PASSWORD_LENGTH, and importing it from `password.ts` would pull
 * `node:crypto` into the client bundle (where `scrypt` is undefined).
 */

export const MIN_PASSWORD_LENGTH = 10;

/** Lock the account after this many consecutive failed sign-ins. */
export const MAX_FAILED_ATTEMPTS = 8;

/** How long that lock lasts. */
export const LOCKOUT_MS = 15 * 60 * 1000;
export const LOCKOUT_MINUTES = LOCKOUT_MS / 60000;
