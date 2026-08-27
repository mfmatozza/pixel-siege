"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import {
  GRID_COLS,
  GRID_ROWS,
  BLOCK_SIZE,
  CELL,
  priceFor,
} from "@/lib/game/constants";
import { keyOf, type Bounds, type GridData } from "./useGridData";

const WORLD_W = GRID_COLS * CELL;
const WORLD_H = GRID_ROWS * CELL;

const COLORS = {
  pageBg: "#f7f7f5",
  emptyFill: "#ffffff",
  emptyStroke: "#d8d8d2",
  gold: "#f0b429",
  goldStroke: "#a86e11",
  mineStroke: "#1c1917",
  draftStroke: "#1c1917",
  hover: "#1f2933",
};

export type Viewport = { x: number; y: number; w: number; h: number };

/** Imperative camera control, for the minimap and the "my squares" jump. */
export type GridHandle = {
  /** Centre the view on these block coordinates. */
  jumpTo: (x: number, y: number) => void;
};

export type Tool = "paint" | "erase" | "pan";

type Props = {
  me: string | null;
  tool: Tool;
  /** Uncommitted squares, drawn as pending on top of the board. */
  draft: ReadonlyMap<string, { x: number; y: number; color: string }>;
  onPaint: (x: number, y: number) => void;
  onErase: (x: number, y: number) => void;
  onStrokeStart: () => void;
  onStrokeEnd: () => void;
  onSelect?: (info: BlockInfo | null) => void;
  /** Fires as the camera moves, in block coordinates. */
  onViewport?: (v: Viewport) => void;
  /**
   * Board state, owned by the parent — the commit flow needs to read and
   * patch the same map the canvas draws from.
   */
  gridData: GridData;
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
  {
    me,
    tool,
    draft,
    onPaint,
    onErase,
    onStrokeStart,
    onStrokeEnd,
    onSelect,
    onViewport,
    gridData,
  },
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

  const { blocks, version, requestBounds, syncSubscriptions } = gridData;
  const effectiveMe = gridData.me ?? me;

  // Tracks the cell the current drag has already touched, so a single stroke
  // doesn't re-apply to the same square on every pointermove.
  const strokeCellRef = useRef<string | null>(null);
  const paintingRef = useRef(false);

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
          // Every square carries its own colour, so a player can paint
          // different squares differently. The heavy dark border and corner
          // notch are what mark it as yours — that survives any colour choice
          // and works without colour vision.
          ctx.fillStyle = owned.c;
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

        // Pending paint sits on top of whatever is committed, with a dashed
        // dark outline so it never reads as already-bought.
        const pending = draft.get(keyOf(gx, gy));
        if (pending) {
          ctx.fillStyle = pending.color;
          ctx.fillRect(sx, sy, BLOCK_SIZE, BLOCK_SIZE);
          ctx.strokeStyle = COLORS.draftStroke;
          ctx.lineWidth = 2;
          ctx.setLineDash([3, 2]);
          ctx.strokeRect(sx + 1, sy + 1, BLOCK_SIZE - 2, BLOCK_SIZE - 2);
          ctx.setLineDash([]);
        }

        if (hover && hover.x === gx && hover.y === gy) {
          ctx.strokeStyle = COLORS.hover;
          ctx.lineWidth = 2;
          ctx.strokeRect(sx - 1, sy - 1, BLOCK_SIZE + 2, BLOCK_SIZE + 2);
        }
      }
    }
  }, [blocks, effectiveMe, draft]);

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
  // The draft Map is replaced on every edit, so its identity is the signal.
  useEffect(markDirty, [version, draft]);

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

  /** Applies the active tool to a cell, once per cell per stroke. */
  const applyAt = (clientX: number, clientY: number) => {
    const b = pointToBlock(clientX, clientY);
    if (!b) return;
    const key = keyOf(b.x, b.y);
    if (strokeCellRef.current === key) return;
    strokeCellRef.current = key;
    if (tool === "erase") onErase(b.x, b.y);
    else onPaint(b.x, b.y);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);

    // Middle mouse, space-drag and the pan tool always pan; otherwise the
    // left button paints and panning moves to the minimap and arrow keys.
    const wantsPan = tool === "pan" || e.button === 1 || e.shiftKey;

    if (wantsPan) {
      dragRef.current = {
        active: true,
        moved: false,
        startX: e.clientX,
        startY: e.clientY,
        camX: camRef.current.x,
        camY: camRef.current.y,
      };
      return;
    }

    paintingRef.current = true;
    strokeCellRef.current = null;
    onStrokeStart();
    applyAt(e.clientX, e.clientY);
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

    if (paintingRef.current) {
      applyAt(e.clientX, e.clientY);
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

  const finishPointer = () => {
    dragRef.current = null;
    if (paintingRef.current) {
      paintingRef.current = false;
      strokeCellRef.current = null;
      onStrokeEnd();
    }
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
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onKeyDown={onKeyDown}
      />

    </div>
  );
});

export default GridCanvas;
