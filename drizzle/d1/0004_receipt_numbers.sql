ALTER TABLE `payments` ADD `receipt_number` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `payments_receipt_number_unique` ON `payments` (`receipt_number`);