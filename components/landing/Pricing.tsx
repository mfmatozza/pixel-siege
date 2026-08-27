import CoinFace from "@/components/coinflip/PixelCoin";
import PixelButton from "@/components/ui/pixel-button";
import { BUNDLES, CLAIM_COST } from "@/lib/game/constants";
import { purchasableBundleKeys } from "@/lib/game/bundles.server";

/**
 * Untouched squares only. Anything contested costs more, so this is the
 * ceiling on what a bundle buys, not a promise.
 */
const emptySquaresFor = (coins: number) => Math.floor(coins / CLAIM_COST);

/** The middle bundle carries the badge — best value that isn't the big one. */
const FEATURED = "chest";

export default function Pricing({ signedIn }: { signedIn: boolean }) {
  const purchasable = new Set(purchasableBundleKeys());
  return (
    <section
      aria-labelledby="pricing-heading"
      className="relative overflow-hidden bg-background py-20"
    >
      <div className="grid-background" />
      <div className="relative mx-auto max-w-6xl px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-deep">
            Gold Coins
          </p>
          <h2
            id="pricing-heading"
            className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl"
          >
            Buy once, spend it however you like
          </h2>
          <p className="mt-3 text-muted">
            One coin takes an untouched square; anything already held costs
            more each time it changes hands. The same coins play the coin flip
            and blackjack — there is no second currency and nothing expires.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {BUNDLES.map((bundle) => {
            const featured = bundle.key === FEATURED;
            const available = purchasable.has(bundle.key);
            return (
              <div
                key={bundle.key}
                className={`relative flex flex-col rounded-2xl border-2 bg-surface p-6 transition ${
                  featured
                    ? "border-gold-deep shadow-md"
                    : "border-line shadow-sm hover:border-stone-300"
                }`}
              >
                {featured && (
                  <span className="absolute -top-3 left-6 rounded-full border-2 border-gold-deep bg-gold px-2.5 py-0.5 text-[0.65rem] font-bold uppercase tracking-[0.12em] text-stone-900">
                    Best value
                  </span>
                )}

                <div className="flex items-center justify-between">
                  <CoinFace side="heads" size={36} />
                  {bundle.bonusLabel && (
                    <span className="rounded-md bg-gold-soft px-2 py-1 text-xs font-bold text-gold-deep ring-1 ring-gold">
                      {bundle.bonusLabel}
                    </span>
                  )}
                </div>

                <h3 className="mt-4 text-lg font-semibold">{bundle.name}</h3>

                <p className="mt-1 flex items-baseline gap-1.5">
                  <span className="font-mono text-3xl font-semibold tabular-nums">
                    {bundle.coins.toLocaleString()}
                  </span>
                  <span className="text-sm text-muted">coins</span>
                </p>

                <p className="mt-3 text-sm text-muted">
                  Up to{" "}
                  <strong className="font-semibold text-foreground">
                    {emptySquaresFor(bundle.coins).toLocaleString()}
                  </strong>{" "}
                  untouched squares — fewer if you go after ground someone
                  already holds.
                </p>

                <div className="mt-6 flex items-end justify-between gap-3 border-t border-line pt-5">
                  <span className="text-2xl font-semibold">
                    {bundle.priceLabel}
                  </span>
                </div>

                <div className="mt-4">
                  {available ? (
                    <PixelButton
                      href={
                        signedIn
                          ? `/api/checkout?bundle=${bundle.key}`
                          : `/signin?next=${encodeURIComponent(`/api/checkout?bundle=${bundle.key}`)}`
                      }
                      variant={featured ? "primary" : "outline"}
                      className="w-full"
                      // A checkout link leaves the app, so it shouldn't be
                      // client-side routed.
                      prefetch={false}
                    >
                      Get {bundle.name}
                    </PixelButton>
                  ) : (
                    // No product id configured — say so rather than sending
                    // the customer to a checkout that can't be built.
                    <p className="rounded-lg border border-dashed border-line px-3 py-3 text-center text-xs font-semibold uppercase tracking-wide text-muted">
                      Not on sale yet
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-10 grid gap-4 rounded-xl border border-line bg-surface p-5 text-sm leading-relaxed text-muted sm:grid-cols-2">
          <p>
            <strong className="font-semibold text-foreground">
              Payments are handled by Polar
            </strong>
            , who are the merchant of record — they handle tax and billing, and
            your card details never touch this site.
          </p>
          <p>
            <strong className="font-semibold text-foreground">
              Coins are not currency.
            </strong>{" "}
            They can&apos;t be cashed out, withdrawn, or transferred to another
            player, and purchases are final. They only buy squares and game
            stakes inside Pixel Siege.
          </p>
        </div>
      </div>
    </section>
  );
}
