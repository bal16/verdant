CREATE TABLE `tombstones` (
	`id` text PRIMARY KEY,
	`table_name` text NOT NULL,
	`deleted_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `budgets` ADD `updated_at` integer NOT NULL;--> statement-breakpoint
ALTER TABLE `categories` ADD `updated_at` integer NOT NULL;--> statement-breakpoint
ALTER TABLE `transactions` ADD `updated_at` integer NOT NULL;