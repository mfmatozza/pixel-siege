"use client";

import { useEffect, useRef } from "react";

/**
 * Pixel-text Pong, adapted for Pixel Siege.
 *
 * Changes from the original drop-in:
 * - Sizes to its container via ResizeObserver, not `window` + `position:fixed`
 *   — fixed positioning pins it over the whole scrolling page.
 * - Scales for devicePixelRatio, so the pixels stay crisp on retina.
 * - Cancels its animation frame on unmount, and pauses while scrolled out of
 *   view, so an idle landing page isn't burning a core.
 * - Honours prefers-reduced-motion by drawing a single static frame.
 * - Light palette: ink letters on near-white, and a struck pixel turns gold
 *   rather than dimming — the ball mines the headline into coins.
 */

const INK = "#1c1917";
/** The subline sits back a step so the two lines aren't equal in weight. */
const MUTED = "#8a847c";
const HIT_COLOR = "#f0b429";
const BACKGROUND_COLOR = "#f7f7f5";
const BALL_COLOR = "#1c1917";
/** Deep gold, not ink — solid black bars at the edges read as a rendering
 *  glitch against the header rather than as part of the game. */
const PADDLE_COLOR = "#c8901d";
const LETTER_SPACING = 1;
const WORD_SPACING = 3;

/** Pause on a fully-struck headline, then reset, so the hero keeps looping. */
const RESET_DELAY_FRAMES = 90;

const PIXEL_MAP: Record<string, number[][]> = {
  P: [
    [1, 1, 1, 1],
    [1, 0, 0, 1],
    [1, 1, 1, 1],
    [1, 0, 0, 0],
    [1, 0, 0, 0],
  ],
  I: [
    [1, 1, 1],
    [0, 1, 0],
    [0, 1, 0],
    [0, 1, 0],
    [1, 1, 1],
  ],
  X: [
    [1, 0, 0, 0, 1],
    [0, 1, 0, 1, 0],
    [0, 0, 1, 0, 0],
    [0, 1, 0, 1, 0],
    [1, 0, 0, 0, 1],
  ],
  E: [
    [1, 1, 1, 1],
    [1, 0, 0, 0],
    [1, 1, 1, 1],
    [1, 0, 0, 0],
    [1, 1, 1, 1],
  ],
  L: [
    [1, 0, 0, 0],
    [1, 0, 0, 0],
    [1, 0, 0, 0],
    [1, 0, 0, 0],
    [1, 1, 1, 1],
  ],
  S: [
    [1, 1, 1, 1],
    [1, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 1],
    [1, 1, 1, 1],
  ],
  G: [
    [1, 1, 1, 1, 1],
    [1, 0, 0, 0, 0],
    [1, 0, 1, 1, 1],
    [1, 0, 0, 0, 1],
    [1, 1, 1, 1, 1],
  ],
  C: [
    [1, 1, 1, 1],
    [1, 0, 0, 0],
    [1, 0, 0, 0],
    [1, 0, 0, 0],
    [1, 1, 1, 1],
  ],
  A: [
    [0, 1, 1, 0],
    [1, 0, 0, 1],
    [1, 1, 1, 1],
    [1, 0, 0, 1],
    [1, 0, 0, 1],
  ],
  M: [
    [1, 0, 0, 0, 1],
    [1, 1, 0, 1, 1],
    [1, 0, 1, 0, 1],
    [1, 0, 0, 0, 1],
    [1, 0, 0, 0, 1],
  ],
  Y: [
    [1, 0, 0, 0, 1],
    [0, 1, 0, 1, 0],
    [0, 0, 1, 0, 0],
    [0, 0, 1, 0, 0],
    [0, 0, 1, 0, 0],
  ],
  O: [
    [1, 1, 1, 1],
    [1, 0, 0, 1],
    [1, 0, 0, 1],
    [1, 0, 0, 1],
    [1, 1, 1, 1],
  ],
  U: [
    [1, 0, 0, 1],
    [1, 0, 0, 1],
    [1, 0, 0, 1],
    [1, 0, 0, 1],
    [1, 1, 1, 1],
  ],
  R: [
    [1, 1, 1, 1],
    [1, 0, 0, 1],
    [1, 1, 1, 1],
    [1, 0, 1, 0],
    [1, 0, 0, 1],
  ],
  N: [
    [1, 0, 0, 0, 1],
    [1, 1, 0, 0, 1],
    [1, 0, 1, 0, 1],
    [1, 0, 0, 1, 1],
    [1, 0, 0, 0, 1],
  ],
  D: [
    [1, 1, 1, 0],
    [1, 0, 0, 1],
    [1, 0, 0, 1],
    [1, 0, 0, 1],
    [1, 1, 1, 0],
  ],
  T: [
    [1, 1, 1, 1, 1],
    [0, 0, 1, 0, 0],
    [0, 0, 1, 0, 0],
    [0, 0, 1, 0, 0],
    [0, 0, 1, 0, 0],
  ],
};

