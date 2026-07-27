CREATE TABLE `budgets` (
	`id` text PRIMARY KEY,
	`category_id` text NOT NULL,
	`amount` integer NOT NULL,
	`period` text DEFAULT 'monthly' NOT NULL,
	`start_date` integer NOT NULL,
	`end_date` integer NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_budgets_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`icon` text NOT NULL,
	`color` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY,
	`wallet_id` text NOT NULL,
	`category_id` text NOT NULL,
	`amount` integer NOT NULL,
	`type` text NOT NULL,
	`notes` text,
	`transaction_date` integer NOT NULL,
	`synced_at` integer,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_transactions_wallet_id_wallets_id_fk` FOREIGN KEY (`wallet_id`) REFERENCES `wallets`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_transactions_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE RESTRICT
);
--> statement-breakpoint
CREATE TABLE `wallets` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`type` text DEFAULT 'cash' NOT NULL,
	`balance` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
