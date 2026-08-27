"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import GridCanvas, {
  type BlockInfo,
  type GridHandle,
  type Viewport,
  type Tool,
} from "./GridCanvas";
import Minimap, { type Bucket } from "./Minimap";
import ColorPicker from "./ColorPicker";
import DraftBar from "./DraftBar";
import UnsavedDialog from "./UnsavedDialog";
import { useDraft } from "./useDraft";
import { useGridData } from "./useGridData";
import { useBalance } from "@/components/shell/BalanceProvider";
import { colorForUserId, TOTAL_BLOCKS } from "@/lib/game/constants";

type Hover = BlockInfo | null;

function readout(h: Hover) {
  if (!h) return "drag to paint · shift-drag to pan";
  const at = `(${h.x}, ${h.y})`;
  if (h.mine) return `${at} · yours · free to repaint`;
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
  const { setBalance, balance } = useBalance();
  const gridRef = useRef<GridHandle>(null);

  const grid = useGridData(me);
  const draft = useDraft(grid.blocks, grid.me ?? me);

  const [hover, setHover] = useState<Hover>(null);
  const [viewport, setViewport] = useState<Viewport | null>(null);
  const [buckets, setBuckets] = useState<Bucket[]>([]);
  const [mine, setMine] = useState<{ x: number; y: number }[]>([]);
  const [tool, setTool] = useState<Tool>("paint");
  const [paintColor, setPaintColor] = useState(
    initialColor ?? (me ? colorForUserId(me) : "#f0b429"),
  );
  const [committing, setCommitting] = useState(false);
  const [flash, setFlash] = useState<{ text: string; tone: "ok" | "err" } | null>(
    null,
  );
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const mineCursor = useRef(0);

  const dirty = draft.size > 0;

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
    const ac = new AbortController();
    // Every setState in loadOverview runs after an await, so nothing is set
    // synchronously here — the rule can't see through the async call.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadOverview(ac.signal);
    return () => ac.abort();
  }, [loadOverview]);

  /* -------- unsaved-work guards -------- */

  // Covers tab close, reload and external navigation. The browser shows its
  // own wording here; the in-app dialog handles everything we control.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  // In-app links bypass beforeunload entirely, so intercept them here and
  // route the decision through our own dialog.
  useEffect(() => {
    if (!dirty) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey) return;
      const anchor = (e.target as HTMLElement)?.closest?.("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/") || href === "/grid") return;
      if (anchor.getAttribute("target") === "_blank") return;
      e.preventDefault();
      setLeaveTo(href);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [dirty]);

  /* -------- commit -------- */

  const commit = async () => {
    if (committing || draft.size === 0) return;
    setCommitting(true);
    setFlash(null);
    try {
      const squares = [...draft.draft.values()];
      const res = await fetch("/api/blocks/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ squares, expectedTotal: draft.cost.total }),
      });
      const json = await res.json();

      if (!res.ok) {
        setFlash({
          text: json.message ?? "Could not place that drawing.",
          tone: "err",
        });
        // Prices moved or someone got in first — refresh what we know so the
        // quoted total matches reality on the next attempt.
        if (json.error === "PRICE_CHANGED" || json.error === "BEATEN_TO_IT") {
          grid.invalidate();
        }
        return;
      }

      for (const sq of json.squares as {
        x: number;
        y: number;
        c: string;
        p: number;
      }[]) {
        grid.setLocal(sq.x, sq.y, grid.me ?? me ?? "me", sq.c, sq.p);
      }
      setBalance(json.balance);
      draft.clear();
      void loadOverview();
      setFlash({
        text:
          json.total > 0
            ? `${squares.length} squares placed for ${json.total} coins`
            : `${squares.length} squares repainted`,
        tone: "ok",
      });
    } catch {
      setFlash({ text: "Network error — nothing was charged.", tone: "err" });
    } finally {
      setCommitting(false);
      setTimeout(() => setFlash(null), 3500);
    }
  };

  const jumpToMine = () => {
    if (mine.length === 0) return;
    const target = mine[mineCursor.current % mine.length];
    mineCursor.current += 1;
    gridRef.current?.jumpTo(target.x, target.y);
  };

  const affordable = draft.cost.total <= balance;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface px-4 py-2 text-sm">
        {me ? (
          <>
            <ColorPicker value={paintColor} onChange={setPaintColor} />

            <div
              role="group"
              aria-label="Tool"
              className="flex overflow-hidden rounded-lg border border-line"
            >
              {(
                [
                  ["paint", "Paint"],
                  ["erase", "Erase"],
                  ["pan", "Pan"],
                ] as [Tool, string][]
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTool(value)}
                  aria-pressed={tool === value}
                  className={`px-3 py-1.5 text-xs font-semibold transition ${
                    tool === value
                      ? "bg-gold-soft text-foreground"
                      : "bg-surface text-muted hover:bg-stone-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={jumpToMine}
              disabled={mine.length === 0}
              className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold transition hover:border-gold-deep hover:bg-gold-soft disabled:cursor-not-allowed disabled:opacity-45"
            >
              {mine.length === 0
                ? "No squares yet"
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
          tool={tool}
          draft={draft.draft}
          onPaint={(x, y) => draft.paint(x, y, paintColor)}
          onErase={draft.erase}
          onStrokeStart={draft.beginStroke}
          onStrokeEnd={draft.endStroke}
          onSelect={setHover}
          onViewport={setViewport}
          gridData={grid}
        />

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

        {flash && (
          <div
            role="status"
            className={`pointer-events-none absolute bottom-24 left-1/2 z-20 -translate-x-1/2 rounded-full px-4 py-2 text-sm font-medium shadow-lg ring-1 ${
              flash.tone === "ok"
                ? "bg-white text-stone-900 ring-amber-300"
                : "bg-white text-red-700 ring-red-300"
            }`}
          >
            {flash.text}
          </div>
        )}

        {me && dirty && (
          <DraftBar
            count={draft.size}
            cost={draft.cost}
            balance={balance}
            affordable={affordable}
            canUndo={draft.canUndo}
            atLimit={draft.atLimit}
            committing={committing}
            onUndo={draft.undo}
            onClear={draft.clear}
            onCommit={commit}
          />
        )}
      </div>

      <UnsavedDialog
        open={leaveTo !== null}
        count={draft.size}
        onStay={() => setLeaveTo(null)}
        onDiscard={() => {
          const to = leaveTo;
          draft.clear();
          setLeaveTo(null);
          if (to) router.push(to);
        }}
      />
    </div>
  );
}
