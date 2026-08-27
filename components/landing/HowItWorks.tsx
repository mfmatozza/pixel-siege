import { CLAIM_COST, OUTBID_COST, TOTAL_BLOCKS } from "@/lib/game/constants";

/** Small pixel-art glyphs, drawn the same way as the coin: a matrix of rects. */
function PixelGlyph({
  matrix,
  fill,
  accent,
  size = 56,
}: {
  matrix: string[];
  fill: string;
  accent: string;
  size?: number;
}) {
  const cells: React.ReactElement[] = [];
  matrix.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      cells.push(
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width={1}
          height={1}
          fill={ch === "#" ? fill : accent}
        />,
      );
    });
  });
  return (
    <svg
      viewBox={`0 0 ${matrix[0].length} ${matrix.length}`}
      width={size}
      height={size}
      className="pixelated"
      aria-hidden="true"
    >
      {cells}
    </svg>
  );
}

const EMPTY_BLOCK = [
  "########",
  "#......#",
  "#......#",
  "#......#",
  "#......#",
  "#......#",
  "#......#",
  "########",
];

const FLAG = [
  "..######",
  "..++++##",
  "..++++##",
  "..######",
  "..#.....",
  "..#.....",
  "..#.....",
  "#####...",
];

const SWORDS = [
  "#.....#.",
  ".#...#..",
  "..#.#...",
  "...+....",
  "..#.#...",
  ".#...#..",
  "#.....#.",
  "........",
];

const STEPS = [
  {
    glyph: EMPTY_BLOCK,
    title: "Find an empty square",
    body: `The board is ${TOTAL_BLOCKS.toLocaleString()} blocks, 400 across and 250 down. Drag to pan. Empty squares are outlined in dashes.`,
  },
  {
    glyph: FLAG,
    title: `Claim it for ${CLAIM_COST} coin`,
    body: "One Gold Coin and the square is yours. It turns gold on your screen and everyone else sees it flip to your colour in real time.",
  },
  {
    glyph: SWORDS,
    title: `Or take someone else's for ${OUTBID_COST}`,
    body: "Any square already owned can be seized for two coins. The previous owner loses it outright — no refund, no warning. Yours can go the same way.",
  },
];

export default function HowItWorks() {
  return (
    <section
      aria-labelledby="how-heading"
      className="relative overflow-hidden bg-background py-20"
    >
      <div className="grid-background" />
      <div className="relative mx-auto max-w-6xl px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-deep">
            How it works
          </p>
          <h2
            id="how-heading"
            className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl"
          >
            Three rules, and none of them are complicated
          </h2>
          <p className="mt-3 text-muted">
            There is no levelling, no crafting, and nothing to learn. There is a
            grid, and there is the question of who owns what.
          </p>
        </div>

        <ol className="mt-12 grid gap-6 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li
              key={step.title}
              className="relative rounded-2xl border border-line bg-surface p-6 shadow-sm"
            >
              <span className="absolute right-5 top-5 font-mono text-xs tabular-nums text-muted">
                0{i + 1}
              </span>
              <PixelGlyph
                matrix={step.glyph}
                fill="#1c1917"
                accent="#f0b429"
              />
              <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                {step.body}
              </p>
            </li>
          ))}
        </ol>

        <p className="mt-10 max-w-2xl rounded-xl border border-line bg-gold-soft/60 p-4 text-sm leading-relaxed text-foreground">
          <strong className="font-semibold">About the coins.</strong> Gold Coins
          are bought with real money and spent on squares and the two games.
          They are not currency — they can&apos;t be cashed out, withdrawn, or
          sent to another player, and purchases are final.
        </p>
      </div>
    </section>
  );
}
