CREATE TABLE `subscription` (
	`org_id` text PRIMARY KEY NOT NULL,
	`paid_by` text NOT NULL,
	`stripe_customer_id` text NOT NULL,
	`stripe_subscription_id` text,
	`plan` text DEFAULT 'free' NOT NULL,
	`status` text DEFAULT 'none' NOT NULL,
	`current_period_end` integer,
	`trial_end` integer,
	`cancel_at_period_end` integer DEFAULT false NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `subscription_stripe_customer_id_unique` ON `subscription` (`stripe_customer_id`);--> statement-breakpoint
CREATE INDEX `subscription_customer_idx` ON `subscription` (`stripe_customer_id`);--> statement-breakpoint
CREATE INDEX `subscription_paid_by_idx` ON `subscription` (`paid_by`);