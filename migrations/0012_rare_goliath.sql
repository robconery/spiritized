CREATE TABLE `connect_state` (
	`hash` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`org_id` text NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`used_by` text,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `connect_state_org_idx` ON `connect_state` (`org_id`);--> statement-breakpoint
CREATE INDEX `connect_state_expires_idx` ON `connect_state` (`expires_at`);--> statement-breakpoint
CREATE TABLE `connection` (
	`org_id` text NOT NULL,
	`provider` text NOT NULL,
	`env` text NOT NULL,
	`external_id` text NOT NULL,
	`sealed_access` text NOT NULL,
	`sealed_refresh` text NOT NULL,
	`expires_at` integer NOT NULL,
	`refresh_expires_at` integer,
	`broken` text,
	`connected_by` text NOT NULL,
	`connected_at` integer NOT NULL,
	`checked_at` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`claim` text,
	`claim_until` integer,
	PRIMARY KEY(`org_id`, `provider`),
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `connection_external_idx` ON `connection` (`provider`,`env`,`external_id`);--> statement-breakpoint
CREATE TABLE `qbo_link` (
	`org_id` text NOT NULL,
	`realm_id` text NOT NULL,
	`kind` text NOT NULL,
	`local_id` text NOT NULL,
	`qbo_id` text,
	`sync_token` text,
	`fingerprint` text,
	`request_id` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_try_at` integer,
	`failed` integer DEFAULT false NOT NULL,
	`code` text,
	`detail` text,
	`synced_at` integer,
	`claim` text,
	`claim_until` integer,
	PRIMARY KEY(`org_id`, `realm_id`, `kind`, `local_id`),
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `qbo_setup` (
	`org_id` text NOT NULL,
	`realm_id` text NOT NULL,
	`chart` text NOT NULL,
	`custom_numbers` integer DEFAULT false NOT NULL,
	`read_at` integer NOT NULL,
	`mapping` text,
	`starts_on` text,
	`confirmed_by` text,
	`confirmed_at` integer,
	PRIMARY KEY(`org_id`, `realm_id`),
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `shelf_move` (
	`org_id` text NOT NULL,
	`id` text NOT NULL,
	`facility_id` text NOT NULL,
	`sku_id` text NOT NULL,
	`kind` text NOT NULL,
	`units` integer DEFAULT 0 NOT NULL,
	`ml` real DEFAULT 0 NOT NULL,
	`happened_on` text NOT NULL,
	`order_id` text,
	`note` text,
	`recorded_by` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`org_id`, `id`),
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `shelf_move_sku_idx` ON `shelf_move` (`org_id`,`facility_id`,`sku_id`);--> statement-breakpoint
CREATE INDEX `shelf_move_order_idx` ON `shelf_move` (`org_id`,`order_id`);--> statement-breakpoint
CREATE TABLE `square_item` (
	`org_id` text NOT NULL,
	`merchant_id` text NOT NULL,
	`variation_id` text NOT NULL,
	`name` text NOT NULL,
	`variation` text NOT NULL,
	`sku` text,
	`price_cents` integer,
	`target` text,
	PRIMARY KEY(`org_id`, `merchant_id`, `variation_id`),
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `square_order` (
	`org_id` text NOT NULL,
	`order_id` text NOT NULL,
	`version` integer NOT NULL,
	`state` text NOT NULL,
	`facility_id` text NOT NULL,
	`mode` text NOT NULL,
	`sold_on` text NOT NULL,
	`booked_on` text NOT NULL,
	`lines` text NOT NULL,
	`waiting` integer DEFAULT 0 NOT NULL,
	`claim` text NOT NULL,
	`seen_at` integer NOT NULL,
	PRIMARY KEY(`org_id`, `order_id`),
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `square_order_waiting_idx` ON `square_order` (`org_id`,`waiting`);--> statement-breakpoint
CREATE TABLE `square_setup` (
	`org_id` text NOT NULL,
	`merchant_id` text NOT NULL,
	`locations` text NOT NULL,
	`mode` text,
	`starts_on` text,
	`confirmed_at` integer,
	`confirmed_by` text,
	`items_read_at` integer NOT NULL,
	`pulled_to` integer,
	`deep_pulled_to` integer,
	PRIMARY KEY(`org_id`, `merchant_id`),
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
