import { CLAIM_COST, priceFor, TOTAL_BLOCKS } from "@/lib/game/constants";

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
    title: "Anyone can take it off you",
    body: "There is no defending a square and no refund when you lose one. The only thing protecting it is what the next person has to pay — and that number only goes up.",
  },
];

/** The first few rungs of the ladder, for the diagram. */
const LADDER = [0, 1, 2, 3, 4, 5].map((claims) => ({
  claims,
  price: priceFor(claims),
}));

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

        {/* The escalating price is the rule that makes the game work, so it
            gets shown rather than described. */}
        <div className="mt-12 rounded-2xl border-2 border-gold-deep bg-surface p-6 sm:p-8">
          <h3 className="text-xl font-semibold tracking-tight">
            Every square gets dearer each time it changes hands
          </h3>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            An untouched square costs one coin. Take it from someone and you
            pay two. The next person pays three, then four, and so on with no
            reset. A square&apos;s price is its history — expensive ground is
            ground people have been fighting over.
          </p>

          <ol className="mt-7 flex flex-wrap items-end gap-2 sm:gap-3">
            {LADDER.map((rung, i) => (
              <li key={rung.claims} className="flex items-end gap-2 sm:gap-3">
                <div className="flex flex-col items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="border-2 border-gold-deep bg-gold"
                    style={{
                      width: 22,
                      // Each rung is visibly taller than the last.
                      height: 16 + i * 9,
                    }}
                  />
                  <span className="font-mono text-sm font-semibold tabular-nums">
                    {rung.price}
                  </span>
                  <span className="text-[0.65rem] uppercase tracking-wide text-muted">
                    {rung.claims === 0 ? "empty" : `take ${rung.claims}`}
                  </span>
                </div>
                {i < LADDER.length - 1 && (
                  <span aria-hidden="true" className="pb-9 text-muted">
                    →
                  </span>
                )}
              </li>
            ))}
            <li className="pb-9 text-sm text-muted">and up…</li>
          </ol>

          <p className="mt-5 text-sm text-muted">
            Which means the cheapest thing on the board is always a square
            nobody has touched — and there are a lot of those.
          </p>
        </div>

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
