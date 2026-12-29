CREATE TABLE "checks" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"name" text NOT NULL,
	"token" text NOT NULL,
	"badge_token" uuid DEFAULT gen_random_uuid() NOT NULL,
	"interval_seconds" integer NOT NULL,
	"grace_seconds" integer NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"last_ping_at" timestamp with time zone,
	"next_due_at" timestamp with time zone,
	"last_duration_ms" integer,
	"webhook_url" text,
	"last_alerted_status" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "checks_token_unique" UNIQUE("token"),
	CONSTRAINT "checks_badge_token_unique" UNIQUE("badge_token")
);
--> statement-breakpoint
CREATE TABLE "pings" (
	"id" serial PRIMARY KEY NOT NULL,
	"check_id" integer NOT NULL,
	"kind" text NOT NULL,
	"duration_ms" integer,
	"exit_code" integer,
	"note" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "checks" ADD CONSTRAINT "checks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pings" ADD CONSTRAINT "pings_check_id_checks_id_fk" FOREIGN KEY ("check_id") REFERENCES "public"."checks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "checks_owner" ON "checks" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "checks_due" ON "checks" USING btree ("next_due_at");--> statement-breakpoint
CREATE INDEX "pings_history" ON "pings" USING btree ("check_id","received_at");