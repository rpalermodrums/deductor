CREATE TABLE `source_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`kind` text NOT NULL,
	`filename` text NOT NULL,
	`label` text NOT NULL,
	`mime_type` text,
	`size_bytes` integer,
	`sha256` text,
	`storage_path` text,
	`gmail_account_id` text,
	`imported` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
