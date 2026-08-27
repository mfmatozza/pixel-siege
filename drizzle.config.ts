import type { Config } from "drizzle-kit";
import { config } from "dotenv";

// Next.js reads .env.local automatically; drizzle-kit runs outside Next, so
// it needs to be told.
config({ path: ".env.local" });
config();

export default {
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
} satisfies Config;
