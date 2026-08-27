"use client";

import PusherJS from "pusher-js";

let cached: PusherJS | null = null;

/**
 * Browser Pusher client, or null when not configured (local dev without
 * Pusher credentials still works — you just don't see other players live).
 */
export function pusherClient(): PusherJS | null {
  if (cached) return cached;

  const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
  const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
  if (!key || !cluster) return null;

  cached = new PusherJS(key, { cluster });
  return cached;
}
