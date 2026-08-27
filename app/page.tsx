import { auth } from "@/auth";
import Hero from "@/components/landing/Hero";
import GridPreview from "@/components/landing/GridPreview";
import HowItWorks from "@/components/landing/HowItWorks";
import GameCards from "@/components/landing/GameCards";
import Pricing from "@/components/landing/Pricing";
import CtaBanner from "@/components/landing/CtaBanner";

export default async function HomePage() {
  const session = await auth();
  const signedIn = !!session?.user;

  return (
    <>
      <Hero signedIn={signedIn} />
      <GridPreview />
      <HowItWorks />
      <GameCards />
      <Pricing signedIn={signedIn} />
      <CtaBanner signedIn={signedIn} />
    </>
  );
}
