import NextAuth from "next-auth";
import Resend from "next-auth/providers/resend";
import Credentials from "next-auth/providers/credentials";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  users,
  accounts,
  sessions,
  verificationTokens,
} from "@/lib/db/schema";
import { colorForUserId } from "@/lib/game/constants";

const isProd = process.env.NODE_ENV === "production";

/**
 * Magic-link email is the real provider. The credentials provider below is
 * dev-only: it lets you sign in as any address without an email service
 * configured. It is not registered in production.
 */
const providers = [
  Resend({
    apiKey: process.env.AUTH_RESEND_KEY,
    from: process.env.EMAIL_FROM ?? "login@example.com",
  }),
];

if (!isProd) {
  providers.push(
    Credentials({
      id: "dev",
      name: "Dev login",
      credentials: { email: { label: "Email", type: "email" } },
      async authorize(creds) {
        const email = String(creds?.email ?? "").trim().toLowerCase();
        if (!email) return null;

        const existing = await db.query.users.findFirst({
          where: eq(users.email, email),
        });
        if (existing) return existing;

        const id = crypto.randomUUID();
        const [created] = await db
          .insert(users)
          .values({
            id,
            email,
            emailVerified: new Date(),
            color: colorForUserId(id),
          })
          .returning();
        return created;
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    }) as any,
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  providers,
  // The dev credentials provider requires JWT sessions; keeping JWT for both
  // means one code path, and API routes only ever need the user id.
  session: { strategy: "jwt" },
  pages: { signIn: "/signin" },
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) token.uid = user.id;
      return token;
    },
    async session({ session, token }) {
      if (token.uid) session.user.id = token.uid as string;
      return session;
    },
  },
});

/** Returns the signed-in user id, or null. */
export async function currentUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}
