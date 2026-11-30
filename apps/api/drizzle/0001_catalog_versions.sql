CREATE TABLE "catalog_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"version" text NOT NULL,
	"prices" jsonb NOT NULL,
	"cases" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "openings" ADD COLUMN "catalog_version" text;--> statement-breakpoint
CREATE INDEX "catalog_versions_version_idx" ON "catalog_versions" USING btree ("version");