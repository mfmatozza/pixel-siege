import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, blocks } from "@/lib/db/schema";
import { currentUserId } from "@/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const userId = await currentUserId();
  if (!userId) return Response.json({ user: null });

  const [me] = await db
    .select({
      id: users.id,
      email: users.email,
      goldBalance: users.goldBalance,
      color: users.color,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!me) return Response.json({ user: null });

  const [{ owned }] = await db
    .select({ owned: sql<number>`count(*)::int` })
    .from(blocks)
    .where(eq(blocks.ownerId, userId));

  return Response.json({ user: { ...me, ownedBlocks: owned } });
}
