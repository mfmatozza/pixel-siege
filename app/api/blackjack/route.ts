import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { blackjackRounds, type BlackjackCard } from "@/lib/db/schema";
import { currentUserId } from "@/auth";
import { debit, credit } from "@/lib/game/economy";
import { GameError, gameErrorResponse } from "@/lib/game/errors";
import { MIN_BET, MAX_BET } from "@/lib/game/constants";
import {
  freshDeck,
  handTotal,
  isBust,
  isNaturalBlackjack,
  playDealer,
  publicView,
  settle,
} from "@/lib/game/blackjack";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    bet: z.number().int().min(MIN_BET).max(MAX_BET),
  }),
  z.object({ action: z.literal("hit") }),
  z.object({ action: z.literal("stand") }),
  z.object({ action: z.literal("double") }),
]);

/** GET returns the live round, if any — lets a refresh resume mid-hand. */
export async function GET() {
  const userId = await currentUserId();
  if (!userId) return Response.json({ round: null });

  const round = await db.query.blackjackRounds.findFirst({
    where: and(
      eq(blackjackRounds.userId, userId),
      eq(blackjackRounds.status, "active"),
    ),
  });

  return Response.json({ round: round ? publicView(round) : null });
}

export async function POST(req: Request) {
  try {
    const userId = await currentUserId();
    if (!userId) {
      throw new GameError("UNAUTHENTICATED", "Sign in to play.", 401);
    }

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      throw new GameError("BAD_REQUEST", "Invalid action.");
    }
    const body = parsed.data;

    if (body.action === "start") return await start(userId, body.bet);
    return await act(userId, body.action);
  } catch (err) {
    return gameErrorResponse(err);
  }
}

/* ------------------------------------------------------------------ */

async function start(userId: string, bet: number) {
  const existing = await db.query.blackjackRounds.findFirst({
    where: and(
      eq(blackjackRounds.userId, userId),
      eq(blackjackRounds.status, "active"),
    ),
  });
  if (existing) {
    throw new GameError(
      "ILLEGAL_ACTION",
      "Finish your current hand first.",
      409,
    );
  }

  const deck = freshDeck();
  const playerHand = [deck.pop()!, deck.pop()!];
  const dealerHand = [deck.pop()!, deck.pop()!];

  const view = await db.transaction(async (tx) => {
    const roundId = crypto.randomUUID();
    await debit(tx, userId, bet, "blackjack", roundId);

    // A natural on either side resolves the hand immediately.
    const immediate =
      isNaturalBlackjack(playerHand) || isNaturalBlackjack(dealerHand);

    let status: "active" | ReturnType<typeof settle>["status"] = "active";
    let payout = 0;
    if (immediate) {
      const outcome = settle(playerHand, dealerHand, bet);
      status = outcome.status;
      payout = outcome.payout;
      if (payout > 0) await credit(tx, userId, payout, "blackjack", roundId);
    }

    const [row] = await tx
      .insert(blackjackRounds)
      .values({
        id: roundId,
        userId,
        bet,
        deck,
        playerHand,
        dealerHand,
        status,
        payout,
      })
      .returning();

    return publicView(row);
  });

  return Response.json({ ok: true, round: view });
}

async function act(userId: string, action: "hit" | "stand" | "double") {
  const view = await db.transaction(async (tx) => {
    // Lock the round so a double-tapped button can't play the same card twice.
    const rows = await tx
      .select()
      .from(blackjackRounds)
      .where(
        and(
          eq(blackjackRounds.userId, userId),
          eq(blackjackRounds.status, "active"),
        ),
      )
      .for("update")
      .limit(1);

    const round = rows[0];
    if (!round) {
      throw new GameError("NO_ACTIVE_ROUND", "No hand in progress.", 409);
    }

    const deck = [...(round.deck as BlackjackCard[])];
    const playerHand = [...(round.playerHand as BlackjackCard[])];
    let dealerHand = [...(round.dealerHand as BlackjackCard[])];
    let bet = round.bet;
    let doubled = round.doubled;

    if (action === "double") {
      if (playerHand.length !== 2 || doubled) {
        throw new GameError(
          "ILLEGAL_ACTION",
          "Double is only available on your first two cards.",
        );
      }
      await debit(tx, userId, round.bet, "blackjack", round.id);
      bet = round.bet * 2;
      doubled = true;
      playerHand.push(deck.pop()!);
    } else if (action === "hit") {
      playerHand.push(deck.pop()!);
    }

    // Hitting past 21, standing, or doubling all end the player's turn —
    // except a hit that leaves them under 21, which keeps the hand live.
    const playerDone =
      action !== "hit" || isBust(playerHand) || handTotal(playerHand).total === 21;

    if (!playerDone) {
      const [updated] = await tx
        .update(blackjackRounds)
        .set({ deck, playerHand, updatedAt: new Date() })
        .where(eq(blackjackRounds.id, round.id))
        .returning();
      return publicView(updated);
    }

    // Dealer only plays if the player is still standing.
    if (!isBust(playerHand)) {
      const played = playDealer(dealerHand, deck);
      dealerHand = played.hand;
      deck.length = 0;
      deck.push(...played.deck);
    }

    const outcome = settle(playerHand, dealerHand, bet);
    if (outcome.payout > 0) {
      await credit(tx, userId, outcome.payout, "blackjack", round.id);
    }

    const [updated] = await tx
      .update(blackjackRounds)
      .set({
        deck,
        playerHand,
        dealerHand,
        bet,
        doubled,
        status: outcome.status,
        payout: outcome.payout,
        updatedAt: new Date(),
      })
      .where(eq(blackjackRounds.id, round.id))
      .returning();

    return publicView(updated);
  });

  return Response.json({ ok: true, round: view });
}
