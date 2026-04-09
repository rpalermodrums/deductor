CREATE TABLE `gmail_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`email` text NOT NULL,
	`status` text DEFAULT 'connected' NOT NULL,
	`last_sync` text,
	`imported` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
