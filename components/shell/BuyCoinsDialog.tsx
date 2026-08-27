"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect } from "react";
import CoinFace from "@/components/coinflip/PixelCoin";
import { BUNDLES } from "@/lib/game/constants";

export default function BuyCoinsDialog({
  open,
  onClose,
  purchasable,
}: {
  open: boolean;
  onClose: () => void;
  /** Bundle keys with a Polar product id configured. */
  purchasable: string[];
}) {
  const onSale = new Set(purchasable);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center bg-stone-900/35 p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="buy-coins-title"
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 300, damping: 26 }}
            className="w-full max-w-lg rounded-2xl border border-line bg-surface p-6 shadow-xl"
          >
            <h2 id="buy-coins-title" className="text-xl font-semibold">
              Buy Gold Coins
            </h2>
            <p className="mt-1 text-sm text-muted">
              Coins are spendable on blocks and mini-games inside Pixel Siege.
            </p>

            <ul className="mt-5 grid gap-3">
              {BUNDLES.filter((b) => onSale.has(b.key)).map((b) => (
                <li key={b.key}>
                  <a
                    href={`/api/checkout?bundle=${b.key}`}
                    className="flex items-center gap-4 rounded-xl border border-line bg-surface px-4 py-3 transition hover:border-gold-deep hover:bg-gold-soft"
                  >
                    <CoinFace side="heads" size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{b.name}</p>
                      <p className="font-mono text-sm tabular-nums text-muted">
                        {b.coins.toLocaleString()} coins
                        {b.bonusLabel && (
                          <span className="ml-2 rounded bg-gold-soft px-1.5 py-0.5 text-xs font-semibold text-gold-deep ring-1 ring-gold">
                            {b.bonusLabel}
                          </span>
                        )}
                      </p>
                    </div>
                    <span className="text-lg font-semibold">{b.priceLabel}</span>
                  </a>
                </li>
              ))}
            </ul>

            {onSale.size === 0 && (
              <p className="mt-5 rounded-lg border border-dashed border-line p-4 text-center text-sm text-muted">
                Coin bundles aren&apos;t on sale yet. Check back shortly.
              </p>
            )}

            <p className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-muted">
              Gold Coins are an in-game currency only. They have no cash value,
              cannot be redeemed, withdrawn, or transferred between players, and
              purchases are final.
            </p>

            <button
              type="button"
              onClick={onClose}
              className="mt-4 w-full rounded-lg border border-line px-4 py-2 text-sm font-medium text-muted hover:bg-stone-50"
            >
              Close
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
