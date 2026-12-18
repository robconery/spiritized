CREATE TABLE `admin_invite` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`comped` integer DEFAULT false NOT NULL,
	`trial_days` integer DEFAULT 7 NOT NULL,
	`note` text,
	`invited_by` text NOT NULL,
	`created_at` integer NOT NULL,
	`accepted_at` integer,
	`org_id` text
);
--> statement-breakpoint
CREATE INDEX `admin_invite_email_idx` ON `admin_invite` (`email`);--> statement-breakpoint
CREATE INDEX `admin_invite_org_idx` ON `admin_invite` (`org_id`);