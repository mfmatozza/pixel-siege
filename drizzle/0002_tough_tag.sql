ALTER TABLE "blocks" ADD COLUMN "claims" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Backfill: every existing row is a square that has already been taken once,
-- so its next price is 2 — which is what outbidding cost before this change.
-- Without this they'd all read as untouched and drop back to 1.
UPDATE "blocks" SET "claims" = 1 WHERE "owner_id" IS NOT NULL;
