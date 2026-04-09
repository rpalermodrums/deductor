CREATE TABLE `audit_events` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`action` text NOT NULL,
	`entity_type` text,
	`entity_id` text,
	`detail` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `schema_version` (
	`id` integer PRIMARY KEY NOT NULL,
	`version` text NOT NULL,
	`applied_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`id` text PRIMARY KEY NOT NULL,
	`retain_email_bodies` integer DEFAULT true NOT NULL,
	`retain_evidence_snippets` integer DEFAULT true NOT NULL,
	`local_only_banner` integer DEFAULT true NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workspaces` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text DEFAULT 'My 2025 Taxes' NOT NULL,
	`tax_year` integer DEFAULT 2025 NOT NULL,
	`filing_status` text DEFAULT 'single' NOT NULL,
	`ny_residency` text DEFAULT 'resident' NOT NULL,
	`nyc_residency` text DEFAULT 'resident' NOT NULL,
	`self_employed_status` text DEFAULT 'yes' NOT NULL,
	`home_base` text DEFAULT 'nyc' NOT NULL,
	`maintained_home_base` text DEFAULT 'yes' NOT NULL,
	`outside_us` text DEFAULT 'none' NOT NULL,
	`home_office` text DEFAULT 'unknown' NOT NULL,
	`business_in_nyc` text DEFAULT 'unsure' NOT NULL,
	`business_in_mctd` text DEFAULT 'unsure' NOT NULL,
	`gross_business_income` integer DEFAULT 0 NOT NULL,
	`mctd_income` integer DEFAULT 0 NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
