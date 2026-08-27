"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  GRID_COLS,
  GRID_ROWS,
  BLOCK_SIZE,
  CELL,
  priceFor,
} from "@/lib/game/constants";
import { useGridData, keyOf, type Bounds } from "./useGridData";

const WORLD_W = GRID_COLS * CELL;
const WORLD_H = GRID_ROWS * CELL;

const COLORS = {
  pageBg: "#f7f7f5",
  emptyFill: "#ffffff",
  emptyStroke: "#d8d8d2",
  gold: "#f0b429",
  goldStroke: "#a86e11",
  mineStroke: "#1c1917",
  hover: "#1f2933",
};

export type ClaimResult =
  | {
      ok: true;
      x: number;
      y: number;
      cost: number;
      outbid: boolean;
      balance: number;
      nextPrice: number;
    }
  | { ok: false; code: string; message: string };

export type Viewport = { x: number; y: number; w: number; h: number };

/** Imperative camera control, for the minimap and the "my squares" jump. */
export type GridHandle = {
  /** Centre the view on these block coordinates. */
  jumpTo: (x: number, y: number) => void;
};

type Props = {
  me: string | null;
  /** The player's chosen colour — their own squares are drawn in it. */
  myColor: string;
  onClaim: (x: number, y: number, expectedPrice: number) => Promise<ClaimResult>;
  onSelect?: (info: BlockInfo | null) => void;
  /** Fires as the camera moves, in block coordinates. */
  onViewport?: (v: Viewport) => void;
};

export type BlockInfo = {
  x: number;
  y: number;
  /** What it costs to take this square right now. */
  cost: number;
  owned: boolean;
  mine: boolean;
};

