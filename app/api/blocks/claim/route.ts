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
  OWNER_COLORS,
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
  /**
   * Colour to paint the square. Palette-only — a free-form value would let
   * someone pick the white of an empty square and vanish off the board.
   */
  color: z.enum(OWNER_COLORS as unknown as [string, ...string[]]).optional(),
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
    const { x, y, expectedPrice, color: requestedColor } = parsed.data;

    const result = await db.transaction(async (tx) => {
      // Lock the block row if it exists. Re-reading inside the transaction is
      // the point — the client's idea of who owns this may be a second stale.
      const existing = await tx
        .select({
          id: blocks.id,
          ownerId: blocks.ownerId,
          claims: blocks.claims,
          color: blocks.color,
        })
        .from(blocks)
        .where(and(eq(blocks.x, x), eq(blocks.y, y)))
        .for("update")
        .limit(1);

      if (existing.length > 0) {
        const block = existing[0];

        // Already yours: repaint rather than refuse. Free, and it doesn't
        // touch `claims` — charging someone to recolour their own square
        // would make drawing with them prohibitive, and letting a repaint
        // bump the price would let owners inflate their own defences.
        if (block.ownerId === userId) {
          if (!requestedColor || requestedColor === block.color) {
            throw new GameError(
              "ALREADY_YOURS",
              "You already own this square.",
            );
          }
          await tx
            .update(blocks)
            .set({ color: requestedColor, updatedAt: new Date() })
            .where(eq(blocks.id, block.id));
          return {
            cost: 0,
            balance: null,
            outbid: false,
            repainted: true,
            color: requestedColor,
            nextPrice: priceFor(block.claims),
          };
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
            color: requestedColor ?? null,
            claims: block.claims + 1,
            updatedAt: new Date(),
          })
          .where(eq(blocks.id, block.id));

        return {
          cost,
          balance,
          outbid: block.ownerId !== null,
          repainted: false,
          color: requestedColor ?? null,
          nextPrice: priceFor(block.claims + 1),
        };
      }

      // No row yet — the block is empty. Insert it; if a concurrent request
      // inserted the same (x, y) first, the unique index rejects us and we
      // report the race honestly rather than silently doing nothing.
      const inserted = await tx
        .insert(blocks)
        .values({ x, y, ownerId: userId, color: requestedColor ?? null, claims: 1 })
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

      return {
        cost,
        balance,
        outbid: false,
        repainted: false,
        color: requestedColor ?? null,
        nextPrice: priceFor(1),
      };
    });

    // The square's own colour wins; the owner's colour is the fallback for
    // squares claimed without one.
    let color = result.color ?? colorForUserId(userId);
    if (!result.color) {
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
      repainted: result.repainted,
      // null on a repaint — nothing was spent, so the client keeps what it has.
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
