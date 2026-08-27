import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  // Deliberately fatal, and deliberately at import time: `next build` imports
  // every route module to collect page data, so this fails the build rather
  // than shipping something that 500s on first request. Set the var in your
  // Vercel project settings *before* the first deploy.
  throw new Error(
    "DATABASE_URL is not set. Copy .env.example to .env.local for local " +
      "development, or add it to your Vercel project's environment variables.",
  );
}

/**
 * Serverless-friendly pooling: Vercel functions are short-lived, so keep the
 * pool tiny. `prepare: false` is required when talking to a pooled Neon
 * endpoint (transaction pooling doesn't support prepared statements).
 */
const globalForDb = globalThis as unknown as {
  pgClient?: ReturnType<typeof postgres>;
};

const client =
  globalForDb.pgClient ??
  postgres(connectionString, { max: 1, prepare: false });

if (process.env.NODE_ENV !== "production") {
  globalForDb.pgClient = client;
}

export const db = drizzle(client, { schema });
export { schema };
