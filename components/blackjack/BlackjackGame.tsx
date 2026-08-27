"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import PlayingCard, { type CardData } from "./PlayingCard";
import BetStepper from "@/components/shell/BetStepper";
import { useBalance } from "@/components/shell/BalanceProvider";
import { MIN_BET, MAX_BET } from "@/lib/game/constants";

type RoundView = {
  roundId: string;
  bet: number;
  status: "active" | "player_win" | "dealer_win" | "push" | "blackjack";
  doubled: boolean;
  payout: number;
  playerHand: CardData[];
  playerTotal: number;
  dealerHand: CardData[];
  dealerTotal: number;
  dealerHidden: boolean;
  canDouble: boolean;
};

const OUTCOME_COPY: Record<string, { text: string; tone: string }> = {
  blackjack: { text: "Blackjack!", tone: "text-amber-700" },
  player_win: { text: "You win", tone: "text-emerald-700" },
  dealer_win: { text: "Dealer wins", tone: "text-red-700" },
  push: { text: "Push — bet returned", tone: "text-stone-700" },
};

export default function BlackjackGame() {
  const { balance, refresh } = useBalance();
  const [bet, setBet] = useState(25);
  const [round, setRound] = useState<RoundView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Resume an in-progress hand after a refresh.
  useEffect(() => {
    fetch("/api/blackjack")
      .then((r) => r.json())
      .then((d) => {
        if (d?.round) setRound(d.round);
      })
      .catch(() => {});
  }, []);

  const send = useCallback(
    async (body: Record<string, unknown>) => {
      if (busy) return;
      setBusy(true);
      setError(null);
      try {
        const res = await fetch("/api/blackjack", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.message ?? "That move didn't go through.");
          return;
        }
        setRound(json.round);
        await refresh();
      } catch {
        setError("Network error.");
      } finally {
        setBusy(false);
      }
    },
    [busy, refresh],
  );

  const finished = round !== null && round.status !== "active";
  const inHand = round !== null && round.status === "active";
  const canBet = bet >= MIN_BET && bet <= MAX_BET && bet <= balance;

  // While the hand is live the server only sends the up-card, so slot 1 gets
  // a placeholder that sits face-down until the real card arrives.
  const HOLE_PLACEHOLDER: CardData = { rank: "A", suit: "S" };
  const dealerSlots: CardData[] = round
    ? round.dealerHidden
      ? [...round.dealerHand, HOLE_PLACEHOLDER]
      : round.dealerHand
    : [];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-10">
      <header className="text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Blackjack</h1>
        <p className="mt-1 text-sm text-muted">
          Dealer hits to 17. Blackjack pays 2.5×.
        </p>
      </header>

      {/* Table */}
      <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
        {/* Dealer */}
        <section aria-label="Dealer hand">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
              Dealer
            </h2>
            {round && (
              <span className="font-mono text-sm tabular-nums text-muted">
                {round.dealerHidden ? `${round.dealerTotal} + ?` : round.dealerTotal}
              </span>
            )}
          </div>
          <div className="flex min-h-24 gap-2">
            {dealerSlots.map((c, i) => (
              // Keyed by slot, not by card, so the hole card keeps its
              // identity and animates a flip when the real value arrives.
              <PlayingCard
                key={`d-slot-${i}`}
                card={c}
                index={i}
                faceDown={!!round?.dealerHidden && i === 1}
              />
            ))}
          </div>
        </section>

        <div className="my-6 border-t border-line" />

        {/* Player */}
        <section aria-label="Your hand">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
              You{round?.doubled && " · doubled"}
            </h2>
            {round && (
              <span className="font-mono text-sm tabular-nums text-muted">
                {round.playerTotal}
              </span>
            )}
          </div>
          <div className="flex min-h-24 gap-2">
            {round?.playerHand.map((c, i) => (
              <PlayingCard key={`p-${i}-${c.rank}${c.suit}`} card={c} index={i} />
            ))}
            {!round && (
              <p className="self-center text-sm text-muted">
                Place a bet to deal.
              </p>
            )}
          </div>
        </section>

        {/* Outcome */}
        <div className="mt-6 h-16" role="status" aria-live="polite">
          <AnimatePresence mode="wait">
            {finished && round && (
              <motion.div
                key={round.roundId + round.status}
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ type: "spring", stiffness: 320, damping: 24 }}
                className="flex items-center justify-center gap-3"
              >
                <p
                  className={`text-xl font-semibold ${OUTCOME_COPY[round.status]?.tone}`}
                >
                  {OUTCOME_COPY[round.status]?.text}
                </p>
                {round.payout > 0 && (
                  // Chip-stack pulse on a paying result.
                  <motion.span
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: [0.6, 1.18, 1], opacity: 1 }}
                    transition={{ duration: 0.5, delay: 0.12 }}
                    className="rounded-full bg-gold-soft px-3 py-1 font-mono text-sm font-semibold tabular-nums text-gold-deep ring-1 ring-gold"
                  >
                    +{round.payout}
                  </motion.span>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {error && (
          <p className="mb-3 text-center text-sm font-medium text-red-700">
            {error}
          </p>
        )}

        {/* Controls */}
        {inHand ? (
          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => send({ action: "hit" })}
              className="rounded-xl border-2 border-stone-800 bg-surface px-4 py-3 text-sm font-semibold hover:bg-stone-50 disabled:opacity-45"
            >
              Hit
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => send({ action: "stand" })}
              className="rounded-xl border-2 border-stone-800 bg-surface px-4 py-3 text-sm font-semibold hover:bg-stone-50 disabled:opacity-45"
            >
              Stand
            </button>
            <button
              type="button"
              disabled={busy || !round.canDouble || balance < round.bet}
              onClick={() => send({ action: "double" })}
              title={
                !round.canDouble
                  ? "Double is only available on your first two cards"
                  : undefined
              }
              className="rounded-xl bg-gold px-4 py-3 text-sm font-semibold text-stone-900 hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Double
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <BetStepper
              bet={bet}
              setBet={setBet}
              balance={balance}
              min={MIN_BET}
              max={MAX_BET}
            />
            <button
              type="button"
              disabled={!canBet || busy}
              onClick={() => {
                setRound(null);
                send({ action: "start", bet });
              }}
              className="rounded-xl bg-gold px-6 py-3.5 text-base font-semibold text-stone-900 shadow-sm transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {busy ? "Dealing…" : `Deal for ${bet} coins`}
            </button>
            {bet > balance && (
              <p className="text-center text-sm text-red-700">
                Not enough coins — you have {balance}.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