const GridCanvas = forwardRef<GridHandle, Props>(function GridCanvas(
  { me, myColor, onClaim, onSelect, onViewport },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  // Camera: world-space px of the viewport's top-left corner.
  const camRef = useRef({ x: 0, y: 0 });
  const sizeRef = useRef({ w: 0, h: 0 });
  const hoverRef = useRef<{ x: number; y: number } | null>(null);
  const dirtyRef = useRef(true);
  const rafRef = useRef<number | null>(null);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    camX: number;
    camY: number;
  } | null>(null);

  const grid = useGridData(me);
  const { blocks, version, requestBounds, syncSubscriptions, setLocal } = grid;
  const effectiveMe = grid.me ?? me;

  const [pending, setPending] = useState<string | null>(null);
  const [flash, setFlash] = useState<{ text: string; tone: "ok" | "err" } | null>(
    null,
  );

  const markDirty = () => {
    dirtyRef.current = true;
  };

  /* ---------------- viewport bookkeeping ---------------- */

  const visibleBounds = useCallback((): Bounds => {
    const { x, y } = camRef.current;
    const { w, h } = sizeRef.current;
    return {
      xMin: Math.max(0, Math.floor(x / CELL)),
      yMin: Math.max(0, Math.floor(y / CELL)),
      xMax: Math.min(GRID_COLS - 1, Math.ceil((x + w) / CELL)),
      yMax: Math.min(GRID_ROWS - 1, Math.ceil((y + h) / CELL)),
    };
  }, []);

  const afterCameraMove = useCallback(() => {
    markDirty();
    const b = visibleBounds();
    requestBounds(b);
    syncSubscriptions(b);
    onViewport?.({
      x: b.xMin,
      y: b.yMin,
      w: b.xMax - b.xMin + 1,
      h: b.yMax - b.yMin + 1,
    });
  }, [visibleBounds, requestBounds, syncSubscriptions, onViewport]);

  useImperativeHandle(
    ref,
    () => ({
      jumpTo(bx: number, by: number) {
        const { w, h } = sizeRef.current;
        camRef.current = {
          x: bx * CELL - w / 2,
          y: by * CELL - h / 2,
        };
        clampCam();
        afterCameraMove();
      },
    }),
    [afterCameraMove],
  );

  const clampCam = () => {
    const { w, h } = sizeRef.current;
    const c = camRef.current;
    c.x = Math.max(0, Math.min(c.x, Math.max(0, WORLD_W - w)));
    c.y = Math.max(0, Math.min(c.y, Math.max(0, WORLD_H - h)));
  };

  /* ---------------- drawing ---------------- */

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const { w, h } = sizeRef.current;
    const cam = camRef.current;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = COLORS.pageBg;
    ctx.fillRect(0, 0, w, h);

    // Viewport culling — only the blocks actually on screen, plus one ring.
    const x0 = Math.max(0, Math.floor(cam.x / CELL) - 1);
    const y0 = Math.max(0, Math.floor(cam.y / CELL) - 1);
    const x1 = Math.min(GRID_COLS - 1, Math.ceil((cam.x + w) / CELL) + 1);
    const y1 = Math.min(GRID_ROWS - 1, Math.ceil((cam.y + h) / CELL) + 1);

    const map = blocks.current;
    const hover = hoverRef.current;

    for (let gy = y0; gy <= y1; gy++) {
      const sy = Math.round(gy * CELL - cam.y);
      for (let gx = x0; gx <= x1; gx++) {
        const sx = Math.round(gx * CELL - cam.x);
        const owned = map.get(keyOf(gx, gy));

        if (!owned) {
          // Empty: white fill, dashed light border.
          ctx.fillStyle = COLORS.emptyFill;
          ctx.fillRect(sx, sy, BLOCK_SIZE, BLOCK_SIZE);
          ctx.strokeStyle = COLORS.emptyStroke;
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 2]);
          ctx.strokeRect(sx + 0.5, sy + 0.5, BLOCK_SIZE - 1, BLOCK_SIZE - 1);
          ctx.setLineDash([]);
        } else if (owned.o === effectiveMe) {
          // Yours: your own colour — otherwise picking a colour would be
          // pointless, since you'd never see it. The heavy dark border and
          // the corner notch are what mark it as yours, so the distinction
          // survives whatever colour you choose (and colour-blindness).
          ctx.fillStyle = myColor;
          ctx.fillRect(sx, sy, BLOCK_SIZE, BLOCK_SIZE);
          ctx.strokeStyle = COLORS.mineStroke;
          ctx.lineWidth = 2;
          ctx.strokeRect(sx + 1, sy + 1, BLOCK_SIZE - 2, BLOCK_SIZE - 2);
          ctx.fillStyle = COLORS.mineStroke;
          ctx.beginPath();
          ctx.moveTo(sx + BLOCK_SIZE - 7, sy + BLOCK_SIZE - 2);
          ctx.lineTo(sx + BLOCK_SIZE - 2, sy + BLOCK_SIZE - 2);
          ctx.lineTo(sx + BLOCK_SIZE - 2, sy + BLOCK_SIZE - 7);
          ctx.closePath();
          ctx.fill();
        } else {
          // Someone else's: their colour, solid fill, no notch.
          ctx.fillStyle = owned.c;
          ctx.fillRect(sx, sy, BLOCK_SIZE, BLOCK_SIZE);
          ctx.strokeStyle = "rgba(0,0,0,0.28)";
          ctx.lineWidth = 1;
          ctx.strokeRect(sx + 0.5, sy + 0.5, BLOCK_SIZE - 1, BLOCK_SIZE - 1);
        }

        if (hover && hover.x === gx && hover.y === gy) {
          ctx.strokeStyle = COLORS.hover;
          ctx.lineWidth = 2;
          ctx.strokeRect(sx - 1, sy - 1, BLOCK_SIZE + 2, BLOCK_SIZE + 2);
        }
      }
    }
  }, [blocks, effectiveMe, myColor]);

  /* ---------------- render loop (only when dirty) ---------------- */

  useEffect(() => {
    const tick = () => {
      if (dirtyRef.current) {
        dirtyRef.current = false;
        draw();
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [draw]);

  // Redraw whenever the block map changes (fetch or realtime event), or when
  // the player recolours — the loop only paints when something marks it
  // dirty, so a new `myColor` alone would never reach the canvas.
  useEffect(markDirty, [version, myColor]);

  /* ---------------- sizing ---------------- */

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      sizeRef.current = { w: rect.width, h: rect.height };
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      clampCam();
      afterCameraMove();
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [afterCameraMove]);

  // Start centred, so the first thing you see isn't the empty top-left corner.
  useEffect(() => {
    const { w, h } = sizeRef.current;
    camRef.current = {
      x: Math.max(0, (WORLD_W - w) / 2),
      y: Math.max(0, (WORLD_H - h) / 2),
    };
    afterCameraMove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------------- input ---------------- */

  const pointToBlock = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const wx = clientX - rect.left + camRef.current.x;
    const wy = clientY - rect.top + camRef.current.y;
    const gx = Math.floor(wx / CELL);
    const gy = Math.floor(wy / CELL);
    if (gx < 0 || gy < 0 || gx >= GRID_COLS || gy >= GRID_ROWS) return null;
    // Ignore the gutter between blocks.
    if (wx - gx * CELL > BLOCK_SIZE || wy - gy * CELL > BLOCK_SIZE) return null;
    return { x: gx, y: gy };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camRef.current.x += e.deltaX;
      camRef.current.y += e.deltaY;
      clampCam();
      afterCameraMove();
    };

    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [afterCameraMove]);

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      camX: camRef.current.x,
      camY: camRef.current.y,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (drag?.active) {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;
      camRef.current.x = drag.camX - dx;
      camRef.current.y = drag.camY - dy;
      clampCam();
      afterCameraMove();
      return;
    }

    const b = pointToBlock(e.clientX, e.clientY);
    const cur = hoverRef.current;
    if (b?.x !== cur?.x || b?.y !== cur?.y) {
      hoverRef.current = b;
      markDirty();
      if (onSelect) {
        if (!b) {
          onSelect(null);
        } else {
          const owner = blocks.current.get(keyOf(b.x, b.y));
          onSelect({
            x: b.x,
            y: b.y,
            owned: !!owner,
            mine: !!owner && owner.o === effectiveMe,
            cost: owner?.p ?? priceFor(0),
          });
        }
      }
    }
  };

  const endDrag = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    return drag;
  };

  const onPointerUp = async (e: React.PointerEvent) => {
    const drag = endDrag();
    if (!drag || drag.moved) return; // it was a pan, not a click

    const b = pointToBlock(e.clientX, e.clientY);
    if (!b) return;

    const k = keyOf(b.x, b.y);
    if (pending) return;
    const quoted = blocks.current.get(k)?.p ?? priceFor(0);
    setPending(k);
    const res = await onClaim(b.x, b.y, quoted);
    setPending(null);

    if (res.ok) {
      setLocal(b.x, b.y, effectiveMe ?? "me", COLORS.gold, res.nextPrice);
      // The pointer hasn't moved, so the readout would still advertise the
      // pre-claim price — refresh it to the new, higher one.
      onSelect?.({
        x: b.x,
        y: b.y,
        owned: true,
        mine: true,
        cost: res.nextPrice,
      });
      setFlash({
        text: res.outbid
          ? `Taken from its owner for ${res.cost} coins`
          : `Claimed for ${res.cost} coin`,
        tone: "ok",
      });
    } else {
      setFlash({ text: res.message, tone: "err" });
      // A lost race, or a price that moved under us, means our view of that
      // block is stale — refetch.
      if (res.code === "BEATEN_TO_IT" || res.code === "PRICE_CHANGED") {
        const bounds = visibleBounds();
        requestBounds(bounds);
      }
    }
    setTimeout(() => setFlash(null), 2600);
  };

  /* ---------------- keyboard panning (accessibility) ---------------- */

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? CELL * 10 : CELL;
    const map: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const delta = map[e.key];
    if (!delta) return;
    e.preventDefault();
    camRef.current.x += delta[0];
    camRef.current.y += delta[1];
    clampCam();
    afterCameraMove();
  };

  return (
    // `absolute inset-0`, not `h-full`: a percentage height here can fail to
    // resolve, and then the wrapper falls back to its content — the canvas —
    // whose height this component set from an earlier measurement. That
    // deadlocks the ResizeObserver, and the grid renders short forever.
    // The parent supplies `relative`.
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="application"
        aria-label="Pixel Siege territory grid. Drag to pan, click a block to claim it."
        className="block h-full w-full cursor-crosshair touch-none outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
      />

      {flash && (
        <div
          role="status"
          className={`pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full px-4 py-2 text-sm font-medium shadow-lg ring-1 ${
            flash.tone === "ok"
              ? "bg-white text-stone-900 ring-amber-300"
              : "bg-white text-red-700 ring-red-300"
          }`}
        >
          {flash.text}
        </div>
      )}
    </div>
  );
});

export default GridCanvas;
