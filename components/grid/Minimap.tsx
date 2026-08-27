"use client";

import { useEffect, useRef } from "react";
import {
  GRID_COLS,
  GRID_ROWS,
  MINIMAP_BUCKET,
  MINIMAP_COLS,
  MINIMAP_ROWS,
} from "@/lib/game/constants";

export type Bucket = { x: number; y: number; n: number; mine: number; c: string };

/** On-screen size. 2px per bucket keeps the whole 400×250 board small. */
const SCALE = 4;
const W = MINIMAP_COLS * SCALE;
const H = MINIMAP_ROWS * SCALE;

type Props = {
  buckets: Bucket[];
  /** Camera viewport in world block coordinates. */
  view: { x: number; y: number; w: number; h: number } | null;
  /** Jump the camera so these block coords sit at the centre. */
  onJump: (x: number, y: number) => void;
};

export default function Minimap({ buckets, view, onJump }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    const full = MINIMAP_BUCKET * MINIMAP_BUCKET;
    for (const b of buckets) {
      // Denser buckets read stronger, so the map shows where the board is
      // actually contested rather than flat blobs of colour.
      const density = Math.min(1, b.n / full);
      ctx.globalAlpha = 0.35 + density * 0.65;
      ctx.fillStyle = b.c;
      ctx.fillRect(b.x * SCALE, b.y * SCALE, SCALE, SCALE);
      ctx.globalAlpha = 1;

      // Anything of yours gets a gold pip, so you can find yourself at a
      // glance even inside someone else's territory.
      if (b.mine > 0) {
        ctx.fillStyle = "#f0b429";
        ctx.fillRect(b.x * SCALE, b.y * SCALE, SCALE, SCALE);
        ctx.strokeStyle = "#5c3d06";
        ctx.lineWidth = 1;
        ctx.strokeRect(b.x * SCALE + 0.5, b.y * SCALE + 0.5, SCALE - 1, SCALE - 1);
      }
    }

    // Viewport rectangle.
    if (view) {
      const rx = (view.x / GRID_COLS) * W;
      const ry = (view.y / GRID_ROWS) * H;
      const rw = Math.max(3, (view.w / GRID_COLS) * W);
      const rh = Math.max(3, (view.h / GRID_ROWS) * H);
      ctx.strokeStyle = "#1c1917";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rx + 0.75, ry + 0.75, rw, rh);
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 1;
      ctx.strokeRect(rx + 1.75, ry + 1.75, rw - 2, rh - 2);
    }
  }, [buckets, view]);

  const jumpFromEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const fx = (e.clientX - rect.left) / rect.width;
    const fy = (e.clientY - rect.top) / rect.height;
    onJump(
      Math.round(fx * GRID_COLS),
      Math.round(fy * GRID_ROWS),
    );
  };

  return (
    <div className="pointer-events-auto overflow-hidden rounded-lg border-2 border-stone-800 bg-surface shadow-lg">
      <canvas
        ref={canvasRef}
        onPointerDown={jumpFromEvent}
        onPointerMove={(e) => {
          // Drag-scrub across the map.
          if (e.buttons === 1) jumpFromEvent(e);
        }}
        className="block cursor-pointer touch-none"
        role="img"
        aria-label="Minimap of the whole board. Click to jump the view."
      />
    </div>
  );
}
