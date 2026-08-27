"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import PixelButton from "@/components/ui/pixel-button";

/**
 * Shown when someone navigates away mid-drawing. The draft lives only in the
 * browser, so leaving really does lose it.
 */
export default function UnsavedDialog({
  open,
  count,
  onStay,
  onDiscard,
}: {
  open: boolean;
  count: number;
  onStay: () => void;
  onDiscard: () => void;
}) {
  const stayRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    // Focus the safe option, so a stray Enter keeps the work.
    stayRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onStay();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onStay]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center bg-stone-900/45 p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onStay}
        >
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="unsaved-title"
            aria-describedby="unsaved-body"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            className="w-full max-w-md rounded-2xl border-2 border-stone-800 bg-surface p-7 shadow-2xl"
          >
            {/* Pixel warning glyph, in the same idiom as the coin. */}
            <svg
              viewBox="0 0 9 8"
              width={44}
              height={40}
              className="pixelated mb-4"
              aria-hidden="true"
            >
              {[
                "....#....",
                "...#+#...",
                "...#+#...",
                "..#.+.#..",
                "..#.+.#..",
                ".#.....#.",
                ".#..+..#.",
                "#########",
              ].map((row, y) =>
                [...row].map((ch, x) =>
                  ch === "." ? null : (
                    <rect
                      key={`${x}-${y}`}
                      x={x}
                      y={y}
                      width={1}
                      height={1}
                      fill={ch === "#" ? "#1c1917" : "#f0b429"}
                    />
                  ),
                ),
              )}
            </svg>

            <h2 id="unsaved-title" className="text-xl font-semibold tracking-tight">
              You haven&apos;t placed this yet
            </h2>
            <p id="unsaved-body" className="mt-2 text-sm leading-relaxed text-muted">
              {count} {count === 1 ? "square is" : "squares are"} drawn but
              unpaid. The drawing only exists in this browser — leave now and
              it&apos;s gone. Nothing has been charged either way.
            </p>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row-reverse">
              <PixelButton
                ref={stayRef as React.Ref<HTMLButtonElement>}
                type="button"
                onClick={onStay}
                variant="primary"
                className="w-full sm:w-auto"
              >
                Keep drawing
              </PixelButton>
              <PixelButton
                type="button"
                onClick={onDiscard}
                variant="outline"
                className="w-full sm:w-auto"
              >
                Discard and leave
              </PixelButton>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
