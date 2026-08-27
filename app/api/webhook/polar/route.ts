import { Webhooks } from "@polar-sh/nextjs";
import { sql, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, ledger } from "@/lib/db/schema";
import { BUNDLES } from "@/lib/game/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function readMetadata(payload: any): Record<string, unknown> {
  return (
    payload?.data?.metadata ??
    payload?.data?.checkout?.metadata ??
    payload?.data?.subscription?.metadata ??
    {}
  );
}

export const POST = Webhooks({
  webhookSecret: process.env.POLAR_WEBHOOK_SECRET!,
  onPayload: async (payload) => {
    if (payload.type !== "order.paid") return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const order = (payload as any).data;
    const orderId: string | undefined = order?.id;
    if (!orderId) {
      console.error("polar webhook: order.paid with no order id");
      return;
    }

    const metadata = readMetadata(payload);
    const userId = String(metadata.userId ?? "");
    if (!userId) {
      console.error(`polar webhook: order ${orderId} has no userId metadata`);
      return;
    }

    // Trust the bundle definition over the metadata for the coin amount —
    // metadata round-trips through the client, the bundle table doesn't.
    const bundle = BUNDLES.find((b) => b.key === metadata.bundle);
    const coins = bundle?.coins ?? Number(metadata.coins);
    if (!Number.isFinite(coins) || coins <= 0) {
      console.error(`polar webhook: order ${orderId} has no resolvable coins`);
      return;
    }

    // Idempotent: Polar retries. The partial unique index on
    // (ref_id) where reason = 'purchase' makes a replay a no-op, and the
    // balance is only bumped when this insert actually created the row.
    await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(ledger)
        .values({
          userId,
          amount: coins,
          reason: "purchase",
          refId: orderId,
        })
        // The predicate must repeat the partial index's own WHERE clause, or
        // Postgres can't infer the index and the INSERT throws (42P10).
        // Note: onConflictDoNothing reads `where`, not `targetWhere` —
        // `targetWhere` is only honoured by onConflictDoUpdate.
        .onConflictDoNothing({
          target: ledger.refId,
          where: sql`${ledger.reason} = 'purchase'`,
        })
        .returning({ id: ledger.id });

      if (inserted.length === 0) return; // already credited

      await tx
        .update(users)
        .set({ goldBalance: sql`${users.goldBalance} + ${coins}` })
        .where(eq(users.id, userId));
    });
  },
});
