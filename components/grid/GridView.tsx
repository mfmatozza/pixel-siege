"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import GridCanvas, {
  type ClaimResult,
  type BlockInfo,
  type GridHandle,
  type Viewport,
} from "./GridCanvas";
import Minimap, { type Bucket } from "./Minimap";
import ColorPicker from "./ColorPicker";
import { useBalance } from "@/components/shell/BalanceProvider";
import { colorForUserId, TOTAL_BLOCKS } from "@/lib/game/constants";

type Hover = BlockInfo | null;

function readout(h: Hover) {
  if (!h) return "drag to pan · click to claim";
  const at = `(${h.x}, ${h.y})`;
  if (h.mine) return `${at} · yours`;
  return h.owned ? `${at} · held · ${h.cost} to take` : `${at} · free · ${h.cost}`;
}

export default function GridView({
  me,
  initialColor,
}: {
  me: string | null;
  initialColor: string | null;
}) {
  const router = useRouter();
  const { setBalance } = useBalance();
  const gridRef = useRef<GridHandle>(null);

  const [hover, setHover] = useState<Hover>(null);
  const [viewport, setViewport] = useState<Viewport | null>(null);
  const [buckets, setBuckets] = useState<Bucket[]>([]);
  const [mine, setMine] = useState<{ x: number; y: number }[]>([]);
  const [myColor, setMyColor] = useState(
    initialColor ?? (me ? colorForUserId(me) : "#f0b429"),
  );
  // Which of my squares the jump button will land on next.
  const mineCursor = useRef(0);

  const loadOverview = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch("/api/blocks/overview", { signal });
      if (!res.ok || signal?.aborted) return;
      const data = await res.json();
      if (signal?.aborted) return;
      setBuckets(data.buckets ?? []);
      setMine(data.mine ?? []);
    } catch {
      // The minimap is a convenience; a failed load shouldn't break the board.
    }
  }, []);

  useEffect(() => {
    // Aborted on unmount so the response can't land on a dead component.
    const ac = new AbortController();
    // The lint rule can't see through the async call: every setState inside
    // loadOverview happens after an await, so nothing is set synchronously
    // here. Fetching on mount is exactly what this effect is for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadOverview(ac.signal);
    return () => ac.abort();
  }, [loadOverview]);

  const onClaim = useCallback(
    async (x: number, y: number, expectedPrice: number): Promise<ClaimResult> => {
      if (!me) {
        router.push("/signin?next=/grid");
        return {
          ok: false,
          code: "UNAUTHENTICATED",
          message: "Sign in to claim squares.",
        };
      }
      try {
        const res = await fetch("/api/blocks/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ x, y, expectedPrice }),
        });
        const json = await res.json();
        if (!res.ok) {
          return {
            ok: false,
            code: json.error ?? "INTERNAL",
            message: json.message ?? "Could not claim that square.",
          };
        }
        setBalance(json.balance);
        // Keep the minimap and the jump list honest after a claim.
        void loadOverview();
        return {
          ok: true,
          x,
          y,
          cost: json.cost,
          outbid: json.outbid,
          balance: json.balance,
          nextPrice: json.nextPrice,
        };
      } catch {
        return { ok: false, code: "NETWORK", message: "Network error." };
      }
    },
    [me, router, setBalance, loadOverview],
  );

  const jumpToMine = () => {
    if (mine.length === 0) return;
    const target = mine[mineCursor.current % mine.length];
    mineCursor.current += 1;
    gridRef.current?.jumpTo(target.x, target.y);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface px-4 py-2 text-sm">
        {me ? (
          <>
            <ColorPicker value={myColor} onChange={setMyColor} />
            <button
              type="button"
              onClick={jumpToMine}
              disabled={mine.length === 0}
              className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold transition hover:border-gold-deep hover:bg-gold-soft disabled:cursor-not-allowed disabled:opacity-45"
            >
              {mine.length === 0
                ? "No squares yet"
                : mine.length === 1
                  ? "Go to my square"
                  : `Go to my squares (${mine.length})`}
            </button>
          </>
        ) : (
          <p className="text-muted">
            <strong className="font-semibold text-foreground">
              {TOTAL_BLOCKS.toLocaleString()}
            </strong>{" "}
            squares. Sign in to take one.
          </p>
        )}

        <p className="ml-auto font-mono text-xs tabular-nums text-muted">
          {readout(hover)}
        </p>
      </div>

      <div className="relative min-h-0 flex-1">
        <GridCanvas
          ref={gridRef}
          me={me}
          myColor={myColor}
          onClaim={onClaim}
          onSelect={setHover}
          onViewport={setViewport}
        />

        {/* Minimap floats over the board, top right. */}
        {/* Scaled down on narrow screens — at full size it eats half a phone. */}
        <div className="pointer-events-none absolute right-2 top-2 z-10 flex origin-top-right scale-[0.62] flex-col items-end gap-1.5 sm:right-3 sm:top-3 sm:scale-100">
          <Minimap
            buckets={buckets}
            view={viewport}
            onJump={(x, y) => gridRef.current?.jumpTo(x, y)}
          />
          <span className="pointer-events-none hidden rounded bg-surface/90 px-1.5 py-0.5 font-mono text-[0.6rem] uppercase tracking-wide text-muted shadow-sm sm:block">
            whole board · click to jump
          </span>
        </div>
      </div>
    </div>
  );
}
