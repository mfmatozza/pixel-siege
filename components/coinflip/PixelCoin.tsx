/**
 * Original 8-bit style coin, drawn as a 16×16 matrix of <rect> cells.
 *
 *   K = black outline   G = gold body
 *   H = highlight       D = shadow / emblem
 *   . = transparent
 *
 * Heads carries a diamond emblem, tails an X — so the two faces read apart
 * at a glance rather than depending on the landing animation to tell you.
 */

const PALETTE: Record<string, string | null> = {
  ".": null,
  K: "#1a1207",
  G: "#f5c542",
  H: "#fff3c4",
  D: "#b07d12",
};

const HEADS = [
  ".....KKKKKK.....",
  "...KKGGGGGGKK...",
  "..KGGHHGGGGGGK..",
  ".KGGHHGGGGGGGGK.",
  ".KGHHGGGGGGGGDK.",
  "KGGHGGGGGGGGGDDK",
  "KGGHGGGDGGGGGDDK",
  "KGGGGGDDDGGGGDDK",
  "KGGGGDDDDDGGGDDK",
  "KGGGGGDDDGGGGDDK",
  "KGGDGGGDGGGGDDDK",
  ".KGDDGGGGGGDDDK.",
  ".KGGDDGGGGDDDGK.",
  "..KGGDDDDDDDGK..",
  "...KKGGGGGGKK...",
  ".....KKKKKK.....",
];

const TAILS = [
  ".....KKKKKK.....",
  "...KKGGGGGGKK...",
  "..KGGHHGGGGGGK..",
  ".KGGHHGGGGGGGGK.",
  ".KGHHGGGGGGGGDK.",
  "KGGHGGGGGGGGGDDK",
  "KGGHGDGGGGDGGDDK",
  "KGGGGGDGGDGGGDDK",
  "KGGGGGGDDGGGGDDK",
  "KGGGGGDGGDGGGDDK",
  "KGGDGDGGGGDGDDDK",
  ".KGDDGGGGGGDDDK.",
  ".KGGDDGGGGDDDGK.",
  "..KGGDDDDDDDGK..",
  "...KKGGGGGGKK...",
  ".....KKKKKK.....",
];

function Face({ matrix }: { matrix: string[] }) {
  const cells: React.ReactElement[] = [];
  matrix.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const fill = PALETTE[ch];
      if (!fill) return;
      cells.push(
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={fill} />,
      );
    });
  });
  return <>{cells}</>;
}

export function CoinFace({
  side,
  size = 128,
  className = "",
}: {
  side: "heads" | "tails";
  size?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      className={`pixelated ${className}`}
      role="img"
      aria-label={`Coin showing ${side}`}
    >
      <Face matrix={side === "heads" ? HEADS : TAILS} />
    </svg>
  );
}

export default CoinFace;
