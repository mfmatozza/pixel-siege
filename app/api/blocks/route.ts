import { and, gte, lte, isNotNull, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { blocks, users } from "@/lib/db/schema";
import { currentUserId } from "@/auth";
import {
  GRID_COLS,
  GRID_ROWS,
  colorForUserId,
  priceFor,
} from "@/lib/game/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Cap the window so a hand-crafted request can't ask for the whole grid. */
const MAX_SPAN = 200;

function clampInt(raw: string | null, lo: number, hi: number, fallback: number) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, Math.trunc(n)));
}

/**
 * Returns only the *claimed* blocks inside the requested window. The table is
 * sparse — an absent (x, y) is an empty block — so a fresh region costs
 * almost nothing to fetch.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = url.searchParams;

  const xMin = clampInt(q.get("xMin"), 0, GRID_COLS - 1, 0);
  const yMin = clampInt(q.get("yMin"), 0, GRID_ROWS - 1, 0);
  const xMax = Math.min(
    clampInt(q.get("xMax"), 0, GRID_COLS - 1, 0),
    xMin + MAX_SPAN - 1,
  );
  const yMax = Math.min(
    clampInt(q.get("yMax"), 0, GRID_ROWS - 1, 0),
    yMin + MAX_SPAN - 1,
  );

  if (xMax < xMin || yMax < yMin) {
    return Response.json({ blocks: [], me: null });
  }

  const me = await currentUserId();

  const rows = await db
    .select({
      x: blocks.x,
      y: blocks.y,
      ownerId: blocks.ownerId,
      claims: blocks.claims,
      blockColor: blocks.color,
      ownerColor: users.color,
    })
    .from(blocks)
    .leftJoin(users, eq(blocks.ownerId, users.id))
    .where(
      and(
        gte(blocks.x, xMin),
        lte(blocks.x, xMax),
        gte(blocks.y, yMin),
        lte(blocks.y, yMax),
        isNotNull(blocks.ownerId),
      ),
    );

  return Response.json({
    blocks: rows.map((r) => ({
      x: r.x,
      y: r.y,
      o: r.ownerId,
      // The square's own colour wins; the owner's is the fallback for squares
      // claimed before per-square colour existed.
      c: r.blockColor ?? r.ownerColor ?? colorForUserId(r.ownerId ?? ""),
      // What it costs to take this square next.
      p: priceFor(r.claims),
    })),
    me,
  });
}
