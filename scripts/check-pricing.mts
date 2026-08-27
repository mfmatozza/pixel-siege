/**
 * Price-ladder checks. Pure functions, no DB.
 *
 * The escalating price is the rule the whole economy rests on, and it's an
 * easy one to break with an off-by-one — `claims` counts takes that have
 * *already happened*, so an untouched square is claims=0 costing 1.
 *
 *   npx tsx scripts/check-pricing.mts
 */
import {
  priceFor,
  BASE_PRICE,
  MAX_BLOCK_PRICE,
  BUNDLES,
} from "../lib/game/constants.ts";

let failures = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(
    `${ok ? "ok  " : "FAIL"}  ${label}${ok ? "" : `  — got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`}`,
  );
}

console.log("— the ladder —");
check("untouched square costs the base price", priceFor(0), BASE_PRICE);
check("first take costs 2", priceFor(1), 2);
check("second take costs 3", priceFor(2), 3);
check("tenth take costs 11", priceFor(10), 11);
check(
  "each rung is exactly one coin more",
  [0, 1, 2, 3, 4, 5].map(priceFor),
  [1, 2, 3, 4, 5, 6],
);

console.log("\n— bounds —");
check("capped at MAX_BLOCK_PRICE", priceFor(9_999), MAX_BLOCK_PRICE);
check("cap is reached exactly at its own rung", priceFor(MAX_BLOCK_PRICE - 1), MAX_BLOCK_PRICE);
check("never goes below the base price", priceFor(-5), BASE_PRICE);
check("price is always a positive integer", Number.isInteger(priceFor(7)) && priceFor(7) > 0, true);

console.log("\n— the ladder is strictly increasing until the cap —");
let monotonic = true;
for (let c = 0; c < 600; c++) {
  const a = priceFor(c);
  const b = priceFor(c + 1);
  if (b < a) monotonic = false;
  if (a < MAX_BLOCK_PRICE && b !== a + 1) monotonic = false;
}
check("never cheaper than the rung below", monotonic, true);

console.log("\n— bundles clear the cheapest square —");
check(
  "every bundle buys at least one untouched square",
  BUNDLES.every((b) => b.coins >= priceFor(0)),
  true,
);
check(
  "bundle coin counts ascend with price",
  BUNDLES.map((b) => b.coins),
  [...BUNDLES.map((b) => b.coins)].sort((a, b) => a - b),
);

console.log(
  failures === 0
    ? "\nPASS — pricing holds."
    : `\nFAIL — ${failures} check(s) failed.`,
);
process.exit(failures ? 1 : 0);
