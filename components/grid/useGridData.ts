"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { pusherClient } from "@/lib/pusher/client";
import {
  CHUNK_SIZE,
  chunkChannelName,
  GRID_COLS,
  GRID_ROWS,
} from "@/lib/game/constants";

/** `p` is what the square costs to take next. */
export type OwnedBlock = { o: string; c: string; p: number };
/** Sparse map, keyed "x,y". An absent key is an empty block. */
export type BlockMap = Map<string, OwnedBlock>;

export const keyOf = (x: number, y: number) => `${x},${y}`;

export type Bounds = {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
};

/** Padding (in blocks) fetched beyond the visible window. */
const PAD = 15;
/** Server caps a window at 200 per axis; stay inside that. */
const MAX_SPAN = 200;

function pad(b: Bounds): Bounds {
  const xMin = Math.max(0, b.xMin - PAD);
  const yMin = Math.max(0, b.yMin - PAD);
  return {
    xMin,
    yMin,
    xMax: Math.min(GRID_COLS - 1, Math.min(b.xMax + PAD, xMin + MAX_SPAN - 1)),
    yMax: Math.min(GRID_ROWS - 1, Math.min(b.yMax + PAD, yMin + MAX_SPAN - 1)),
  };
}

const covers = (outer: Bounds | null, inner: Bounds) =>
  !!outer &&
  outer.xMin <= inner.xMin &&
  outer.xMax >= inner.xMax &&
  outer.yMin <= inner.yMin &&
  outer.yMax >= inner.yMax;

export function useGridData(meFromServer: string | null) {
  const blocksRef = useRef<BlockMap>(new Map());
  // Bumped whenever the map mutates, so the canvas knows to redraw.
  const [version, setVersion] = useState(0);
  const [me, setMe] = useState<string | null>(meFromServer);
  const loadedRef = useRef<Bounds | null>(null);
  const inflightRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const subsRef = useRef<Set<string>>(new Set());
  // Non-null only while a bbox fetch is in flight; see fetchBounds.
  const liveBufferRef = useRef<
    { x: number; y: number; block: OwnedBlock }[] | null
  >(null);

  const bump = useCallback(() => setVersion((v) => v + 1), []);

  /* ---------------- data loading ---------------- */

  const fetchBounds = useCallback(
    async (visible: Bounds) => {
      if (covers(loadedRef.current, visible)) return;

      const target = pad(visible);
      inflightRef.current?.abort();
      const ac = new AbortController();
      inflightRef.current = ac;

      // Realtime events that land while this request is in flight describe a
      // world *newer* than the response we're about to merge, so collect them
      // and re-apply after the merge instead of letting it clobber them.
      const buffered: { x: number; y: number; block: OwnedBlock }[] = [];
      liveBufferRef.current = buffered;

      try {
        const res = await fetch(
          `/api/blocks?xMin=${target.xMin}&xMax=${target.xMax}&yMin=${target.yMin}&yMax=${target.yMax}`,
          { signal: ac.signal },
        );
        if (!res.ok) return;
        const data: {
          blocks: { x: number; y: number; o: string; c: string; p: number }[];
          me: string | null;
        } = await res.json();

        // Drop keys inside the newly-loaded window before repopulating, so a
        // block released elsewhere doesn't linger as a ghost.
        for (const k of blocksRef.current.keys()) {
          const [kx, ky] = k.split(",").map(Number);
          if (
            kx >= target.xMin &&
            kx <= target.xMax &&
            ky >= target.yMin &&
            ky <= target.yMax
          ) {
            blocksRef.current.delete(k);
          }
        }
        for (const b of data.blocks) {
          blocksRef.current.set(keyOf(b.x, b.y), { o: b.o, c: b.c, p: b.p });
        }
        for (const e of buffered) {
          blocksRef.current.set(keyOf(e.x, e.y), e.block);
        }

        loadedRef.current = target;
        if (data.me) setMe(data.me);
        bump();
      } catch {
        // aborted or offline — the next pan retries
      } finally {
        if (liveBufferRef.current === buffered) liveBufferRef.current = null;
      }
    },
    [bump],
  );

  /** Debounced: called on every pan frame, fires once the user settles. */
  const requestBounds = useCallback(
    (visible: Bounds) => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => fetchBounds(visible), 120);
    },
    [fetchBounds],
  );

  /* ---------------- realtime ---------------- */

  /** Subscribe only to the chunk channels covering the visible window. */
  const syncSubscriptions = useCallback(
    (visible: Bounds) => {
      const pusher = pusherClient();
      if (!pusher) return;

      const wanted = new Set<string>();
      const cx0 = Math.floor(visible.xMin / CHUNK_SIZE);
      const cx1 = Math.floor(visible.xMax / CHUNK_SIZE);
      const cy0 = Math.floor(visible.yMin / CHUNK_SIZE);
      const cy1 = Math.floor(visible.yMax / CHUNK_SIZE);
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          wanted.add(chunkChannelName(cx, cy));
        }
      }

      for (const name of subsRef.current) {
        if (!wanted.has(name)) {
          pusher.unsubscribe(name);
          subsRef.current.delete(name);
        }
      }

      for (const name of wanted) {
        if (subsRef.current.has(name)) continue;
        const ch = pusher.subscribe(name);
        ch.bind(
          "block:claimed",
          (e: {
            x: number;
            y: number;
            ownerId: string;
            color: string;
            price: number;
          }) => {
            const block: OwnedBlock = { o: e.ownerId, c: e.color, p: e.price };
            blocksRef.current.set(keyOf(e.x, e.y), block);
            liveBufferRef.current?.push({ x: e.x, y: e.y, block });
            bump();
          },
        );
        subsRef.current.add(name);
      }
    },
    [bump],
  );

  useEffect(() => {
    const subs = subsRef.current;
    return () => {
      const pusher = pusherClient();
      if (pusher) for (const name of subs) pusher.unsubscribe(name);
      subs.clear();
      if (debounceRef.current) clearTimeout(debounceRef.current);
      inflightRef.current?.abort();
    };
  }, []);

  /**
   * Forget what we've loaded so the next viewport check refetches. Used after
   * a rejected commit, when our idea of prices is provably stale.
   */
  const invalidate = useCallback(() => {
    loadedRef.current = null;
  }, []);

  /** Optimistic local write, used right after our own successful claim. */
  const setLocal = useCallback(
    (x: number, y: number, owner: string, color: string, price: number) => {
      blocksRef.current.set(keyOf(x, y), { o: owner, c: color, p: price });
      bump();
    },
    [bump],
  );

  return {
    blocks: blocksRef,
    version,
    me,
    setMe,
    requestBounds,
    syncSubscriptions,
    setLocal,
    invalidate,
  };
}

export type GridData = ReturnType<typeof useGridData>;
