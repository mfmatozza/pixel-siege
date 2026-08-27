import { randomInt } from "node:crypto";
import type { BlackjackCard } from "@/lib/db/schema";

export const RANKS = [
  "A",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
] as const;
export const SUITS = ["S", "H", "D", "C"] as const;

export type RoundStatus =
  | "active"
  | "player_win"
  | "dealer_win"
  | "push"
  | "blackjack";

/** Fresh single deck, Fisher–Yates shuffled with a CSPRNG. */
export function freshDeck(): BlackjackCard[] {
  const deck: BlackjackCard[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) deck.push({ rank, suit });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function cardValue(rank: string): number {
  if (rank === "A") return 11;
  if (rank === "K" || rank === "Q" || rank === "J" || rank === "10") return 10;
  return Number(rank);
}

/** Best total ≤ 21 if possible, demoting aces from 11 to 1 as needed. */
export function handTotal(hand: BlackjackCard[]): {
  total: number;
  soft: boolean;
} {
  let total = 0;
  let aces = 0;
  for (const c of hand) {
    total += cardValue(c.rank);
    if (c.rank === "A") aces++;
  }
  let soft = aces > 0;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
    soft = aces > 0;
  }
  return { total, soft };
}

export const isBust = (hand: BlackjackCard[]) => handTotal(hand).total > 21;

export const isNaturalBlackjack = (hand: BlackjackCard[]) =>
  hand.length === 2 && handTotal(hand).total === 21;

/** Dealer draws until hard 17 or better (stands on soft 17). */
export function playDealer(
  hand: BlackjackCard[],
  deck: BlackjackCard[],
): { hand: BlackjackCard[]; deck: BlackjackCard[] } {
  const h = [...hand];
  const d = [...deck];
  while (handTotal(h).total < 17) {
    const card = d.pop();
    if (!card) break;
    h.push(card);
  }
  return { hand: h, deck: d };
}

/**
 * Payout is the total returned to the player, bet included.
 * Blackjack 2.5×, win 2×, push 1×, loss 0.
 */
export function settle(
  playerHand: BlackjackCard[],
  dealerHand: BlackjackCard[],
  bet: number,
): { status: RoundStatus; payout: number } {
  const player = handTotal(playerHand).total;
  const dealer = handTotal(dealerHand).total;
  const playerBJ = isNaturalBlackjack(playerHand);
  const dealerBJ = isNaturalBlackjack(dealerHand);

  if (playerBJ && dealerBJ) return { status: "push", payout: bet };
  if (playerBJ) return { status: "blackjack", payout: Math.round(bet * 2.5) };
  if (dealerBJ) return { status: "dealer_win", payout: 0 };
  if (player > 21) return { status: "dealer_win", payout: 0 };
  if (dealer > 21) return { status: "player_win", payout: bet * 2 };
  if (player > dealer) return { status: "player_win", payout: bet * 2 };
  if (player < dealer) return { status: "dealer_win", payout: 0 };
  return { status: "push", payout: bet };
}

/**
 * What the client is allowed to see while a round is live: its own hand in
 * full, but only the dealer's up-card. The hole card and the remaining deck
 * stay server-side until the round resolves.
 */
export function publicView(round: {
  id: string;
  bet: number;
  playerHand: BlackjackCard[];
  dealerHand: BlackjackCard[];
  status: RoundStatus;
  doubled: boolean;
  payout: number;
}) {
  const finished = round.status !== "active";
  return {
    roundId: round.id,
    bet: round.bet,
    status: round.status,
    doubled: round.doubled,
    payout: round.payout,
    playerHand: round.playerHand,
    playerTotal: handTotal(round.playerHand).total,
    dealerHand: finished ? round.dealerHand : round.dealerHand.slice(0, 1),
    dealerTotal: finished
      ? handTotal(round.dealerHand).total
      : handTotal(round.dealerHand.slice(0, 1)).total,
    dealerHidden: !finished,
    canDouble: round.status === "active" && round.playerHand.length === 2 && !round.doubled,
  };
}
