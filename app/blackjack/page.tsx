import { redirect } from "next/navigation";
import { auth } from "@/auth";
import BlackjackGame from "@/components/blackjack/BlackjackGame";

export const metadata = { title: "Blackjack · Pixel Siege" };

export default async function BlackjackPage() {
  const session = await auth();
  if (!session?.user) redirect("/signin?next=/blackjack");
  return <BlackjackGame />;
}
