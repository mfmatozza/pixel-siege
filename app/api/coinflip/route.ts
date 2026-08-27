import { randomInt } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { coinflipRounds } from "@/lib/db/schema";
import { currentUserId } from "@/auth";
import { debit, credit } from "@/lib/game/economy";
import { GameError, gameErrorResponse } from "@/lib/game/errors";
import { COINFLIP_MULTIPLIER, MIN_BET, MAX_BET } from "@/lib/game/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  bet: z.number().int().min(MIN_BET).max(MAX_BET),
  call: z.enum(["heads", "tails"]),
});

/**
 * The server decides the outcome. The client is told what happened and plays
 * an animation toward it — it never generates the result itself.
 */
export async function POST(req: Request) {
  try {
    const userId = await currentUserId();
    if (!userId) {
      throw new GameError("UNAUTHENTICATED", "Sign in to play.", 401);
    }

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      throw new GameError("BAD_REQUEST", "Invalid bet.");
    }
    const { bet, call } = parsed.data;

    // Cryptographically fair 50/50, not Math.random().
    const outcome = randomInt(2) === 0 ? "heads" : "tails";
    const won = outcome === call;
    const payout = won ? Math.round(bet * COINFLIP_MULTIPLIER) : 0;

    const result = await db.transaction(async (tx) => {
      const roundId = crypto.randomUUID();

      // Debit first — this throws if the balance can't cover the bet.
      let balance = await debit(tx, userId, bet, "coinflip", roundId);
      if (payout > 0) {
        balance = await credit(tx, userId, payout, "coinflip", roundId);
      }

      await tx.insert(coinflipRounds).values({
        id: roundId,
        userId,
        bet,
        call,
        outcome,
        payout,
      });

      return { roundId, balance };
    });

    return Response.json({
      ok: true,
      roundId: result.roundId,
      outcome,
      won,
      payout,
      balance: result.balance,
    });
  } catch (err) {
    return gameErrorResponse(err);
  }
}
