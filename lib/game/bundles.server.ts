import { BUNDLES } from "./constants";

/**
 * Which bundles can actually be bought right now.
 *
 * A bundle with no product id in the environment can't reach Polar, and
 * without this the button would hand the customer a raw JSON 500. Server-only
 * — it reads process.env.
 */
export function purchasableBundleKeys(): string[] {
  return BUNDLES.filter((b) => !!process.env[b.productIdEnv]).map((b) => b.key);
}
