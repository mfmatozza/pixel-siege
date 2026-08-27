import PixelSiegeHero from "@/components/ui/animated-hero-section";
import PixelButton from "@/components/ui/pixel-button";
import { CLAIM_COST, TOTAL_BLOCKS } from "@/lib/game/constants";

export default function Hero({ signedIn }: { signedIn: boolean }) {
  return (
    <section className="relative isolate flex min-h-[calc(100svh-3.5rem)] flex-col overflow-hidden border-b border-line">
      {/* The pixel-text Pong plays behind everything. */}
      <PixelSiegeHero headline="PIXEL SIEGE" subline="CLAIM YOUR GROUND" />

      {/* The canvas draws the headline, but it isn't text — so the real one
          lives here for screen readers and search engines. */}
      <h1 className="sr-only">
        Pixel Siege — claim your ground on a {TOTAL_BLOCKS.toLocaleString()}
        -block grid
      </h1>

      {/* Fade the canvas out toward the bottom so the copy stays readable. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-[linear-gradient(to_bottom,transparent,var(--background)_78%)]"
      />

      <div className="relative mt-auto w-full px-6 pb-14">
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <p className="max-w-xl text-base leading-relaxed text-foreground sm:text-lg">
            A grid of{" "}
            <strong className="font-semibold">
              {TOTAL_BLOCKS.toLocaleString()} squares
            </strong>
            . An empty one costs {CLAIM_COST} Gold Coin. Every time a square
            changes hands it gets a coin dearer — so the ground people actually
            fight over is the ground nobody can afford.
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <PixelButton href="/grid" variant="primary">
              Claim a square
            </PixelButton>
            <PixelButton
              href={signedIn ? "/coinflip" : "/signin"}
              variant="outline"
            >
              {signedIn ? "Play a game" : "Create account"}
            </PixelButton>
          </div>

          <a
            href="#how-heading"
            className="mt-8 text-xs font-semibold uppercase tracking-[0.18em] text-muted underline-offset-4 hover:text-foreground hover:underline"
          >
            How it works ↓
          </a>
        </div>
      </div>
    </section>
  );
}
