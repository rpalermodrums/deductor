CREATE TABLE `claims` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`fingerprint` text NOT NULL,
	`title` text NOT NULL,
	`vendor` text DEFAULT '' NOT NULL,
	`date` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`suggested_category` text NOT NULL,
	`final_category` text,
	`confidence` text DEFAULT 'medium' NOT NULL,
	`status` text DEFAULT 'unreviewed' NOT NULL,
	`client` text DEFAULT '' NOT NULL,
	`trip_id` text,
	`business_purpose` text DEFAULT '' NOT NULL,
	`business_use_percent` integer DEFAULT 100 NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`source_document_id` text,
	`import_job_id` text,
	`duplicate_hint_key` text,
	`claim_type` text DEFAULT 'business' NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `evidence` (
	`id` text PRIMARY KEY NOT NULL,
	`claim_id` text NOT NULL,
	`type` text NOT NULL,
	`label` text NOT NULL,
	`kind` text NOT NULL,
	`source_document_id` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `trips` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`key` text NOT NULL,
	`title` text NOT NULL,
	`origin` text NOT NULL,
	`destination` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text NOT NULL,
	`primary_purpose` text DEFAULT 'mixed' NOT NULL,
	`business_days` integer DEFAULT 0 NOT NULL,
	`personal_days` integer DEFAULT 0 NOT NULL,
	`tax_home_maintained` text DEFAULT 'unsure' NOT NULL,
	`duplicate_living_costs` text DEFAULT 'unsure' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'needs-review' NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
