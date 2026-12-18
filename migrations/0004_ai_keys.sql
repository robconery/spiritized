CREATE TABLE `ai_key` (
	`org_id` text NOT NULL,
	`provider` text NOT NULL,
	`sealed` text NOT NULL,
	`hint` text NOT NULL,
	`added_by` text NOT NULL,
	`added_at` integer NOT NULL,
	`active` integer DEFAULT false NOT NULL,
	PRIMARY KEY(`org_id`, `provider`),
	FOREIGN KEY (`org_id`) REFERENCES `org`(`id`) ON UPDATE no action ON DELETE cascade
);
