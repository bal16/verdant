ALTER TABLE `transactions` ADD `target_wallet_id` text REFERENCES wallets(id) ON DELETE CASCADE;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_transactions` (
	`id` text PRIMARY KEY,
	`wallet_id` text NOT NULL,
	`category_id` text,
	`amount` integer NOT NULL,
	`type` text NOT NULL,
	`target_wallet_id` text,
	`notes` text,
	`transaction_date` integer NOT NULL,
	`synced_at` integer,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_transactions_wallet_id_wallets_id_fk` FOREIGN KEY (`wallet_id`) REFERENCES `wallets`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_transactions_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE RESTRICT,
	CONSTRAINT `fk_transactions_target_wallet_id_wallets_id_fk` FOREIGN KEY (`target_wallet_id`) REFERENCES `wallets`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
INSERT INTO `__new_transactions`(`id`, `wallet_id`, `category_id`, `amount`, `type`, `notes`, `transaction_date`, `synced_at`, `created_at`) SELECT `id`, `wallet_id`, `category_id`, `amount`, `type`, `notes`, `transaction_date`, `synced_at`, `created_at` FROM `transactions`;--> statement-breakpoint
DROP TABLE `transactions`;--> statement-breakpoint
ALTER TABLE `__new_transactions` RENAME TO `transactions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;