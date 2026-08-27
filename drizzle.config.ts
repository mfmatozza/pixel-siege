import type { Config } from "drizzle-kit";
import { config } from "dotenv";

// Next.js reads .env.local automatically; drizzle-kit runs outside Next, so
// it needs to be told.
config({ path: ".env.local" });
config();

/**
 * Migrations run DDL and take advisory locks, neither of which belongs on a
 * PgBouncer transaction-pooled connection — Neon exposes an unpooled endpoint
 * for exactly this. Prefer it when present; fall back to DATABASE_URL for
 * plain setups (local Postgres) where there's only one endpoint.
 */
const migrationUrl =
  process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

if (!migrationUrl) {
  throw new Error(
    "Set DATABASE_URL (or DATABASE_URL_UNPOOLED) before running drizzle-kit.",
  );
}

export default {
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: migrationUrl },
} satisfies Config;
