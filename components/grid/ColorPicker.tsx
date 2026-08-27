"use client";

import { useEffect, useRef, useState } from "react";
import { OWNER_COLORS } from "@/lib/game/constants";

/**
 * The colour the next claim or repaint is painted in — squares carry their own
 * colour, so this is a brush, not an identity.
 *
 * Palette-only, deliberately: a free-form picker would let someone choose the
 * white of an empty square and paint themselves invisible.
 */
export default function ColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (color: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = async (color: string) => {
    if (color === value) {
      setOpen(false);
      return;
    }
    const previous = value;
    setSaving(color);
    setError(false);
    // Optimistic: the board recolours immediately, and rolls back if the
    // write fails.
    onChange(color);
    try {
      const res = await fetch("/api/me/color", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ color }),
      });
      if (!res.ok) {
        onChange(previous);
        setError(true);
      } else {
        setOpen(false);
      }
    } catch {
      onChange(previous);
      setError(true);
    } finally {
      setSaving(null);
    }
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Paint colour"
        aria-haspopup="true"
        className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold transition hover:border-gold-deep hover:bg-gold-soft"
      >
        <span
          aria-hidden="true"
          className="h-4 w-4 rounded-[3px] border-2 border-stone-800"
          style={{ background: value }}
        />
        Colour
      </button>

      {open && (
        <div
          role="group"
          aria-label="Choose the colour to paint with"
          className="absolute left-0 top-full z-30 mt-1.5 rounded-xl border border-line bg-surface p-2.5 shadow-lg"
        >
          <div className="grid grid-cols-4 gap-1.5">
            {OWNER_COLORS.map((c) => {
              const active = c === value;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => pick(c)}
                  disabled={saving !== null}
                  aria-label={`Use ${c}`}
                  aria-pressed={active}
                  className={`h-7 w-7 rounded-[4px] border-2 transition ${
                    active
                      ? "border-stone-900 ring-2 ring-gold ring-offset-1"
                      : "border-stone-800/40 hover:border-stone-900"
                  } ${saving === c ? "animate-pulse" : ""}`}
                  style={{ background: c }}
                />
              );
            })}
          </div>
          <p className="mt-2 w-44 text-[0.7rem] leading-snug text-muted">
            Claims are painted in this. Clicking a square you already own
            repaints it, free.
          </p>
          {error && (
            <p className="mt-1.5 w-44 text-xs text-red-700">
              Couldn&apos;t save that. Try again.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
