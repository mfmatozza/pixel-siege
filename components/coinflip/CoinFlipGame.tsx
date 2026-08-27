"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import CoinFace from "./PixelCoin";
import { useBalance } from "@/components/shell/BalanceProvider";
import { MIN_BET, MAX_BET, COINFLIP_MULTIPLIER } from "@/lib/game/constants";
import BetStepper from "@/components/shell/BetStepper";

type Side = "heads" | "tails";

/**
 * Peak of the toss, in px. The stage is h-72 (288px) and the coin rests
 * 16px up at 112px tall, so anything above ~160 would escape the stage and
 * paint over the header. Keep these two in step.
 */
const ARC_HEIGHT = 148;

type Outcome = {
  outcome: Side;
  won: boolean;
  payout: number;
  balance: number;
};

export default function CoinFlipGame() {
  const coinRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const spinRef = useRef(0); // accumulated rotationY, kept across tosses

  const { balance, setBalance } = useBalance();
  const [bet, setBet] = useState(10);
  const [call, setCall] = useState<Side>("heads");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Outcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Rest the coin on the face it last landed on.
  useEffect(() => {
    gsap.set(coinRef.current, { rotateY: 0, rotateX: 0, y: 0 });
  }, []);

  const toss = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setResult(null);

    let data: Outcome;
    try {
      const res = await fetch("/api/coinflip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bet, call }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.message ?? "Could not place that bet.");
        setBusy(false);
        return;
      }
      data = json;
    } catch {
      setError("Network error — the bet was not placed.");
      setBusy(false);
      return;
    }

    // The outcome is already decided server-side. The animation just has to
    // land on it: rotationY ends on a multiple of 360 for heads, offset by
    // 180 for tails.
    const spins = 5;
    const target =
      spinRef.current +
      spins * 360 +
      ((data.outcome === "tails" ? 180 : 0) - (spinRef.current % 360));
    spinRef.current = target;

    const tl = gsap.timeline({
      onComplete: () => {
        setResult(data);
        setBalance(data.balance);
        setBusy(false);
      },
    });

    // Parabolic arc: rise, fall, land. The spin runs across the whole flight
    // so the coin is still tumbling as it comes down.
    tl.to(coinRef.current, {
      y: -ARC_HEIGHT,
      duration: 0.5,
      ease: "power2.out",
    })
      .to(
        coinRef.current,
        { y: 0, duration: 0.55, ease: "power2.in" },
        ">",
      )
      .to(
        coinRef.current,
        { rotateY: target, duration: 1.05, ease: "none" },
        0,
      )
      // A little X-axis wobble so it reads as a 3D object tumbling, not a
      // flat card spinning on the spot.
      .to(
        coinRef.current,
        { rotateX: 22, duration: 0.52, ease: "sine.inOut" },
        0,
      )
      .to(
        coinRef.current,
        { rotateX: 0, duration: 0.53, ease: "sine.inOut" },
        0.52,
      )
      // Shadow tightens as the coin rises, spreads as it lands.
      .to(
        shadowRef.current,
        { scale: 0.55, opacity: 0.18, duration: 0.5, ease: "power2.out" },
        0,
      )
      .to(
        shadowRef.current,
        { scale: 1, opacity: 0.32, duration: 0.55, ease: "power2.in" },
        0.5,
      )
      // Squash and settle.
      .to(coinRef.current, {
        scaleX: 1.18,
        scaleY: 0.78,
        duration: 0.08,
        ease: "power2.out",
      })
      .to(coinRef.current, {
        scaleX: 1,
        scaleY: 1,
        duration: 0.5,
        ease: "elastic.out(1, 0.4)",
      });
  };

  const canBet = bet >= MIN_BET && bet <= MAX_BET && bet <= balance;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-4 px-6 py-6">
      <header className="text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Coin Flip</h1>
        <p className="mt-1 text-sm text-muted">
          Call it right and take {COINFLIP_MULTIPLIER}× your stake.
        </p>
      </header>

      {/* Stage. Tall enough to contain the full arc (see ARC_HEIGHT) so the
          coin never flies out over the header. */}
      <div className="relative flex h-72 w-full items-end justify-center">
        <div
          ref={shadowRef}
          className="absolute bottom-3 h-3 w-20 rounded-[50%] bg-stone-900/30 blur-sm"
        />
        <div className="absolute bottom-4" style={{ perspective: "900px" }}>
          <div
            ref={coinRef}
            className="relative h-28 w-28"
            style={{ transformStyle: "preserve-3d" }}
          >
            <div
              className="absolute inset-0 grid place-items-center"
              style={{ backfaceVisibility: "hidden" }}
            >
              <CoinFace side="heads" size={112} />
            </div>
            <div
              className="absolute inset-0 grid place-items-center"
              style={{
                backfaceVisibility: "hidden",
                transform: "rotateY(180deg)",
              }}
            >
              <CoinFace side="tails" size={112} />
            </div>
          </div>
        </div>
      </div>

      {/* Result */}
      <div className="h-12 text-center" role="status" aria-live="polite">
        {result && (
          <div>
            <p className="text-lg font-semibold">
              {result.outcome === "heads" ? "Heads" : "Tails"} —{" "}
              {result.won ? (
                <span className="text-emerald-700">
                  you win {result.payout} coins
                </span>
              ) : (
                <span className="text-red-700">you lose {bet}</span>
              )}
            </p>
          </div>
        )}
        {error && <p className="text-sm font-medium text-red-700">{error}</p>}
      </div>

      {/* Controls */}
      <div className="w-full rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <fieldset disabled={busy} className="flex flex-col gap-5">
          <div>
            <legend className="sr-only">Your call</legend>
            <p className="mb-2 text-sm font-medium text-muted">Your call</p>
            <div className="grid grid-cols-2 gap-3">
              {(["heads", "tails"] as Side[]).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => setCall(side)}
                  aria-pressed={call === side}
                  className={`flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-semibold capitalize transition ${
                    call === side
                      ? "border-gold-deep bg-gold-soft text-foreground"
                      : "border-line bg-surface text-muted hover:border-stone-300"
                  }`}
                >
                  <CoinFace side={side} size={24} />
                  {side}
                </button>
              ))}
            </div>
          </div>

          <BetStepper
            bet={bet}
            setBet={setBet}
            balance={balance}
            min={MIN_BET}
            max={MAX_BET}
          />

          <button
            type="button"
            onClick={toss}
            disabled={!canBet || busy}
            className="rounded-xl bg-gold px-6 py-3.5 text-base font-semibold text-stone-900 shadow-sm transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy ? "Flipping…" : `Flip for ${bet} coins`}
          </button>

          {bet > balance && (
            <p className="text-center text-sm text-red-700">
              Not enough coins — you have {balance}.
            </p>
          )}
        </fieldset>
      </div>
    </div>
  );
}
