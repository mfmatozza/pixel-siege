import { auth } from "@/auth";
import GridView from "@/components/grid/GridView";

export const metadata = { title: "The grid · Pixel Siege" };

export default async function GridPage() {
  const session = await auth();
  return <GridView me={session?.user?.id ?? null} />;
}
