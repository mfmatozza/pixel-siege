/**
 * Rule/payout checks for the blackjack engine. Pure functions, no DB.
 *
 * Payouts below are the TOTAL returned to the player, stake included:
 * blackjack 2.5x, win 2x, push 1x, loss 0.
 *
 *   npx tsx scripts/check-blackjack-rules.mts
 */
import {
  handTotal,
  settle,
  isBust,
  isNaturalBlackjack,
  playDealer,
  freshDeck,
} from "../lib/game/blackjack.ts";

type Card = { rank: string; suit: string };
const h = (...ranks: string[]): Card[] =>
  ranks.map((rank, i) => ({ rank, suit: "SHDC"[i % 4] }));

let failures = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  const ok = a === e;
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}${ok ? "" : `  — got ${a}, want ${e}`}`);
}

console.log("— hand totals —");
check("A+K is 21 (soft)", handTotal(h("A", "K")).total, 21);
check("A+9+5 demotes the ace to 15", handTotal(h("A", "9", "5")).total, 15);
check("A+A is 12", handTotal(h("A", "A")).total, 12);
check("A+A+9 is 21", handTotal(h("A", "A", "9")).total, 21);
check("K+Q+J busts at 30", handTotal(h("K", "Q", "J")).total, 30);
check("three aces is 13", handTotal(h("A", "A", "A")).total, 13);

console.log("\n— naturals —");
check("A+K is a natural", isNaturalBlackjack(h("A", "K")), true);
check("21 on three cards is not", isNaturalBlackjack(h("7", "7", "7")), false);
check("bust detection", isBust(h("K", "Q", "5")), true);

console.log("\n— dealer play (stands on soft 17) —");
check(
  "dealer hits 16",
  playDealer(h("10", "6"), h("5")).hand.length,
  3,
);
check("dealer stands on hard 17", playDealer(h("10", "7"), h("5")).hand.length, 2);
check("dealer stands on soft 17 (A+6)", playDealer(h("A", "6"), h("5")).hand.length, 2);

console.log("\n— settlement, bet = 100 —");
check("natural pays 2.5x", settle(h("A", "K"), h("9", "8"), 100), {
  status: "blackjack",
  payout: 250,
});
check("both natural is a push", settle(h("A", "K"), h("A", "Q"), 100), {
  status: "push",
  payout: 100,
});
check("dealer natural beats 20", settle(h("K", "Q"), h("A", "J"), 100), {
  status: "dealer_win",
  payout: 0,
});
check("player bust loses even if dealer busts", settle(h("K", "Q", "5"), h("K", "Q", "5"), 100), {
  status: "dealer_win",
  payout: 0,
});
check("dealer bust pays 2x", settle(h("K", "9"), h("K", "Q", "5"), 100), {
  status: "player_win",
  payout: 200,
});
check("higher total pays 2x", settle(h("K", "9"), h("K", "8"), 100), {
  status: "player_win",
  payout: 200,
});
check("lower total loses", settle(h("K", "7"), h("K", "8"), 100), {
  status: "dealer_win",
  payout: 0,
});
check("equal totals push", settle(h("K", "8"), h("K", "8"), 100), {
  status: "push",
  payout: 100,
});
check("doubled win returns 4x the original stake", settle(h("K", "9"), h("K", "8"), 200), {
  status: "player_win",
  payout: 400,
});

console.log("\n— deck —");
const deck = freshDeck();
check("52 cards", deck.length, 52);
check(
  "all distinct",
  new Set(deck.map((c) => `${c.rank}${c.suit}`)).size,
  52,
);

console.log(
  failures === 0
    ? "\nPASS — all blackjack rules hold."
    : `\nFAIL — ${failures} check(s) failed.`,
);
process.exit(failures ? 1 : 0);
