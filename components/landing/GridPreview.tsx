"use client";

import { useEffect, useRef, useState } from "react";
import PixelButton from "@/components/ui/pixel-button";
import { GRID_COLS, GRID_ROWS, TOTAL_BLOCKS } from "@/lib/game/constants";

/**
 * A read-only window onto the real board. Fetches one bounding box and drifts
 * slowly sideways, so the landing page shows actual claimed territory rather
 * than a mockup. Interaction lives on /grid.
 */

const CELL = 14;
const BLOCK = 13;
/**
 * Blocks fetched. Wider than the viewport so the drift has somewhere to go,
 * and capped at the server's 200-per-axis limit.
 */
const SPAN_X = 200;
const SPAN_Y = 56;
const DRIFT_PX_PER_SEC = 9;

type Owned = { o: string; c: string };

export default function GridPreview() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const blocksRef = useRef<Map<string, Owned>>(new Map());
  const originRef = useRef({ x: 0, y: 0 });
  const [claimed, setClaimed] = useState<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf: number | null = null;
    let running = true;
    let cancelled = false;
    let w = 0;
    let h = 0;
    let offset = 0;
    let last = 0;

    // A region toward the middle of the board, where the seeded blobs live.
    const xMin = Math.floor((GRID_COLS - SPAN_X) / 2);
    const yMin = Math.floor((GRID_ROWS - SPAN_Y) / 2);
    originRef.current = { x: xMin, y: yMin };

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      w = rect.width;
      h = rect.height;
      if (!w || !h) return;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const cols = Math.ceil(w / CELL) + 2;
      const rows = Math.ceil(h / CELL) + 2;
      const shift = Math.floor(offset / CELL);
      const sub = offset % CELL;

      for (let ry = 0; ry < rows; ry++) {
        for (let rx = 0; rx < cols; rx++) {
          const gx = originRef.current.x + rx + shift;
          const gy = originRef.current.y + ry;
          const sx = Math.round(rx * CELL - sub);
          const sy = Math.round(ry * CELL);
          const owned = blocksRef.current.get(`${gx},${gy}`);

          if (owned) {
            ctx.fillStyle = owned.c;
            ctx.fillRect(sx, sy, BLOCK, BLOCK);
            ctx.strokeStyle = "rgba(0,0,0,0.25)";
            ctx.lineWidth = 1;
            ctx.strokeRect(sx + 0.5, sy + 0.5, BLOCK - 1, BLOCK - 1);
          } else {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(sx, sy, BLOCK, BLOCK);
            ctx.strokeStyle = "#e4e2dd";
            ctx.lineWidth = 1;
            ctx.strokeRect(sx + 0.5, sy + 0.5, BLOCK - 1, BLOCK - 1);
          }
        }
      }
    };

    const tick = (t: number) => {
      if (running) {
        if (last) offset += ((t - last) / 1000) * DRIFT_PX_PER_SEC;
        last = t;
        // Wrap before the fetched window runs out.
        if (offset > (SPAN_X - 40) * CELL) offset = 0;
        draw();
      } else {
        last = t;
      }
      raf = requestAnimationFrame(tick);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    const io = new IntersectionObserver(([e]) => (running = e.isIntersecting), {
      threshold: 0,
    });
    io.observe(wrap);

    fetch(
      `/api/blocks?xMin=${xMin}&xMax=${xMin + SPAN_X - 1}&yMin=${yMin}&yMax=${yMin + SPAN_Y - 1}`,
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const rows = data.blocks as { x: number; y: number; o: string; c: string }[];
        for (const b of rows) {
          blocksRef.current.set(`${b.x},${b.y}`, { o: b.o, c: b.c });
        }
        setClaimed(rows.length);

        // The board is only a few percent claimed, so a window placed by
        // arithmetic usually frames empty space. Slide down the fetched
        // region and start on the densest band of rows instead.
        if (rows.length > 0 && h > 0) {
          const visibleRows = Math.ceil(h / CELL);
          const perRow = new Array<number>(SPAN_Y).fill(0);
          for (const b of rows) {
            const r = b.y - yMin;
            if (r >= 0 && r < SPAN_Y) perRow[r] += 1;
          }
          let best = 0;
          let bestScore = -1;
          for (let start = 0; start + visibleRows <= SPAN_Y; start++) {
            let score = 0;
            for (let r = start; r < start + visibleRows; r++) score += perRow[r];
            if (score > bestScore) {
              bestScore = score;
              best = start;
            }
          }
          originRef.current = { x: xMin, y: yMin + best };
        }

        draw();
      })
      .catch(() => {});

    if (reduced) {
      draw();
    } else {
      raf = requestAnimationFrame(tick);
    }

    return () => {
      cancelled = true;
      ro.disconnect();
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section
      aria-labelledby="preview-heading"
      className="relative border-y border-line bg-surface"
    >
      <div className="mx-auto max-w-6xl px-6 pt-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-deep">
              Live board
            </p>
            <h2
              id="preview-heading"
              className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              This is happening right now
            </h2>
            <p className="mt-2 max-w-xl text-sm text-muted">
              {claimed === 0 ? (
                <>
                  Nobody has claimed anything yet. The whole{" "}
                  {TOTAL_BLOCKS.toLocaleString()}-block board is sitting there
                  empty — first square costs one coin.
                </>
              ) : (
                <>
                  A real slice of the {TOTAL_BLOCKS.toLocaleString()}-block grid
                  — every coloured square belongs to someone who paid for it.
                  {claimed !== null && (
                    <>
                      {" "}
                      {claimed.toLocaleString()} of them are in this window
                      alone.
                    </>
                  )}
                </>
              )}
            </p>
          </div>
          <PixelButton href="/grid" variant="primary">
            Open the grid
          </PixelButton>
        </div>
      </div>

      <div
        ref={wrapRef}
        className="relative mt-8 h-[280px] w-full overflow-hidden sm:h-[340px]"
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          role="img"
          aria-label="A drifting view of claimed blocks on the Pixel Siege grid"
        />
        {/* Fade the edges so the slice reads as a window, not a boundary. */}
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,var(--surface)_0%,transparent_12%,transparent_88%,var(--surface)_100%)]" />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,transparent_78%,var(--surface)_100%)]" />
      </div>
    </section>
  );
}
