"use client";

import Link from "next/link";
import { forwardRef, useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Button with a pixel-dissolve hover fill.
 *
 * Differences from the original drop-in:
 * - Typed, and sizes itself to whatever box it's given instead of a hardcoded
 *   180×60; the pixel grid recomputes on resize via ResizeObserver.
 * - Pixels are React nodes rather than `innerHTML` + `document.createElement`,
 *   so they survive re-renders and don't leak between mounts.
 * - The per-pixel delays are memoised on the grid size, so a re-render doesn't
 *   reshuffle the animation mid-hover.
 * - Renders an `<a>` when given `href`, so links stay links.
 * - Styles live in globals.css (`.pixel-btn`) rather than a `<style>` tag
 *   duplicated into the DOM for every instance.
 */

const PIXEL_SIZE = 10;

type Variant = "primary" | "outline" | "ink";

type CommonProps = {
  children: React.ReactNode;
  /** Override the pixel fill. Leave unset — the variants are contrast-checked. */
  color?: string;
  variant?: Variant;
  className?: string;
};

/**
 * Each variant pins its own pixel colour, because the obvious defaults break:
 * gold pixels on the gold button are invisible, and white pixels under white
 * text erase the label. `invert` flips the label colour once the fill lands.
 */
const VARIANT_PIXELS: Record<Variant, { color: string; invert: boolean }> = {
  primary: { color: "#1c1917", invert: true },
  outline: { color: "#f0b429", invert: false },
  ink: { color: "#f0b429", invert: true },
};

type Props = CommonProps &
  (
    | ({ href: string } & Omit<React.ComponentPropsWithoutRef<typeof Link>, "href" | "color">)
    | ({ href?: undefined } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "color">)
  );

const VARIANTS: Record<Variant, string> = {
  primary: "bg-gold text-stone-900 border-gold-deep",
  outline: "bg-surface text-foreground border-stone-800",
  ink: "bg-stone-900 text-white border-stone-900",
};

/** Stable pseudo-random in [0, 0.5) — the per-pixel transition delay. */
function scatter(n: number) {
  const h = Math.sin(n * 12.9898) * 43758.5453;
  return (h - Math.floor(h)) * 0.5;
}

/** The pixels the hover fill is made of. */
function PixelOverlay({ color }: { color: string }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [grid, setGrid] = useState({ cols: 0, rows: 0 });

  // useId is stable across server and client, so it can seed the scatter.
  const id = useId();
  const seed = useMemo(() => {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973;
    return h;
  }, [id]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      setGrid({
        cols: Math.ceil(width / PIXEL_SIZE),
        rows: Math.ceil(height / PIXEL_SIZE),
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Deterministic rather than Math.random(): a random value computed during
  // render is impure, reshuffles on every re-render mid-hover, and would
  // mismatch between server and client. Seeded per button so no two dissolve
  // in the same order.
  const delays = useMemo(
    () =>
      Array.from({ length: grid.cols * grid.rows }, (_, i) =>
        scatter(i + seed).toFixed(3),
      ),
    [grid.cols, grid.rows, seed],
  );

  return (
    <span ref={ref} className="pixel-container" aria-hidden="true">
      {delays.map((delay, i) => (
        <span
          key={i}
          className="pixel"
          style={{
            left: `${(i % grid.cols) * PIXEL_SIZE}px`,
            top: `${Math.floor(i / grid.cols) * PIXEL_SIZE}px`,
            transitionDelay: `${delay}s`,
            background: color,
          }}
        />
      ))}
    </span>
  );
}

/**
 * Ref is forwarded so callers can focus the button — the unsaved-changes
 * dialog focuses its safe option on open.
 */
export const PixelButton = forwardRef<
  HTMLButtonElement | HTMLAnchorElement,
  Props
>(function PixelButton({ children, color, variant = "primary", className, ...rest }, ref) {
  const preset = VARIANT_PIXELS[variant];
  const classes = cn("pixel-btn", VARIANTS[variant], className);
  const inner = (
    <>
      <span className="pixel-label">{children}</span>
      <PixelOverlay color={color ?? preset.color} />
    </>
  );

  const shared = {
    className: classes,
    "data-variant": variant,
    "data-invert": preset.invert ? "true" : undefined,
  };

  if ("href" in rest && rest.href) {
    const { href, ...linkProps } = rest as { href: string } & Record<string, unknown>;
    return (
      <Link
        href={href}
        ref={ref as React.Ref<HTMLAnchorElement>}
        {...shared}
        {...linkProps}
      >
        {inner}
      </Link>
    );
  }

  return (
    <button
      ref={ref as React.Ref<HTMLButtonElement>}
      {...shared}
      {...(rest as React.ButtonHTMLAttributes<HTMLButtonElement>)}
    >
      {inner}
    </button>
  );
});

export default PixelButton;
