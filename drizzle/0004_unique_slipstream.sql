CREATE TABLE `import_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`label` text NOT NULL,
	`source_type` text NOT NULL,
	`source_id` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`stage_index` integer DEFAULT 0 NOT NULL,
	`stage_name` text DEFAULT 'Scanning source' NOT NULL,
	`progress` integer DEFAULT 0 NOT NULL,
	`claims_created` integer DEFAULT 0 NOT NULL,
	`error_message` text,
	`started_at` text,
	`completed_at` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
