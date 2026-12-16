CREATE TABLE "sync_revision_blocks" (
	"user_id" text NOT NULL,
	"block_start" bigint NOT NULL,
	"block_end" bigint NOT NULL,
	"state" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sync_revision_blocks_user_id_block_start_pk" PRIMARY KEY("user_id","block_start")
);
--> statement-breakpoint
ALTER TABLE "sync_revision_blocks" ADD CONSTRAINT "sync_revision_blocks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sync_revision_blocks_user_state_start_idx" ON "sync_revision_blocks" USING btree ("user_id","state","block_start");