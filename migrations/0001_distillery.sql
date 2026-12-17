CREATE TABLE `barrel` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`facility_id` text NOT NULL,
	`number` text NOT NULL,
	`cooperage` text,
	`size_gal` real DEFAULT 53 NOT NULL,
	`char_level` text,
	`rack` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`facility_id`) REFERENCES `facility`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `barrel_org_idx` ON `barrel` (`org_id`);--> statement-breakpoint
CREATE TABLE `batch` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`facility_id` text NOT NULL,
	`code` text NOT NULL,
	`spirit` text NOT NULL,
	`recipe` text,
	`vessel_id` text,
	`gallons` real NOT NULL,
	`started_at` integer NOT NULL,
	`created_by` text NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`facility_id`) REFERENCES `facility`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `batch_org_idx` ON `batch` (`org_id`);--> statement-breakpoint
CREATE TABLE `customer` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`email` text,
	`phone` text,
	`address` text,
	`terms_days` integer DEFAULT 30 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `customer_org_idx` ON `customer` (`org_id`);--> statement-breakpoint
CREATE TABLE `draft` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`facility_id` text NOT NULL,
	`key` text NOT NULL,
	`agent` text NOT NULL,
	`month` text NOT NULL,
	`params` text NOT NULL,
	`status` text NOT NULL,
	`edited_by` text,
	`decided_by` text,
	`decided_at` integer,
	`reason` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `draft_org_idx` ON `draft` (`org_id`);--> statement-breakpoint
CREATE INDEX `draft_key_idx` ON `draft` (`org_id`,`key`);--> statement-breakpoint
CREATE TABLE `facility` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`registry` text,
	`location` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `facility_org_idx` ON `facility` (`org_id`);--> statement-breakpoint
CREATE TABLE `invite` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`invited_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`accepted_at` integer,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `invite_email_idx` ON `invite` (`email`);--> statement-breakpoint
CREATE INDEX `invite_org_idx` ON `invite` (`org_id`);--> statement-breakpoint
CREATE TABLE `invoice` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`facility_id` text NOT NULL,
	`number` integer NOT NULL,
	`customer_id` text NOT NULL,
	`issued_on` text NOT NULL,
	`due_on` text NOT NULL,
	`status` text NOT NULL,
	`lines` text NOT NULL,
	`notes` text,
	`remove_taxpaid` integer DEFAULT true NOT NULL,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`paid_on` text,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `invoice_org_idx` ON `invoice` (`org_id`);--> statement-breakpoint
CREATE TABLE `ledger_event` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`facility_id` text NOT NULL,
	`type` text NOT NULL,
	`happened_at` integer NOT NULL,
	`recorded_at` integer NOT NULL,
	`recorded_by` text NOT NULL,
	`actor` text NOT NULL,
	`from_account` text,
	`to_account` text,
	`from_holder` text,
	`to_holder` text,
	`wine_gallons` real DEFAULT 0 NOT NULL,
	`proof` real DEFAULT 0 NOT NULL,
	`proof_gallons` real DEFAULT 0 NOT NULL,
	`batch_id` text,
	`sku_id` text,
	`units` integer DEFAULT 0 NOT NULL,
	`note` text,
	`data` text,
	`reverses` text,
	`draft_id` text,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `ledger_org_idx` ON `ledger_event` (`org_id`,`happened_at`);--> statement-breakpoint
CREATE TABLE `membership` (
	`org_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `membership_user_idx` ON `membership` (`user_id`);--> statement-breakpoint
CREATE INDEX `membership_org_idx` ON `membership` (`org_id`);--> statement-breakpoint
CREATE TABLE `org` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`sample` integer DEFAULT false NOT NULL,
	`owner_id` text NOT NULL,
	`invoice_prefix` text DEFAULT 'INV' NOT NULL,
	`address` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `period` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`facility_id` text NOT NULL,
	`month` text NOT NULL,
	`status` text NOT NULL,
	`ready_at` integer,
	`closed_at` integer,
	`closed_by` text,
	`packet` text,
	`filed_at` integer,
	`confirmation` text,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `period_org_idx` ON `period` (`org_id`);--> statement-breakpoint
CREATE TABLE `pos_sale` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`facility_id` text NOT NULL,
	`sold_on` text NOT NULL,
	`sku_id` text NOT NULL,
	`units` integer NOT NULL,
	`channel` text NOT NULL,
	`imported_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `pos_org_idx` ON `pos_sale` (`org_id`);--> statement-breakpoint
CREATE TABLE `sku` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`size_ml` integer NOT NULL,
	`proof` real NOT NULL,
	`price_cents` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sku_org_idx` ON `sku` (`org_id`);--> statement-breakpoint
CREATE TABLE `supplier_bill` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`facility_id` text NOT NULL,
	`supplier` text NOT NULL,
	`reference` text,
	`billed_on` text NOT NULL,
	`lines` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `bill_org_idx` ON `supplier_bill` (`org_id`);--> statement-breakpoint
CREATE TABLE `vessel` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`facility_id` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`capacity_gal` real,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`facility_id`) REFERENCES `facility`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `vessel_org_idx` ON `vessel` (`org_id`);