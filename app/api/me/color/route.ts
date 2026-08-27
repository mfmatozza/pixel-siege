import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { currentUserId } from "@/auth";
import { GameError, gameErrorResponse } from "@/lib/game/errors";
import { OWNER_COLORS } from "@/lib/game/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Only the palette. A free-form colour field would let someone pick the exact
// white of an empty square, or the gold reserved for "this one is yours".
const Body = z.object({
  color: z.enum(OWNER_COLORS as unknown as [string, ...string[]]),
});

export async function POST(req: Request) {
  try {
    const userId = await currentUserId();
    if (!userId) {
      throw new GameError("UNAUTHENTICATED", "Sign in first.", 401);
    }

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      throw new GameError("BAD_REQUEST", "Pick a colour from the palette.");
    }

    await db
      .update(users)
      .set({ color: parsed.data.color })
      .where(eq(users.id, userId));

    return Response.json({ ok: true, color: parsed.data.color });
  } catch (err) {
    return gameErrorResponse(err);
  }
}
