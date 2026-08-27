import { redirect } from "next/navigation";
import { auth } from "@/auth";
import CoinFlipGame from "@/components/coinflip/CoinFlipGame";

export const metadata = { title: "Coin Flip · Pixel Siege" };

export default async function CoinFlipPage() {
  const session = await auth();
  if (!session?.user) redirect("/signin?next=/coinflip");
  return <CoinFlipGame />;
}
