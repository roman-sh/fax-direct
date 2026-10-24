PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_payments` (
	`session_id` text NOT NULL,
	`payme_sale_id` text PRIMARY KEY NOT NULL,
	`payme_sale_code` integer NOT NULL,
	`checkout_url` text NOT NULL,
	`amount_minor_units` integer NOT NULL,
	`currency` text NOT NULL,
	`payment_method` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT "payments_positive_amount" CHECK("__new_payments"."amount_minor_units" > 0),
	CONSTRAINT "payments_status" CHECK("__new_payments"."status" IN ('initiated', 'pending', 'paid', 'failed'))
);
--> statement-breakpoint
INSERT INTO `__new_payments`("session_id", "payme_sale_id", "payme_sale_code", "checkout_url", "amount_minor_units", "currency", "payment_method", "status", "created_at", "updated_at") SELECT "session_id", "payme_sale_id", "payme_sale_code", "checkout_url", "amount_minor_units", "currency", "payment_method", "status", "created_at", "updated_at" FROM `payments`;--> statement-breakpoint
DROP TABLE `payments`;--> statement-breakpoint
ALTER TABLE `__new_payments` RENAME TO `payments`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `payments_session_id_idx` ON `payments` (`session_id`);