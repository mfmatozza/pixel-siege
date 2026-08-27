"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import GridCanvas, { type ClaimResult, type BlockInfo } from "./GridCanvas";
import { useBalance } from "@/components/shell/BalanceProvider";
import {
  CLAIM_COST,
  TOTAL_BLOCKS,
  GRID_COLS,
  GRID_ROWS,
} from "@/lib/game/constants";

type Hover = BlockInfo | null;

function readout(h: Hover) {
  if (!h) return "drag to pan · click a block to claim";
  const at = `(${h.x}, ${h.y})`;
  if (h.mine) return `${at} · yours · ${h.cost} to take from you`;
  return h.owned
    ? `${at} · seize for ${h.cost}`
    : `${at} · claim for ${h.cost}`;
}

export default function GridView({ me }: { me: string | null }) {
  const router = useRouter();
  const { setBalance } = useBalance();
  const [hover, setHover] = useState<Hover>(null);

  const onClaim = useCallback(
    async (x: number, y: number, expectedPrice: number): Promise<ClaimResult> => {
      if (!me) {
        router.push("/signin");
        return { ok: false, code: "UNAUTHENTICATED", message: "Sign in to claim blocks." };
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
            message: json.message ?? "Could not claim that block.",
          };
        }
        setBalance(json.balance);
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
    [me, router, setBalance],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 border-b border-line bg-surface px-4 py-2 text-sm">
        <p className="hidden text-muted sm:block">
          <strong className="font-semibold text-foreground">
            {TOTAL_BLOCKS.toLocaleString()}
          </strong>{" "}
          blocks · {GRID_COLS}×{GRID_ROWS}
        </p>

        <Legend />

        <p className="font-mono text-xs tabular-nums text-muted sm:ml-auto">
          {readout(hover)}
        </p>
      </div>

      {/* `relative` is the positioning context GridCanvas's wrapper needs. */}
      <div className="relative min-h-0 flex-1">
        <GridCanvas me={me} onClaim={onClaim} onSelect={setHover} />
      </div>
    </div>
  );
}

function Legend() {
  return (
    <ul className="flex items-center gap-3 text-xs text-muted sm:gap-4">
      <li className="flex shrink-0 items-center gap-1.5">
        <span className="h-3.5 w-3.5 shrink-0 rounded-[2px] border border-dashed border-stone-400 bg-white" />
        Empty · {CLAIM_COST}
      </li>
      <li className="flex shrink-0 items-center gap-1.5">
        <span className="h-3.5 w-3.5 shrink-0 rounded-[2px] border border-black/30 bg-[#3f7fe0]" />
        Taken · price climbs
      </li>
      <li className="flex shrink-0 items-center gap-1.5">
        <span className="relative h-3.5 w-3.5 shrink-0 rounded-[2px] border-2 border-[#a86e11] bg-[#f0b429]">
          <span className="absolute bottom-0 right-0 h-0 w-0 border-b-[5px] border-l-[5px] border-b-[#a86e11] border-l-transparent" />
        </span>
        Yours
      </li>
    </ul>
  );
}
