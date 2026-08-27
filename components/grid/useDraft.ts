"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { keyOf, type BlockMap } from "./useGridData";
import { priceFor, MAX_DRAFT_SQUARES } from "@/lib/game/constants";

export type DraftEntry = { x: number; y: number; color: string };
export type DraftMap = ReadonlyMap<string, DraftEntry>;

export type DraftCost = {
  /** Squares that will actually cost something. */
  paid: number;
  /** Squares you already own — free repaints. */
  free: number;
  total: number;
};

/**
 * The unpaid drawing.
 *
 * Held in state rather than a ref: the cost summary, the button states and the
 * canvas all render from it, and a ref read during render is exactly the thing
 * that silently fails to update. Each edit replaces the Map, so identity
 * changes are what drive the repaint.
 *
 * Undo works per *stroke* — a click or a whole drag — because stepping back
 * through a 40-square drag one cell at a time would be unusable.
 */
export function useDraft(blocks: React.RefObject<BlockMap>, me: string | null) {
  const [draft, setDraft] = useState<DraftMap>(() => new Map());
  const [undoStack, setUndoStack] = useState<DraftMap[]>([]);
  /** Snapshot taken when the current stroke began. */
  const strokeStart = useRef<DraftMap | null>(null);

  const beginStroke = useCallback(() => {
    strokeStart.current = draft;
  }, [draft]);

  const endStroke = useCallback(() => {
    const before = strokeStart.current;
    strokeStart.current = null;
    if (!before) return;
    setDraft((now) => {
      // Only record an undo step if the stroke actually changed something.
      if (now === before) return now;
      setUndoStack((stack) => [...stack, before]);
      return now;
    });
  }, []);

  const paint = useCallback(
    (x: number, y: number, color: string) => {
      const key = keyOf(x, y);
      setDraft((prev) => {
        if (prev.get(key)?.color === color) return prev;

        // Painting a square that already looks like this on the board is a
        // no-op, not a free entry cluttering the draft.
        const live = blocks.current?.get(key);
        if (!prev.has(key) && live && live.o === me && live.c === color) {
          return prev;
        }
        if (!prev.has(key) && prev.size >= MAX_DRAFT_SQUARES) return prev;

        const next = new Map(prev);
        next.set(key, { x, y, color });
        return next;
      });
    },
    [blocks, me],
  );

  /** Removes a square from the draft. Never touches the committed board. */
  const erase = useCallback((x: number, y: number) => {
    const key = keyOf(x, y);
    setDraft((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Map(prev);
      next.delete(key);
      return next;
    });
  }, []);

  const undo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      setDraft(stack[stack.length - 1]);
      return stack.slice(0, -1);
    });
  }, []);

  const clear = useCallback(() => {
    setDraft(new Map());
    setUndoStack([]);
    strokeStart.current = null;
  }, []);

  /**
   * What the draft would cost right now, priced against the board as the
   * client currently understands it. The server re-prices on commit; this is
   * the number shown to the player and sent as `expectedTotal`.
   */
  const cost = useMemo<DraftCost>(() => {
    let paid = 0;
    let free = 0;
    let total = 0;
    for (const [key, entry] of draft) {
      const live = blocks.current?.get(key);
      if (live && live.o === me) {
        if (live.c !== entry.color) free += 1;
        continue;
      }
      paid += 1;
      total += live ? live.p : priceFor(0);
    }
    return { paid, free, total };
  }, [draft, blocks, me]);

  return {
    draft,
    size: draft.size,
    cost,
    canUndo: undoStack.length > 0,
    atLimit: draft.size >= MAX_DRAFT_SQUARES,
    beginStroke,
    endStroke,
    paint,
    erase,
    undo,
    clear,
  };
}
