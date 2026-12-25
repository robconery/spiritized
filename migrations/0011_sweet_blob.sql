CREATE TABLE `cost_rate` (
	`org_id` text NOT NULL,
	`key` text NOT NULL,
	`from_month` text NOT NULL,
	`dollars` real NOT NULL,
	PRIMARY KEY(`org_id`, `key`, `from_month`),
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `price_list` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`name` text NOT NULL,
	`prices` text NOT NULL,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `price_list_org_idx` ON `price_list` (`org_id`);--> statement-breakpoint
CREATE TABLE `sales_order` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`facility_id` text NOT NULL,
	`number` integer NOT NULL,
	`customer_id` text NOT NULL,
	`ordered_on` text NOT NULL,
	`wanted_on` text,
	`status` text NOT NULL,
	`lines` text NOT NULL,
	`notes` text,
	`created_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`delivered_on` text,
	`invoice_id` text,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sales_order_org_idx` ON `sales_order` (`org_id`);--> statement-breakpoint
ALTER TABLE `customer` ADD `price_list_id` text;--> statement-breakpoint
ALTER TABLE `sku` ADD `case_pack` integer DEFAULT 6 NOT NULL;