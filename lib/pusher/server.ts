import Pusher from "pusher";

let cached: Pusher | null = null;

/**
 * Returns the Pusher server client, or null when credentials aren't
 * configured. Realtime is an enhancement — a missing Pusher config must
 * never break a claim, so callers treat null as "skip the broadcast".
 */
export function pusherServer(): Pusher | null {
  if (cached) return cached;

  const { PUSHER_APP_ID, PUSHER_KEY, PUSHER_SECRET, PUSHER_CLUSTER } =
    process.env;

  if (!PUSHER_APP_ID || !PUSHER_KEY || !PUSHER_SECRET || !PUSHER_CLUSTER) {
    return null;
  }

  cached = new Pusher({
    appId: PUSHER_APP_ID,
    key: PUSHER_KEY,
    secret: PUSHER_SECRET,
    cluster: PUSHER_CLUSTER,
    useTLS: true,
  });

  return cached;
}

export type BlockClaimedEvent = {
  x: number;
  y: number;
  ownerId: string;
  color: string;
  /** What the square costs to take *next*, after this claim. */
  price: number;
};

export async function publishBlockClaimed(
  channel: string,
  event: BlockClaimedEvent,
) {
  const pusher = pusherServer();
  if (!pusher) return;
  try {
    await pusher.trigger(channel, "block:claimed", event);
  } catch (err) {
    // A failed broadcast must not fail the request — the claim is already
    // committed. Other clients will pick it up on their next bbox fetch.
    console.error("pusher trigger failed", err);
  }
}
