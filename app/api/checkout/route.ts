import { Checkout } from "@polar-sh/nextjs";
import { NextRequest, NextResponse } from "next/server";
import { currentUserId } from "@/auth";
import { BUNDLES } from "@/lib/game/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const checkout = Checkout({
  accessToken: process.env.POLAR_ACCESS_TOKEN,
  successUrl: process.env.SUCCESS_URL,
  server: process.env.NODE_ENV === "production" ? "production" : "sandbox",
});

/**
 * `?bundle=chest` → resolves that bundle's Polar product id and stamps the
 * signed-in user's id into checkout metadata. Without the metadata the
 * webhook has no way to know whose balance to credit.
 */
export async function GET(req: NextRequest) {
  const userId = await currentUserId();
  if (!userId) {
    return NextResponse.redirect(new URL("/signin", req.url));
  }

  const bundleKey = req.nextUrl.searchParams.get("bundle");
  const bundle = BUNDLES.find((b) => b.key === bundleKey);
  if (!bundle) {
    return NextResponse.json({ error: "Unknown bundle" }, { status: 400 });
  }

  const productId = process.env[bundle.productIdEnv];
  if (!productId) {
    return NextResponse.json(
      { error: `${bundle.productIdEnv} is not configured` },
      { status: 500 },
    );
  }

  // Rebuild the request the Polar handler expects.
  const url = new URL(req.url);
  url.searchParams.delete("bundle");
  url.searchParams.set("products", productId);
  url.searchParams.set("metadata[userId]", userId);
  url.searchParams.set("metadata[bundle]", bundle.key);
  url.searchParams.set("metadata[coins]", String(bundle.coins));

  return checkout(new NextRequest(url, req));
}
