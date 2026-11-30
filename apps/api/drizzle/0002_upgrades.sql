CREATE TABLE "upgrades" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" bigint NOT NULL,
	"inventory_ids" jsonb NOT NULL,
	"stake" integer NOT NULL,
	"target_item_id" text NOT NULL,
	"target_value" integer NOT NULL,
	"chance" double precision NOT NULL,
	"won" boolean NOT NULL,
	"catalog_version" text NOT NULL,
	"server_seed_hash" text NOT NULL,
	"client_seed" text NOT NULL,
	"nonce" integer NOT NULL,
	"roll" double precision NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "inventory" ALTER COLUMN "opening_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "inventory" ADD COLUMN "upgrade_id" integer;--> statement-breakpoint
CREATE INDEX "upgrades_user_idx" ON "upgrades" USING btree ("user_id","id");