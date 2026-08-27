import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import GridView from "@/components/grid/GridView";

export const metadata = { title: "The grid · Pixel Siege" };

export default async function GridPage() {
  const session = await auth();
  const me = session?.user?.id ?? null;

  let color: string | null = null;
  if (me) {
    const [row] = await db
      .select({ color: users.color })
      .from(users)
      .where(eq(users.id, me))
      .limit(1);
    color = row?.color ?? null;
  }

  return <GridView me={me} initialColor={color} />;
}
