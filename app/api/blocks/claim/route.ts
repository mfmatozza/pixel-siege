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
  CLAIM_COST,
  OUTBID_COST,
  channelForBlock,
  colorForUserId,
} from "@/lib/game/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  x: z.number().int().min(0).max(GRID_COLS - 1),
  y: z.number().int().min(0).max(GRID_ROWS - 1),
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
    const { x, y } = parsed.data;

    const result = await db.transaction(async (tx) => {
      // Lock the block row if it exists. Re-reading inside the transaction is
      // the point — the client's idea of who owns this may be a second stale.
      const existing = await tx
        .select({ id: blocks.id, ownerId: blocks.ownerId })
        .from(blocks)
        .where(and(eq(blocks.x, x), eq(blocks.y, y)))
        .for("update")
        .limit(1);

      if (existing.length > 0) {
        const block = existing[0];

        if (block.ownerId === userId) {
          throw new GameError("ALREADY_YOURS", "You already own this block.");
        }

        const cost = block.ownerId === null ? CLAIM_COST : OUTBID_COST;
        const reason = block.ownerId === null ? "block_claim" : "block_outbid";

        const balance = await debit(tx, userId, cost, reason, String(block.id));

        await tx
          .update(blocks)
          .set({ ownerId: userId, updatedAt: new Date() })
          .where(eq(blocks.id, block.id));

        return { cost, balance, outbid: block.ownerId !== null };
      }

      // No row yet — the block is empty. Insert it; if a concurrent request
      // inserted the same (x, y) first, the unique index rejects us and we
      // report the race honestly rather than silently doing nothing.
      const inserted = await tx
        .insert(blocks)
        .values({ x, y, ownerId: userId })
        .onConflictDoNothing({ target: [blocks.x, blocks.y] })
        .returning({ id: blocks.id });

      if (inserted.length === 0) {
        throw new GameError(
          "BEATEN_TO_IT",
          "Someone beat you to it — try again.",
          409,
        );
      }

      const balance = await debit(
        tx,
        userId,
        CLAIM_COST,
        "block_claim",
        String(inserted[0].id),
      );

      return { cost: CLAIM_COST, balance, outbid: false };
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
    });

    return Response.json({
      ok: true,
      x,
      y,
      cost: result.cost,
      outbid: result.outbid,
      balance: result.balance,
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
