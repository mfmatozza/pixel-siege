import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { blocks, users } from "@/lib/db/schema";
import { currentUserId } from "@/auth";
import { debit } from "@/lib/game/economy";
import { GameError, gameErrorResponse } from "@/lib/game/errors";
import { publishBlocksClaimed } from "@/lib/pusher/server";
import {
  GRID_COLS,
  GRID_ROWS,
  MAX_DRAFT_SQUARES,
  OWNER_COLORS,
  priceFor,
  channelForBlock,
  colorForUserId,
} from "@/lib/game/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Square = z.object({
  x: z.number().int().min(0).max(GRID_COLS - 1),
  y: z.number().int().min(0).max(GRID_ROWS - 1),
  color: z.enum(OWNER_COLORS as unknown as [string, ...string[]]),
});

const Body = z.object({
  squares: z.array(Square).min(1).max(MAX_DRAFT_SQUARES),
  /** What the client showed the player. The commit is refused if it moved. */
  expectedTotal: z.number().int().min(0).optional(),
});

/**
 * Commits a whole drawing at once.
 *
 * The player paints a draft locally and pays nothing until they confirm; this
 * is that confirmation. It's all-or-nothing on purpose — a drawing that half
 * applied because the balance ran out partway, or because someone took one
 * square mid-commit, would be worse than one that cleanly failed.
 */
export async function POST(req: Request) {
  try {
    const userId = await currentUserId();
    if (!userId) {
      throw new GameError("UNAUTHENTICATED", "Sign in to claim squares.", 401);
    }

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      throw new GameError(
        "BAD_REQUEST",
        `Send between 1 and ${MAX_DRAFT_SQUARES} valid squares.`,
      );
    }

    // Last write wins per coordinate, so a draft that painted the same square
    // twice doesn't get charged twice.
    const bySquare = new Map<string, z.infer<typeof Square>>();
    for (const sq of parsed.data.squares) bySquare.set(`${sq.x},${sq.y}`, sq);
    const squares = [...bySquare.values()].sort((a, b) =>
      a.y === b.y ? a.x - b.x : a.y - b.y,
    );

    const result = await db.transaction(async (tx) => {
      // Lock every existing row in the set in one ordered pass. Consistent
      // ordering is what stops two overlapping commits deadlocking.
      const keys = squares.map((s) => `${s.x},${s.y}`);
      const existing = await tx
        .select({
          id: blocks.id,
          x: blocks.x,
          y: blocks.y,
          ownerId: blocks.ownerId,
          claims: blocks.claims,
          color: blocks.color,
        })
        .from(blocks)
        .where(
          inArray(
            sql`${blocks.x} || ',' || ${blocks.y}`,
            keys,
          ),
        )
        .for("update")
        .orderBy(blocks.y, blocks.x);

      const existingByKey = new Map(existing.map((b) => [`${b.x},${b.y}`, b]));

      let claimTotal = 0;
      let outbidTotal = 0;
      const toInsert: { x: number; y: number; color: string }[] = [];
      const toUpdate: {
        id: number;
        color: string;
        bumpClaims: boolean;
      }[] = [];

      for (const sq of squares) {
        const row = existingByKey.get(`${sq.x},${sq.y}`);

        if (!row) {
          claimTotal += priceFor(0);
          toInsert.push(sq);
          continue;
        }

        if (row.ownerId === userId) {
          // Already yours — a repaint, free, and it must not bump the price
          // or owners could inflate their own defences for nothing.
          if (row.color !== sq.color) {
            toUpdate.push({ id: row.id, color: sq.color, bumpClaims: false });
          }
          continue;
        }

        const price = priceFor(row.claims);
        if (row.ownerId === null) claimTotal += price;
        else outbidTotal += price;
        toUpdate.push({ id: row.id, color: sq.color, bumpClaims: true });
      }

      const total = claimTotal + outbidTotal;

      if (
        parsed.data.expectedTotal !== undefined &&
        parsed.data.expectedTotal !== total
      ) {
        throw new GameError(
          "PRICE_CHANGED",
          `Prices moved while you were drawing — this now costs ${total} coins.`,
          409,
        );
      }

      // Two debits at most, so the ledger keeps the claim/outbid distinction
      // instead of collapsing a mixed drawing into one opaque row.
      const batchRef = crypto.randomUUID();
      let balance: number | null = null;
      if (claimTotal > 0) {
        balance = await debit(tx, userId, claimTotal, "block_claim", batchRef);
      }
      if (outbidTotal > 0) {
        balance = await debit(tx, userId, outbidTotal, "block_outbid", batchRef);
      }
      if (balance === null) {
        const [row] = await tx
          .select({ b: users.goldBalance })
          .from(users)
          .where(eq(users.id, userId))
          .limit(1);
        balance = row?.b ?? 0;
      }

      if (toInsert.length > 0) {
        const inserted = await tx
          .insert(blocks)
          .values(
            toInsert.map((s) => ({
              x: s.x,
              y: s.y,
              ownerId: userId,
              color: s.color,
              claims: 1,
            })),
          )
          .onConflictDoNothing({ target: [blocks.x, blocks.y] })
          .returning({ id: blocks.id });

        // Someone claimed one of these between our lock and our insert. The
        // whole drawing rolls back rather than applying in part.
        if (inserted.length !== toInsert.length) {
          throw new GameError(
            "BEATEN_TO_IT",
            "Someone took one of those squares while you were drawing.",
            409,
          );
        }
      }

      for (const u of toUpdate) {
        await tx
          .update(blocks)
          .set({
            ownerId: userId,
            color: u.color,
            updatedAt: new Date(),
            ...(u.bumpClaims ? { claims: sql`${blocks.claims} + 1` } : {}),
          })
          .where(eq(blocks.id, u.id));
      }

      return { total, claimTotal, outbidTotal, balance };
    });

    // Everything below runs only after the transaction committed.
    let color = colorForUserId(userId);
    const [me] = await db
      .select({ color: users.color })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (me?.color) color = me.color;

    const fresh = await db
      .select({
        x: blocks.x,
        y: blocks.y,
        color: blocks.color,
        claims: blocks.claims,
      })
      .from(blocks)
      .where(
        and(
          eq(blocks.ownerId, userId),
          inArray(
            sql`${blocks.x} || ',' || ${blocks.y}`,
            squares.map((s) => `${s.x},${s.y}`),
          ),
        ),
      );

    await publishBlocksClaimed(
      fresh.map((b) => ({
        channel: channelForBlock(b.x, b.y),
        event: {
          x: b.x,
          y: b.y,
          ownerId: userId,
          color: b.color ?? color,
          price: priceFor(b.claims),
        },
      })),
    );

    return Response.json({
      ok: true,
      total: result.total,
      claimTotal: result.claimTotal,
      outbidTotal: result.outbidTotal,
      balance: result.balance,
      squares: fresh.map((b) => ({
        x: b.x,
        y: b.y,
        c: b.color ?? color,
        p: priceFor(b.claims),
      })),
    });
  } catch (err) {
    return gameErrorResponse(err);
  }
}
