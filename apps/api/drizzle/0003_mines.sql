CREATE TABLE "mines_games" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" bigint NOT NULL,
	"bet" integer NOT NULL,
	"mines" integer NOT NULL,
	"mines_at" jsonb NOT NULL,
	"revealed" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"hit" integer,
	"status" text DEFAULT 'active' NOT NULL,
	"payout" integer DEFAULT 0 NOT NULL,
	"server_seed_hash" text NOT NULL,
	"client_seed" text NOT NULL,
	"nonce" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "mines_games_user_idx" ON "mines_games" USING btree ("user_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "mines_games_active_idx" ON "mines_games" USING btree ("user_id") WHERE "mines_games"."status" = 'active';