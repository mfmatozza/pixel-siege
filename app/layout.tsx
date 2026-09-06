import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { SessionProvider } from "next-auth/react";
import { auth } from "@/auth";
import SiteHeader from "@/components/shell/SiteHeader";
import { BalanceProvider } from "@/components/shell/BalanceProvider";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { purchasableBundleKeys } from "@/lib/game/bundles.server";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Pixel Siege",
  description:
    "Claim your square of a 100,000-block grid. Hold it, or lose it to someone who wants it more.",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  let balance = 0;
  if (session?.user?.id) {
    const [me] = await db
      .select({ goldBalance: users.goldBalance })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);
    balance = me?.goldBalance ?? 0;
  }

  const purchasable = purchasableBundleKeys();

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script
          defer
          src="https://umami-analytics-five-rosy.vercel.app/script.js"
          data-website-id="7b285b81-da6e-4f14-a9e6-2fbe3d5cbb89"
        />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <SessionProvider session={session}>
          <BalanceProvider initial={balance}>
            <SiteHeader purchasable={purchasable} />
            <main className="flex min-h-0 flex-1 flex-col">{children}</main>
          </BalanceProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
