"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import CoinFace from "@/components/coinflip/PixelCoin";
import PixelButton from "@/components/ui/pixel-button";
import { COINFLIP_MULTIPLIER } from "@/lib/game/constants";

/** Pixel-art card faces, matching the coin's chunky 8-bit treatment. */
function MiniCard({
  rank,
  suit,
  red,
}: {
  rank: string;
  suit: string;
  red?: boolean;
}) {
  return (
    <div
      className={`flex h-20 w-14 flex-col justify-between rounded-md border-2 border-stone-900 bg-white p-1 ${
        red ? "text-red-600" : "text-stone-900"
      }`}
    >
      <span className="text-xs font-bold leading-none">{rank}</span>
      <span className="self-center text-lg leading-none">{suit}</span>
      <span className="rotate-180 self-end text-xs font-bold leading-none">
        {rank}
      </span>
    </div>
  );
}

function CoinFlipArt({ active }: { active: boolean }) {
  return (
    <div className="flex h-32 items-center justify-center" style={{ perspective: 800 }}>
      <motion.div
        style={{ transformStyle: "preserve-3d" }}
        animate={active ? { rotateY: 360, y: [0, -26, 0] } : { rotateY: 0, y: 0 }}
        transition={
          active
            ? { duration: 1.1, repeat: Infinity, ease: "easeInOut" }
            : { duration: 0.4 }
        }
      >
        <CoinFace side="heads" size={96} />
      </motion.div>
    </div>
  );
}

function BlackjackArt({ active }: { active: boolean }) {
  const cards = [
    { rank: "A", suit: "♠" },
    { rank: "K", suit: "♥", red: true },
  ];
  return (
    <div className="flex h-32 items-center justify-center gap-1">
      {cards.map((c, i) => (
        <motion.div
          key={c.rank}
          animate={
            active
              ? { rotate: i === 0 ? -12 : 10, x: i === 0 ? -10 : 10, y: -6 }
              : { rotate: i === 0 ? -4 : 4, x: 0, y: 0 }
          }
          transition={{ type: "spring", stiffness: 260, damping: 18 }}
        >
          <MiniCard {...c} />
        </motion.div>
      ))}
      <motion.div
        animate={active ? { rotateY: 180 } : { rotateY: 0 }}
        transition={{ duration: 0.5 }}
        style={{ transformStyle: "preserve-3d" }}
        className="relative h-20 w-14"
      >
        <div className="absolute inset-0" style={{ backfaceVisibility: "hidden" }}>
          <div
            className="h-full w-full rounded-md border-2 border-stone-900 bg-gold"
            style={{
              backgroundImage:
                "repeating-linear-gradient(45deg, rgba(28,18,7,0.22) 0 3px, transparent 3px 6px)",
            }}
          />
        </div>
        <div
          className="absolute inset-0"
          style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
        >
          <MiniCard rank="9" suit="♦" red />
        </div>
      </motion.div>
    </div>
  );
}

type Game = {
  key: string;
  name: string;
  tagline: string;
  body: string;
  bullets: string[];
  href: string;
};

const GAMES: Game[] = [
  {
    key: "coinflip",
    name: "Coin Flip",
    tagline: "One call, one second",
    body: "Stake coins, call heads or tails, and watch it land. The result is decided on the server before the coin leaves your screen — the animation is just showing you what already happened.",
    bullets: [
      `Correct call pays ${COINFLIP_MULTIPLIER}×`,
      "Fair 50/50, drawn from a cryptographic source",
      "Settles instantly to your balance",
    ],
    href: "/coinflip",
  },
  {
    key: "blackjack",
    name: "Blackjack",
    tagline: "Hit, stand, double",
    body: "Standard rules against a dealer who hits to 17. The deck and the hole card live on the server, so there is nothing in your browser to peek at.",
    bullets: [
      "Blackjack pays 2.5×, a win pays 2×",
      "Double down on your first two cards",
      "Push returns your stake",
    ],
    href: "/blackjack",
  },
];

export default function GameCards() {
  const [hovered, setHovered] = useState<string | null>(null);

  return (
    <section aria-labelledby="games-heading" className="bg-surface py-20">
      <div className="mx-auto max-w-6xl px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-deep">
            Two ways to change your luck
          </p>
          <h2
            id="games-heading"
            className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl"
          >
            Short on coins? Play for them.
          </h2>
          <p className="mt-3 text-muted">
            Both games pay out in Gold Coins, which go straight back into taking
            squares off other people.
          </p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          {GAMES.map((game) => {
            const active = hovered === game.key;
            return (
              <article
                key={game.key}
                onMouseEnter={() => setHovered(game.key)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(game.key)}
                onBlur={() => setHovered(null)}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-background p-7 shadow-sm transition hover:border-gold-deep hover:shadow-md"
              >
                <div className="rounded-xl border border-line bg-surface">
                  {game.key === "coinflip" ? (
                    <CoinFlipArt active={active} />
                  ) : (
                    <BlackjackArt active={active} />
                  )}
                </div>

                <p className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-gold-deep">
                  {game.tagline}
                </p>
                <h3 className="mt-1.5 text-2xl font-semibold tracking-tight">
                  {game.name}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-muted">
                  {game.body}
                </p>

                <ul className="mt-5 flex flex-col gap-2">
                  {game.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2.5 text-sm">
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-2.5 w-2.5 shrink-0 border border-gold-deep bg-gold"
                      />
                      {b}
                    </li>
                  ))}
                </ul>

                <div className="mt-7 pt-1">
                  <PixelButton href={game.href} variant="outline">
                    Play {game.name}
                  </PixelButton>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
