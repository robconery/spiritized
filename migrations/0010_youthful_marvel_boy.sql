CREATE TABLE `import_file` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`facility_id` text NOT NULL,
	`purpose` text NOT NULL,
	`month` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`rows` text NOT NULL,
	`row_count` integer NOT NULL,
	`mapping` text NOT NULL,
	`types` text NOT NULL,
	`fixes` text NOT NULL,
	`uploaded_by` text NOT NULL,
	`uploaded_at` integer NOT NULL,
	`posted_at` integer,
	`posted_by` text,
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `import_file_org_idx` ON `import_file` (`org_id`,`facility_id`);--> statement-breakpoint
CREATE TABLE `migration` (
	`org_id` text NOT NULL,
	`facility_id` text NOT NULL,
	`old_system` text NOT NULL,
	`filed_month` text NOT NULL,
	`filed` text NOT NULL,
	`causes` text NOT NULL,
	`old_read_only_at` integer,
	`old_read_only_by` text,
	`switched_at` integer,
	`switched_by` text,
	PRIMARY KEY(`org_id`, `facility_id`),
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
