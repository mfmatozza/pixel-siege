"use client";

import { motion } from "framer-motion";
import PixelButton from "@/components/ui/pixel-button";
import CoinFace from "@/components/coinflip/PixelCoin";
import type { DraftCost } from "./useDraft";
import { MAX_DRAFT_SQUARES } from "@/lib/game/constants";

/**
 * Floating summary of the unpaid drawing. Nothing is charged until Place is
 * pressed, so this is the only place the running cost appears.
 */
export default function DraftBar({
  count,
  cost,
  balance,
  affordable,
  canUndo,
  atLimit,
  committing,
  onUndo,
  onClear,
  onCommit,
}: {
  count: number;
  cost: DraftCost;
  balance: number;
  affordable: boolean;
  canUndo: boolean;
  atLimit: boolean;
  committing: boolean;
  onUndo: () => void;
  onClear: () => void;
  onCommit: () => void;
}) {
  return (
    <motion.div
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 320, damping: 28 }}
      className="absolute bottom-4 left-1/2 z-20 w-[min(44rem,calc(100%-1.5rem))] -translate-x-1/2"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border-2 border-stone-800 bg-surface/97 px-4 py-3 shadow-xl backdrop-blur">
        <div className="flex items-baseline gap-2">
          <span className="font-mono text-lg font-semibold tabular-nums">
            {count}
          </span>
          <span className="text-sm text-muted">
            {count === 1 ? "square" : "squares"} drawn
          </span>
        </div>

        <div className="flex items-center gap-1.5 rounded-full border border-line bg-gold-soft px-2.5 py-1">
          <CoinFace side="heads" size={15} />
          <span className="font-mono text-sm font-semibold tabular-nums">
            {cost.total.toLocaleString()}
          </span>
        </div>

        {cost.free > 0 && (
          <span className="text-xs text-muted">
            {cost.free} free {cost.free === 1 ? "repaint" : "repaints"}
          </span>
        )}

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo || committing}
            className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-muted transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Undo
          </button>
          <button
            type="button"
            onClick={onClear}
            disabled={committing}
            className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-muted transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Discard
          </button>
          <PixelButton
            type="button"
            onClick={onCommit}
            disabled={committing || !affordable}
            variant="primary"
            className="!px-4 !py-2 !text-xs"
          >
            {committing ? "Placing…" : `Place for ${cost.total}`}
          </PixelButton>
        </div>

        {!affordable && (
          <p className="w-full text-xs font-medium text-red-700">
            That costs {cost.total.toLocaleString()} and you have{" "}
            {balance.toLocaleString()}. Remove some squares or buy more coins.
          </p>
        )}
        {atLimit && (
          <p className="w-full text-xs text-muted">
            {MAX_DRAFT_SQUARES}-square limit reached for one drawing — place
            these, then keep going.
          </p>
        )}
      </div>
    </motion.div>
  );
}
