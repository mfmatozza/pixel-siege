import PixelButton from "@/components/ui/pixel-button";
import { CLAIM_COST } from "@/lib/game/constants";

export default function CtaBanner({ signedIn }: { signedIn: boolean }) {
  return (
    <section className="relative overflow-hidden border-y-2 border-stone-900 bg-gold">
      {/* Pixel texture, echoing the board. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(28,25,23,0.9) 1px, transparent 1px), linear-gradient(90deg, rgba(28,25,23,0.9) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      />
      <div className="relative mx-auto flex max-w-6xl flex-col items-center gap-7 px-6 py-16 text-center lg:flex-row lg:justify-between lg:text-left">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight text-stone-900 sm:text-4xl">
            Everything on the board is already someone&apos;s.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-stone-800">
            Except the parts that aren&apos;t — and those still go for{" "}
            {CLAIM_COST} coin. They only ever get more expensive from here.
          </p>
        </div>

        <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
          <PixelButton href="/grid" variant="ink">
            Take a square
          </PixelButton>
          {!signedIn && (
            <PixelButton href="/signin" variant="outline">
              Create account
            </PixelButton>
          )}
        </div>
      </div>
    </section>
  );
}