interface Pixel {
  x: number;
  y: number;
  size: number;
  hit: boolean;
  tone: string;
}

interface Ball {
  x: number;
  y: number;
  dx: number;
  dy: number;
  radius: number;
}

interface Paddle {
  x: number;
  y: number;
  width: number;
  height: number;
  target: number;
  isVertical: boolean;
}

export function PixelSiegeHero({
  headline = "PIXEL SIEGE",
  subline = "CLAIM YOUR GROUND",
}: {
  headline?: string;
  subline?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const pixelsRef = useRef<Pixel[]>([]);
  const ballRef = useRef<Ball>({ x: 0, y: 0, dx: 0, dy: 0, radius: 0 });
  const paddlesRef = useRef<Paddle[]>([]);
  const rafRef = useRef<number | null>(null);
  const resetTimerRef = useRef(0);
  const runningRef = useRef(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;

    const initializeGame = () => {
      const scale = Math.min(w / 1000, h / 1000);
      const LARGE_PIXEL_SIZE = 8 * scale;
      const SMALL_PIXEL_SIZE = 4 * scale;
      const BALL_SPEED = 6 * Math.max(scale, 0.35);

      pixelsRef.current = [];
      const words = [headline, subline];

      const wordWidth = (word: string, pixelSize: number) =>
        word.split("").reduce((width, letter) => {
          const glyph = PIXEL_MAP[letter];
          return width + (glyph?.[0]?.length ?? 0) * pixelSize + LETTER_SPACING * pixelSize;
        }, 0) - LETTER_SPACING * pixelSize;

      const lineWidth = (line: string, pixelSize: number) =>
        line
          .split(" ")
          .reduce(
            (width, word, i) =>
              width + wordWidth(word, pixelSize) + (i > 0 ? WORD_SPACING * pixelSize : 0),
            0,
          );

      const totalWidth = Math.max(
        lineWidth(words[0], LARGE_PIXEL_SIZE),
        lineWidth(words[1], SMALL_PIXEL_SIZE),
      );
      if (totalWidth <= 0) return;

      const scaleFactor = (w * 0.8) / totalWidth;
      const largePx = LARGE_PIXEL_SIZE * scaleFactor;
      const smallPx = SMALL_PIXEL_SIZE * scaleFactor;

      const largeTextHeight = 5 * largePx;
      const smallTextHeight = 5 * smallPx;
      const gap = 4 * largePx;
      let startY = (h - (largeTextHeight + gap + smallTextHeight)) / 2;

      words.forEach((line, lineIndex) => {
        const pixelSize = lineIndex === 0 ? largePx : smallPx;
        let startX = (w - lineWidth(line, pixelSize)) / 2;

        line.split(" ").forEach((word, wordIndex) => {
          if (wordIndex > 0) startX += WORD_SPACING * pixelSize;
          word.split("").forEach((letter) => {
            const glyph = PIXEL_MAP[letter];
            if (!glyph) return;
            for (let i = 0; i < glyph.length; i++) {
              for (let j = 0; j < glyph[i].length; j++) {
                if (glyph[i][j]) {
                  pixelsRef.current.push({
                    x: startX + j * pixelSize,
                    y: startY + i * pixelSize,
                    size: pixelSize,
                    hit: false,
                    tone: lineIndex === 0 ? INK : MUTED,
                  });
                }
              }
            }
            startX += (glyph[0].length + LETTER_SPACING) * pixelSize;
          });
        });

        if (lineIndex === 0) startY += largeTextHeight + gap;
      });

      ballRef.current = {
        x: w * 0.9,
        y: h * 0.12,
        dx: -BALL_SPEED,
        dy: BALL_SPEED,
        radius: Math.max(largePx / 2, 3),
      };

      const paddleWidth = Math.max(largePx * 0.8, 4);
      const paddleLength = 8 * paddleWidth;

      paddlesRef.current = [
        { x: 0, y: h / 2 - paddleLength / 2, width: paddleWidth, height: paddleLength, target: 0, isVertical: true },
        { x: w - paddleWidth, y: h / 2 - paddleLength / 2, width: paddleWidth, height: paddleLength, target: 0, isVertical: true },
        { x: w / 2 - paddleLength / 2, y: 0, width: paddleLength, height: paddleWidth, target: 0, isVertical: false },
        { x: w / 2 - paddleLength / 2, y: h - paddleWidth, width: paddleLength, height: paddleWidth, target: 0, isVertical: false },
      ];
    };

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      w = rect.width;
      h = rect.height;
      if (w === 0 || h === 0) return;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initializeGame();
    };

    const updateGame = () => {
      const ball = ballRef.current;

      // Every pixel struck — hold the finished headline, then start over.
      if (pixelsRef.current.length > 0 && pixelsRef.current.every((p) => p.hit)) {
        resetTimerRef.current += 1;
        if (resetTimerRef.current > RESET_DELAY_FRAMES) {
          resetTimerRef.current = 0;
          pixelsRef.current.forEach((p) => (p.hit = false));
        }
      }

      ball.x += ball.dx;
      ball.y += ball.dy;

      if (ball.y - ball.radius < 0 || ball.y + ball.radius > h) ball.dy = -ball.dy;
      if (ball.x - ball.radius < 0 || ball.x + ball.radius > w) ball.dx = -ball.dx;

      paddlesRef.current.forEach((paddle) => {
        if (paddle.isVertical) {
          if (
            ball.x - ball.radius < paddle.x + paddle.width &&
            ball.x + ball.radius > paddle.x &&
            ball.y > paddle.y &&
            ball.y < paddle.y + paddle.height
          ) {
            ball.dx = -ball.dx;
          }
          paddle.target = Math.max(0, Math.min(h - paddle.height, ball.y - paddle.height / 2));
          paddle.y += (paddle.target - paddle.y) * 0.1;
        } else {
          if (
            ball.y - ball.radius < paddle.y + paddle.height &&
            ball.y + ball.radius > paddle.y &&
            ball.x > paddle.x &&
            ball.x < paddle.x + paddle.width
          ) {
            ball.dy = -ball.dy;
          }
          paddle.target = Math.max(0, Math.min(w - paddle.width, ball.x - paddle.width / 2));
          paddle.x += (paddle.target - paddle.x) * 0.1;
        }
      });

      pixelsRef.current.forEach((pixel) => {
        if (
          !pixel.hit &&
          ball.x + ball.radius > pixel.x &&
          ball.x - ball.radius < pixel.x + pixel.size &&
          ball.y + ball.radius > pixel.y &&
          ball.y - ball.radius < pixel.y + pixel.size
        ) {
          pixel.hit = true;
          const cx = pixel.x + pixel.size / 2;
          const cy = pixel.y + pixel.size / 2;
          if (Math.abs(ball.x - cx) > Math.abs(ball.y - cy)) ball.dx = -ball.dx;
          else ball.dy = -ball.dy;
        }
      });
    };

    const drawGame = () => {
      ctx.fillStyle = BACKGROUND_COLOR;
      ctx.fillRect(0, 0, w, h);

      pixelsRef.current.forEach((pixel) => {
        ctx.fillStyle = pixel.hit ? HIT_COLOR : pixel.tone;
        ctx.fillRect(pixel.x, pixel.y, pixel.size, pixel.size);
      });

      if (reduced) return; // no ball or paddles in the static frame

      ctx.fillStyle = BALL_COLOR;
      ctx.beginPath();
      ctx.arc(ballRef.current.x, ballRef.current.y, ballRef.current.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PADDLE_COLOR;
      paddlesRef.current.forEach((p) => ctx.fillRect(p.x, p.y, p.width, p.height));
    };

    const gameLoop = () => {
      if (runningRef.current) {
        updateGame();
        drawGame();
      }
      rafRef.current = requestAnimationFrame(gameLoop);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    // Don't animate a hero the reader has scrolled past.
    const io = new IntersectionObserver(
      ([entry]) => {
        runningRef.current = entry.isIntersecting;
      },
      { threshold: 0 },
    );
    io.observe(wrap);

    if (reduced) {
      drawGame();
    } else {
      rafRef.current = requestAnimationFrame(gameLoop);
    }

    return () => {
      ro.disconnect();
      io.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [headline, subline]);

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />
    </div>
  );
}

export default PixelSiegeHero;
