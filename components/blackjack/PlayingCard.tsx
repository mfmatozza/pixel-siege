"use client";

import { motion } from "framer-motion";

export type CardData = { rank: string; suit: string };

const SUIT_GLYPH: Record<string, string> = {
  S: "♠",
  H: "♥",
  D: "♦",
  C: "♣",
};

const isRed = (suit: string) => suit === "H" || suit === "D";

/** Face-down back, drawn as a simple repeating pattern. */
function CardBack() {
  return (
    <div className="flex h-full w-full items-center justify-center rounded-lg border-2 border-stone-800 bg-gold">
      <div
        className="h-[82%] w-[82%] rounded-md border border-stone-800/40"
        style={{
          backgroundImage:
            "repeating-linear-gradient(45deg, rgba(26,18,7,0.22) 0 3px, transparent 3px 6px)",
        }}
      />
    </div>
  );
}

function CardFront({ card }: { card: CardData }) {
  const red = isRed(card.suit);
  return (
    <div
      className={`flex h-full w-full flex-col justify-between rounded-lg border-2 border-stone-800 bg-white p-1.5 ${
        red ? "text-red-600" : "text-stone-900"
      }`}
    >
      <span className="text-sm font-bold leading-none">{card.rank}</span>
      <span className="self-center text-2xl leading-none">
        {SUIT_GLYPH[card.suit]}
      </span>
      <span className="rotate-180 self-end text-sm font-bold leading-none">
        {card.rank}
      </span>
    </div>
  );
}

/**
 * Cards slide in from the deck position with a slight rotation, staggered by
 * index. A face-down card flips on the Y axis when `faceDown` goes false.
 */
export default function PlayingCard({
  card,
  index,
  faceDown = false,
}: {
  card: CardData;
  index: number;
  faceDown?: boolean;
}) {
  return (
    <motion.div
      className="h-24 w-16 shrink-0"
      style={{ perspective: 700 }}
      initial={{ x: 140, y: -60, rotate: -14, opacity: 0 }}
      animate={{ x: 0, y: 0, rotate: index % 2 === 0 ? -2 : 2, opacity: 1 }}
      transition={{
        type: "spring",
        stiffness: 260,
        damping: 22,
        delay: index * 0.09,
      }}
    >
      <motion.div
        className="relative h-full w-full"
        style={{ transformStyle: "preserve-3d" }}
        animate={{ rotateY: faceDown ? 180 : 0 }}
        transition={{ duration: 0.45, ease: "easeInOut" }}
      >
        <div
          className="absolute inset-0"
          style={{ backfaceVisibility: "hidden" }}
        >
          <CardFront card={card} />
        </div>
        <div
          className="absolute inset-0"
          style={{
            backfaceVisibility: "hidden",
            transform: "rotateY(180deg)",
          }}
        >
          <CardBack />
        </div>
      </motion.div>
    </motion.div>
  );
}
