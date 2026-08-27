import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { blocks, users } from "@/lib/db/schema";
import { currentUserId } from "@/auth";
import { debit } from "@/lib/game/economy";
import { GameError, gameErrorResponse } from "@/lib/game/errors";
import { publishBlockClaimed } from "@/lib/pusher/server";
import {
  GRID_COLS,
  GRID_ROWS,
  MAX_BLOCK_PRICE,
  priceFor,
  channelForBlock,
  colorForUserId,
} from "@/lib/game/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  x: z.number().int().min(0).max(GRID_COLS - 1),
  y: z.number().int().min(0).max(GRID_ROWS - 1),
  /**
   * The price the client believes it's paying. Optional, but when present the
   * server refuses to charge anything else — the escalating ladder means the
   * number on screen can be stale by the time the click lands.
   */
  expectedPrice: z.number().int().min(1).max(MAX_BLOCK_PRICE).optional(),
});

/** Postgres unique-violation. Means another claim landed first. */
function isUniqueViolation(err: unknown) {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "23505"
  );
}

export async function POST(req: Request) {
  try {
    const userId = await currentUserId();
    if (!userId) {
      throw new GameError("UNAUTHENTICATED", "Sign in to claim blocks.", 401);
    }

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      throw new GameError("BAD_REQUEST", "Invalid block coordinates.");
    }
    const { x, y, expectedPrice } = parsed.data;

    const result = await db.transaction(async (tx) => {
      // Lock the block row if it exists. Re-reading inside the transaction is
      // the point — the client's idea of who owns this may be a second stale.
      const existing = await tx
        .select({
          id: blocks.id,
          ownerId: blocks.ownerId,
          claims: blocks.claims,
        })
        .from(blocks)
        .where(and(eq(blocks.x, x), eq(blocks.y, y)))
        .for("update")
        .limit(1);

      if (existing.length > 0) {
        const block = existing[0];

        if (block.ownerId === userId) {
          throw new GameError("ALREADY_YOURS", "You already own this block.");
        }

        // Price comes from the row we just locked, never from the client and
        // never from a read outside this transaction — otherwise two buyers
        // racing for the same square could both pay the old price.
        const cost = priceFor(block.claims);
        const reason = block.ownerId === null ? "block_claim" : "block_outbid";

        // If the client quoted a price, hold them to it: a square that got
        // more expensive between render and click should fail loudly rather
        // than silently charging more than they agreed to.
        if (expectedPrice !== undefined && expectedPrice !== cost) {
          throw new GameError(
            "PRICE_CHANGED",
            `That square now costs ${cost} coins.`,
            409,
          );
        }

        const balance = await debit(tx, userId, cost, reason, String(block.id));

        await tx
          .update(blocks)
          .set({
            ownerId: userId,
            claims: block.claims + 1,
            updatedAt: new Date(),
          })
          .where(eq(blocks.id, block.id));

        return {
          cost,
          balance,
          outbid: block.ownerId !== null,
          nextPrice: priceFor(block.claims + 1),
        };
      }

      // No row yet — the block is empty. Insert it; if a concurrent request
      // inserted the same (x, y) first, the unique index rejects us and we
      // report the race honestly rather than silently doing nothing.
      const inserted = await tx
        .insert(blocks)
        .values({ x, y, ownerId: userId, claims: 1 })
        .onConflictDoNothing({ target: [blocks.x, blocks.y] })
        .returning({ id: blocks.id });

      if (inserted.length === 0) {
        throw new GameError(
          "BEATEN_TO_IT",
          "Someone beat you to it — try again.",
          409,
        );
      }

      const cost = priceFor(0);
      if (expectedPrice !== undefined && expectedPrice !== cost) {
        throw new GameError(
          "PRICE_CHANGED",
          `That square now costs ${cost} coins.`,
          409,
        );
      }

      const balance = await debit(
        tx,
        userId,
        cost,
        "block_claim",
        String(inserted[0].id),
      );

      return { cost, balance, outbid: false, nextPrice: priceFor(1) };
    });

    // Assign a stable colour on first claim.
    let color = colorForUserId(userId);
    const [me] = await db
      .select({ color: users.color })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (me?.color) {
      color = me.color;
    } else {
      await db.update(users).set({ color }).where(eq(users.id, userId));
    }

    // Commit first, then broadcast — never broadcast a claim that rolled back.
    await publishBlockClaimed(channelForBlock(x, y), {
      x,
      y,
      ownerId: userId,
      color,
      price: result.nextPrice,
    });

    return Response.json({
      ok: true,
      x,
      y,
      cost: result.cost,
      outbid: result.outbid,
      balance: result.balance,
      nextPrice: result.nextPrice,
      color,
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return Response.json(
        { error: "BEATEN_TO_IT", message: "Someone beat you to it — try again." },
        { status: 409 },
      );
    }
    return gameErrorResponse(err);
  }
}
