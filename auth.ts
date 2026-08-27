import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { db } from "@/lib/db";
import { users, accounts, sessions, verificationTokens } from "@/lib/db/schema";
import { signInWithPassword } from "@/lib/auth/credentials";

/** Lands as `?code=locked` on the sign-in page so the UI can explain itself. */
class AccountLocked extends CredentialsSignin {
  code = "locked";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  providers: [
    Credentials({
      id: "password",
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(creds) {
        const result = await signInWithPassword(creds?.email, creds?.password);
        if (result.ok) {
          return { id: result.user.id, email: result.user.email };
        }
        // Surfacing "locked" does tell someone the address is registered —
        // but only after they've burned MAX_FAILED_ATTEMPTS and locked the
        // account, and the alternative leaves a locked-out user staring at
        // "wrong password" for 15 minutes with no explanation.
        if (result.reason === "locked") throw new AccountLocked();
        return null;
      },
    }),
  ],
  // Credentials providers require JWT sessions — the adapter is still used for
  // the user/account tables, just not for session storage.
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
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
