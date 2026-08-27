import { auth } from "@/auth";
import GridView from "@/components/grid/GridView";

export default async function HomePage() {
  const session = await auth();
  return <GridView me={session?.user?.id ?? null} />;
}
