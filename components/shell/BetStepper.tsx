"use client";

const QUICK = [5, 25, 100];

export default function BetStepper({
  bet,
  setBet,
  balance,
  min,
  max,
  label = "Bet",
}: {
  bet: number;
  setBet: (n: number) => void;
  balance: number;
  min: number;
  max: number;
  label?: string;
}) {
  const clamp = (n: number) => Math.max(min, Math.min(max, Math.trunc(n) || min));

  return (
    <div>
      <label
        htmlFor="bet-input"
        className="mb-2 block text-sm font-medium text-muted"
      >
        {label}
      </label>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setBet(clamp(bet - 5))}
          aria-label="Decrease bet by 5"
          className="h-11 w-11 rounded-lg border border-line bg-surface text-lg font-semibold text-muted hover:bg-stone-50"
        >
          −
        </button>
        <input
          id="bet-input"
          type="number"
          inputMode="numeric"
          value={bet}
          min={min}
          max={max}
          onChange={(e) => setBet(clamp(Number(e.target.value)))}
          className="h-11 w-full rounded-lg border border-line bg-surface px-3 text-center font-mono text-lg tabular-nums focus:border-gold-deep focus:outline-none"
        />
        <button
          type="button"
          onClick={() => setBet(clamp(bet + 5))}
          aria-label="Increase bet by 5"
          className="h-11 w-11 rounded-lg border border-line bg-surface text-lg font-semibold text-muted hover:bg-stone-50"
        >
          +
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {QUICK.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setBet(clamp(n))}
            className="rounded-md border border-line px-2.5 py-1 text-xs font-medium text-muted hover:bg-stone-50"
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setBet(clamp(Math.min(balance, max)))}
          disabled={balance < min}
          className="rounded-md border border-line px-2.5 py-1 text-xs font-medium text-muted hover:bg-stone-50 disabled:opacity-40"
        >
          Max
        </button>
      </div>
    </div>
  );
}
