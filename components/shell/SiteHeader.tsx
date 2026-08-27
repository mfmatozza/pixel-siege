"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { useState } from "react";
import { useBalance } from "./BalanceProvider";
import CoinFace from "@/components/coinflip/PixelCoin";
import BuyCoinsDialog from "./BuyCoinsDialog";
import PixelButton from "@/components/ui/pixel-button";

const NAV = [
  { href: "/grid", label: "Grid" },
  { href: "/coinflip", label: "Coin Flip" },
  { href: "/blackjack", label: "Blackjack" },
];

function NavLinks({ pathname }: { pathname: string }) {
  return (
    <>
      {NAV.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              active
                ? "bg-gold-soft text-foreground"
                : "text-muted hover:bg-stone-100"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </>
  );
}

export default function SiteHeader({
  purchasable,
}: {
  /** Bundle keys with a Polar product id configured. */
  purchasable: string[];
}) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { balance } = useBalance();
  const [buyOpen, setBuyOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-30 shrink-0 border-b border-line bg-surface/90 backdrop-blur">
        <div className="flex h-14 items-center gap-3 px-4">
          <Link href="/" className="flex shrink-0 items-center gap-2">
            <CoinFace side="heads" size={22} />
            <span className="hidden text-base font-semibold tracking-tight sm:inline">
              Pixel Siege
            </span>
          </Link>

          {/* On narrow screens the nav moves to its own row below. */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            <NavLinks pathname={pathname} />
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            {session?.user ? (
              <>
                <div
                  className="flex items-center gap-1.5 rounded-full border border-line bg-gold-soft px-2.5 py-1.5"
                  aria-label={`${balance} Gold Coins`}
                >
                  <CoinFace side="heads" size={16} />
                  <span className="font-mono text-sm font-semibold tabular-nums">
                    {balance.toLocaleString()}
                  </span>
                </div>
                <PixelButton
                  type="button"
                  onClick={() => setBuyOpen(true)}
                  variant="primary"
                  className="!px-3 !py-1.5 !text-xs"
                >
                  Buy<span className="hidden sm:inline"> coins</span>
                </PixelButton>
                <button
                  type="button"
                  onClick={() => signOut()}
                  className="hidden whitespace-nowrap text-sm font-medium text-muted hover:text-foreground sm:block"
                >
                  Sign out
                </button>
              </>
            ) : (
              <PixelButton
                href="/signin"
                variant="primary"
                className="!px-4 !py-1.5 !text-xs"
              >
                Sign in
              </PixelButton>
            )}
          </div>
        </div>

        <nav
          className="flex items-center gap-1 overflow-x-auto px-4 pb-2 md:hidden"
          aria-label="Main"
        >
          <NavLinks pathname={pathname} />
        </nav>
      </header>

      <BuyCoinsDialog
        open={buyOpen}
        onClose={() => setBuyOpen(false)}
        purchasable={purchasable}
      />
    </>
  );
}
