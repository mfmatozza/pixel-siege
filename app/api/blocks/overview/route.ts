import { sql, eq, desc, and } from "drizzle-orm";
import { db } from "@/lib/db";
import { blocks } from "@/lib/db/schema";
import { currentUserId } from "@/auth";
import { MINIMAP_BUCKET } from "@/lib/game/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Most of the player's squares the jump button will cycle through. */
const MINE_LIMIT = 300;

/**
 * A whole-board summary, cheap enough to fetch on load.
 *
 * The board is 100,000 squares — sending them all would be megabytes once it
 * fills up. Instead they're bucketed server-side into MINIMAP_BUCKET-sized
 * cells (50 × 32 of them), each carrying a count and the most common owner
 * colour in it. That's all a minimap can show anyway.
 */
export async function GET() {
  const me = await currentUserId();

  // Raw SQL rather than the query builder: Drizzle renders `blocks.x`
  // qualified in GROUP BY but bare in SELECT, and Postgres then refuses to
  // match the two expressions ("must appear in the GROUP BY clause").
  const buckets = await db.execute<{
    bx: number;
    by: number;
    n: number;
    owner: string | null;
    paint: string | null;
    mine: number;
  }>(sql`
    SELECT
      (x / ${MINIMAP_BUCKET})::int AS bx,
      (y / ${MINIMAP_BUCKET})::int AS by,
      count(*)::int AS n,
      -- Most common owner in the bucket, so a minimap cell reads as whoever
      -- dominates it rather than whoever happened to claim last.
      mode() WITHIN GROUP (ORDER BY owner_id) AS owner,
      -- Squares carry their own colour now, so prefer the dominant paint in
      -- the bucket over the dominant owner's default.
      mode() WITHIN GROUP (ORDER BY color) FILTER (WHERE color IS NOT NULL) AS paint,
      count(*) FILTER (WHERE owner_id = ${me ?? null})::int AS mine
    FROM blocks
    WHERE owner_id IS NOT NULL
    GROUP BY 1, 2
  `);

  // Colours, resolved separately — mode() gives us an owner id, and joining
  // users into a grouped query just to get a hex string isn't worth it.
  const ownerIds = [
    ...new Set(buckets.map((b) => b.owner).filter(Boolean)),
  ] as string[];
  const colorByOwner = new Map<string, string>();
  if (ownerIds.length > 0) {
    const rows = await db.execute<{ id: string; color: string | null }>(
      sql`select id, color from users where id in ${sql`(${sql.join(
        ownerIds.map((id) => sql`${id}`),
        sql`, `,
      )})`}`,
    );
    for (const r of rows) if (r.color) colorByOwner.set(r.id, r.color);
  }

  let mine: { x: number; y: number }[] = [];
  if (me) {
    mine = await db
      .select({ x: blocks.x, y: blocks.y })
      .from(blocks)
      .where(and(eq(blocks.ownerId, me)))
      .orderBy(desc(blocks.updatedAt))
      .limit(MINE_LIMIT);
  }

  return Response.json({
    bucket: MINIMAP_BUCKET,
    buckets: buckets.map((b) => ({
      x: b.bx,
      y: b.by,
      n: b.n,
      mine: b.mine,
      c: b.paint ?? (b.owner && colorByOwner.get(b.owner)) ?? "#9a938a",
    })),
    mine,
    mineTruncated: mine.length === MINE_LIMIT,
  });
}
